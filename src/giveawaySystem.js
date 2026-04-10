const fs = require("fs");
const path = require("path");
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

const DEFAULT_GIVEAWAY_PANEL_CHANNEL_ID = "1492227548833251518";
const DEFAULT_GIVEAWAY_PUBLIC_CHANNEL_ID = "1492228173469974548";
const STORE_PATH = path.resolve(__dirname, "..", "data", "giveaways.json");
const PANEL_BUTTON_ID = "giveaway_panel_create";
const CREATE_MODAL_ID = "giveaway_create_modal";
const ENTER_BUTTON_PREFIX = "giveaway_enter:";
const MAX_TIMEOUT_MS = 2_147_483_647;
const giveawayTimers = new Map();

function getGiveawayPanelChannelId() {
  return getEnvValue("GIVEAWAY_PANEL_CHANNEL_ID") || DEFAULT_GIVEAWAY_PANEL_CHANNEL_ID;
}

function getGiveawayPublicChannelId() {
  return getEnvValue("GIVEAWAY_PUBLIC_CHANNEL_ID") || DEFAULT_GIVEAWAY_PUBLIC_CHANNEL_ID;
}

function ensureStoreFile() {
  const directory = path.dirname(STORE_PATH);

  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, { recursive: true });
  }

  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify({ giveaways: [] }, null, 2), "utf8");
  }
}

function readStore() {
  ensureStoreFile();

  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);

    return {
      giveaways: Array.isArray(parsed.giveaways) ? parsed.giveaways : [],
    };
  } catch (error) {
    console.error("Erro ao ler o arquivo de sorteios:", error);
    return { giveaways: [] };
  }
}

function writeStore(store) {
  ensureStoreFile();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function listGiveaways() {
  return readStore().giveaways;
}

function findGiveawayById(giveawayId) {
  return listGiveaways().find((giveaway) => giveaway.id === giveawayId) || null;
}

function saveGiveaway(updatedGiveaway) {
  const store = readStore();
  const index = store.giveaways.findIndex((giveaway) => giveaway.id === updatedGiveaway.id);

  if (index >= 0) {
    store.giveaways[index] = updatedGiveaway;
  } else {
    store.giveaways.push(updatedGiveaway);
  }

  writeStore(store);
}

function toUnixTimestamp(isoString) {
  return Math.floor(new Date(isoString).getTime() / 1000);
}

function buildGiveawayPanelEmbed(guild) {
  const communityName = getCommunityName(guild);

  return new EmbedBuilder()
    .setColor("#f59e0b")
    .setTitle(`Painel de Sorteios | ${communityName}`)
    .setDescription(
      [
        "Use o botao abaixo para criar um novo sorteio.",
        "",
        "**Campos do formulario**",
        "- Premio do sorteio",
        "- Data de encerramento",
        "",
        "Quando confirmar, o sorteio sera publicado automaticamente no canal publico configurado.",
      ].join("\n")
    )
    .setFooter({
      text: getFooterText(communityName),
    });
}

function buildGiveawayPanelComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(PANEL_BUTTON_ID)
        .setLabel("Criar sorteio")
        .setStyle(ButtonStyle.Success)
    ),
  ];
}

function buildGiveawayCreateModal() {
  return new ModalBuilder()
    .setCustomId(CREATE_MODAL_ID)
    .setTitle("Novo sorteio")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("prize")
          .setLabel("O que sera sorteado?")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(100)
          .setRequired(true)
          .setPlaceholder("Ex.: VIP PlayBoy por 30 dias")
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("endsAt")
          .setLabel("Data de encerramento")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(30)
          .setRequired(true)
          .setPlaceholder("Ex.: 15/04/2026 20:00")
      )
    );
}

function buildGiveawayDescription(giveaway) {
  const entries = giveaway.participants.length;

  return [
    "Clique no botao abaixo para participar do sorteio.",
    "",
    `**Premio:** ${giveaway.prize}`,
    `**Encerra em:** <t:${toUnixTimestamp(giveaway.endsAt)}:F>`,
    `**Tempo restante:** <t:${toUnixTimestamp(giveaway.endsAt)}:R>`,
    `**Criado por:** <@${giveaway.createdById}>`,
    `**Participantes:** ${entries}`,
  ].join("\n");
}

function buildEndedGiveawayDescription(giveaway) {
  const baseLines = [
    `**Premio:** ${giveaway.prize}`,
    `**Encerrado em:** <t:${toUnixTimestamp(giveaway.endsAt)}:F>`,
    `**Criado por:** <@${giveaway.createdById}>`,
    `**Participantes finais:** ${giveaway.participants.length}`,
  ];

  if (giveaway.winnerId) {
    baseLines.push(`**Vencedor:** <@${giveaway.winnerId}>`);
  } else {
    baseLines.push("**Resultado:** sorteio encerrado sem participantes validos.");
  }

  return baseLines.join("\n");
}

function buildGiveawayEmbed(guild, giveaway) {
  const communityName = getCommunityName(guild);
  const ended = giveaway.status === "ended";

  return new EmbedBuilder()
    .setColor(ended ? "#6b7280" : "#f59e0b")
    .setTitle(ended ? "Sorteio encerrado" : "Sorteio aberto")
    .setDescription(
      ended
        ? buildEndedGiveawayDescription(giveaway)
        : buildGiveawayDescription(giveaway)
    )
    .setFooter({
      text: getFooterText(communityName),
    })
    .setTimestamp(new Date(giveaway.createdAt));
}

function buildGiveawayComponents(giveaway) {
  const ended = giveaway.status === "ended";

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${ENTER_BUTTON_PREFIX}${giveaway.id}`)
        .setLabel(ended ? "Sorteio encerrado" : "Participar do sorteio")
        .setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Primary)
        .setDisabled(ended)
    ),
  ];
}

function memberCanManageGiveaways(interaction) {
  return (
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)
  );
}

function normalizeDateParts(parts) {
  return parts.map((value) => Number.parseInt(value, 10));
}

function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function buildDateFromParts(year, month, day, hour, minute) {
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > getDaysInMonth(year, month) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00-03:00`;
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

function parseGiveawayDateInput(input) {
  const value = input.trim();
  const brMatch = value.match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/
  );

  if (brMatch) {
    const [day, month, year, hour = "23", minute = "59"] = normalizeDateParts(
      brMatch.slice(1)
    );
    return buildDateFromParts(year, month, day, hour, minute);
  }

  const isoMatch = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/
  );

  if (isoMatch) {
    const [year, month, day, hour = "23", minute = "59"] = normalizeDateParts(
      isoMatch.slice(1)
    );
    return buildDateFromParts(year, month, day, hour, minute);
  }

  return null;
}

function buildGiveawayLink(giveaway) {
  return `https://discord.com/channels/${giveaway.guildId}/${giveaway.publicChannelId}/${giveaway.publicMessageId}`;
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

function createGiveawayRecord({ interaction, prize, endsAt, publicMessageId }) {
  return {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    guildId: interaction.guildId,
    panelChannelId: getGiveawayPanelChannelId(),
    publicChannelId: getGiveawayPublicChannelId(),
    publicMessageId,
    prize,
    endsAt: endsAt.toISOString(),
    createdAt: new Date().toISOString(),
    createdById: interaction.user.id,
    status: "active",
    participants: [],
    winnerId: "",
  };
}

async function refreshGiveawayMessage(client, giveaway) {
  const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);

  if (!guild) {
    return;
  }

  const channel = await fetchConfiguredTextChannel(guild, giveaway.publicChannelId);

  if (!channel) {
    return;
  }

  const message = await channel.messages
    .fetch(giveaway.publicMessageId)
    .catch(() => null);

  if (!message) {
    return;
  }

  await message.edit({
    embeds: [buildGiveawayEmbed(guild, giveaway)],
    components: buildGiveawayComponents(giveaway),
  });
}

async function finalizeGiveaway(client, giveawayId, reason = "timer") {
  const giveaway = findGiveawayById(giveawayId);

  if (!giveaway || giveaway.status === "ended") {
    return;
  }

  giveaway.status = "ended";
  giveaway.endedAt = new Date().toISOString();
  giveaway.winnerId =
    giveaway.participants.length > 0
      ? giveaway.participants[Math.floor(Math.random() * giveaway.participants.length)]
      : "";

  saveGiveaway(giveaway);

  const timer = giveawayTimers.get(giveawayId);

  if (timer) {
    clearTimeout(timer);
    giveawayTimers.delete(giveawayId);
  }

  const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);

  if (!guild) {
    return;
  }

  await refreshGiveawayMessage(client, giveaway);

  const channel = await fetchConfiguredTextChannel(guild, giveaway.publicChannelId);

  if (!channel) {
    return;
  }

  const resultMessage = giveaway.winnerId
    ? `O sorteio **${giveaway.prize}** foi encerrado. Vencedor: <@${giveaway.winnerId}>.`
    : `O sorteio **${giveaway.prize}** foi encerrado sem participantes.`;

  await channel.send({
    content: resultMessage,
    allowedMentions: giveaway.winnerId ? { users: [giveaway.winnerId] } : {},
  });

  console.log(
    `Sorteio ${giveaway.id} encerrado [motivo: ${reason}] com ${giveaway.participants.length} participante(s).`
  );
}

function scheduleGiveawayEnd(client, giveaway) {
  if (!giveaway || giveaway.status === "ended") {
    return;
  }

  const existingTimer = giveawayTimers.get(giveaway.id);

  if (existingTimer) {
    clearTimeout(existingTimer);
  }

  const delay = new Date(giveaway.endsAt).getTime() - Date.now();

  if (delay <= 0) {
    void finalizeGiveaway(client, giveaway.id, "startup-overdue");
    return;
  }

  const timer = setTimeout(() => {
    if (delay > MAX_TIMEOUT_MS) {
      scheduleGiveawayEnd(client, giveaway);
      return;
    }

    void finalizeGiveaway(client, giveaway.id, "scheduled");
  }, Math.min(delay, MAX_TIMEOUT_MS));

  timer.unref?.();
  giveawayTimers.set(giveaway.id, timer);
}

function hydrateGiveawayTimers(client) {
  for (const giveaway of listGiveaways()) {
    scheduleGiveawayEnd(client, giveaway);
  }
}

async function handlePanelButton(interaction) {
  if (!memberCanManageGiveaways(interaction)) {
    await interaction.reply({
      content: "Apenas administradores podem criar sorteios por este painel.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.showModal(buildGiveawayCreateModal());
}

async function handleCreateModal(interaction) {
  if (!memberCanManageGiveaways(interaction)) {
    await interaction.reply({
      content: "Apenas administradores podem criar sorteios por este painel.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const prize = interaction.fields.getTextInputValue("prize").trim();
  const endsAtInput = interaction.fields.getTextInputValue("endsAt");
  const endsAt = parseGiveawayDateInput(endsAtInput);

  if (!endsAt) {
    await interaction.reply({
      content:
        "Data invalida. Use `DD/MM/AAAA HH:mm` ou `AAAA-MM-DD HH:mm` no horario de Brasilia.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (endsAt.getTime() <= Date.now() + 60_000) {
    await interaction.reply({
      content: "A data precisa estar pelo menos 1 minuto no futuro.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const publicChannel = await fetchConfiguredTextChannel(
    interaction.guild,
    getGiveawayPublicChannelId()
  );

  if (!publicChannel) {
    await interaction.reply({
      content: "O canal publico de sorteios nao foi encontrado ou nao aceita mensagens.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({
    flags: MessageFlags.Ephemeral,
  });

  const draftGiveaway = createGiveawayRecord({
    interaction,
    prize,
    endsAt,
    publicMessageId: "",
  });

  const publicMessage = await publicChannel.send({
    embeds: [buildGiveawayEmbed(interaction.guild, draftGiveaway)],
    components: buildGiveawayComponents(draftGiveaway),
  });

  draftGiveaway.publicMessageId = publicMessage.id;
  saveGiveaway(draftGiveaway);
  scheduleGiveawayEnd(interaction.client, draftGiveaway);

  await publicMessage.edit({
    embeds: [buildGiveawayEmbed(interaction.guild, draftGiveaway)],
    components: buildGiveawayComponents(draftGiveaway),
  });

  await interaction.editReply({
    content: `Sorteio criado com sucesso: ${buildGiveawayLink(draftGiveaway)}`,
  });
}

async function handleEnterButton(interaction) {
  const giveawayId = interaction.customId.slice(ENTER_BUTTON_PREFIX.length);
  const giveaway = findGiveawayById(giveawayId);

  if (!giveaway) {
    await interaction.reply({
      content: "Este sorteio nao foi encontrado.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (giveaway.status === "ended" || new Date(giveaway.endsAt).getTime() <= Date.now()) {
    await finalizeGiveaway(interaction.client, giveaway.id, "button-expired");
    await interaction.reply({
      content: "Este sorteio ja foi encerrado.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const participantIndex = giveaway.participants.indexOf(interaction.user.id);

  if (participantIndex >= 0) {
    giveaway.participants.splice(participantIndex, 1);
    saveGiveaway(giveaway);
    await refreshGiveawayMessage(interaction.client, giveaway);
    await interaction.reply({
      content: "Sua participacao foi removida deste sorteio.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  giveaway.participants.push(interaction.user.id);
  saveGiveaway(giveaway);
  await refreshGiveawayMessage(interaction.client, giveaway);
  await interaction.reply({
    content: "Voce entrou no sorteio com sucesso.",
    flags: MessageFlags.Ephemeral,
  });
}

async function upsertGiveawayPanelMessage(channel) {
  const payload = {
    embeds: [buildGiveawayPanelEmbed(channel.guild)],
    components: buildGiveawayPanelComponents(),
  };
  const panelMessageId = getEnvValue("GIVEAWAY_PANEL_MESSAGE_ID");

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

function registerGiveawaySystem(client) {
  client.once("clientReady", () => {
    hydrateGiveawayTimers(client);
  });

  client.on("interactionCreate", async (interaction) => {
    try {
      if (interaction.isButton() && interaction.customId === PANEL_BUTTON_ID) {
        await handlePanelButton(interaction);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId === CREATE_MODAL_ID) {
        await handleCreateModal(interaction);
        return;
      }

      if (
        interaction.isButton() &&
        interaction.customId.startsWith(ENTER_BUTTON_PREFIX)
      ) {
        await handleEnterButton(interaction);
      }
    } catch (error) {
      console.error("Erro ao processar interacao de sorteio:", error);

      if (!interaction.isRepliable() || interaction.replied || interaction.deferred) {
        return;
      }

      await interaction.reply({
        content: "Nao foi possivel processar esta acao de sorteio agora.",
        flags: MessageFlags.Ephemeral,
      });
    }
  });
}

module.exports = {
  getGiveawayPanelChannelId,
  getGiveawayPublicChannelId,
  registerGiveawaySystem,
  upsertGiveawayPanelMessage,
};
