const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const {
  getCommunityName,
  getEnvValue,
  getFooterText,
} = require("./config");

const DEFAULT_AUTO_ROLE_ID = "829116741040865331";

function getWelcomeColor() {
  return (
    getEnvValue("WELCOME_EMBED_COLOR") ||
    getEnvValue("EMBED_COLOR") ||
    "#ff4d4f"
  );
}

function getLeaveColor() {
  return getEnvValue("LEAVE_EMBED_COLOR") || "#c8a45d";
}

function getMemberAvatarUrl(member) {
  return (
    member.displayAvatarURL({ extension: "png", size: 256 }) ||
    member.user.displayAvatarURL({ extension: "png", size: 256 }) ||
    member.guild.iconURL({ extension: "png", size: 256 })
  );
}

function getWelcomeThumbnailUrl(member) {
  return getEnvValue("WELCOME_THUMBNAIL_URL") || getMemberAvatarUrl(member);
}

function getLeaveThumbnailUrl(member) {
  return getEnvValue("LEAVE_THUMBNAIL_URL") || getMemberAvatarUrl(member);
}

function getAutoRoleId() {
  return getEnvValue("AUTO_ROLE_ID") || DEFAULT_AUTO_ROLE_ID;
}

function buildRulesLine(communityName) {
  const rulesUrl = getEnvValue("WELCOME_RULES_URL");

  if (!rulesUrl) {
    return `Leia as regras da ${communityName}.`;
  }

  return `Leia as regras da ${communityName} [clicando aqui](${rulesUrl}).`;
}

function buildWelcomeEmbed(member) {
  const communityName = getCommunityName(member.guild);
  const titleName = member.displayName || member.user.username;

  return new EmbedBuilder()
    .setColor(getWelcomeColor())
    .setTitle(`${titleName} | Bem-vindo(a)!`)
    .setDescription(
      [
        `Salve ${member}! Voce acabou de entrar no servidor da ${communityName}, aqui voce podera interagir com todos da comunidade ${communityName}.`,
        "",
        "**Fique atento**",
        buildRulesLine(communityName),
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setThumbnail(getWelcomeThumbnailUrl(member));
}

function buildFarewellEmbed(member) {
  const communityName = getCommunityName(member.guild);
  const titleName =
    member.displayName || member.user.globalName || member.user.username;
  const profileName = `@${member.user.username}`;
  const thumbnailUrl = getLeaveThumbnailUrl(member);

  const embed = new EmbedBuilder()
    .setColor(getLeaveColor())
    .setTitle("Despedida registrada")
    .setDescription(
      [
        `**${titleName}** deixou a ${communityName}.`,
        "",
        `Agradecemos pela participacao durante sua passagem pela ${communityName} e desejamos sucesso em seus proximos passos.`,
      ].join("\n")
    )
    .addFields(
      {
        name: "Perfil",
        value: profileName,
        inline: true,
      },
      {
        name: "ID do usuario",
        value: member.id,
        inline: true,
      }
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setThumbnail(thumbnailUrl)
    .setTimestamp();

  if (thumbnailUrl) {
    embed.setAuthor({
      name: profileName,
      iconURL: thumbnailUrl,
    });
  } else {
    embed.setAuthor({
      name: profileName,
    });
  }

  return embed;
}

function canSendToChannel(channel, botMember) {
  if (!channel?.isTextBased()) {
    return false;
  }

  const permissions = channel.permissionsFor(botMember);

  return (
    permissions?.has(PermissionFlagsBits.ViewChannel) &&
    permissions.has(PermissionFlagsBits.SendMessages)
  );
}

async function assignAutoRole(member) {
  const roleId = getAutoRoleId();

  if (!roleId) {
    return;
  }

  const botMember =
    member.guild.members.me || (await member.guild.members.fetchMe().catch(() => null));

  if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles)) {
    console.warn(
      `O bot nao possui permissao para gerenciar cargos no servidor ${member.guild.name}.`
    );
    return;
  }

  const role = await member.guild.roles.fetch(roleId).catch(() => null);

  if (!role) {
    console.warn(
      `O cargo automatico ${roleId} nao foi encontrado no servidor ${member.guild.name}.`
    );
    return;
  }

  if (!role.editable) {
    console.warn(
      `O cargo automatico ${role.name} nao pode ser atribuido porque esta acima do bot na hierarquia.`
    );
    return;
  }

  if (member.roles.cache.has(role.id)) {
    return;
  }

  try {
    await member.roles.add(role, "Cargo automatico ao entrar no servidor");
  } catch (error) {
    console.error(
      `Erro ao atribuir o cargo automatico ${role.id} para ${member.user.tag}:`,
      error
    );
  }
}

async function resolveTargetChannel(guild, envKeys) {
  const botMember =
    guild.members.me || (await guild.members.fetchMe().catch(() => null));

  for (const envKey of envKeys) {
    const configuredChannelId = getEnvValue(envKey);

    if (!configuredChannelId) {
      continue;
    }

    const configuredChannel = await guild.channels
      .fetch(configuredChannelId)
      .catch(() => null);

    if (canSendToChannel(configuredChannel, botMember)) {
      return configuredChannel;
    }
  }

  if (canSendToChannel(guild.systemChannel, botMember)) {
    return guild.systemChannel;
  }

  return (
    guild.channels.cache.find((channel) => {
      return canSendToChannel(channel, botMember);
    }) || null
  );
}

async function sendMemberEmbed(member, options) {
  const { channelKeys, buildEmbed, successLabel } = options;
  const channel = await resolveTargetChannel(member.guild, channelKeys);

  if (!channel) {
    console.warn(
      `Nao foi encontrado um canal valido para ${successLabel} no servidor ${member.guild.name}.`
    );
    return;
  }

  try {
    await channel.send({
      embeds: [buildEmbed(member)],
    });
  } catch (error) {
    console.error(`Erro ao enviar mensagem de ${successLabel}:`, error);
  }
}

function registerMemberNotifications(client) {
  client.on("guildMemberAdd", async (member) => {
    await assignAutoRole(member);
    await sendMemberEmbed(member, {
      channelKeys: ["WELCOME_CHANNEL_ID"],
      buildEmbed: buildWelcomeEmbed,
      successLabel: "boas-vindas",
    });
  });

  client.on("guildMemberRemove", async (member) => {
    await sendMemberEmbed(member, {
      channelKeys: ["LEAVE_CHANNEL_ID", "WELCOME_CHANNEL_ID"],
      buildEmbed: buildFarewellEmbed,
      successLabel: "saida",
    });
  });
}

module.exports = {
  buildFarewellEmbed,
  buildRulesLine,
  buildWelcomeEmbed,
  getLeaveColor,
  getLeaveThumbnailUrl,
  getMemberAvatarUrl,
  getAutoRoleId,
  getWelcomeColor,
  getWelcomeThumbnailUrl,
  registerMemberNotifications,
};
