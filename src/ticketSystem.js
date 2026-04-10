const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  PermissionsBitField,
  StringSelectMenuBuilder,
} = require("discord.js");
const {
  getCommunityName,
  getEnvArray,
  getEnvValue,
  getFooterText,
} = require("./config");
const { createTranscriptData } = require("./transcript");

const PANEL_SELECT_ID = "ticket_open_select";
const CLOSE_BUTTON_ID = "ticket_close";
const TICKET_TOPIC_PREFIX = "playboy_ticket";

const TICKET_TYPE_CONFIG = {
  parceria: {
    label: "Parceria",
    channelPrefix: "parceria",
    categoryEnvKey: "TICKET_CATEGORY_PARTNERSHIP_ID",
    panelDescription: "Publicidade, collabs e propostas comerciais.",
    introTitle: "Ticket de Parceria",
    introDescription:
      "Envie o nome do projeto, proposta, links e todos os detalhes para agilizar o atendimento.",
  },
  duvidas: {
    label: "Duvidas",
    channelPrefix: "duvidas",
    categoryEnvKey: "TICKET_CATEGORY_DUVIDAS_ID",
    panelDescription: "Suporte geral, orientacoes e esclarecimentos.",
    introTitle: "Ticket de Duvidas",
    introDescription:
      "Explique sua duvida com clareza para a equipe conseguir te responder com mais rapidez.",
  },
  minecraft: {
    label: "Minecraft",
    channelPrefix: "minecraft",
    categoryEnvKey: "TICKET_CATEGORY_MINECRAFT_ID",
    panelDescription: "Atendimento dedicado para a area de Minecraft.",
    introTitle: "Ticket de Minecraft",
    introDescription:
      "Descreva seu problema ou solicitacao sobre Minecraft com o maximo de contexto possivel.",
  },
};

function getTicketPanelColor() {
  return getEnvValue("TICKET_PANEL_COLOR") || "#1f2937";
}

function getTicketOpenColor() {
  return getEnvValue("TICKET_OPEN_COLOR") || "#c8a45d";
}

function getTicketCloseColor() {
  return getEnvValue("TICKET_CLOSE_COLOR") || "#ef4444";
}

function getTicketPanelBannerUrl() {
  return getEnvValue("TICKET_PANEL_BANNER_URL");
}

function getTicketAdminRoleIds() {
  return getEnvArray("TICKET_ADMIN_ROLE_IDS");
}

function buildTicketTopic(ownerId, typeKey) {
  return `${TICKET_TOPIC_PREFIX}|owner=${ownerId}|type=${typeKey}`;
}

function parseTicketTopic(topic) {
  if (!topic?.startsWith(`${TICKET_TOPIC_PREFIX}|`)) {
    return null;
  }

  const data = {};

  for (const chunk of topic.split("|").slice(1)) {
    const [key, value] = chunk.split("=");
    data[key] = value;
  }

  if (!data.owner || !data.type) {
    return null;
  }

  return {
    ownerId: data.owner,
    typeKey: data.type,
  };
}

function sanitizeChannelSegment(value) {
  const ascii = (value || "usuario")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return ascii.slice(0, 18) || "usuario";
}

function buildTicketChannelName(typeConfig, member) {
  return `${typeConfig.channelPrefix}-${sanitizeChannelSegment(member.user.username)}`;
}

function buildTicketPanelEmbed(guild) {
  const communityName = getCommunityName(guild);
  const embed = new EmbedBuilder()
    .setColor(getTicketPanelColor())
    .setTitle(`Central de Tickets | ${communityName}`)
    .setDescription(
      [
        "Selecione abaixo o atendimento desejado e o bot abrira seu ticket automaticamente.",
        "",
        "**Parceria**",
        TICKET_TYPE_CONFIG.parceria.panelDescription,
        "",
        "**Duvidas**",
        TICKET_TYPE_CONFIG.duvidas.panelDescription,
        "",
        "**Minecraft**",
        TICKET_TYPE_CONFIG.minecraft.panelDescription,
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    });

  const bannerUrl = getTicketPanelBannerUrl();

  if (bannerUrl) {
    embed.setImage(bannerUrl);
  }

  return embed;
}

function buildTicketPanelComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(PANEL_SELECT_ID)
        .setPlaceholder("Selecione o tipo de ticket")
        .addOptions(
          {
            label: TICKET_TYPE_CONFIG.parceria.label,
            value: "parceria",
            description: TICKET_TYPE_CONFIG.parceria.panelDescription,
          },
          {
            label: TICKET_TYPE_CONFIG.duvidas.label,
            value: "duvidas",
            description: TICKET_TYPE_CONFIG.duvidas.panelDescription,
          },
          {
            label: TICKET_TYPE_CONFIG.minecraft.label,
            value: "minecraft",
            description: TICKET_TYPE_CONFIG.minecraft.panelDescription,
          }
        )
    ),
  ];
}

function buildCloseButtonRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(CLOSE_BUTTON_ID)
      .setLabel("Finalizar ticket")
      .setStyle(ButtonStyle.Danger)
  );
}

function buildTicketIntroEmbed(member, typeKey) {
  const communityName = getCommunityName(member.guild);
  const typeConfig = TICKET_TYPE_CONFIG[typeKey];

  return new EmbedBuilder()
    .setColor(getTicketOpenColor())
    .setTitle(typeConfig.introTitle)
    .setDescription(
      [
        `${member}, seu ticket foi criado com sucesso.`,
        "",
        typeConfig.introDescription,
        "",
        "Quando o atendimento for concluido, a equipe pode encerrar este canal pelo botao abaixo.",
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setTimestamp();
}

function buildOpenLogEmbed({ guild, member, channel, typeKey }) {
  const communityName = getCommunityName(guild);
  const typeConfig = TICKET_TYPE_CONFIG[typeKey];

  return new EmbedBuilder()
    .setColor(getTicketOpenColor())
    .setTitle("Ticket aberto")
    .addFields(
      {
        name: "Usuario",
        value: `${member} (${member.user.tag})`,
        inline: false,
      },
      {
        name: "Tipo",
        value: typeConfig.label,
        inline: true,
      },
      {
        name: "Canal",
        value: `${channel}`,
        inline: true,
      }
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setTimestamp();
}

function buildCloseLogEmbed({
  guild,
  ownerId,
  ownerTag,
  channelName,
  typeKey,
  closedByTag,
  dmDelivered,
}) {
  const communityName = getCommunityName(guild);
  const typeConfig = TICKET_TYPE_CONFIG[typeKey];

  return new EmbedBuilder()
    .setColor(getTicketCloseColor())
    .setTitle("Ticket finalizado")
    .addFields(
      {
        name: "Usuario",
        value: `<@${ownerId}> (${ownerTag})`,
        inline: false,
      },
      {
        name: "Tipo",
        value: typeConfig?.label || typeKey,
        inline: true,
      },
      {
        name: "Canal",
        value: `#${channelName}`,
        inline: true,
      },
      {
        name: "Finalizado por",
        value: closedByTag,
        inline: false,
      },
      {
        name: "Transcricao no privado",
        value: dmDelivered ? "Entregue com sucesso" : "Nao foi possivel entregar",
        inline: false,
      }
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setTimestamp();
}

function buildOwnerCloseEmbed(guild, typeKey, closedByTag) {
  const communityName = getCommunityName(guild);
  const typeConfig = TICKET_TYPE_CONFIG[typeKey];

  return new EmbedBuilder()
    .setColor(getTicketCloseColor())
    .setTitle("Seu ticket foi finalizado")
    .setDescription(
      [
        `Seu ticket de **${typeConfig?.label || typeKey}** na ${communityName} foi concluido.`,
        `Responsavel pelo encerramento: **${closedByTag}**.`,
        "",
        "A transcricao completa segue em anexo para seu registro.",
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setTimestamp();
}

function memberCanManageTickets(member) {
  if (!member) {
    return false;
  }

  if (
    member.permissions.has(PermissionsBitField.Flags.Administrator) ||
    member.permissions.has(PermissionsBitField.Flags.ManageChannels)
  ) {
    return true;
  }

  const adminRoleIds = getTicketAdminRoleIds();

  return adminRoleIds.some((roleId) => member.roles.cache.has(roleId));
}

function buildTicketPermissionOverwrites(guild, ownerId, botUserId) {
  const overwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionsBitField.Flags.ViewChannel],
    },
    {
      id: ownerId,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
        PermissionsBitField.Flags.EmbedLinks,
      ],
    },
    {
      id: botUserId,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
        PermissionsBitField.Flags.EmbedLinks,
        PermissionsBitField.Flags.ManageChannels,
        PermissionsBitField.Flags.ManageMessages,
      ],
    },
  ];

  for (const roleId of getTicketAdminRoleIds()) {
    overwrites.push({
      id: roleId,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
        PermissionsBitField.Flags.EmbedLinks,
        PermissionsBitField.Flags.ManageChannels,
        PermissionsBitField.Flags.ManageMessages,
      ],
    });
  }

  return overwrites;
}

function getTicketMentionContent(member) {
  const roleMentions = getTicketAdminRoleIds().map((roleId) => `<@&${roleId}>`);
  const mentions = [member.toString(), ...roleMentions].filter(Boolean).join(" ");

  return mentions.trim();
}

function findOpenTicketChannel(guild, ownerId, typeKey) {
  return guild.channels.cache.find((channel) => {
    if (channel.type !== ChannelType.GuildText) {
      return false;
    }

    const topic = parseTicketTopic(channel.topic);

    return topic?.ownerId === ownerId && topic?.typeKey === typeKey;
  });
}

async function fetchConfiguredTextChannel(guild, envKey) {
  const channelId = getEnvValue(envKey);

  if (!channelId) {
    return null;
  }

  const channel = await guild.channels.fetch(channelId).catch(() => null);

  if (channel?.isTextBased()) {
    return channel;
  }

  return null;
}

async function sendTicketLog(guild, payload) {
  const logChannel = await fetchConfiguredTextChannel(guild, "TICKET_LOG_CHANNEL_ID");

  if (!logChannel) {
    return;
  }

  await logChannel.send(payload).catch((error) => {
    console.error("Erro ao enviar log do ticket:", error);
  });
}

async function createTicketChannel(interaction, typeKey) {
  const result = await createTicketChannelForMember({
    guild: interaction.guild,
    member: interaction.member,
    typeKey,
    botUserId: interaction.client.user.id,
  });

  if (result.existing) {
    await interaction.editReply({
      content: `Voce ja possui um ticket aberto em ${result.ticketChannel}.`,
    });
    return;
  }

  await interaction.editReply({
    content: `Seu ticket foi criado com sucesso em ${result.ticketChannel}.`,
  });
}

async function createTicketChannelForMember({
  guild,
  member,
  typeKey,
  botUserId,
}) {
  const typeConfig = TICKET_TYPE_CONFIG[typeKey];

  if (!typeConfig) {
    throw new Error("O tipo de ticket selecionado nao existe.");
  }

  const categoryId = getEnvValue(typeConfig.categoryEnvKey);

  if (!categoryId) {
    throw new Error(
      "A categoria deste ticket ainda nao foi configurada. Rode a configuracao do sistema de tickets."
    );
  }

  const existingChannel = findOpenTicketChannel(guild, member.id, typeKey);

  if (existingChannel) {
    return {
      existing: true,
      ticketChannel: existingChannel,
    };
  }

  const ticketChannel = await guild.channels.create({
    name: buildTicketChannelName(typeConfig, member),
    type: ChannelType.GuildText,
    parent: categoryId,
    topic: buildTicketTopic(member.id, typeKey),
    permissionOverwrites: buildTicketPermissionOverwrites(
      guild,
      member.id,
      botUserId
    ),
  });

  await ticketChannel.send({
    content: getTicketMentionContent(member),
    embeds: [buildTicketIntroEmbed(member, typeKey)],
    components: [buildCloseButtonRow()],
  });

  await sendTicketLog(guild, {
    embeds: [
      buildOpenLogEmbed({
        guild,
        member,
        channel: ticketChannel,
        typeKey,
      }),
    ],
  });

  return {
    existing: false,
    ticketChannel,
  };
}

async function handleTicketOpenSelect(interaction) {
  await interaction.deferReply({
    flags: MessageFlags.Ephemeral,
  });

  const selectedType = interaction.values[0];

  try {
    await createTicketChannel(interaction, selectedType);
  } catch (error) {
    console.error("Erro ao abrir ticket:", error);
    await interaction.editReply({
      content: "Nao foi possivel abrir o ticket agora. Tente novamente em instantes.",
    });
  }
}

async function handleTicketClose(interaction) {
  if (!memberCanManageTickets(interaction.member)) {
    await interaction.reply({
      content: "Apenas a equipe administrativa pode finalizar tickets.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const ticketData = parseTicketTopic(interaction.channel?.topic);

  if (!ticketData) {
    await interaction.reply({
      content: "Este canal nao esta configurado como ticket do sistema.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.reply({
    content: "Encerrando ticket e gerando a transcricao...",
    flags: MessageFlags.Ephemeral,
  });

  await closeTicketChannel({
    guild: interaction.guild,
    channel: interaction.channel,
    ticketData,
    closedByUser: interaction.user,
  });
}

async function closeTicketChannel({
  guild,
  channel,
  ticketData,
  closedByUser,
}) {
  const closeActorTag = closedByUser.tag || closedByUser.username || "equipe";

  const ownerUser = await guild.client.users
    .fetch(ticketData.ownerId)
    .catch(() => null);
  const transcriptData = await createTranscriptData(channel, {
    guildName: guild.name,
    ticketType: TICKET_TYPE_CONFIG[ticketData.typeKey]?.label || ticketData.typeKey,
    ownerId: ticketData.ownerId,
    ownerTag: ownerUser?.tag || "usuario-desconhecido",
    closedById: closedByUser.id,
    closedByTag: closeActorTag,
  });

  let dmDelivered = false;

  if (ownerUser) {
    try {
      await ownerUser.send({
        embeds: [
          buildOwnerCloseEmbed(
            guild,
            ticketData.typeKey,
            closeActorTag
          ),
        ],
        files: [
          new AttachmentBuilder(transcriptData.buffer, {
            name: transcriptData.fileName,
          }),
        ],
      });
      dmDelivered = true;
    } catch (error) {
      console.warn(
        `Nao foi possivel entregar a transcricao no privado para ${ownerUser.tag}.`
      );
    }
  }

  await sendTicketLog(guild, {
    embeds: [
      buildCloseLogEmbed({
        guild,
        ownerId: ticketData.ownerId,
        ownerTag: ownerUser?.tag || "usuario-desconhecido",
        channelName: channel.name,
        typeKey: ticketData.typeKey,
        closedByTag: closeActorTag,
        dmDelivered,
      }),
    ],
    files: [
      new AttachmentBuilder(transcriptData.buffer, {
        name: transcriptData.fileName,
      }),
    ],
  });

  await channel.delete(`Ticket encerrado por ${closeActorTag}`);
}

async function upsertTicketPanelMessage(channel) {
  const payload = {
    embeds: [buildTicketPanelEmbed(channel.guild)],
    components: buildTicketPanelComponents(),
  };
  const panelMessageId = getEnvValue("TICKET_PANEL_MESSAGE_ID");

  if (panelMessageId) {
    const existingMessage = await channel.messages
      .fetch(panelMessageId)
      .catch(() => null);

    if (existingMessage) {
      await existingMessage.edit(payload);
      return existingMessage;
    }
  }

  return channel.send(payload);
}

function registerTicketSystem(client) {
  client.on("interactionCreate", async (interaction) => {
    if (interaction.isStringSelectMenu() && interaction.customId === PANEL_SELECT_ID) {
      await handleTicketOpenSelect(interaction);
      return;
    }

    if (interaction.isButton() && interaction.customId === CLOSE_BUTTON_ID) {
      await handleTicketClose(interaction);
    }
  });
}

module.exports = {
  CLOSE_BUTTON_ID,
  PANEL_SELECT_ID,
  TICKET_TYPE_CONFIG,
  buildTicketPanelComponents,
  buildTicketPanelEmbed,
  closeTicketChannel,
  createTicketChannelForMember,
  getTicketAdminRoleIds,
  registerTicketSystem,
  upsertTicketPanelMessage,
};
