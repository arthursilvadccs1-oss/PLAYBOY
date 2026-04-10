const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");
const { getCommunityName, getEnvValue, getFooterText } = require("./config");

const DEFAULT_ANNOUNCEMENT_PANEL_CHANNEL_ID = "1492235577691734016";
const DEFAULT_ANNOUNCEMENT_PUBLIC_CHANNEL_ID = "1450135994845237379";
const DEFAULT_ANNOUNCEMENT_ROLE_ID = "829116741040865331";
const PANEL_BUTTON_ID = "announcement_panel_send";
const CREATE_MODAL_ID = "announcement_create_modal";

function getAnnouncementPanelChannelId() {
  return (
    getEnvValue("ANNOUNCEMENT_PANEL_CHANNEL_ID") ||
    DEFAULT_ANNOUNCEMENT_PANEL_CHANNEL_ID
  );
}

function getAnnouncementPublicChannelId() {
  return (
    getEnvValue("ANNOUNCEMENT_PUBLIC_CHANNEL_ID") ||
    DEFAULT_ANNOUNCEMENT_PUBLIC_CHANNEL_ID
  );
}

function getAnnouncementRoleId() {
  return getEnvValue("ANNOUNCEMENT_ROLE_ID") || DEFAULT_ANNOUNCEMENT_ROLE_ID;
}

function getAnnouncementBannerUrl() {
  return getEnvValue("TICKET_PANEL_BANNER_URL");
}

function memberCanManageAnnouncements(interaction) {
  return (
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)
  );
}

function buildAnnouncementPanelEmbed(guild) {
  const communityName = getCommunityName(guild);
  const embed = new EmbedBuilder()
    .setColor("#000000")
    .setTitle(`Painel de Avisos | ${communityName}`)
    .setDescription(
      [
        "Use o botao abaixo para enviar um novo aviso no canal publico.",
        "",
        "**Formulario do aviso**",
        "- Titulo",
        "- Mensagem",
        "",
        `O cargo <@&${getAnnouncementRoleId()}> sera marcado automaticamente em toda publicacao.`,
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    });

  const bannerUrl = getAnnouncementBannerUrl();

  if (bannerUrl) {
    embed.setImage(bannerUrl);
  }

  return embed;
}

function buildAnnouncementPanelComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(PANEL_BUTTON_ID)
        .setLabel("Enviar aviso")
        .setStyle(ButtonStyle.Primary)
    ),
  ];
}

function buildAnnouncementModal() {
  return new ModalBuilder()
    .setCustomId(CREATE_MODAL_ID)
    .setTitle("Novo aviso")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("announcement_title")
          .setLabel("Titulo")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(100)
          .setPlaceholder("Ex.: Aviso importante da lideranca")
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("announcement_message")
          .setLabel("Mensagem")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
          .setMaxLength(1800)
          .setPlaceholder("Digite aqui o conteudo completo do aviso")
      )
    );
}

function buildAnnouncementEmbed(guild, { title, message, authorTag }) {
  const communityName = getCommunityName(guild);
  const embed = new EmbedBuilder()
    .setColor("#000000")
    .setTitle(title)
    .setDescription(message)
    .setFooter({
      text: `${getFooterText(communityName)} | Publicado por ${authorTag}`,
    })
    .setTimestamp();

  const bannerUrl = getAnnouncementBannerUrl();

  if (bannerUrl) {
    embed.setImage(bannerUrl);
  }

  return embed;
}

async function fetchConfiguredTextChannel(guild, channelId) {
  if (!channelId) {
    return null;
  }

  const channel = await guild.channels.fetch(channelId).catch(() => null);

  if (channel?.isTextBased()) {
    return channel;
  }

  return null;
}

async function handlePanelButton(interaction) {
  if (!memberCanManageAnnouncements(interaction)) {
    await interaction.reply({
      content: "Apenas administradores podem enviar avisos por este painel.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.showModal(buildAnnouncementModal());
}

async function handleAnnouncementModal(interaction) {
  if (!memberCanManageAnnouncements(interaction)) {
    await interaction.reply({
      content: "Apenas administradores podem enviar avisos por este painel.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const title = interaction.fields.getTextInputValue("announcement_title").trim();
  const message = interaction.fields
    .getTextInputValue("announcement_message")
    .trim();

  if (!title || !message) {
    await interaction.reply({
      content: "Preencha o titulo e a mensagem do aviso.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const publicChannel = await fetchConfiguredTextChannel(
    interaction.guild,
    getAnnouncementPublicChannelId()
  );

  if (!publicChannel) {
    await interaction.reply({
      content:
        "O canal publico de avisos nao foi encontrado ou nao aceita mensagens.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({
    flags: MessageFlags.Ephemeral,
  });

  const roleId = getAnnouncementRoleId();
  const publicMessage = await publicChannel.send({
    content: `<@&${roleId}>`,
    embeds: [
      buildAnnouncementEmbed(interaction.guild, {
        title,
        message,
        authorTag: interaction.user.tag,
      }),
    ],
    allowedMentions: {
      roles: [roleId],
    },
  });

  await interaction.editReply({
    content: `Aviso publicado com sucesso em ${publicMessage.channel}.`,
  });
}

async function upsertAnnouncementPanelMessage(channel) {
  const payload = {
    embeds: [buildAnnouncementPanelEmbed(channel.guild)],
    components: buildAnnouncementPanelComponents(),
  };
  const panelMessageId = getEnvValue("ANNOUNCEMENT_PANEL_MESSAGE_ID");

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

function registerAnnouncementSystem(client) {
  client.on("interactionCreate", async (interaction) => {
    try {
      if (interaction.isButton() && interaction.customId === PANEL_BUTTON_ID) {
        await handlePanelButton(interaction);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId === CREATE_MODAL_ID) {
        await handleAnnouncementModal(interaction);
      }
    } catch (error) {
      console.error("Erro ao processar painel de avisos:", error);

      if (!interaction.isRepliable() || interaction.replied || interaction.deferred) {
        return;
      }

      await interaction.reply({
        content: "Nao foi possivel processar este aviso agora.",
        flags: MessageFlags.Ephemeral,
      });
    }
  });
}

module.exports = {
  getAnnouncementPanelChannelId,
  getAnnouncementPublicChannelId,
  getAnnouncementRoleId,
  registerAnnouncementSystem,
  upsertAnnouncementPanelMessage,
};
