function formatTimestamp(date) {
  return date.toISOString().replace("T", " ").replace("Z", " UTC");
}

function describeEmbed(embed) {
  const parts = [];

  if (embed.title) {
    parts.push(`Titulo: ${embed.title}`);
  }

  if (embed.description) {
    parts.push(`Descricao: ${embed.description}`);
  }

  if (embed.url) {
    parts.push(`URL: ${embed.url}`);
  }

  return parts.join(" | ") || "[Embed sem texto]";
}

function describeMessage(message) {
  const parts = [];

  if (message.content) {
    parts.push(message.content);
  }

  if (message.attachments.size > 0) {
    parts.push(
      `Anexos: ${message.attachments.map((attachment) => attachment.url).join(", ")}`
    );
  }

  if (message.embeds.length > 0) {
    parts.push(
      `Embeds: ${message.embeds.map((embed) => describeEmbed(embed)).join(" || ")}`
    );
  }

  if (!parts.length) {
    parts.push("[Mensagem sem conteudo de texto]");
  }

  return parts.join("\n");
}

async function fetchAllMessages(channel) {
  const allMessages = [];
  let before;

  while (true) {
    const batch = await channel.messages.fetch({
      limit: 100,
      before,
    });

    if (!batch.size) {
      break;
    }

    allMessages.push(...batch.values());
    before = batch.last().id;

    if (batch.size < 100) {
      break;
    }
  }

  return allMessages.sort((left, right) => {
    return left.createdTimestamp - right.createdTimestamp;
  });
}

function buildTranscriptText(channel, messages, metadata) {
  const header = [
    `Servidor: ${metadata.guildName}`,
    `Canal: #${channel.name}`,
    `Tipo: ${metadata.ticketType}`,
    `Dono do ticket: ${metadata.ownerTag} (${metadata.ownerId})`,
    `Fechado por: ${metadata.closedByTag} (${metadata.closedById})`,
    `Gerado em: ${formatTimestamp(new Date())}`,
    "",
    "================ TRANSCRICAO ================",
    "",
  ];

  const body = messages.flatMap((message) => {
    const authorTag = message.author?.tag || message.author?.username || "Sistema";
    const authorId = message.author?.id || "desconhecido";

    return [
      `[${formatTimestamp(message.createdAt)}] ${authorTag} (${authorId})`,
      describeMessage(message),
      "",
    ];
  });

  return header.concat(body).join("\n");
}

async function createTranscriptData(channel, metadata) {
  const messages = await fetchAllMessages(channel);
  const text = buildTranscriptText(channel, messages, metadata);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `transcricao-${channel.name}-${stamp}.txt`;

  return {
    buffer: Buffer.from(text, "utf8"),
    fileName,
  };
}

module.exports = {
  createTranscriptData,
};
