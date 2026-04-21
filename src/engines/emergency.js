const config = require('../config');
const prisma = require('../db');
const workerService = require('../services/workerService');
const auditService = require('../services/auditService');
const { jobEmbed } = require('../utils/embeds');
const { getJobChannel, getChannelByName } = require('../utils/permissions');

/**
 * Emergency dispatch — skip waves, send to Elite Workers first.
 */
async function dispatch(client, job) {
  const guild = client.guilds.cache.first();
  if (!guild) return;

  await auditService.log({
    action: 'EMERGENCY_DISPATCHED',
    actorId: 'SYSTEM',
    targetId: String(job.id),
    details: { urgency: job.urgency },
  });

  // Get all eligible Workers
  const eligible = await workerService.getEligibleForJob(job);
  if (eligible.length === 0) {
    const alertChannel = getChannelByName(guild, config.CHANNELS.DISPATCH_ALERTS);
    if (alertChannel) {
      await alertChannel.send(`🚨 **EMERGENCY** Job #${job.id} — No eligible Workers found!`);
    }
    return;
  }

  // Phase 1: Elite Workers only
  const eliteWorkers = eligible.filter((c) => c.tier === 'ELITE');
  const { embed, row } = jobEmbed(job, 'EMERGENCY');

  if (eliteWorkers.length > 0) {
    for (const Worker of eliteWorkers) {
      try {
        const user = await client.users.fetch(Worker.discordId);
        if (user) {
          await user.send({
            content: '🚨 **EMERGENCY JOB** — Immediate response needed!',
            embeds: [embed],
            components: [row],
          });
        }
      } catch (err) {
        console.error(`Failed to DM elite Worker ${Worker.discordId}:`, err.message);
      }
    }

    console.log(`🚨 Emergency Phase 1: Sent to ${eliteWorkers.length} Elite Worker(s) for Job #${job.id}`);
  }

  // Phase 2: After EMERGENCY_WINDOW, if still unclaimed, surge pay + full pool
  setTimeout(async () => {
    const currentJob = await prisma.job.findUnique({
      where: { id: job.id },
      include: { city: true },
    });

    if (!currentJob || currentJob.status !== 'OPEN') return;

    // Apply surge pricing
    const surgedPay = currentJob.basePay * config.SURGE_MULTIPLIER;
    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: { currentPay: surgedPay },
      include: { city: true },
    });

    const { embed: surgeEmbed, row: surgeRow } = jobEmbed(updatedJob, 'SURGE');

    // DM all eligible
    for (const Worker of eligible) {
      try {
        const user = await client.users.fetch(Worker.discordId);
        if (user) {
          await user.send({
            content: `🚨 **SURGE PAY** — Emergency job now paying **$${surgedPay.toFixed(2)}**!`,
            embeds: [surgeEmbed],
            components: [surgeRow],
          });
        }
      } catch (err) {
        console.error(`Failed to DM Worker ${Worker.discordId}:`, err.message);
      }
    }

    // Also post to city channel
    const jobChannel = getJobChannel(guild, updatedJob.city?.name || 'your city');
    if (jobChannel) {
      await jobChannel.send({
        content: '🚨 **EMERGENCY — SURGE PAY ACTIVE**',
        embeds: [surgeEmbed],
        components: [surgeRow],
      });
    }

    console.log(`🚨 Emergency Phase 2: Surge pay ($${surgedPay.toFixed(2)}) for Job #${job.id}, notified ${eligible.length} Workers`);
  }, config.EMERGENCY_WINDOW);
}

module.exports = { dispatch };
