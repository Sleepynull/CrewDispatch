const { SlashCommandBuilder } = require('discord.js');
const cleanerService = require('../../services/cleanerService');
const { cleanerProfileEmbed } = require('../../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cleaner-profile')
    .setDescription('View your cleaner profile or another cleaner\'s profile')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('View another cleaner\'s profile (Dispatch only)').setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const cleaner = await cleanerService.getByDiscordId(targetUser.id);

    if (!cleaner) {
      return interaction.reply({
        content: targetUser.id === interaction.user.id
          ? '❌ You are not registered. Use `/register-cleaner` to sign up.'
          : '❌ That user is not registered as a cleaner.',
        ephemeral: true,
      });
    }

    const embed = cleanerProfileEmbed(cleaner);
    await interaction.reply({ embeds: [embed], ephemeral: targetUser.id !== interaction.user.id });
  },
};
