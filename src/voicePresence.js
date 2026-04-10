const {
  NetworkingStatusCode,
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
const READY_TIMEOUT_MS = 30_000;
const DISCONNECT_RECOVERY_TIMEOUT_MS = 5_000;

function getVoiceChannelId() {
  return getEnvValue("VOICE_CHANNEL_ID") || DEFAULT_VOICE_CHANNEL_ID;
}

function isVoiceChannel(channel) {
  return (
    channel?.type === ChannelType.GuildVoice ||
    channel?.type === ChannelType.GuildStageVoice
  );
}

function getVoiceRuntime(client) {
  if (!client.__playboyVoiceRuntime) {
    client.__playboyVoiceRuntime = {
      connectPromise: null,
      reconnectTimer: null,
    };
  }

  return client.__playboyVoiceRuntime;
}

function clearReconnect(client) {
  const runtime = getVoiceRuntime(client);

  if (runtime.reconnectTimer) {
    clearTimeout(runtime.reconnectTimer);
    runtime.reconnectTimer = null;
  }
}

function scheduleReconnect(client, reason) {
  const runtime = getVoiceRuntime(client);

  if (runtime.reconnectTimer) {
    return;
  }

  runtime.reconnectTimer = setTimeout(() => {
    runtime.reconnectTimer = null;
    void ensureVoicePresence(client, reason);
  }, REJOIN_DELAY_MS);

  runtime.reconnectTimer.unref?.();
}

function isVoiceChannelFull(channel) {
  return Boolean(
    channel?.full ||
      (channel?.userLimit > 0 && channel.members.size >= channel.userLimit)
  );
}

function getNetworkingStatusName(connection) {
  const code = connection.state.networking?.state?.code;

  if (typeof code !== "number") {
    return "Unavailable";
  }

  return NetworkingStatusCode[code] || `Unknown (${code})`;
}

function describeConnectionState(connection) {
  return `status=${connection.state.status}, networking=${getNetworkingStatusName(
    connection
  )}`;
}

function getConnectionTimeoutHint(connection, channel) {
  const networkingCode = connection.state.networking?.state?.code;

  if (networkingCode === NetworkingStatusCode.UdpHandshaking) {
    return (
      " O handshake UDP nao terminou. Em algumas hospedagens sem suporte a UDP/voice do Discord, " +
      "a conexao nunca chega em Ready."
    );
  }

  if (isVoiceChannelFull(channel)) {
    return " A call parece estar lotada para novas conexoes.";
  }

  return "";
}

function updateConnectionContext(connection, client, channel, reason) {
  connection.__playboyVoiceContext = {
    channelId: channel.id,
    channelName: channel.name,
    client,
    reason,
  };
}

function bindConnectionEvents(connection, client) {
  if (connection.__playboyVoiceBound) {
    return;
  }

  connection.__playboyVoiceBound = true;

  connection.on(VoiceConnectionStatus.Ready, () => {
    const context = connection.__playboyVoiceContext || {};

    clearReconnect(client);

    console.log(
      `Bot conectado na call ${context.channelName || connection.joinConfig.channelId} (${context.channelId || connection.joinConfig.channelId}) [motivo: ${context.reason || "unknown"}].`
    );
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(
          connection,
          VoiceConnectionStatus.Signalling,
          DISCONNECT_RECOVERY_TIMEOUT_MS
        ),
        entersState(
          connection,
          VoiceConnectionStatus.Connecting,
          DISCONNECT_RECOVERY_TIMEOUT_MS
        ),
      ]);
    } catch {
      if (connection.state.status !== VoiceConnectionStatus.Destroyed) {
        connection.destroy();
      }

      scheduleReconnect(client, "disconnected");
    }
  });

  connection.on(VoiceConnectionStatus.Destroyed, () => {
    scheduleReconnect(client, "destroyed");
  });

  connection.on("error", (error) => {
    console.error(
      `Erro na conexao de voz (${describeConnectionState(connection)}):`,
      error
    );
  });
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

async function ensureVoicePresenceInternal(client, reason = "startup") {
  if (!client.user) {
    return null;
  }

  clearReconnect(client);

  const channel = await fetchTargetVoiceChannel(client);

  if (!channel) {
    return null;
  }

  const botMember =
    channel.guild.members.me ||
    (await channel.guild.members.fetchMe().catch(() => null));

  const permissions = channel.permissionsFor(botMember);
  const isAlreadyInTargetChannel = botMember?.voice?.channelId === channel.id;

  if (
    !permissions?.has(PermissionFlagsBits.ViewChannel) ||
    !permissions.has(PermissionFlagsBits.Connect)
  ) {
    console.warn(
      `Sem permissao para conectar no canal de voz ${channel.name} (${channel.id}).`
    );
    return null;
  }

  if (
    !isAlreadyInTargetChannel &&
    isVoiceChannelFull(channel) &&
    !permissions.has(PermissionFlagsBits.MoveMembers)
  ) {
    console.warn(
      `A call ${channel.name} (${channel.id}) esta lotada e o bot nao tem permissao para ignorar o limite de usuarios.`
    );
    return null;
  }

  const existingConnection = getVoiceConnection(channel.guild.id);

  if (
    existingConnection &&
    existingConnection.joinConfig.channelId === channel.id &&
    existingConnection.state.status === VoiceConnectionStatus.Ready
  ) {
    updateConnectionContext(existingConnection, client, channel, reason);
    clearReconnect(client);
    return existingConnection;
  }

  if (
    existingConnection &&
    existingConnection.joinConfig.channelId !== channel.id &&
    existingConnection.state.status !== VoiceConnectionStatus.Destroyed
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

  updateConnectionContext(connection, client, channel, reason);
  bindConnectionEvents(connection, client);

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, READY_TIMEOUT_MS);
  } catch (error) {
    console.error(
      `Falha ao conectar o bot na call configurada (${describeConnectionState(connection)}).${getConnectionTimeoutHint(connection, channel)}`,
      error
    );

    if (connection.state.status !== VoiceConnectionStatus.Destroyed) {
      connection.destroy();
    }

    scheduleReconnect(client, "ready-timeout");
    return null;
  }

  clearReconnect(client);

  return connection;
}

async function ensureVoicePresence(client, reason = "startup") {
  const runtime = getVoiceRuntime(client);

  if (runtime.connectPromise) {
    return runtime.connectPromise;
  }

  runtime.connectPromise = ensureVoicePresenceInternal(client, reason).finally(
    () => {
      runtime.connectPromise = null;
    }
  );

  return runtime.connectPromise;
}

function registerVoicePresence(client) {
  client.once("clientReady", () => {
    void ensureVoicePresence(client, "client-ready");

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
