require("dotenv").config();

const { buildFarewellEmbed } = require("../src/memberNotifications");

const mockMember = {
  id: "663124279285514269",
  displayName: "Fernandinho",
  user: {
    globalName: "Fernandinho",
    username: "fernandobe",
    displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
  },
  guild: {
    name: process.env.COMMUNITY_NAME || "PlayBoy",
    iconURL: () => "https://cdn.discordapp.com/embed/avatars/1.png",
  },
  displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
};

const embed = buildFarewellEmbed(mockMember).toJSON();

console.log(JSON.stringify(embed, null, 2));
