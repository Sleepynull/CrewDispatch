const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const workerService = require('../../services/workerService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('my-jobs')
    .setDescription('View your active and upcoming jobs'),

  async execute(interaction) {
    const Worker = await workerService.getByDiscordId(interaction.user.id);
    if (!Worker) {
      return interaction.reply({ content: '❌ Not registered.', ephemeral: true });
    }

    const jobs = await workerService.getActiveJobs(Worker.id);

    if (jobs.length === 0) {
      return interaction.reply({ content: '📋 You have no active jobs.', ephemeral: true });
    }

    const embed = new EmbedBuilder()
      .setTitle(`📋 Your Active Jobs (${jobs.length})`)
      .setColor(0x3498db)
      .setTimestamp();

    for (const job of jobs.slice(0, 10)) {
      embed.addFields({
        name: `Job #${job.id} — ${job.propertyType}`,
        value:
          `**Status:** ${job.status}\n` +
          `**City:** ${job.city?.name || 'N/A'}\n` +
          `**Date:** <t:${Math.floor(new Date(job.scheduledDate).getTime() / 1000)}:F>\n` +
          `**Pay:** $${job.currentPay.toFixed(2)}`,
      });
    }

    if (jobs.length > 10) {
      embed.setFooter({ text: `Showing 10 of ${jobs.length} jobs` });
    }

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
