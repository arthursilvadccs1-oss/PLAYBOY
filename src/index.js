const dotenv = require("dotenv");
const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("./config");
const { registerMemberNotifications } = require("./memberNotifications");
const { registerTicketSystem } = require("./ticketSystem");
const { registerVoicePresence } = require("./voicePresence");
const { registerGiveawaySystem } = require("./giveawaySystem");
const { registerF4System } = require("./f4System");
const { registerAnnouncementSystem } = require("./announcementSystem");

dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

let hasStarted = false;

function startBot() {
  if (hasStarted) {
    return client;
  }

  hasStarted = true;

  client.once("clientReady", () => {
    console.log(`Bot online como ${client.user.tag}.`);
  });

  registerMemberNotifications(client);
  registerTicketSystem(client);
  registerVoicePresence(client);
  registerGiveawaySystem(client);
  registerF4System(client);
  registerAnnouncementSystem(client);

  const token = getEnvValue("DISCORD_TOKEN");

  if (!token) {
    console.error(
      "Defina DISCORD_TOKEN no arquivo .env antes de iniciar o bot."
    );
    process.exit(1);
  }

  client.login(token);

  return client;
}

if (require.main === module) {
  startBot();
}

module.exports = {
  client,
  startBot,
};
