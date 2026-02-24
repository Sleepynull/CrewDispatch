const prisma = require('../db');
const config = require('../config');
const { SCORE_WEIGHTS } = require('../utils/constants');
const cleanerService = require('../services/cleanerService');

/**
 * Score a completed job and update the cleaner's rolling rating.
 * Called after dispatch approves a job.
 */
async function scoreJob(jobId) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignedCleaner: true },
  });

  if (!job || !job.assignedId) return null;

  // ── Calculate individual scores ──

  // On-Time (30 pts) — based on whether photos were submitted within the time window
  let onTimeScore = SCORE_WEIGHTS.ON_TIME;
  if (job.photoSubmittedAt) {
    const submittedAt = new Date(job.photoSubmittedAt);
    const windowEnd = new Date(job.timeWindowEnd);
    if (submittedAt > windowEnd) {
      // Late — deduct proportionally (up to 30 minutes late = 0 points)
      const minutesLate = (submittedAt - windowEnd) / (1000 * 60);
      onTimeScore = Math.max(0, SCORE_WEIGHTS.ON_TIME - Math.floor(minutesLate));
    }
  }

  // Checklist (30 pts)
  const checklistScore = job.checklistDone ? SCORE_WEIGHTS.CHECKLIST : 0;

  // Photo Quality (20 pts) — based on meeting required photo count
  const { REQUIRED_PHOTOS } = require('../utils/constants');
  const requiredCount = REQUIRED_PHOTOS[job.propertyType] || REQUIRED_PHOTOS.default;
  let photoScore = SCORE_WEIGHTS.PHOTO;
  if (job.photoCount < requiredCount) {
    photoScore = Math.floor((job.photoCount / requiredCount) * SCORE_WEIGHTS.PHOTO);
  }

  // Client Feedback (20 pts) — if provided, scale 1-5 to 0-20
  let clientScore = SCORE_WEIGHTS.CLIENT; // default full marks if no feedback
  if (job.clientFeedback !== null && job.clientFeedback !== undefined) {
    clientScore = Math.floor((job.clientFeedback / 5) * SCORE_WEIGHTS.CLIENT);
  }

  const totalScore = onTimeScore + checklistScore + photoScore + clientScore;
  const ratingValue = (totalScore / 100) * 5; // convert to 1-5 scale

  // Save job score
  const jobScore = await prisma.jobScore.create({
    data: {
      jobId,
      cleanerId: job.assignedId,
      onTimeScore,
      checklistScore,
      photoScore,
      clientScore,
      totalScore,
      ratingValue,
    },
  });

  // ── Update cleaner's rolling average ──
  await updateCleanerRating(job.assignedId);

  return jobScore;
}

/**
 * Recalculate cleaner rating as rolling average of last N jobs.
 */
async function updateCleanerRating(cleanerId) {
  const recentScores = await prisma.jobScore.findMany({
    where: { cleanerId },
    orderBy: { createdAt: 'desc' },
    take: config.ROLLING_WINDOW,
  });

  if (recentScores.length === 0) return;

  const avgRating =
    recentScores.reduce((sum, s) => sum + s.ratingValue, 0) / recentScores.length;

  const avgOnTimePercent =
    (recentScores.filter((s) => s.onTimeScore >= SCORE_WEIGHTS.ON_TIME * 0.8).length /
      recentScores.length) * 100;

  await prisma.cleaner.update({
    where: { id: cleanerId },
    data: {
      rating: Math.round(avgRating * 100) / 100,
      onTimePercent: Math.round(avgOnTimePercent * 10) / 10,
    },
  });

  // Recalculate tier
  await cleanerService.recalculateTier(cleanerId);
}

module.exports = { scoreJob, updateCleanerRating };
