const { Events, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config');
const prisma = require('../db');
const { REQUIRED_PHOTOS, CUSTOM_IDS } = require('../utils/constants');
const { jobReviewEmbed } = require('../utils/embeds');
const { getChannelByName } = require('../utils/permissions');
const auditService = require('../services/auditService');

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    // Ignore bots
    if (message.author.bot) return;

    // Only process in #job-photo-submissions
    if (message.channel.name !== config.CHANNELS.PHOTO_SUBMISSIONS) return;

    // Must have attachments (photos)
    const images = message.attachments.filter((a) =>
      a.contentType && a.contentType.startsWith('image/')
    );

    if (images.size === 0) {
      await message.reply('⚠️ Please attach photos to your submission.');
      return;
    }

    // Try to extract job ID from message content (e.g. "Job #123" or just "123")
    const match = message.content.match(/\b(\d+)\b/);
    if (!match) {
      await message.reply('⚠️ Please include the **Job ID** in your message (e.g. `Job #123`).');
      return;
    }

    const jobId = parseInt(match[1]);

    // Find the job
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { assignedCleaner: true, city: true },
    });

    if (!job) {
      await message.reply(`❌ Job #${jobId} not found.`);
      return;
    }

    // Verify the submitter is the assigned cleaner
    if (!job.assignedCleaner || job.assignedCleaner.discordId !== message.author.id) {
      await message.reply('❌ You are not assigned to this job.');
      return;
    }

    // Check job status
    if (!['CLAIMED', 'IN_PROGRESS'].includes(job.status)) {
      await message.reply(`❌ Job #${jobId} is not in a claimable/active state (status: ${job.status}).`);
      return;
    }

    // Count photos
    const photoCount = images.size;
    const requiredCount = REQUIRED_PHOTOS[job.propertyType] || REQUIRED_PHOTOS.default;

    // Update job with photo info
    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        photoCount: { increment: photoCount },
        photoSubmittedAt: new Date(),
        status: 'PENDING_REVIEW',
      },
      include: { assignedCleaner: true, city: true },
    });

    // Audit log
    await auditService.log({
      action: 'PHOTO_SUBMITTED',
      actorId: message.author.id,
      targetId: String(jobId),
      details: { photoCount, totalPhotos: updatedJob.photoCount },
    });

    // Check if enough photos
    if (updatedJob.photoCount < requiredCount) {
      await message.reply(
        `📸 Received ${photoCount} photo(s) for Job #${jobId}. ` +
        `Total: **${updatedJob.photoCount}/${requiredCount}** required. Please submit more.`
      );
      // Keep status as IN_PROGRESS if not enough photos
      await prisma.job.update({
        where: { id: jobId },
        data: { status: 'IN_PROGRESS' },
      });
      return;
    }

    // Photos sufficient — send checklist confirmation button
    const checklistRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${CUSTOM_IDS.CHECKLIST_DONE}_${jobId}`)
        .setLabel('✅ Confirm Checklist Complete')
        .setStyle(ButtonStyle.Primary),
    );

    await message.reply({
      content: `📸 **${updatedJob.photoCount}/${requiredCount}** photos received for Job #${jobId}.\nPlease confirm that the cleaning checklist is complete:`,
      components: [checklistRow],
    });

    // Notify dispatch channel for review
    const dispatchChannel = getChannelByName(message.guild, config.CHANNELS.DISPATCH_ALERTS);
    if (dispatchChannel) {
      const { embed, row } = jobReviewEmbed(updatedJob);
      await dispatchChannel.send({ embeds: [embed], components: [row] });
    }
  },
};
