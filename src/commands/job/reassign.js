const { SlashCommandBuilder } = require('discord.js');
const jobService = require('../../services/jobService');
const { requireDispatch } = require('../../utils/permissions');
const distribution = require('../../engines/distribution');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reassign-job')
    .setDescription('Unassign a job and re-distribute it (Dispatch Manager)')
    .addIntegerOption((opt) =>
      opt.setName('job-id').setDescription('The job ID to reassign').setRequired(true)
    ),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    await interaction.deferReply();

    const jobId = interaction.options.getInteger('job-id');
    const job = await jobService.getById(jobId);

    if (!job) {
      return interaction.editReply(`❌ Job #${jobId} not found.`);
    }

    if (['COMPLETED', 'CANCELLED'].includes(job.status)) {
      return interaction.editReply(`❌ Job #${jobId} is ${job.status} and cannot be reassigned.`);
    }

    const updatedJob = await jobService.reassignJob(jobId, interaction.user.id);

    await interaction.editReply(`🔄 Job #${jobId} unassigned and re-entering distribution...`);

    // Re-distribute
    await distribution.distribute(interaction.client, updatedJob);
  },
};
