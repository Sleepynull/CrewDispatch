const prisma = require('../db');
const { TIER_THRESHOLDS, ELITE_MIN_JOBS } = require('../utils/constants');

/**
 * Register a new cleaner.
 */
async function register({ discordId, name, cityName, serviceRadius, preferredTypes }) {
  // Find or create city
  let city = await prisma.city.findUnique({ where: { name: cityName } });
  if (!city) {
    city = await prisma.city.create({ data: { name: cityName } });
  }

  return prisma.cleaner.create({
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
 * Get a cleaner by Discord ID.
 */
async function getByDiscordId(discordId) {
  return prisma.cleaner.findUnique({
    where: { discordId },
    include: { city: true },
  });
}

/**
 * Get a cleaner by internal ID.
 */
async function getById(id) {
  return prisma.cleaner.findUnique({
    where: { id },
    include: { city: true },
  });
}

/**
 * Update cleaner profile fields.
 */
async function update(id, data) {
  return prisma.cleaner.update({
    where: { id },
    data,
    include: { city: true },
  });
}

/**
 * Recalculate a cleaner's tier based on current rating and jobs.
 */
async function recalculateTier(cleanerId) {
  const cleaner = await prisma.cleaner.findUnique({ where: { id: cleanerId } });
  if (!cleaner) return null;

  let tier = 'LIMITED';
  if (cleaner.rating >= TIER_THRESHOLDS.ELITE && cleaner.totalJobsCompleted >= ELITE_MIN_JOBS) {
    tier = 'ELITE';
  } else if (cleaner.rating >= TIER_THRESHOLDS.STANDARD) {
    tier = 'STANDARD';
  }

  if (tier !== cleaner.tier) {
    return prisma.cleaner.update({
      where: { id: cleanerId },
      data: { tier },
    });
  }

  return cleaner;
}

/**
 * Get eligible cleaners for a job.
 */
async function getEligibleForJob(job) {
  const now = new Date();

  const cleaners = await prisma.cleaner.findMany({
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

  // Filter out cleaners at max concurrent jobs
  const eligible = [];
  for (const cleaner of cleaners) {
    const activeJobs = await prisma.job.count({
      where: {
        assignedId: cleaner.id,
        status: { in: ['CLAIMED', 'IN_PROGRESS'] },
      },
    });

    if (activeJobs < cleaner.maxConcurrentJobs) {
      // Check schedule conflict — same time window
      const conflict = await prisma.job.findFirst({
        where: {
          assignedId: cleaner.id,
          status: { in: ['CLAIMED', 'IN_PROGRESS'] },
          timeWindowStart: { lt: job.timeWindowEnd },
          timeWindowEnd: { gt: job.timeWindowStart },
        },
      });

      if (!conflict) {
        eligible.push(cleaner);
      }
    }
  }

  return eligible;
}

/**
 * Get a cleaner's active (claimed/in-progress) jobs.
 */
async function getActiveJobs(cleanerId) {
  return prisma.job.findMany({
    where: {
      assignedId: cleanerId,
      status: { in: ['CLAIMED', 'IN_PROGRESS', 'PENDING_REVIEW'] },
    },
    include: { city: true },
    orderBy: { scheduledDate: 'asc' },
  });
}

/**
 * Get all cleaners for a city.
 */
async function getByCityId(cityId) {
  return prisma.cleaner.findMany({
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
