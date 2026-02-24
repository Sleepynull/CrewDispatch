const { REST, Routes } = require('discord.js');
const config = require('../config');
const fs = require('fs');
const path = require('path');

const commands = [];

// Load all command files from subdirectories
const commandFolders = ['cleaner', 'job', 'dispatch'];

for (const folder of commandFolders) {
  const folderPath = path.join(__dirname, folder);
  const commandFiles = fs.readdirSync(folderPath).filter((f) => f.endsWith('.js'));
  for (const file of commandFiles) {
    const command = require(path.join(folderPath, file));
    if (command.data) {
      commands.push(command.data.toJSON());
    }
  }
}

const rest = new REST().setToken(config.DISCORD_TOKEN);

(async () => {
  try {
    console.log(`🔄 Refreshing ${commands.length} application commands...`);

    if (config.GUILD_ID) {
      // Guild-specific (instant, good for dev)
      await rest.put(
        Routes.applicationGuildCommands(config.CLIENT_ID, config.GUILD_ID),
        { body: commands },
      );
      console.log(`✅ Registered ${commands.length} guild commands.`);
    } else {
      // Global (takes up to 1 hour to propagate)
      await rest.put(
        Routes.applicationCommands(config.CLIENT_ID),
        { body: commands },
      );
      console.log(`✅ Registered ${commands.length} global commands.`);
    }
  } catch (error) {
    console.error('Failed to register commands:', error);
  }
})();
