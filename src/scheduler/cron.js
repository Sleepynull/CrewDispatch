const cron = require('node-cron');
const discipline = require('../engines/discipline');
const payout = require('../engines/payout');

/**
 * Start all cron jobs.
 * @param {Object} client - Discord client
 */
function startScheduler(client) {
  // ── Check for overdue jobs every 15 minutes ──
  cron.schedule('*/15 * * * *', async () => {
    try {
      const count = await discipline.checkOverdueJobs(client);
      if (count > 0) {
        console.log(`⏰ Overdue check: ${count} no-show(s) detected`);
      }
    } catch (error) {
      console.error('Overdue job check failed:', error);
    }
  });

  // ── Weekly payout generation: Sunday 23:59 CT ──
  // Cron runs in server timezone; we use 23:59 and handle TZ in the payout engine
  cron.schedule('59 23 * * 0', async () => {
    try {
      console.log('💰 Running weekly payout generation...');
      await payout.generateWeeklyPayouts(client);
    } catch (error) {
      console.error('Weekly payout generation failed:', error);
    }
  });

  // ── Auto-reactivate expired suspensions every hour ──
  cron.schedule('0 * * * *', async () => {
    try {
      const prisma = require('../db');
      const now = new Date();

      const reactivated = await prisma.cleaner.updateMany({
        where: {
          status: 'ACTIVE',
          suspendedUntil: { lt: now, not: null },
        },
        data: {
          suspendedUntil: null,
        },
      });

      if (reactivated.count > 0) {
        console.log(`✅ Auto-cleared ${reactivated.count} expired suspension(s)`);
      }
    } catch (error) {
      console.error('Suspension sweep failed:', error);
    }
  });

  console.log('⏰ Scheduler started (overdue checks, weekly payouts, suspension sweeps)');
}

module.exports = { startScheduler };
