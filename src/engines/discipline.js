const prisma = require('../db');
const config = require('../config');
const auditService = require('../services/auditService');

/**
 * Record a no-show for a Worker and apply suspension if needed.
 * Called when a job time window expires with no photo submission.
 */
async function recordNoShow(WorkerId, jobId) {
  const Worker = await prisma.Worker.findUnique({ where: { id: WorkerId } });
  if (!Worker) return;

  // Increment no-show count
  const updated = await prisma.Worker.update({
    where: { id: WorkerId },
    data: { noShowCount: { increment: 1 } },
  });

  // Count no-shows within the rolling window
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - config.NO_SHOW_WINDOW_DAYS);

  // Count recent no-show audit logs to get accurate 30-day window count
  const recentNoShows = await prisma.auditLog.count({
    where: {
      action: 'DISCIPLINE_SUSPENSION',
      targetId: String(WorkerId),
      createdAt: { gte: windowStart },
    },
  });

  // Determine suspension
  const totalNoShows = updated.noShowCount;
  let suspensionDays = null;
  let requiresManualReview = false;

  if (totalNoShows >= 3) {
    requiresManualReview = true;
    suspensionDays = null; // permanent until manual review
  } else if (recentNoShows >= 1 || totalNoShows >= 2) {
    // 2 no-shows within 30 days = 30-day suspension
    suspensionDays = 30;
  } else {
    // First no-show = 7-day suspension
    suspensionDays = 7;
  }

  // Apply suspension
  const suspendedUntil = suspensionDays
    ? new Date(Date.now() + suspensionDays * 24 * 60 * 60 * 1000)
    : null;

  await prisma.Worker.update({
    where: { id: WorkerId },
    data: {
      status: requiresManualReview ? 'SUSPENDED' : 'ACTIVE',
      suspendedUntil: requiresManualReview ? null : suspendedUntil,
    },
  });

  // Mark the job as flagged
  await prisma.job.update({
    where: { id: jobId },
    data: { status: 'FLAGGED' },
  });

  await auditService.log({
    action: 'DISCIPLINE_SUSPENSION',
    actorId: 'SYSTEM',
    targetId: String(WorkerId),
    details: {
      jobId,
      totalNoShows,
      suspensionDays,
      requiresManualReview,
    },
  });

  return {
    totalNoShows,
    suspensionDays,
    requiresManualReview,
  };
}

/**
 * Check for overdue jobs (time window passed, no photos submitted).
 * Called by the scheduler.
 */
async function checkOverdueJobs(client) {
  const now = new Date();

  // Find claimed/in-progress jobs where the time window has ended
  const overdueJobs = await prisma.job.findMany({
    where: {
      status: { in: ['CLAIMED', 'IN_PROGRESS'] },
      timeWindowEnd: { lt: now },
      photoSubmittedAt: null, // No photos submitted
    },
    include: { assignedWorker: true, city: true },
  });

  const guild = client.guilds.cache.first();

  for (const job of overdueJobs) {
    if (!job.assignedId) continue;

    const result = await recordNoShow(job.assignedId, job.id);

    // Notify dispatch
    if (guild) {
      const { getChannelByName } = require('../utils/permissions');
      const alertChannel = getChannelByName(guild, config.CHANNELS.DISPATCH_ALERTS);
      if (alertChannel) {
        let msg = `🚨 **No-Show Alert** — Job #${job.id}\n` +
          `Worker: ${job.assignedWorker?.name || 'Unknown'}\n` +
          `Total No-Shows: ${result.totalNoShows}`;

        if (result.requiresManualReview) {
          msg += `\n⛔ **Account suspended — manual review required.**`;
        } else if (result.suspensionDays) {
          msg += `\n⏸️ Suspended for ${result.suspensionDays} days.`;
        }

        await alertChannel.send(msg);
      }
    }

    console.log(`🚨 No-show recorded for Worker ${job.assignedId} on Job #${job.id}`);
  }

  return overdueJobs.length;
}

module.exports = { recordNoShow, checkOverdueJobs };
