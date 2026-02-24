require('dotenv').config();

module.exports = {
  // Discord
  DISCORD_TOKEN: process.env.DISCORD_TOKEN,
  CLIENT_ID: process.env.CLIENT_ID,
  GUILD_ID: process.env.GUILD_ID,

  // Roles
  DISPATCH_ROLE: process.env.DISPATCH_ROLE || 'Dispatch Manager',

  // Channels (names — bot will resolve IDs at runtime)
  CHANNELS: {
    PHOTO_SUBMISSIONS: 'job-photo-submissions',
    DISPATCH_ALERTS: 'dispatch-alerts',
    DISPATCH_PAYOUTS: 'dispatch-payouts',
    AUDIT_LOG: 'audit-log',
  },

  // Wave timing (ms)
  WAVE_1_DURATION: 4 * 60 * 1000,   // 4 minutes
  WAVE_2_DURATION: 5 * 60 * 1000,   // 5 minutes
  WAVE_3_DURATION: 10 * 60 * 1000,  // 10 minutes

  // Claim
  CONFIRMATION_TIMEOUT: 15 * 60 * 1000, // 15 minutes

  // Emergency
  EMERGENCY_WINDOW: 10 * 60 * 1000, // 10 minutes
  SURGE_MULTIPLIER: 1.15,           // 15% pay increase

  // Rating
  ROLLING_WINDOW: 20,  // last 20 jobs

  // Discipline
  SUSPENSION_TIERS: [
    { noShows: 1, days: 7 },
    { noShows: 2, days: 30 },   // within 30-day window
    { noShows: 3, days: null },  // permanent until manual review
  ],
  NO_SHOW_WINDOW_DAYS: 30,

  // Anti-gaming
  RANDOM_AUDIT_PERCENT: 10,
  MAX_EASY_JOBS_PER_WEEK: 5,  // ≤2 bed jobs

  // Payout
  PAYOUT_TIMEZONE: 'America/Chicago',
};
