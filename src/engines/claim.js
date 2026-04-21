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

  // Find Worker
  const Worker = await prisma.Worker.findUnique({
    where: { discordId: interaction.user.id },
    include: { city: true },
  });

  if (!Worker) {
    return interaction.editReply('❌ You are not registered as a Worker. Use `/register-Worker` first.');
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

  if (Worker.status !== 'ACTIVE') {
    return interaction.editReply('❌ Your account is not active.');
  }

  if (Worker.rating < job.ratingRequired) {
    return interaction.editReply(`❌ Your rating (${Worker.rating.toFixed(2)}) is below the required ${job.ratingRequired}.`);
  }

  if (Worker.cityId !== job.cityId) {
    return interaction.editReply('❌ This job is not in your city.');
  }

  // Check suspension
  if (Worker.suspendedUntil && new Date(Worker.suspendedUntil) > new Date()) {
    return interaction.editReply(`❌ You are suspended until <t:${Math.floor(new Date(Worker.suspendedUntil).getTime() / 1000)}:F>.`);
  }

  // Check max concurrent
  const activeJobs = await prisma.job.count({
    where: {
      assignedId: Worker.id,
      status: { in: ['CLAIMED', 'IN_PROGRESS'] },
    },
  });

  if (activeJobs >= Worker.maxConcurrentJobs) {
    return interaction.editReply(`❌ You already have ${activeJobs} active job(s) (max: ${Worker.maxConcurrentJobs}).`);
  }

  // Check schedule conflict
  const conflict = await prisma.job.findFirst({
    where: {
      assignedId: Worker.id,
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
      WorkerId: Worker.id,
    },
  });

  // Temporarily assign
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: 'CLAIMED',
      assignedId: Worker.id,
    },
  });

  // Cancel wave distribution
  cancelDistribution(job.id);

  await auditService.log({
    action: 'JOB_CLAIMED',
    actorId: interaction.user.id,
    targetId: String(job.id),
    details: { WorkerId: Worker.id },
  });

  // Send confirmation DM
  const { embed, row } = claimConfirmEmbed(job);
  try {
    await interaction.user.send({ embeds: [embed], components: [row] });
  } catch (err) {
    console.error('Could not DM Worker for confirmation:', err.message);
  }

  await interaction.editReply('✅ Job reserved! Check your DMs to confirm within 15 minutes.');

  // Start 15-minute confirmation timer
  const timerKey = `${job.id}_${Worker.id}`;
  const timer = setTimeout(async () => {
    await autoRelease(job.id, Worker.id, interaction.client);
  }, config.CONFIRMATION_TIMEOUT);

  confirmationTimers.set(timerKey, timer);
}

/**
 * Handle confirmation button.
 */
async function handleConfirm(interaction, jobId) {
  const Worker = await prisma.Worker.findUnique({
    where: { discordId: interaction.user.id },
  });

  if (!Worker) {
    return interaction.reply({ content: '❌ Not registered.', ephemeral: true });
  }

  const reservation = await prisma.claimReservation.findFirst({
    where: {
      jobId,
      WorkerId: Worker.id,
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

  await prisma.Worker.update({
    where: { id: Worker.id },
    data: { lastAssignedAt: new Date() },
  });

  // Cancel the auto-release timer
  const timerKey = `${jobId}_${Worker.id}`;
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
  const Worker = await prisma.Worker.findUnique({
    where: { discordId: interaction.user.id },
  });

  if (!Worker) {
    return interaction.reply({ content: '❌ Not registered.', ephemeral: true });
  }

  await autoRelease(jobId, Worker.id, interaction.client);
  await interaction.reply({ content: `Job #${jobId} released back to the pool.`, ephemeral: true });
}

/**
 * Auto-release a job if not confirmed in time.
 */
async function autoRelease(jobId, WorkerId, client) {
  const timerKey = `${jobId}_${WorkerId}`;
  confirmationTimers.delete(timerKey);

  // Expire reservation
  const reservation = await prisma.claimReservation.findFirst({
    where: {
      jobId,
      WorkerId,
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

  // Check if job is still claimed by this Worker
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { city: true },
  });

  if (job && job.assignedId === WorkerId && job.status === 'CLAIMED') {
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
      details: { WorkerId },
    });

    console.log(`⏱️ Auto-released Job #${jobId} (Worker ${WorkerId} did not confirm)`);

    // Re-distribute
    if (client) {
      const distribution = require('./distribution');
      await distribution.distribute(client, updatedJob);
    }
  }
}

module.exports = { handleClaim, handleConfirm, handleDecline, autoRelease };
