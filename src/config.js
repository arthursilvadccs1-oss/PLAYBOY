function getEnvValue(name) {
  const value = process.env[name]?.trim();

  if (!value || value.startsWith("cole_")) {
    return "";
  }

  return value;
}

function getEnvArray(name) {
  return getEnvValue(name)
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function getCommunityName(guild) {
  return getEnvValue("COMMUNITY_NAME") || guild?.name || "PlayBoy";
}

function getFooterText(communityName) {
  return `${communityName} Community | Todos os direitos reservados.`;
}

module.exports = {
  getCommunityName,
  getEnvArray,
  getEnvValue,
  getFooterText,
};
