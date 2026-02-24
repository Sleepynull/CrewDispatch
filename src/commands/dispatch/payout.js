const { SlashCommandBuilder } = require('discord.js');
const prisma = require('../../db');
const { requireDispatch } = require('../../utils/permissions');
const { payoutEmbed } = require('../../utils/embeds');
const auditService = require('../../services/auditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('payout-report')
    .setDescription('View or approve weekly payout reports (Dispatch Manager)')
    .addStringOption((opt) =>
      opt.setName('action').setDescription('Action to perform').setRequired(true)
        .addChoices(
          { name: 'View pending', value: 'view' },
          { name: 'Approve all pending', value: 'approve' },
        )
    ),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    await interaction.deferReply();

    const action = interaction.options.getString('action');

    if (action === 'view') {
      const pending = await prisma.payoutRecord.findMany({
        where: { status: 'PENDING' },
        include: { cleaner: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });

      if (pending.length === 0) {
        return interaction.editReply('📊 No pending payouts.');
      }

      await interaction.editReply(`📊 **${pending.length} pending payout(s):**`);

      for (const p of pending) {
        const embed = payoutEmbed(p);
        await interaction.followUp({ embeds: [embed] });
      }
    } else if (action === 'approve') {
      const result = await prisma.payoutRecord.updateMany({
        where: { status: 'PENDING' },
        data: { status: 'APPROVED' },
      });

      await auditService.log({
        action: 'PAYOUT_APPROVED',
        actorId: interaction.user.id,
        details: { count: result.count },
      });

      await interaction.editReply(`✅ **${result.count}** payout(s) approved. Process payment by Wednesday.`);
    }
  },
};
