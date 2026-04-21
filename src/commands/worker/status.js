const { SlashCommandBuilder } = require('discord.js');
const workerService = require('../../services/workerService');
const auditService = require('../../services/auditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('Worker-status')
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
    const Worker = await workerService.getByDiscordId(interaction.user.id);
    if (!Worker) {
      return interaction.reply({ content: '❌ Not registered. Use `/register-Worker`.', ephemeral: true });
    }

    // Can't self-reactivate from suspension
    if (Worker.status === 'SUSPENDED') {
      return interaction.reply({
        content: '❌ Your account is suspended. Contact a Dispatch Manager.',
        ephemeral: true,
      });
    }

    const newStatus = interaction.options.getString('status');
    await workerService.update(Worker.id, { status: newStatus });

    const action = newStatus === 'ACTIVE' ? 'Worker_REACTIVATED' : 'Worker_REMOVED';
    await auditService.log({
      action,
      actorId: interaction.user.id,
      targetId: String(Worker.id),
    });

    const emoji = newStatus === 'ACTIVE' ? '🟢' : '⚫';
    await interaction.reply({ content: `${emoji} Status updated to **${newStatus}**.`, ephemeral: true });
  },
};
