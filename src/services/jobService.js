const prisma = require('../db');
const auditService = require('./auditService');
const ratingEngine = require('../engines/rating');
const { isDispatchManager } = require('../utils/permissions');

/**
 * Create a new job.
 */
async function createJob(data) {
  return prisma.job.create({
    data: {
      ...data,
      currentPay: data.basePay,
    },
    include: { city: true },
  });
}

/**
 * Get a job by ID with relations.
 */
async function getById(id) {
  return prisma.job.findUnique({
    where: { id },
    include: { city: true, assignedCleaner: true },
  });
}

/**
 * Cancel a job.
 */
async function cancelJob(jobId, actorId) {
  const job = await prisma.job.update({
    where: { id: jobId },
    data: { status: 'CANCELLED' },
  });

  await auditService.log({
    action: 'JOB_CANCELLED',
    actorId,
    targetId: String(jobId),
  });

  return job;
}

/**
 * Reassign a job — unassign current cleaner, set back to OPEN.
 */
async function reassignJob(jobId, actorId) {
  const job = await prisma.job.update({
    where: { id: jobId },
    data: {
      status: 'OPEN',
      assignedId: null,
      distributionWave: 0,
    },
    include: { city: true },
  });

  await auditService.log({
    action: 'JOB_REASSIGNED',
    actorId,
    targetId: String(jobId),
  });

  return job;
}

/**
 * Approve a completed job (button handler).
 */
async function approveJob(interaction, jobId) {
  if (!isDispatchManager(interaction.member)) {
    return interaction.reply({ content: '❌ Dispatch Manager role required.', ephemeral: true });
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignedCleaner: true },
  });

  if (!job || job.status !== 'PENDING_REVIEW') {
    return interaction.reply({ content: '❌ Job is not pending review.', ephemeral: true });
  }

  // Mark completed
  await prisma.job.update({
    where: { id: jobId },
    data: { status: 'COMPLETED' },
  });

  // Update cleaner stats
  if (job.assignedId) {
    await prisma.cleaner.update({
      where: { id: job.assignedId },
      data: { totalJobsCompleted: { increment: 1 } },
    });

    // Trigger rating calculation
    await ratingEngine.scoreJob(jobId);
  }

  await auditService.log({
    action: 'JOB_COMPLETED',
    actorId: interaction.user.id,
    targetId: String(jobId),
  });

  await interaction.reply({ content: `✅ Job #${jobId} approved and marked complete.` });
}

/**
 * Flag a job from the review button.
 */
async function flagJobFromButton(interaction, jobId) {
  if (!isDispatchManager(interaction.member)) {
    return interaction.reply({ content: '❌ Dispatch Manager role required.', ephemeral: true });
  }

  await prisma.job.update({
    where: { id: jobId },
    data: { status: 'FLAGGED' },
  });

  await auditService.log({
    action: 'JOB_FLAGGED',
    actorId: interaction.user.id,
    targetId: String(jobId),
  });

  await interaction.reply({ content: `🚩 Job #${jobId} has been flagged. Payment paused pending review.` });
}

/**
 * Mark checklist as done (cleaner button).
 */
async function markChecklistDone(interaction, jobId) {
  const cleaner = await prisma.cleaner.findUnique({
    where: { discordId: interaction.user.id },
  });

  if (!cleaner) {
    return interaction.reply({ content: '❌ You are not registered as a cleaner.', ephemeral: true });
  }

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.assignedId !== cleaner.id) {
    return interaction.reply({ content: '❌ You are not assigned to this job.', ephemeral: true });
  }

  await prisma.job.update({
    where: { id: jobId },
    data: { checklistDone: true },
  });

  await interaction.reply({ content: `✅ Checklist confirmed for Job #${jobId}. Awaiting dispatch review.` });
}

module.exports = {
  createJob,
  getById,
  cancelJob,
  reassignJob,
  approveJob,
  flagJobFromButton,
  markChecklistDone,
};
