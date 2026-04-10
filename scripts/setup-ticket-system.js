require("dotenv").config();

const path = require("path");
const {
  ChannelType,
  Client,
  GatewayIntentBits,
  PermissionsBitField,
} = require("discord.js");
const { getEnvArray, getEnvValue } = require("../src/config");
const { updateEnvFile } = require("../src/envFile");
const { upsertTicketPanelMessage } = require("../src/ticketSystem");

const SERVICE_CATEGORY_NAME = "CENTRAL DE TICKETS";
const PANEL_CHANNEL_NAME = "abrir-ticket";
const LOG_CHANNEL_NAME = "ticket-logs";
const TYPE_CATEGORY_NAMES = {
  parceria: "TICKETS | PARCERIA",
  duvidas: "TICKETS | DUVIDAS",
  minecraft: "TICKETS | MINECRAFT",
};

async function resolveGuild(client) {
  const candidateChannelIds = [
    getEnvValue("WELCOME_CHANNEL_ID"),
    getEnvValue("LEAVE_CHANNEL_ID"),
    getEnvValue("TICKET_PANEL_CHANNEL_ID"),
    getEnvValue("TICKET_LOG_CHANNEL_ID"),
  ].filter(Boolean);

  for (const channelId of candidateChannelIds) {
    const channel = await client.channels.fetch(channelId).catch(() => null);

    if (channel?.guild) {
      return channel.guild;
    }
  }

  return client.guilds.cache.first() || null;
}

function getDetectedAdminRoleIds(guild) {
  const configuredRoleIds = getEnvArray("TICKET_ADMIN_ROLE_IDS");

  if (configuredRoleIds.length) {
    return configuredRoleIds;
  }

  return guild.roles.cache
    .filter((role) => {
      if (role.id === guild.roles.everyone.id) {
        return false;
      }

      return (
        role.permissions.has(PermissionsBitField.Flags.Administrator) ||
        role.permissions.has(PermissionsBitField.Flags.ManageChannels)
      );
    })
    .map((role) => role.id);
}

function buildPrivateOverwrites(guild, botUserId, adminRoleIds) {
  const overwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionsBitField.Flags.ViewChannel],
    },
    {
      id: botUserId,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
        PermissionsBitField.Flags.ManageChannels,
      ],
    },
  ];

  for (const roleId of adminRoleIds) {
    overwrites.push({
      id: roleId,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
        PermissionsBitField.Flags.ManageChannels,
      ],
    });
  }

  return overwrites;
}

async function ensureCategoryByName(guild, name) {
  const existing = guild.channels.cache.find((channel) => {
    return channel.type === ChannelType.GuildCategory && channel.name === name;
  });

  if (existing) {
    return existing;
  }

  return guild.channels.create({
    name,
    type: ChannelType.GuildCategory,
  });
}

async function ensureTextChannel({
  guild,
  name,
  parentId,
  permissionOverwrites,
  existingChannelId,
}) {
  if (existingChannelId) {
    const existingById = await guild.channels.fetch(existingChannelId).catch(() => null);

    if (existingById?.type === ChannelType.GuildText) {
      return existingById;
    }
  }

  const existingByName = guild.channels.cache.find((channel) => {
    return (
      channel.type === ChannelType.GuildText &&
      channel.name === name &&
      channel.parentId === parentId
    );
  });

  if (existingByName) {
    return existingByName;
  }

  return guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: parentId,
    permissionOverwrites,
  });
}

async function main() {
  const token = getEnvValue("DISCORD_TOKEN");

  if (!token) {
    throw new Error("Defina DISCORD_TOKEN no arquivo .env antes de continuar.");
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  await client.login(token);

  const guild = await resolveGuild(client);

  if (!guild) {
    throw new Error(
      "Nao foi possivel identificar o servidor. Preencha WELCOME_CHANNEL_ID ou outro canal ja existente no .env."
    );
  }

  const adminRoleIds = getDetectedAdminRoleIds(guild);
  const serviceCategory = await ensureCategoryByName(guild, SERVICE_CATEGORY_NAME);
  const logOverwrites = buildPrivateOverwrites(
    guild,
    client.user.id,
    adminRoleIds
  );

  const panelChannel = await ensureTextChannel({
    guild,
    name: PANEL_CHANNEL_NAME,
    parentId: serviceCategory.id,
    permissionOverwrites: [],
    existingChannelId: getEnvValue("TICKET_PANEL_CHANNEL_ID"),
  });

  const logChannel = await ensureTextChannel({
    guild,
    name: LOG_CHANNEL_NAME,
    parentId: serviceCategory.id,
    permissionOverwrites: logOverwrites,
    existingChannelId: getEnvValue("TICKET_LOG_CHANNEL_ID"),
  });

  const parceriaCategory = await ensureCategoryByName(
    guild,
    TYPE_CATEGORY_NAMES.parceria
  );
  const duvidasCategory = await ensureCategoryByName(
    guild,
    TYPE_CATEGORY_NAMES.duvidas
  );
  const minecraftCategory = await ensureCategoryByName(
    guild,
    TYPE_CATEGORY_NAMES.minecraft
  );

  const panelMessage = await upsertTicketPanelMessage(panelChannel);

  updateEnvFile(path.resolve(__dirname, "..", ".env"), {
    TICKET_PANEL_CHANNEL_ID: panelChannel.id,
    TICKET_PANEL_MESSAGE_ID: panelMessage.id,
    TICKET_LOG_CHANNEL_ID: logChannel.id,
    TICKET_CATEGORY_PARTNERSHIP_ID: parceriaCategory.id,
    TICKET_CATEGORY_DUVIDAS_ID: duvidasCategory.id,
    TICKET_CATEGORY_MINECRAFT_ID: minecraftCategory.id,
    TICKET_ADMIN_ROLE_IDS: adminRoleIds.join(","),
  });

  console.log(`Servidor configurado: ${guild.name}`);
  console.log(`Canal do painel: #${panelChannel.name} (${panelChannel.id})`);
  console.log(`Canal de logs: #${logChannel.name} (${logChannel.id})`);
  console.log(
    `Categorias: parceria=${parceriaCategory.id}, duvidas=${duvidasCategory.id}, minecraft=${minecraftCategory.id}`
  );
  console.log(`Painel publicado com a mensagem ${panelMessage.id}`);
  console.log(
    `Perfis administrativos vinculados: ${adminRoleIds.length || 0} role(s).`
  );

  await client.destroy();
}

main().catch((error) => {
  console.error("Falha ao configurar o sistema de tickets:", error);
  process.exit(1);
});
