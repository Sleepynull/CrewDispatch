const { SlashCommandBuilder } = require('discord.js');
const prisma = require('../../db');
const jobService = require('../../services/jobService');
const auditService = require('../../services/auditService');
const { requireDispatch } = require('../../utils/permissions');
const distribution = require('../../engines/distribution');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('create-job')
    .setDescription('Create a new cleaning job (Dispatch Manager)')
    .addStringOption((opt) => opt.setName('city').setDescription('City name').setRequired(true))
    .addStringOption((opt) => opt.setName('zip').setDescription('Zip code').setRequired(true))
    .addStringOption((opt) =>
      opt.setName('type').setDescription('Property type').setRequired(true)
        .addChoices(
          { name: 'Apartment', value: 'apartment' },
          { name: 'House', value: 'house' },
          { name: 'Condo', value: 'condo' },
          { name: 'Airbnb', value: 'airbnb' },
          { name: 'Office', value: 'office' },
          { name: 'Other', value: 'other' },
        )
    )
    .addNumberOption((opt) => opt.setName('pay').setDescription('Base pay ($)').setRequired(true))
    .addStringOption((opt) => opt.setName('date').setDescription('Scheduled date (YYYY-MM-DD)').setRequired(true))
    .addStringOption((opt) => opt.setName('start-time').setDescription('Window start (HH:MM, 24hr)').setRequired(true))
    .addStringOption((opt) => opt.setName('end-time').setDescription('Window end (HH:MM, 24hr)').setRequired(true))
    .addIntegerOption((opt) => opt.setName('bedrooms').setDescription('Number of bedrooms').setRequired(false))
    .addIntegerOption((opt) => opt.setName('bathrooms').setDescription('Number of bathrooms').setRequired(false))
    .addIntegerOption((opt) => opt.setName('sqft').setDescription('Square footage').setRequired(false))
    .addNumberOption((opt) => opt.setName('min-rating').setDescription('Minimum cleaner rating (default: 3.0)').setRequired(false))
    .addStringOption((opt) =>
      opt.setName('urgency').setDescription('Urgency level').setRequired(false)
        .addChoices(
          { name: 'Normal', value: 'NORMAL' },
          { name: 'Rush', value: 'RUSH' },
          { name: 'Emergency', value: 'EMERGENCY' },
        )
    )
    .addStringOption((opt) => opt.setName('notes').setDescription('Additional notes').setRequired(false)),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    await interaction.deferReply();

    const cityName = interaction.options.getString('city');
    const dateStr = interaction.options.getString('date');
    const startTime = interaction.options.getString('start-time');
    const endTime = interaction.options.getString('end-time');

    // Parse dates
    const scheduledDate = new Date(`${dateStr}T00:00:00`);
    const timeWindowStart = new Date(`${dateStr}T${startTime}:00`);
    const timeWindowEnd = new Date(`${dateStr}T${endTime}:00`);

    if (isNaN(scheduledDate.getTime()) || isNaN(timeWindowStart.getTime()) || isNaN(timeWindowEnd.getTime())) {
      return interaction.editReply('❌ Invalid date/time format. Use YYYY-MM-DD for date and HH:MM for times.');
    }

    // Find or create city
    let city = await prisma.city.findUnique({ where: { name: cityName } });
    if (!city) {
      city = await prisma.city.create({ data: { name: cityName } });
    }

    const basePay = interaction.options.getNumber('pay');

    try {
      const job = await jobService.createJob({
        cityId: city.id,
        zipCode: interaction.options.getString('zip'),
        propertyType: interaction.options.getString('type'),
        squareFootage: interaction.options.getInteger('sqft') || null,
        bedrooms: interaction.options.getInteger('bedrooms') || 1,
        bathrooms: interaction.options.getInteger('bathrooms') || 1,
        scheduledDate,
        timeWindowStart,
        timeWindowEnd,
        basePay,
        ratingRequired: interaction.options.getNumber('min-rating') || 3.0,
        urgency: interaction.options.getString('urgency') || 'NORMAL',
        notes: interaction.options.getString('notes') || null,
      });

      await auditService.log({
        action: 'JOB_CREATED',
        actorId: interaction.user.id,
        targetId: String(job.id),
        details: { city: cityName, pay: basePay, urgency: job.urgency },
      });

      await interaction.editReply(
        `✅ **Job #${job.id}** created!\n` +
        `📍 ${cityName} (${job.zipCode}) | ${job.propertyType}\n` +
        `💰 $${basePay.toFixed(2)} | ${job.urgency}\n` +
        `🔄 Starting distribution...`
      );

      // Kick off distribution
      await distribution.distribute(interaction.client, job);
    } catch (error) {
      console.error('Job creation error:', error);
      await interaction.editReply('❌ Failed to create job. Check your inputs.');
    }
  },
};
