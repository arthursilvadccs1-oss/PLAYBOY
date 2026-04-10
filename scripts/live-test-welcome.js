require("dotenv").config();

const { Client, GatewayIntentBits } = require("discord.js");
const { buildWelcomeEmbed } = require("../src/memberNotifications");

async function main() {
  const token = process.env.DISCORD_TOKEN?.trim();
  const welcomeChannelId = process.env.WELCOME_CHANNEL_ID?.trim();

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de testar.");
  }

  if (!welcomeChannelId) {
    throw new Error(
      "Defina WELCOME_CHANNEL_ID no arquivo .env antes de testar."
    );
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  });

  await client.login(token);

  const channel = await client.channels.fetch(welcomeChannelId);

  if (!channel?.isTextBased()) {
    throw new Error("O canal configurado nao aceita mensagens de texto.");
  }

  const guild = channel.guild;

  await guild.members.fetch();

  const member =
    guild.members.cache.find((entry) => !entry.user.bot) || guild.members.me;

  if (!member) {
    throw new Error("Nao foi encontrado nenhum membro para montar o teste.");
  }

  await channel.send({
    content: "Teste manual da mensagem de boas-vindas:",
    embeds: [buildWelcomeEmbed(member)],
  });

  console.log(
    `Teste enviado com sucesso em #${channel.name} no servidor ${guild.name}.`
  );

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao executar o teste ao vivo:", error);
  process.exit(1);
});
