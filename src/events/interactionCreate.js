const { Events } = require('discord.js');
const { CUSTOM_IDS } = require('../utils/constants');
const claimEngine = require('../engines/claim');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // ── Slash commands ──
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) {
        console.error(`No command matching ${interaction.commandName} was found.`);
        return;
      }

      try {
        await command.execute(interaction);
      } catch (error) {
        console.error(`Error executing ${interaction.commandName}:`, error);
        const reply = {
          content: '❌ There was an error executing this command.',
          ephemeral: true,
        };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(reply);
        } else {
          await interaction.reply(reply);
        }
      }
      return;
    }

    // ── Button interactions ──
    if (interaction.isButton()) {
      const customId = interaction.customId;

      try {
        if (customId.startsWith(CUSTOM_IDS.CLAIM_JOB)) {
          const jobId = parseInt(customId.split('_').pop());
          await claimEngine.handleClaim(interaction, jobId);
        } else if (customId.startsWith(CUSTOM_IDS.CONFIRM_CLAIM)) {
          const jobId = parseInt(customId.split('_').pop());
          await claimEngine.handleConfirm(interaction, jobId);
        } else if (customId.startsWith(CUSTOM_IDS.DECLINE_CLAIM)) {
          const jobId = parseInt(customId.split('_').pop());
          await claimEngine.handleDecline(interaction, jobId);
        } else if (customId.startsWith(CUSTOM_IDS.APPROVE_JOB)) {
          const jobId = parseInt(customId.split('_').pop());
          const jobService = require('../services/jobService');
          await jobService.approveJob(interaction, jobId);
        } else if (customId.startsWith(CUSTOM_IDS.FLAG_JOB)) {
          const jobId = parseInt(customId.split('_').pop());
          const jobService = require('../services/jobService');
          await jobService.flagJobFromButton(interaction, jobId);
        } else if (customId.startsWith(CUSTOM_IDS.CHECKLIST_DONE)) {
          const jobId = parseInt(customId.split('_').pop());
          const jobService = require('../services/jobService');
          await jobService.markChecklistDone(interaction, jobId);
        }
      } catch (error) {
        console.error('Button interaction error:', error);
        const reply = {
          content: '❌ An error occurred processing this action.',
          ephemeral: true,
        };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(reply);
        } else {
          await interaction.reply(reply);
        }
      }
    }
  },
};
