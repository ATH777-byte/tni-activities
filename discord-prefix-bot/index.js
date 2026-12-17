import { Client, GatewayIntentBits, EmbedBuilder } from "discord.js";

const token = process.env.DISCORD_BOT_TOKEN;

if (!token) {
  throw new Error("Missing required environment variable: DISCORD_BOT_TOKEN");
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const PREFIX = "?";
const UNAVAILABLE = "Discord Belum Tersedia, Kami Developer sedang membuatnya";

client.once("ready", async () => {
  console.log(`Prefix bot online as ${client.user.tag}`);
  try {
    const guildId = process.env.DISCORD_GUILD_ID || client.guilds.cache.first()?.id;
    if (!guildId) throw new Error("Bot belum berada di server untuk mendaftarkan slash command.");
    const commands = [
      { name: "verify", description: "Verifikasi akun Roblox milik Anda", options: [
        { type: 3, name: "username", description: "Username Roblox (opsional jika akun sudah tertaut)", required: false },
        { type: 3, name: "code", description: "Kode dari deskripsi profil Roblox (isi pada langkah kedua)", required: false }
      ] },
      { name: "update", description: "Perbarui sinkronisasi akun Roblox Anda", options: [
        { type: 3, name: "username", description: "Username Roblox yang sudah tertaut (opsional)", required: false }
      ] },
      { name: "bindgroup", description: "Hubungkan Roblox Group ke server Discord", options: [
        { type: 3, name: "group_id", description: "ID Roblox Group", required: true }
      ] },
      { name: "bindmode", description: "Atur mode sinkronisasi role Roblox", options: [
        { type: 3, name: "mode", description: "Pilih mode binding", required: true, choices: [
          { name: "Choose Specific Role", value: "choose_specific_role" },
          { name: "Bind All Current and Future Group Roles", value: "bind_all_current_future_group_roles" }
        ] }
      ] },
      { name: "bindrole", description: "Hubungkan rank Roblox tertentu ke role Discord", options: [
        { type: 3, name: "roblox_role", description: "Pilih rank Roblox", required: true, autocomplete: true },
        { type: 8, name: "discord_role", description: "Pilih role Discord", required: true }
      ] },
      { name: "bindsync", description: "Sinkronkan ulang role seluruh akun Roblox terverifikasi" }
    ];
    const existing = await client.application.commands.fetch({ guildId });
    for (const command of commands) {
      const current = existing.find(item => item.name === command.name);
      if (!current) {
        await client.application.commands.create(command, guildId);
        console.log(`Registered slash command /${command.name}`);
      } else {
        await client.application.commands.edit(current.id, command, guildId);
        console.log(`Updated slash command /${command.name}`);
      }
    }
  } catch (error) {
    console.error("Failed to register Roblox binding slash commands:", error);
  }
});

client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.guild || !message.content.startsWith(PREFIX)) {
    return;
  }

  const [rawCommand] = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = rawCommand?.toLowerCase();
  if (!command) return;

  try {
    switch (command) {
      case "mabestni":
        await message.reply({
          content: "Komunitas Mabes TNI:\nhttps://discord.gg/pUqbRUKZB",
          allowedMentions: { repliedUser: false },
        });
        break;

      case "tnial":
        await message.reply({
          content: "Komunitas TNI Angkatan Laut:\nhttps://discord.gg/WqmC3pM9h",
          allowedMentions: { repliedUser: false },
        });
        break;

      case "tniad":
      case "tniau":
        await message.reply({
          content: UNAVAILABLE,
          allowedMentions: { repliedUser: false },
        });
        break;

      case "pemerintahan":
        await message.reply({
          content: "Komunitas Pemerintahan:\nhttps://discord.gg/e4mvsQzgm",
          allowedMentions: { repliedUser: false },
        });
        break;

      default:
        break;
    }
  } catch (error) {
    console.error(`Failed to process prefix command ?${command}:`, error);
  }
});

client.on("error", (error) => {
  console.error("Discord client error:", error);
});

process.on("unhandledRejection", (error) => {
  console.error("Unhandled promise rejection:", error);
});

await client.login(token);
