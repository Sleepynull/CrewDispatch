const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { CUSTOM_IDS } = require('./constants');

/**
 * Build a job posting embed with a Claim button.
 */
function jobEmbed(job, wave = 1) {
  const urgencyColor = {
    NORMAL: 0x2ecc71,
    RUSH: 0xf39c12,
    EMERGENCY: 0xe74c3c,
  };

  const embed = new EmbedBuilder()
    .setTitle(`🧹 Job #${job.id} — ${job.propertyType}`)
    .setColor(urgencyColor[job.urgency] || 0x3498db)
    .addFields(
      { name: 'City', value: job.city?.name || 'N/A', inline: true },
      { name: 'Zip', value: job.zipCode, inline: true },
      { name: 'Urgency', value: job.urgency, inline: true },
      { name: 'Property', value: `${job.bedrooms}BR / ${job.bathrooms}BA — ${job.squareFootage || '?'} sqft`, inline: false },
      { name: 'Date', value: `<t:${Math.floor(new Date(job.scheduledDate).getTime() / 1000)}:F>`, inline: true },
      { name: 'Time Window', value: `<t:${Math.floor(new Date(job.timeWindowStart).getTime() / 1000)}:t> – <t:${Math.floor(new Date(job.timeWindowEnd).getTime() / 1000)}:t>`, inline: true },
      { name: 'Pay', value: `$${job.currentPay.toFixed(2)}`, inline: true },
      { name: 'Min Rating', value: `${job.ratingRequired}⭐`, inline: true },
    )
    .setFooter({ text: `Wave ${wave} • Job ID: ${job.id}` })
    .setTimestamp();

  if (job.notes) {
    embed.addFields({ name: 'Notes', value: job.notes });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${CUSTOM_IDS.CLAIM_JOB}_${job.id}`)
      .setLabel('✅ Claim This Job')
      .setStyle(ButtonStyle.Success),
  );

  return { embed, row };
}

/**
 * Build a claim confirmation DM embed.
 */
function claimConfirmEmbed(job) {
  const embed = new EmbedBuilder()
    .setTitle(`📋 Confirm Claim — Job #${job.id}`)
    .setColor(0xf39c12)
    .setDescription(
      `You have reserved **Job #${job.id}** (${job.propertyType} in ${job.city?.name || 'N/A'}).\n\n` +
      `**Pay:** $${job.currentPay.toFixed(2)}\n` +
      `**Date:** <t:${Math.floor(new Date(job.scheduledDate).getTime() / 1000)}:F>\n\n` +
      `Please confirm within **15 minutes** or the reservation will expire.`
    )
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${CUSTOM_IDS.CONFIRM_CLAIM}_${job.id}`)
      .setLabel('✅ Confirm')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`${CUSTOM_IDS.DECLINE_CLAIM}_${job.id}`)
      .setLabel('❌ Decline')
      .setStyle(ButtonStyle.Danger),
  );

  return { embed, row };
}

/**
 * Worker profile embed.
 */
function workerProfileEmbed(Worker) {
  const statusEmoji = {
    ACTIVE: '🟢',
    SUSPENDED: '🔴',
    REMOVED: '⚫',
  };

  return new EmbedBuilder()
    .setTitle(`${statusEmoji[Worker.status]} ${Worker.name}`)
    .setColor(Worker.status === 'ACTIVE' ? 0x2ecc71 : 0xe74c3c)
    .addFields(
      { name: 'Tier', value: Worker.tier, inline: true },
      { name: 'Rating', value: `${Worker.rating.toFixed(2)}⭐`, inline: true },
      { name: 'Status', value: Worker.status, inline: true },
      { name: 'Jobs Completed', value: `${Worker.totalJobsCompleted}`, inline: true },
      { name: 'On-Time %', value: `${Worker.onTimePercent.toFixed(1)}%`, inline: true },
      { name: 'No-Shows', value: `${Worker.noShowCount}`, inline: true },
      { name: 'City', value: Worker.city?.name || 'N/A', inline: true },
      { name: 'Radius', value: `${Worker.serviceRadius} mi`, inline: true },
      { name: 'Max Concurrent', value: `${Worker.maxConcurrentJobs}`, inline: true },
    )
    .setFooter({ text: `Worker ID: ${Worker.id}` })
    .setTimestamp();
}

/**
 * Dashboard summary embed.
 */
function dashboardEmbed(stats) {
  return new EmbedBuilder()
    .setTitle('📊 Dispatch Dashboard')
    .setColor(0x3498db)
    .addFields(
      { name: 'Open Jobs', value: `${stats.openJobs}`, inline: true },
      { name: 'Claimed Jobs', value: `${stats.claimedJobs}`, inline: true },
      { name: 'In Progress', value: `${stats.inProgressJobs}`, inline: true },
      { name: 'Pending Review', value: `${stats.pendingReview}`, inline: true },
      { name: 'Completed (Week)', value: `${stats.completedThisWeek}`, inline: true },
      { name: 'Flagged', value: `${stats.flaggedJobs}`, inline: true },
      { name: 'Late Jobs', value: `${stats.lateJobs}`, inline: true },
      { name: 'No-Show Alerts', value: `${stats.noShowAlerts}`, inline: true },
      { name: 'Active Workers', value: `${stats.activeWorkers}`, inline: true },
      { name: 'Weekly Revenue', value: `$${stats.weeklyRevenue.toFixed(2)}`, inline: true },
    )
    .setTimestamp();
}

/**
 * Payout report embed for a single Worker.
 */
function payoutEmbed(payout) {
  return new EmbedBuilder()
    .setTitle(`💰 Payout — ${payout.Worker?.name || 'Worker'}`)
    .setColor(0x2ecc71)
    .addFields(
      { name: 'Week', value: `${payout.weekStart.toLocaleDateString()} – ${payout.weekEnd.toLocaleDateString()}`, inline: false },
      { name: 'Jobs Completed', value: `${payout.jobsCompleted}`, inline: true },
      { name: 'Jobs Flagged', value: `${payout.jobsFlagged}`, inline: true },
      { name: 'Total Earned', value: `$${payout.totalEarned.toFixed(2)}`, inline: true },
      { name: 'Adjustments', value: `$${payout.adjustments.toFixed(2)}`, inline: true },
      { name: 'Final Payout', value: `**$${payout.finalPayout.toFixed(2)}**`, inline: true },
      { name: 'Status', value: payout.status, inline: true },
    )
    .setTimestamp();
}

/**
 * Job review embed for dispatch (approve/flag).
 */
function jobReviewEmbed(job) {
  const embed = new EmbedBuilder()
    .setTitle(`🔍 Review Job #${job.id}`)
    .setColor(0xf39c12)
    .addFields(
      { name: 'Worker', value: job.assignedWorker?.name || 'N/A', inline: true },
      { name: 'Property', value: `${job.propertyType} — ${job.bedrooms}BR/${job.bathrooms}BA`, inline: true },
      { name: 'Photos', value: `${job.photoCount} submitted`, inline: true },
      { name: 'Checklist', value: job.checklistDone ? '✅ Done' : '❌ Not done', inline: true },
    )
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${CUSTOM_IDS.APPROVE_JOB}_${job.id}`)
      .setLabel('✅ Approve')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`${CUSTOM_IDS.FLAG_JOB}_${job.id}`)
      .setLabel('🚩 Flag')
      .setStyle(ButtonStyle.Danger),
  );

  return { embed, row };
}

module.exports = {
  jobEmbed,
  claimConfirmEmbed,
  workerProfileEmbed,
  dashboardEmbed,
  payoutEmbed,
  jobReviewEmbed,
};
