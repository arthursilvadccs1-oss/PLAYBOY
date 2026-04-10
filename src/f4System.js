const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ThreadAutoArchiveDuration,
} = require("discord.js");
const { getCommunityName, getEnvValue, getFooterText } = require("./config");

const DEFAULT_F4_PANEL_CHANNEL_ID = "1472602919332479017";
const DEFAULT_F4_RESPONSIBLE_ROLE_ID = "1472410179890057374";
const PANEL_BUTTON_ID = "f4_request_open";
const REQUEST_MODAL_ID = "f4_request_modal";

function getF4PanelChannelId() {
  return getEnvValue("F4_PANEL_CHANNEL_ID") || DEFAULT_F4_PANEL_CHANNEL_ID;
}

function getF4ResponsibleRoleId() {
  return getEnvValue("F4_RESPONSIBLE_ROLE_ID") || DEFAULT_F4_RESPONSIBLE_ROLE_ID;
}

function sanitizeThreadSegment(value) {
  const ascii = (value || "solicitacao")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return ascii.slice(0, 35) || "solicitacao";
}

function buildThreadName(name, idValue) {
  const threadName = `f4-${sanitizeThreadSegment(name)}-${sanitizeThreadSegment(idValue)}`;
  return threadName.slice(0, 100);
}

function buildF4PanelEmbed(guild) {
  const communityName = getCommunityName(guild);

  return new EmbedBuilder()
    .setColor("#22c55e")
    .setTitle(`Solicitacao F4 | ${communityName}`)
    .setDescription(
      [
        "Clique no botao abaixo para abrir sua solicitacao de F4.",
        "",
        "O formulario vai pedir:",
        "- nome",
        "- id",
        "",
        "Apos enviar, o bot cria um topico automaticamente para a equipe responsavel acompanhar.",
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    });
}

function buildF4PanelComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(PANEL_BUTTON_ID)
        .setLabel("Solicitar F4")
        .setStyle(ButtonStyle.Success)
    ),
  ];
}

function buildF4RequestModal() {
  return new ModalBuilder()
    .setCustomId(REQUEST_MODAL_ID)
    .setTitle("Solicitar F4")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("request_name")
          .setLabel("Nome")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(60)
          .setPlaceholder("Digite seu nome no jogo")
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("request_id")
          .setLabel("ID")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(40)
          .setPlaceholder("Digite seu ID no jogo")
      )
    );
}

function buildF4RequestEmbed({ guild, requesterUser, requesterMention, name, idValue }) {
  const communityName = getCommunityName(guild);

  return new EmbedBuilder()
    .setColor("#22c55e")
    .setTitle("Nova solicitacao F4")
    .addFields(
      {
        name: "Solicitante",
        value: `${requesterMention} (${requesterUser.tag})`,
        inline: false,
      },
      {
        name: "Nome",
        value: name,
        inline: true,
      },
      {
        name: "ID",
        value: idValue,
        inline: true,
      }
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setTimestamp();
}

async function handlePanelButton(interaction) {
  await interaction.showModal(buildF4RequestModal());
}

async function createRequestThread(interaction, name, idValue) {
  const channel = interaction.channel;

  if (!channel?.threads?.create) {
    throw new Error("O canal configurado nao suporta criacao de topicos.");
  }

  const responsibleRoleId = getF4ResponsibleRoleId();
  const responsibleMention = responsibleRoleId ? `<@&${responsibleRoleId}>` : "";
  const thread = await channel.threads.create({
    name: buildThreadName(name, idValue),
    autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
    reason: `Solicitacao F4 criada por ${interaction.user.tag}`,
  });

  await thread.send({
    content: [responsibleMention, interaction.user.toString()].filter(Boolean).join(" "),
    embeds: [
      buildF4RequestEmbed({
        guild: interaction.guild,
        requesterUser: interaction.user,
        requesterMention: interaction.user.toString(),
        name,
        idValue,
      }),
    ],
    allowedMentions: {
      roles: responsibleRoleId ? [responsibleRoleId] : [],
      users: [interaction.user.id],
    },
  });

  return thread;
}

async function handleRequestModal(interaction) {
  const name = interaction.fields.getTextInputValue("request_name").trim();
  const idValue = interaction.fields.getTextInputValue("request_id").trim();

  if (!name || !idValue) {
    await interaction.reply({
      content: "Preencha nome e id antes de enviar a solicitacao.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({
    flags: MessageFlags.Ephemeral,
  });

  const thread = await createRequestThread(interaction, name, idValue);

  await interaction.editReply({
    content: `Sua solicitacao foi criada com sucesso em ${thread}.`,
  });
}

async function upsertF4PanelMessage(channel) {
  const payload = {
    embeds: [buildF4PanelEmbed(channel.guild)],
    components: buildF4PanelComponents(),
  };
  const panelMessageId = getEnvValue("F4_PANEL_MESSAGE_ID");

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

function registerF4System(client) {
  client.on("interactionCreate", async (interaction) => {
    try {
      if (interaction.isButton() && interaction.customId === PANEL_BUTTON_ID) {
        await handlePanelButton(interaction);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId === REQUEST_MODAL_ID) {
        await handleRequestModal(interaction);
      }
    } catch (error) {
      console.error("Erro ao processar a solicitacao F4:", error);

      if (!interaction.isRepliable() || interaction.replied || interaction.deferred) {
        return;
      }

      await interaction.reply({
        content: "Nao foi possivel abrir sua solicitacao F4 agora.",
        flags: MessageFlags.Ephemeral,
      });
    }
  });
}

module.exports = {
  getF4PanelChannelId,
  getF4ResponsibleRoleId,
  registerF4System,
  upsertF4PanelMessage,
};
