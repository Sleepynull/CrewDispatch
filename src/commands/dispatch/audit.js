const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { requireDispatch } = require('../../utils/permissions');
const auditService = require('../../services/auditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('audit-log')
    .setDescription('Query the audit trail (Dispatch Manager)')
    .addStringOption((opt) =>
      opt.setName('action').setDescription('Filter by action type (e.g. JOB_CREATED)').setRequired(false)
    )
    .addStringOption((opt) =>
      opt.setName('target').setDescription('Filter by target ID (job or cleaner ID)').setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt.setName('limit').setDescription('Number of entries (default: 15)').setRequired(false)
    ),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    await interaction.deferReply({ ephemeral: true });

    const action = interaction.options.getString('action') || undefined;
    const targetId = interaction.options.getString('target') || undefined;
    const limit = interaction.options.getInteger('limit') || 15;

    const logs = await auditService.query({ action, targetId, limit });

    if (logs.length === 0) {
      return interaction.editReply('📋 No audit logs found matching your filters.');
    }

    const embed = new EmbedBuilder()
      .setTitle('📋 Audit Log')
      .setColor(0x95a5a6)
      .setTimestamp();

    const lines = logs.map((log) => {
      const ts = `<t:${Math.floor(new Date(log.createdAt).getTime() / 1000)}:R>`;
      const detail = log.details ? ` — ${JSON.stringify(log.details).substring(0, 80)}` : '';
      return `${ts} **${log.action}** by \`${log.actorId}\` → \`${log.targetId || '-'}\`${detail}`;
    });

    // Discord embed description has a 4096 char limit
    const description = lines.join('\n').substring(0, 4000);
    embed.setDescription(description);
    embed.setFooter({ text: `Showing ${logs.length} entries` });

    await interaction.editReply({ embeds: [embed] });
  },
};
