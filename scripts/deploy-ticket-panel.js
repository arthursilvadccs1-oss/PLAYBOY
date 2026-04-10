require("dotenv").config();

const path = require("path");
const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("../src/config");
const { updateEnvFile } = require("../src/envFile");
const { upsertTicketPanelMessage } = require("../src/ticketSystem");

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");
  const panelChannelId = getEnvValue("TICKET_PANEL_CHANNEL_ID");

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  if (!panelChannelId) {
    throw new Error(
      "Defina TICKET_PANEL_CHANNEL_ID no arquivo .env antes de publicar o painel."
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  await client.login(token);

  const panelChannel = await client.channels.fetch(panelChannelId);

  if (!panelChannel?.isTextBased()) {
    throw new Error("O canal do painel nao aceita mensagens de texto.");
  }

  const panelMessage = await upsertTicketPanelMessage(panelChannel);

  updateEnvFile(path.resolve(__dirname, "..", ".env"), {
    TICKET_PANEL_MESSAGE_ID: panelMessage.id,
  });

  console.log(
    `Painel de tickets publicado com sucesso em #${panelChannel.name}.`
  );
  console.log(`TICKET_PANEL_MESSAGE_ID=${panelMessage.id}`);

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao publicar o painel de tickets:", error);
  process.exit(1);
});
