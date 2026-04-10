require("dotenv").config();

const path = require("path");
const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("../src/config");
const { updateEnvFile } = require("../src/envFile");
const {
  getGiveawayPanelChannelId,
  getGiveawayPublicChannelId,
  upsertGiveawayPanelMessage,
} = require("../src/giveawaySystem");

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");
  const panelChannelId = getGiveawayPanelChannelId();

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  if (!panelChannelId) {
    throw new Error(
      "Defina GIVEAWAY_PANEL_CHANNEL_ID no arquivo .env antes de publicar o painel."
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  await client.login(token);

  const panelChannel = await client.channels.fetch(panelChannelId);

  if (!panelChannel?.isTextBased()) {
    throw new Error("O canal do painel de sorteio nao aceita mensagens de texto.");
  }

  const panelMessage = await upsertGiveawayPanelMessage(panelChannel);

  updateEnvFile(path.resolve(__dirname, "..", ".env"), {
    GIVEAWAY_PANEL_CHANNEL_ID: panelChannel.id,
    GIVEAWAY_PUBLIC_CHANNEL_ID: getGiveawayPublicChannelId(),
    GIVEAWAY_PANEL_MESSAGE_ID: panelMessage.id,
  });

  console.log(
    `Painel de sorteios publicado com sucesso em #${panelChannel.name}.`
  );
  console.log(`GIVEAWAY_PANEL_MESSAGE_ID=${panelMessage.id}`);

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao publicar o painel de sorteios:", error);
  process.exit(1);
});
