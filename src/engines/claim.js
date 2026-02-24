const config = require('../config');
const prisma = require('../db');
const auditService = require('../services/auditService');
const { claimConfirmEmbed } = require('../utils/embeds');
const { cancelDistribution } = require('./distribution');

// Track confirmation timers
const confirmationTimers = new Map();

/**
 * Handle a claim button press.
 */
async function handleClaim(interaction, jobId) {
  await interaction.deferReply({ ephemeral: true });

  // Find cleaner
  const cleaner = await prisma.cleaner.findUnique({
    where: { discordId: interaction.user.id },
    include: { city: true },
  });

  if (!cleaner) {
    return interaction.editReply('❌ You are not registered as a cleaner. Use `/register-cleaner` first.');
  }

  // Find job
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { city: true },
  });

  if (!job) {
    return interaction.editReply('❌ Job not found.');
  }

  // ── Eligibility checks ──

  if (job.status !== 'OPEN') {
    return interaction.editReply('❌ This job has already been claimed or is no longer available.');
  }

  if (cleaner.status !== 'ACTIVE') {
    return interaction.editReply('❌ Your account is not active.');
  }

  if (cleaner.rating < job.ratingRequired) {
    return interaction.editReply(`❌ Your rating (${cleaner.rating.toFixed(2)}) is below the required ${job.ratingRequired}.`);
  }

  if (cleaner.cityId !== job.cityId) {
    return interaction.editReply('❌ This job is not in your city.');
  }

  // Check suspension
  if (cleaner.suspendedUntil && new Date(cleaner.suspendedUntil) > new Date()) {
    return interaction.editReply(`❌ You are suspended until <t:${Math.floor(new Date(cleaner.suspendedUntil).getTime() / 1000)}:F>.`);
  }

  // Check max concurrent
  const activeJobs = await prisma.job.count({
    where: {
      assignedId: cleaner.id,
      status: { in: ['CLAIMED', 'IN_PROGRESS'] },
    },
  });

  if (activeJobs >= cleaner.maxConcurrentJobs) {
    return interaction.editReply(`❌ You already have ${activeJobs} active job(s) (max: ${cleaner.maxConcurrentJobs}).`);
  }

  // Check schedule conflict
  const conflict = await prisma.job.findFirst({
    where: {
      assignedId: cleaner.id,
      status: { in: ['CLAIMED', 'IN_PROGRESS'] },
      timeWindowStart: { lt: job.timeWindowEnd },
      timeWindowEnd: { gt: job.timeWindowStart },
    },
  });

  if (conflict) {
    return interaction.editReply(`❌ Schedule conflict with Job #${conflict.id}.`);
  }

  // ── Reserve the job ──

  // Create reservation record
  await prisma.claimReservation.create({
    data: {
      jobId: job.id,
      cleanerId: cleaner.id,
    },
  });

  // Temporarily assign
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: 'CLAIMED',
      assignedId: cleaner.id,
    },
  });

  // Cancel wave distribution
  cancelDistribution(job.id);

  await auditService.log({
    action: 'JOB_CLAIMED',
    actorId: interaction.user.id,
    targetId: String(job.id),
    details: { cleanerId: cleaner.id },
  });

  // Send confirmation DM
  const { embed, row } = claimConfirmEmbed(job);
  try {
    await interaction.user.send({ embeds: [embed], components: [row] });
  } catch (err) {
    console.error('Could not DM cleaner for confirmation:', err.message);
  }

  await interaction.editReply('✅ Job reserved! Check your DMs to confirm within 15 minutes.');

  // Start 15-minute confirmation timer
  const timerKey = `${job.id}_${cleaner.id}`;
  const timer = setTimeout(async () => {
    await autoRelease(job.id, cleaner.id, interaction.client);
  }, config.CONFIRMATION_TIMEOUT);

  confirmationTimers.set(timerKey, timer);
}

/**
 * Handle confirmation button.
 */
async function handleConfirm(interaction, jobId) {
  const cleaner = await prisma.cleaner.findUnique({
    where: { discordId: interaction.user.id },
  });

  if (!cleaner) {
    return interaction.reply({ content: '❌ Not registered.', ephemeral: true });
  }

  const reservation = await prisma.claimReservation.findFirst({
    where: {
      jobId,
      cleanerId: cleaner.id,
      confirmed: false,
      expired: false,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!reservation) {
    return interaction.reply({ content: '❌ No pending reservation found for this job.', ephemeral: true });
  }

  // Confirm the reservation
  await prisma.claimReservation.update({
    where: { id: reservation.id },
    data: { confirmed: true },
  });

  // Update job to IN_PROGRESS and set last assigned
  await prisma.job.update({
    where: { id: jobId },
    data: { status: 'IN_PROGRESS' },
  });

  await prisma.cleaner.update({
    where: { id: cleaner.id },
    data: { lastAssignedAt: new Date() },
  });

  // Cancel the auto-release timer
  const timerKey = `${jobId}_${cleaner.id}`;
  const timer = confirmationTimers.get(timerKey);
  if (timer) {
    clearTimeout(timer);
    confirmationTimers.delete(timerKey);
  }

  await auditService.log({
    action: 'JOB_CONFIRMED',
    actorId: interaction.user.id,
    targetId: String(jobId),
  });

  await interaction.reply({ content: `✅ Job #${jobId} confirmed! Head to the property on time. Good luck!` });
}

/**
 * Handle decline button.
 */
async function handleDecline(interaction, jobId) {
  const cleaner = await prisma.cleaner.findUnique({
    where: { discordId: interaction.user.id },
  });

  if (!cleaner) {
    return interaction.reply({ content: '❌ Not registered.', ephemeral: true });
  }

  await autoRelease(jobId, cleaner.id, interaction.client);
  await interaction.reply({ content: `Job #${jobId} released back to the pool.`, ephemeral: true });
}

/**
 * Auto-release a job if not confirmed in time.
 */
async function autoRelease(jobId, cleanerId, client) {
  const timerKey = `${jobId}_${cleanerId}`;
  confirmationTimers.delete(timerKey);

  // Expire reservation
  const reservation = await prisma.claimReservation.findFirst({
    where: {
      jobId,
      cleanerId,
      confirmed: false,
      expired: false,
    },
  });

  if (reservation) {
    await prisma.claimReservation.update({
      where: { id: reservation.id },
      data: { expired: true },
    });
  }

  // Check if job is still claimed by this cleaner
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { city: true },
  });

  if (job && job.assignedId === cleanerId && job.status === 'CLAIMED') {
    // Release the job
    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'OPEN',
        assignedId: null,
        distributionWave: 0,
      },
      include: { city: true },
    });

    await auditService.log({
      action: 'JOB_AUTO_RELEASED',
      actorId: 'SYSTEM',
      targetId: String(jobId),
      details: { cleanerId },
    });

    console.log(`⏱️ Auto-released Job #${jobId} (cleaner ${cleanerId} did not confirm)`);

    // Re-distribute
    if (client) {
      const distribution = require('./distribution');
      await distribution.distribute(client, updatedJob);
    }
  }
}

module.exports = { handleClaim, handleConfirm, handleDecline, autoRelease };
