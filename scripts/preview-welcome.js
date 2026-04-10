require("dotenv").config();

const { buildWelcomeEmbed } = require("../src/memberNotifications");

const mockMember = {
  id: "663124279285514269",
  displayName: "Fernandinho",
  user: {
    globalName: "Fernandinho",
    username: "Fernandinho",
    displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
  },
  guild: {
    name: process.env.COMMUNITY_NAME || "PlayBoy",
    iconURL: () => "https://cdn.discordapp.com/embed/avatars/1.png",
  },
  toString() {
    return "@Fernandinho";
  },
  displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
};

const embed = buildWelcomeEmbed(mockMember).toJSON();

console.log(JSON.stringify(embed, null, 2));
