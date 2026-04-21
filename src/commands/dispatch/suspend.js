const { SlashCommandBuilder } = require('discord.js');
const prisma = require('../../db');
const { requireDispatch } = require('../../utils/permissions');
const auditService = require('../../services/auditService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suspend-Worker')
    .setDescription('Suspend or reactivate a Worker (Dispatch Manager)')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('The Worker to suspend/reactivate').setRequired(true)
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

    const Worker = await prisma.Worker.findUnique({
      where: { discordId: targetUser.id },
    });

    if (!Worker) {
      return interaction.reply({ content: '❌ That user is not registered as a Worker.', ephemeral: true });
    }

    let updateData = {};
    let auditAction;
    let message;

    switch (action) {
      case 'suspend_7':
        updateData = { suspendedUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) };
        auditAction = 'Worker_SUSPENDED';
        message = `⏸️ ${Worker.name} suspended for 7 days.`;
        break;
      case 'suspend_30':
        updateData = { suspendedUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) };
        auditAction = 'Worker_SUSPENDED';
        message = `⏸️ ${Worker.name} suspended for 30 days.`;
        break;
      case 'suspend_indef':
        updateData = { status: 'SUSPENDED', suspendedUntil: null };
        auditAction = 'Worker_SUSPENDED';
        message = `⛔ ${Worker.name} suspended indefinitely.`;
        break;
      case 'reactivate':
        updateData = { status: 'ACTIVE', suspendedUntil: null };
        auditAction = 'Worker_REACTIVATED';
        message = `🟢 ${Worker.name} reactivated.`;
        break;
      case 'remove':
        updateData = { status: 'REMOVED' };
        auditAction = 'Worker_REMOVED';
        message = `⚫ ${Worker.name} removed from the system.`;
        break;
    }

    await prisma.Worker.update({ where: { id: Worker.id }, data: updateData });

    await auditService.log({
      action: auditAction,
      actorId: interaction.user.id,
      targetId: String(Worker.id),
      details: { reason, actionType: action },
    });

    await interaction.reply(message);
  },
};
