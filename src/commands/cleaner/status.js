const { SlashCommandBuilder } = require('discord.js');
const cleanerService = require('../../services/cleanerService');
const auditService = require('../../services/auditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cleaner-status')
    .setDescription('Set your availability status')
    .addStringOption((opt) =>
      opt
        .setName('status')
        .setDescription('Your availability')
        .setRequired(true)
        .addChoices(
          { name: 'Active', value: 'ACTIVE' },
          { name: 'Inactive (temporarily unavailable)', value: 'REMOVED' },
        )
    ),

  async execute(interaction) {
    const cleaner = await cleanerService.getByDiscordId(interaction.user.id);
    if (!cleaner) {
      return interaction.reply({ content: '❌ Not registered. Use `/register-cleaner`.', ephemeral: true });
    }

    // Can't self-reactivate from suspension
    if (cleaner.status === 'SUSPENDED') {
      return interaction.reply({
        content: '❌ Your account is suspended. Contact a Dispatch Manager.',
        ephemeral: true,
      });
    }

    const newStatus = interaction.options.getString('status');
    await cleanerService.update(cleaner.id, { status: newStatus });

    const action = newStatus === 'ACTIVE' ? 'CLEANER_REACTIVATED' : 'CLEANER_REMOVED';
    await auditService.log({
      action,
      actorId: interaction.user.id,
      targetId: String(cleaner.id),
    });

    const emoji = newStatus === 'ACTIVE' ? '🟢' : '⚫';
    await interaction.reply({ content: `${emoji} Status updated to **${newStatus}**.`, ephemeral: true });
  },
};
