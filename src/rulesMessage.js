const { EmbedBuilder } = require("discord.js");
const { getCommunityName, getEnvValue, getFooterText } = require("./config");

const DEFAULT_RULES_CHANNEL_ID = "1450130016225722458";
const DEFAULT_RULES_PING_ROLE_ID = "829116741040865331";

function getRulesChannelId() {
  return getEnvValue("RULES_CHANNEL_ID") || DEFAULT_RULES_CHANNEL_ID;
}

function getRulesPingRoleId() {
  return getEnvValue("RULES_PING_ROLE_ID") || DEFAULT_RULES_PING_ROLE_ID;
}

function buildRulesEmbeds(guild) {
  const communityName = getCommunityName(guild);
  const iconUrl = guild.iconURL({ extension: "png", size: 256 });

  const headerEmbed = new EmbedBuilder()
    .setColor("#000000")
    .setAuthor(
      iconUrl
        ? {
            name: `${communityName} | Regras Oficiais`,
            iconURL: iconUrl,
          }
        : {
            name: `${communityName} | Regras Oficiais`,
          }
    )
    .setTitle("🏁 PLAYBOY Community")
    .setDescription(
      [
        "**📢 REGRAS GERAIS – PLAYBOY**",
        "",
        "Leia tudo com atencao antes de interagir na comunidade.",
        "Ao permanecer no servidor, entendemos que voce concorda com estas regras.",
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    });

  const rulesEmbed = new EmbedBuilder()
    .setColor("#000000")
    .addFields(
      {
        name: "🚫 PROIBICOES",
        value: [
          "**<:Playboy:1452197601540837442> Manchar o nome da PlayBoy**",
          "**🤝 Respeito acima de tudo: Nao sera tolerado qualquer tipo de preconceito, discriminacao, discurso de odio ou bullying. Trate os outros como gostaria de ser tratado.**",
          "**🚫 Sem Toxicidade: Evite discussoes agressivas desnecessarias. Debates sao bem-vindos, ataques pessoais nao.**",
        ].join("\n"),
        inline: false,
      },
      {
        name: "⚠️ AVISOS IMPORTANTES",
        value: [
          "**🔥 A PlayBoy nao se responsabiliza por acoes individuais**",
          "**🤝 Lealdade acima de tudo**",
          "**🗣️ Discussoes internas se resolvem internamente**",
          "**👑 Ordem da lideranca nao se discute em publico**",
        ].join("\n"),
        inline: false,
      },
      {
        name: "📢 DIVULGACAO E LINKS",
        value: [
          "**🔗 Sem Autopromocao: Nao divulgue outros servidores, canais de YouTube ou produtos sem autorizacao da moderacao.**",
          "**⚠️ Cuidado com Links: Nao poste links suspeitos, arquivos executaveis (.exe) ou sites de phishing.**",
        ].join("\n"),
        inline: false,
      },
      {
        name: "💬 ORGANIZACAO DO CHAT",
        value: [
          "**📂 Canais Tematicos: Use os canais para o que eles foram criados. Nao poste memes no canal de suporte, por exemplo.**",
          "**🌊 Sem Spam ou Flood: Evite repetir a mesma mensagem varias vezes ou enviar blocos enormes de texto que atrapalhem a leitura.**",
        ].join("\n"),
        inline: false,
      }
    )
    .setFooter({
      text: "Lealdade acima de tudo.",
    });

  return [headerEmbed, rulesEmbed];
}

async function upsertRulesMessage(channel) {
  const payload = {
    content: `<@&${getRulesPingRoleId()}> <:Playboy:1461719085988577452>`,
    embeds: buildRulesEmbeds(channel.guild),
    allowedMentions: {
      roles: [getRulesPingRoleId()],
    },
  };
  const messageId = getEnvValue("RULES_MESSAGE_ID");

  if (messageId) {
    const existingMessage = await channel.messages.fetch(messageId).catch(() => null);

    if (existingMessage) {
      await existingMessage.edit(payload);
      return existingMessage;
    }
  }

  return channel.send(payload);
}

module.exports = {
  getRulesChannelId,
  getRulesPingRoleId,
  upsertRulesMessage,
};
