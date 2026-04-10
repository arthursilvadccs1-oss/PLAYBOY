require("dotenv").config();

const path = require("path");
const { Client, GatewayIntentBits } = require("discord.js");
const { getEnvValue } = require("../src/config");
const { updateEnvFile } = require("../src/envFile");
const {
  getRulesChannelId,
  getRulesPingRoleId,
  upsertRulesMessage,
} = require("../src/rulesMessage");

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");
  const rulesChannelId = getRulesChannelId();

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  if (!rulesChannelId) {
    throw new Error(
      "Defina RULES_CHANNEL_ID no arquivo .env antes de publicar as regras."
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  await client.login(token);

  const rulesChannel = await client.channels.fetch(rulesChannelId);

  if (!rulesChannel?.isTextBased()) {
    throw new Error("O canal de regras nao aceita mensagens de texto.");
  }

  const rulesMessage = await upsertRulesMessage(rulesChannel);

  updateEnvFile(path.resolve(__dirname, "..", ".env"), {
    RULES_CHANNEL_ID: rulesChannel.id,
    RULES_PING_ROLE_ID: getRulesPingRoleId(),
    RULES_MESSAGE_ID: rulesMessage.id,
  });

  console.log(`Regras publicadas com sucesso em #${rulesChannel.name}.`);
  console.log(`RULES_MESSAGE_ID=${rulesMessage.id}`);

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao publicar as regras:", error);
  process.exit(1);
});
