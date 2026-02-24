const { SlashCommandBuilder } = require('discord.js');
const cleanerService = require('../../services/cleanerService');
const auditService = require('../../services/auditService');
const { cleanerProfileEmbed } = require('../../utils/embeds');
const { PROPERTY_TYPES } = require('../../utils/constants');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('register-cleaner')
    .setDescription('Register as a cleaner in the dispatch system')
    .addStringOption((opt) =>
      opt.setName('name').setDescription('Your full name').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('city').setDescription('Your city (e.g. Austin)').setRequired(true)
    )
    .addNumberOption((opt) =>
      opt.setName('radius').setDescription('Service radius in miles (default: 25)').setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('preferred-types')
        .setDescription('Comma-separated property types (apartment,house,condo,airbnb,office)')
        .setRequired(false)
    ),

  async execute(interaction) {
    // Check if already registered
    const existing = await cleanerService.getByDiscordId(interaction.user.id);
    if (existing) {
      return interaction.reply({
        content: '⚠️ You are already registered. Use `/cleaner-profile` to view your profile.',
        ephemeral: true,
      });
    }

    const name = interaction.options.getString('name');
    const city = interaction.options.getString('city');
    const radius = interaction.options.getNumber('radius') || 25;
    const typesRaw = interaction.options.getString('preferred-types');
    const preferredTypes = typesRaw
      ? typesRaw.split(',').map((t) => t.trim().toLowerCase()).filter((t) => PROPERTY_TYPES.includes(t))
      : [];

    try {
      const cleaner = await cleanerService.register({
        discordId: interaction.user.id,
        name,
        cityName: city,
        serviceRadius: radius,
        preferredTypes,
      });

      await auditService.log({
        action: 'CLEANER_REGISTERED',
        actorId: interaction.user.id,
        targetId: String(cleaner.id),
        details: { name, city, radius },
      });

      const embed = cleanerProfileEmbed(cleaner);
      await interaction.reply({ content: '✅ Registration complete!', embeds: [embed] });
    } catch (error) {
      console.error('Registration error:', error);
      await interaction.reply({ content: '❌ Registration failed. Please try again.', ephemeral: true });
    }
  },
};
