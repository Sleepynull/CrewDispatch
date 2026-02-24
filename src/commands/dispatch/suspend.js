const { SlashCommandBuilder } = require('discord.js');
const prisma = require('../../db');
const { requireDispatch } = require('../../utils/permissions');
const auditService = require('../../services/auditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suspend-cleaner')
    .setDescription('Suspend or reactivate a cleaner (Dispatch Manager)')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('The cleaner to suspend/reactivate').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('action').setDescription('Action').setRequired(true)
        .addChoices(
          { name: 'Suspend (7 days)', value: 'suspend_7' },
          { name: 'Suspend (30 days)', value: 'suspend_30' },
          { name: 'Suspend (indefinite)', value: 'suspend_indef' },
          { name: 'Reactivate', value: 'reactivate' },
          { name: 'Remove', value: 'remove' },
        )
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('Reason').setRequired(false)
    ),

  async execute(interaction) {
    if (!(await requireDispatch(interaction))) return;

    const targetUser = interaction.options.getUser('user');
    const action = interaction.options.getString('action');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    const cleaner = await prisma.cleaner.findUnique({
      where: { discordId: targetUser.id },
    });

    if (!cleaner) {
      return interaction.reply({ content: '❌ That user is not registered as a cleaner.', ephemeral: true });
    }

    let updateData = {};
    let auditAction;
    let message;

    switch (action) {
      case 'suspend_7':
        updateData = { suspendedUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) };
        auditAction = 'CLEANER_SUSPENDED';
        message = `⏸️ ${cleaner.name} suspended for 7 days.`;
        break;
      case 'suspend_30':
        updateData = { suspendedUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) };
        auditAction = 'CLEANER_SUSPENDED';
        message = `⏸️ ${cleaner.name} suspended for 30 days.`;
        break;
      case 'suspend_indef':
        updateData = { status: 'SUSPENDED', suspendedUntil: null };
        auditAction = 'CLEANER_SUSPENDED';
        message = `⛔ ${cleaner.name} suspended indefinitely.`;
        break;
      case 'reactivate':
        updateData = { status: 'ACTIVE', suspendedUntil: null };
        auditAction = 'CLEANER_REACTIVATED';
        message = `🟢 ${cleaner.name} reactivated.`;
        break;
      case 'remove':
        updateData = { status: 'REMOVED' };
        auditAction = 'CLEANER_REMOVED';
        message = `⚫ ${cleaner.name} removed from the system.`;
        break;
    }

    await prisma.cleaner.update({ where: { id: cleaner.id }, data: updateData });

    await auditService.log({
      action: auditAction,
      actorId: interaction.user.id,
      targetId: String(cleaner.id),
      details: { reason, actionType: action },
    });

    await interaction.reply(message);
  },
};
