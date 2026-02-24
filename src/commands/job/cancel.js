const { SlashCommandBuilder } = require('discord.js');
const jobService = require('../../services/jobService');
const { requireDispatch } = require('../../utils/permissions');
const { cancelDistribution } = require('../../engines/distribution');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cancel-job')
    .setDescription('Cancel an open or claimed job (Dispatch Manager)')
    .addIntegerOption((opt) =>
      opt.setName('job-id').setDescription('The job ID to cancel').setRequired(true)
    ),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    const jobId = interaction.options.getInteger('job-id');
    const job = await jobService.getById(jobId);

    if (!job) {
      return interaction.reply({ content: `❌ Job #${jobId} not found.`, ephemeral: true });
    }

    if (['COMPLETED', 'CANCELLED'].includes(job.status)) {
      return interaction.reply({ content: `❌ Job #${jobId} is already ${job.status}.`, ephemeral: true });
    }

    cancelDistribution(jobId);
    await jobService.cancelJob(jobId, interaction.user.id);

    await interaction.reply(`✅ Job #${jobId} has been cancelled.`);
  },
};
