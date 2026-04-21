const prisma = require('../db');
const { TIER_THRESHOLDS, ELITE_MIN_JOBS } = require('../utils/constants');

/**
 * Register a new Worker.
 */
async function register({ discordId, name, cityName, serviceRadius, preferredTypes }) {
  // Find or create city
  let city = await prisma.city.findUnique({ where: { name: cityName } });
  if (!city) {
    city = await prisma.city.create({ data: { name: cityName } });
  }

  return prisma.Worker.create({
    data: {
      discordId,
      name,
      cityId: city.id,
      serviceRadius: serviceRadius || 25,
      preferredTypes: preferredTypes || [],
    },
    include: { city: true },
  });
}

/**
 * Get a Worker by Discord ID.
 */
async function getByDiscordId(discordId) {
  return prisma.Worker.findUnique({
    where: { discordId },
    include: { city: true },
  });
}

/**
 * Get a Worker by internal ID.
 */
async function getById(id) {
  return prisma.Worker.findUnique({
    where: { id },
    include: { city: true },
  });
}

/**
 * Update Worker profile fields.
 */
async function update(id, data) {
  return prisma.Worker.update({
    where: { id },
    data,
    include: { city: true },
  });
}

/**
 * Recalculate a Worker's tier based on current rating and jobs.
 */
async function recalculateTier(WorkerId) {
  const Worker = await prisma.Worker.findUnique({ where: { id: WorkerId } });
  if (!Worker) return null;

  let tier = 'LIMITED';
  if (Worker.rating >= TIER_THRESHOLDS.ELITE && Worker.totalJobsCompleted >= ELITE_MIN_JOBS) {
    tier = 'ELITE';
  } else if (Worker.rating >= TIER_THRESHOLDS.STANDARD) {
    tier = 'STANDARD';
  }

  if (tier !== Worker.tier) {
    return prisma.Worker.update({
      where: { id: WorkerId },
      data: { tier },
    });
  }

  return Worker;
}

/**
 * Get eligible Workers for a job.
 */
async function getEligibleForJob(job) {
  const now = new Date();

  const Workers = await prisma.Worker.findMany({
    where: {
      cityId: job.cityId,
      status: 'ACTIVE',
      rating: { gte: job.ratingRequired },
      OR: [
        { suspendedUntil: null },
        { suspendedUntil: { lt: now } },
      ],
    },
    include: { city: true },
    orderBy: [
      { rating: 'desc' },
      { onTimePercent: 'desc' },
      { totalJobsCompleted: 'desc' },
      { lastAssignedAt: 'asc' },
    ],
  });

  // Filter out Workers at max concurrent jobs
  const eligible = [];
  for (const Worker of Workers) {
    const activeJobs = await prisma.job.count({
      where: {
        assignedId: Worker.id,
        status: { in: ['CLAIMED', 'IN_PROGRESS'] },
      },
    });

    if (activeJobs < Worker.maxConcurrentJobs) {
      // Check schedule conflict — same time window
      const conflict = await prisma.job.findFirst({
        where: {
          assignedId: Worker.id,
          status: { in: ['CLAIMED', 'IN_PROGRESS'] },
          timeWindowStart: { lt: job.timeWindowEnd },
          timeWindowEnd: { gt: job.timeWindowStart },
        },
      });

      if (!conflict) {
        eligible.push(Worker);
      }
    }
  }

  return eligible;
}

/**
 * Get a Worker's active (claimed/in-progress) jobs.
 */
async function getActiveJobs(WorkerId) {
  return prisma.job.findMany({
    where: {
      assignedId: WorkerId,
      status: { in: ['CLAIMED', 'IN_PROGRESS', 'PENDING_REVIEW'] },
    },
    include: { city: true },
    orderBy: { scheduledDate: 'asc' },
  });
}

/**
 * Get all Workers for a city.
 */
async function getByCityId(cityId) {
  return prisma.Worker.findMany({
    where: { cityId },
    include: { city: true },
    orderBy: { rating: 'desc' },
  });
}

module.exports = {
  register,
  getByDiscordId,
  getById,
  update,
  recalculateTier,
  getEligibleForJob,
  getActiveJobs,
  getByCityId,
};
