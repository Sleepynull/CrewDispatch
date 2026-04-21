const { SlashCommandBuilder } = require('discord.js');
const workerService = require('../../services/workerService');
const { workerProfileEmbed } = require('../../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('Worker-profile')
    .setDescription('View your Worker profile or another Worker\'s profile')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('View another Worker\'s profile (Dispatch only)').setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const Worker = await workerService.getByDiscordId(targetUser.id);

    if (!Worker) {
      return interaction.reply({
        content: targetUser.id === interaction.user.id
          ? '❌ You are not registered. Use `/register-Worker` to sign up.'
          : '❌ That user is not registered as a Worker.',
        ephemeral: true,
      });
    }

    const embed = workerProfileEmbed(Worker);
    await interaction.reply({ embeds: [embed], ephemeral: targetUser.id !== interaction.user.id });
  },
};
