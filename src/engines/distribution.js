const config = require('../config');
const prisma = require('../db');
const cleanerService = require('../services/cleanerService');
const auditService = require('../services/auditService');
const { jobEmbed } = require('../utils/embeds');
const { getJobChannel, getChannelByName } = require('../utils/permissions');
const { WAVE_POOLS } = require('../utils/constants');
const emergencyEngine = require('./emergency');

// Track active distribution timers so they can be cancelled
const activeDistributions = new Map();

/**
 * Start the distribution process for a job.
 * @param {Object} client - Discord client
 * @param {Object} job - Job record from DB (with city included)
 */
async function distribute(client, job) {
  // Emergency jobs skip the wave system
  if (job.urgency === 'EMERGENCY') {
    return emergencyEngine.dispatch(client, job);
  }

  const guild = client.guilds.cache.first();
  if (!guild) {
    console.error('No guild found for distribution');
    return;
  }

  // Get eligible cleaners (already sorted by priority)
  const eligible = await cleanerService.getEligibleForJob(job);

  if (eligible.length === 0) {
    // No eligible cleaners — alert dispatch
    const alertChannel = getChannelByName(guild, config.CHANNELS.DISPATCH_ALERTS);
    if (alertChannel) {
      await alertChannel.send(`⚠️ **No eligible cleaners** for Job #${job.id} (${job.city?.name}). Manual assignment required.`);
    }
    return;
  }

  // Start wave 1
  await runWave(client, guild, job, eligible, 1);
}

/**
 * Run a distribution wave.
 */
async function runWave(client, guild, job, allEligible, waveNumber) {
  // Re-check job status (may have been claimed between waves)
  const currentJob = await prisma.job.findUnique({ where: { id: job.id } });
  if (!currentJob || currentJob.status !== 'OPEN') {
    activeDistributions.delete(job.id);
    return;
  }

  // Update distribution wave
  await prisma.job.update({
    where: { id: job.id },
    data: { distributionWave: waveNumber },
  });

  await auditService.log({
    action: 'WAVE_STARTED',
    actorId: 'SYSTEM',
    targetId: String(job.id),
    details: { wave: waveNumber, eligibleCount: allEligible.length },
  });

  const total = allEligible.length;
  let waveCandidates;
  let duration;

  if (waveNumber === 1) {
    // Top 20%
    const count = Math.max(1, Math.ceil(total * WAVE_POOLS.WAVE_1));
    waveCandidates = allEligible.slice(0, count);
    duration = config.WAVE_1_DURATION;
  } else if (waveNumber === 2) {
    // Next 40% (top 60% total)
    const topCount = Math.ceil(total * (WAVE_POOLS.WAVE_1 + WAVE_POOLS.WAVE_2));
    waveCandidates = allEligible.slice(0, topCount);
    duration = config.WAVE_2_DURATION;
  } else {
    // All eligible
    waveCandidates = allEligible;
    duration = config.WAVE_3_DURATION;
  }

  // Build embed
  const { embed, row } = jobEmbed(job, waveNumber);

  // DM candidates
  for (const cleaner of waveCandidates) {
    try {
      const user = await client.users.fetch(cleaner.discordId);
      if (user) {
        await user.send({ embeds: [embed], components: [row] });
      }
    } catch (err) {
      console.error(`Failed to DM cleaner ${cleaner.discordId}:`, err.message);
    }
  }

  // Wave 2+ also post to city channel
  if (waveNumber >= 2) {
    const jobChannel = getJobChannel(guild, job.city?.name || 'austin');
    if (jobChannel) {
      const msg = await jobChannel.send({ embeds: [embed], components: [row] });
      await prisma.job.update({
        where: { id: job.id },
        data: { messageId: msg.id },
      });
    }
  }

  console.log(`📢 Wave ${waveNumber} sent for Job #${job.id} to ${waveCandidates.length} cleaner(s)`);

  // Set timer for next wave or escalation
  const timer = setTimeout(async () => {
    const updatedJob = await prisma.job.findUnique({
      where: { id: job.id },
      include: { city: true },
    });

    if (!updatedJob || updatedJob.status !== 'OPEN') {
      activeDistributions.delete(job.id);
      return;
    }

    if (waveNumber < 3) {
      await runWave(client, guild, updatedJob, allEligible, waveNumber + 1);
    } else {
      // All waves exhausted — alert dispatch
      activeDistributions.delete(job.id);
      const alertChannel = getChannelByName(guild, config.CHANNELS.DISPATCH_ALERTS);
      if (alertChannel) {
        await alertChannel.send(
          `🚨 **Job #${job.id} unclaimed after all 3 waves.** ` +
          `${allEligible.length} cleaners were notified. Manual assignment required.`
        );
      }
    }
  }, duration);

  activeDistributions.set(job.id, timer);
}

/**
 * Cancel an active distribution (e.g. when job is claimed).
 */
function cancelDistribution(jobId) {
  const timer = activeDistributions.get(jobId);
  if (timer) {
    clearTimeout(timer);
    activeDistributions.delete(jobId);
  }
}

module.exports = { distribute, cancelDistribution };
