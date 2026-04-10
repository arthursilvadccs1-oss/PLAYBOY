require("dotenv").config();

const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("../src/config");
const {
  closeTicketChannel,
  createTicketChannelForMember,
} = require("../src/ticketSystem");

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");
  const panelChannelId = getEnvValue("TICKET_PANEL_CHANNEL_ID");

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  if (!panelChannelId) {
    throw new Error(
      "Defina TICKET_PANEL_CHANNEL_ID no arquivo .env antes de continuar."
    );
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
    ],
  });

  await client.login(token);

  const panelChannel = await client.channels.fetch(panelChannelId);

  if (!panelChannel?.guild) {
    throw new Error("Nao foi possivel localizar o servidor do painel.");
  }

  const guild = panelChannel.guild;
  const botMember = guild.members.me || (await guild.members.fetchMe());

  const result = await createTicketChannelForMember({
    guild,
    member: botMember,
    typeKey: "duvidas",
    botUserId: client.user.id,
  });

  console.log(`Ticket de teste criado em #${result.ticketChannel.name}.`);

  await closeTicketChannel({
    guild,
    channel: result.ticketChannel,
    ticketData: {
      ownerId: botMember.id,
      typeKey: "duvidas",
    },
    closedByUser: client.user,
  });

  console.log("Fluxo de ticket testado: abertura, log, transcricao e fechamento.");

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao testar o fluxo de ticket:", error);
  process.exit(1);
});
