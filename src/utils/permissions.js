const config = require('../config');

/**
 * Check if a guild member has the Dispatch Manager role.
 */
function isDispatchManager(member) {
  if (!member || !member.roles) return false;
  return member.roles.cache.some(
    (role) => role.name === config.DISPATCH_ROLE
  );
}

/**
 * Middleware-style check for slash commands.
 * Returns true if allowed, false if not (and replies with error).
 */
async function requireDispatch(interaction) {
  if (!isDispatchManager(interaction.member)) {
    await interaction.reply({
      content: '❌ This command requires the **Dispatch Manager** role.',
      ephemeral: true,
    });
    return false;
  }
  return true;
}

/**
 * Get a channel by name from the guild.
 */
function getChannelByName(guild, name) {
  return guild.channels.cache.find(
    (ch) => ch.name === name && ch.isTextBased()
  );
}

/**
 * Get the city-specific available-jobs channel.
 */
function getJobChannel(guild, cityName) {
  const channelName = `available-jobs-${cityName.toLowerCase()}`;
  return getChannelByName(guild, channelName);
}

module.exports = {
  isDispatchManager,
  requireDispatch,
  getChannelByName,
  getJobChannel,
};
