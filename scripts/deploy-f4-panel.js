require("dotenv").config();

const path = require("path");
const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("../src/config");
const { updateEnvFile } = require("../src/envFile");
const {
  getF4PanelChannelId,
  getF4ResponsibleRoleId,
  upsertF4PanelMessage,
} = require("../src/f4System");

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");
  const panelChannelId = getF4PanelChannelId();

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  if (!panelChannelId) {
    throw new Error(
      "Defina F4_PANEL_CHANNEL_ID no arquivo .env antes de publicar o painel."
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  await client.login(token);

  const panelChannel = await client.channels.fetch(panelChannelId);

  if (!panelChannel?.isTextBased()) {
    throw new Error("O canal do painel F4 nao aceita mensagens de texto.");
  }

  const panelMessage = await upsertF4PanelMessage(panelChannel);

  updateEnvFile(path.resolve(__dirname, "..", ".env"), {
    F4_PANEL_CHANNEL_ID: panelChannel.id,
    F4_RESPONSIBLE_ROLE_ID: getF4ResponsibleRoleId(),
    F4_PANEL_MESSAGE_ID: panelMessage.id,
  });

  console.log(`Painel F4 publicado com sucesso em #${panelChannel.name}.`);
  console.log(`F4_PANEL_MESSAGE_ID=${panelMessage.id}`);

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao publicar o painel F4:", error);
  process.exit(1);
});
