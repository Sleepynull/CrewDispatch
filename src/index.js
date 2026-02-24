const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { startScheduler } = require('./scheduler/cron');

// ── Create client ──
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildMembers,
  ],
  partials: [Partials.Channel, Partials.Message],
});

// ── Load commands ──
client.commands = new Collection();

const commandFolders = ['cleaner', 'job', 'dispatch'];
for (const folder of commandFolders) {
  const folderPath = path.join(__dirname, 'commands', folder);
  if (!fs.existsSync(folderPath)) continue;

  const commandFiles = fs.readdirSync(folderPath).filter((f) => f.endsWith('.js'));
  for (const file of commandFiles) {
    const command = require(path.join(folderPath, file));
    if (command.data && command.execute) {
      client.commands.set(command.data.name, command);
      console.log(`  📌 Loaded command: /${command.data.name}`);
    }
  }
}

// ── Load events ──
const eventsPath = path.join(__dirname, 'events');
const eventFiles = fs.readdirSync(eventsPath).filter((f) => f.endsWith('.js'));

for (const file of eventFiles) {
  const event = require(path.join(eventsPath, file));
  if (event.once) {
    client.once(event.name, (...args) => event.execute(...args));
  } else {
    client.on(event.name, (...args) => event.execute(...args));
  }
  console.log(`  📡 Loaded event: ${event.name}`);
}

// ── Start scheduler after ready ──
client.once('ready', () => {
  startScheduler(client);
});

// ── Login ──
if (!config.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN is not set. Please configure your .env file.');
  process.exit(1);
}

client.login(config.DISCORD_TOKEN);
