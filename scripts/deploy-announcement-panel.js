require("dotenv").config();

const path = require("path");
const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("../src/config");
const { updateEnvFile } = require("../src/envFile");
const {
  getAnnouncementPanelChannelId,
  getAnnouncementPublicChannelId,
  getAnnouncementRoleId,
  upsertAnnouncementPanelMessage,
} = require("../src/announcementSystem");

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");
  const panelChannelId = getAnnouncementPanelChannelId();

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  if (!panelChannelId) {
    throw new Error(
      "Defina ANNOUNCEMENT_PANEL_CHANNEL_ID no arquivo .env antes de publicar o painel."
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  await client.login(token);

  const panelChannel = await client.channels.fetch(panelChannelId);

  if (!panelChannel?.isTextBased()) {
    throw new Error("O canal do painel de avisos nao aceita mensagens de texto.");
  }

  const panelMessage = await upsertAnnouncementPanelMessage(panelChannel);

  updateEnvFile(path.resolve(__dirname, "..", ".env"), {
    ANNOUNCEMENT_PANEL_CHANNEL_ID: panelChannel.id,
    ANNOUNCEMENT_PUBLIC_CHANNEL_ID: getAnnouncementPublicChannelId(),
    ANNOUNCEMENT_ROLE_ID: getAnnouncementRoleId(),
    ANNOUNCEMENT_PANEL_MESSAGE_ID: panelMessage.id,
  });

  console.log(
    `Painel de avisos publicado com sucesso em #${panelChannel.name}.`
  );
  console.log(`ANNOUNCEMENT_PANEL_MESSAGE_ID=${panelMessage.id}`);

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao publicar o painel de avisos:", error);
  process.exit(1);
});
