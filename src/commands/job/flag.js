const { SlashCommandBuilder } = require('discord.js');
const prisma = require('../../db');
const auditService = require('../../services/auditService');
const { requireDispatch } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('flag-job')
    .setDescription('Flag a job for review (Dispatch Manager)')
    .addIntegerOption((opt) =>
      opt.setName('job-id').setDescription('The job ID to flag').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('Reason for flagging').setRequired(false)
    ),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    const jobId = interaction.options.getInteger('job-id');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      return interaction.reply({ content: `❌ Job #${jobId} not found.`, ephemeral: true });
    }

    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'FLAGGED' },
    });

    await auditService.log({
      action: 'JOB_FLAGGED',
      actorId: interaction.user.id,
      targetId: String(jobId),
      details: { reason },
    });

    await interaction.reply(`🚩 Job #${jobId} flagged. Reason: ${reason}\nPayment paused pending review.`);
  },
};
