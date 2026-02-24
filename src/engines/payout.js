const prisma = require('../db');
const auditService = require('../services/auditService');
const { payoutEmbed } = require('../utils/embeds');

/**
 * Generate weekly payout records for all cleaners.
 * Called by the Sunday night cron.
 */
async function generateWeeklyPayouts(client) {
  const now = new Date();

  // Week boundaries: Monday 00:00 to Sunday 23:59
  const weekEnd = new Date(now);
  weekEnd.setHours(23, 59, 59, 999);

  const weekStart = new Date(weekEnd);
  weekStart.setDate(weekStart.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  // Find all cleaners who completed jobs this week
  const completedJobs = await prisma.job.findMany({
    where: {
      status: 'COMPLETED',
      updatedAt: { gte: weekStart, lte: weekEnd },
      assignedId: { not: null },
    },
    include: { assignedCleaner: true },
  });

  const flaggedJobs = await prisma.job.findMany({
    where: {
      status: 'FLAGGED',
      updatedAt: { gte: weekStart, lte: weekEnd },
      assignedId: { not: null },
    },
  });

  // Group by cleaner
  const cleanerMap = new Map();

  for (const job of completedJobs) {
    if (!cleanerMap.has(job.assignedId)) {
      cleanerMap.set(job.assignedId, {
        cleanerId: job.assignedId,
        completed: [],
        flagged: [],
      });
    }
    cleanerMap.get(job.assignedId).completed.push(job);
  }

  for (const job of flaggedJobs) {
    if (!cleanerMap.has(job.assignedId)) {
      cleanerMap.set(job.assignedId, {
        cleanerId: job.assignedId,
        completed: [],
        flagged: [],
      });
    }
    cleanerMap.get(job.assignedId).flagged.push(job);
  }

  const payouts = [];

  for (const [cleanerId, data] of cleanerMap) {
    const totalEarned = data.completed.reduce((sum, j) => sum + j.currentPay, 0);
    const finalPayout = totalEarned; // adjustments can be added later

    const payout = await prisma.payoutRecord.create({
      data: {
        cleanerId,
        weekStart,
        weekEnd,
        jobsCompleted: data.completed.length,
        jobsFlagged: data.flagged.length,
        totalEarned,
        adjustments: 0,
        finalPayout,
        status: 'PENDING',
      },
      include: { cleaner: true },
    });

    payouts.push(payout);

    await auditService.log({
      action: 'PAYOUT_GENERATED',
      actorId: 'SYSTEM',
      targetId: String(cleanerId),
      details: {
        weekStart: weekStart.toISOString(),
        weekEnd: weekEnd.toISOString(),
        jobsCompleted: data.completed.length,
        totalEarned,
        finalPayout,
      },
    });
  }

  // Post summary to dispatch payouts channel
  if (client) {
    const guild = client.guilds.cache.first();
    if (guild) {
      const { getChannelByName } = require('../utils/permissions');
      const payoutChannel = getChannelByName(guild, 'dispatch-payouts');
      if (payoutChannel) {
        if (payouts.length === 0) {
          await payoutChannel.send('📊 **Weekly Payout Report** — No payable jobs this week.');
        } else {
          await payoutChannel.send(
            `📊 **Weekly Payout Report** — ${weekStart.toLocaleDateString()} to ${weekEnd.toLocaleDateString()}\n` +
            `**${payouts.length}** cleaner(s) | **${completedJobs.length}** jobs completed`
          );

          for (const payout of payouts) {
            const embed = payoutEmbed(payout);
            await payoutChannel.send({ embeds: [embed] });
          }
        }
      }
    }
  }

  console.log(`💰 Generated ${payouts.length} payout record(s) for week of ${weekStart.toLocaleDateString()}`);
  return payouts;
}

module.exports = { generateWeeklyPayouts };
