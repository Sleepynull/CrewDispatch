// Tier thresholds (rating-based)
const TIER_THRESHOLDS = {
  ELITE: 4.5,     // rating >= 4.5 AND >= 30 jobs
  STANDARD: 3.0,  // rating >= 3.0
  LIMITED: 0,      // below 3.0
};

const ELITE_MIN_JOBS = 30;

// Wave distribution percentages
const WAVE_POOLS = {
  WAVE_1: 0.20,  // top 20%
  WAVE_2: 0.40,  // next 40%
  WAVE_3: 1.00,  // remaining (100%)
};

// Job score weights (out of 100)
const SCORE_WEIGHTS = {
  ON_TIME: 30,
  CHECKLIST: 30,
  PHOTO: 20,
  CLIENT: 20,
};

// Required photos per property type
const REQUIRED_PHOTOS = {
  apartment: 5,
  house: 8,
  condo: 5,
  airbnb: 10,
  office: 6,
  default: 5,
};

// Property types
const PROPERTY_TYPES = [
  'apartment',
  'house',
  'condo',
  'airbnb',
  'office',
  'other',
];

// Custom IDs for Discord buttons/interactions
const CUSTOM_IDS = {
  CLAIM_JOB: 'claim_job',
  CONFIRM_CLAIM: 'confirm_claim',
  DECLINE_CLAIM: 'decline_claim',
  APPROVE_JOB: 'approve_job',
  FLAG_JOB: 'flag_job',
  CHECKLIST_DONE: 'checklist_done',
};

module.exports = {
  TIER_THRESHOLDS,
  ELITE_MIN_JOBS,
  WAVE_POOLS,
  SCORE_WEIGHTS,
  REQUIRED_PHOTOS,
  PROPERTY_TYPES,
  CUSTOM_IDS,
};
