const {
  VoiceConnectionStatus,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
} = require("@discordjs/voice");
const {
  ChannelType,
  PermissionFlagsBits,
} = require("discord.js");
const { getEnvValue } = require("./config");

const DEFAULT_VOICE_CHANNEL_ID = "1450130455641722991";
const REJOIN_DELAY_MS = 5_000;
const KEEP_ALIVE_INTERVAL_MS = 60_000;

function getVoiceChannelId() {
  return getEnvValue("VOICE_CHANNEL_ID") || DEFAULT_VOICE_CHANNEL_ID;
}

function isVoiceChannel(channel) {
  return (
    channel?.type === ChannelType.GuildVoice ||
    channel?.type === ChannelType.GuildStageVoice
  );
}

function scheduleReconnect(client, reason) {
  setTimeout(() => {
    void ensureVoicePresence(client, reason);
  }, REJOIN_DELAY_MS);
}

async function fetchTargetVoiceChannel(client) {
  const channelId = getVoiceChannelId();

  if (!channelId) {
    return null;
  }

  const channel = await client.channels.fetch(channelId).catch(() => null);

  if (!isVoiceChannel(channel)) {
    console.warn(
      `O canal de voz configurado (${channelId}) nao foi encontrado ou nao e um canal de voz valido.`
    );
    return null;
  }

  return channel;
}

async function ensureVoicePresence(client, reason = "startup") {
  if (!client.user) {
    return null;
  }

  const channel = await fetchTargetVoiceChannel(client);

  if (!channel) {
    return null;
  }

  const botMember =
    channel.guild.members.me ||
    (await channel.guild.members.fetchMe().catch(() => null));

  const permissions = channel.permissionsFor(botMember);

  if (
    !permissions?.has(PermissionFlagsBits.ViewChannel) ||
    !permissions.has(PermissionFlagsBits.Connect)
  ) {
    console.warn(
      `Sem permissao para conectar no canal de voz ${channel.name} (${channel.id}).`
    );
    return null;
  }

  const existingConnection = getVoiceConnection(channel.guild.id);
  const existingChannelId = botMember?.voice?.channelId;

  if (
    existingConnection &&
    existingConnection.joinConfig.channelId === channel.id &&
    existingChannelId === channel.id &&
    existingConnection.state.status !== VoiceConnectionStatus.Destroyed
  ) {
    return existingConnection;
  }

  if (
    existingConnection &&
    existingConnection.joinConfig.channelId !== channel.id
  ) {
    existingConnection.destroy();
  }

  const connection = joinVoiceChannel({
    adapterCreator: channel.guild.voiceAdapterCreator,
    channelId: channel.id,
    guildId: channel.guild.id,
    selfDeaf: true,
    selfMute: false,
  });

  if (!connection.__playboyVoiceBound) {
    connection.__playboyVoiceBound = true;

    connection.on(VoiceConnectionStatus.Ready, () => {
      console.log(
        `Bot conectado na call ${channel.name} (${channel.id}) [motivo: ${reason}].`
      );
    });

    connection.on(VoiceConnectionStatus.Disconnected, () => {
      scheduleReconnect(client, "disconnected");
    });

    connection.on(VoiceConnectionStatus.Destroyed, () => {
      scheduleReconnect(client, "destroyed");
    });

    connection.on("error", (error) => {
      console.error("Erro na conexao de voz:", error);
      scheduleReconnect(client, "error");
    });
  }

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
  } catch (error) {
    console.error("Falha ao conectar o bot na call configurada:", error);
    connection.destroy();
    scheduleReconnect(client, "ready-timeout");
    return null;
  }

  return connection;
}

function registerVoicePresence(client) {
  client.once("clientReady", async () => {
    await ensureVoicePresence(client, "client-ready");

    const timer = setInterval(() => {
      void ensureVoicePresence(client, "keep-alive");
    }, KEEP_ALIVE_INTERVAL_MS);

    timer.unref?.();
  });

  client.on("voiceStateUpdate", async (oldState, newState) => {
    const botId = client.user?.id;

    if (!botId) {
      return;
    }

    if (oldState.id !== botId && newState.id !== botId) {
      return;
    }

    const targetChannelId = getVoiceChannelId();
    const currentChannelId = newState.channelId || oldState.channelId;

    if (currentChannelId !== targetChannelId) {
      scheduleReconnect(client, "voice-state-update");
    }
  });
}

module.exports = {
  getVoiceChannelId,
  registerVoicePresence,
};
