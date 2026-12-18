import { Client, GatewayIntentBits, Partials, EmbedBuilder } from "discord.js";

const token = process.env.DISCORD_BOT_TOKEN;

if (!token) {
  throw new Error("Missing required environment variable: DISCORD_BOT_TOKEN");
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

const PREFIX = "?";

const DAILY_CHECK_CHANNEL_ID = "1582612423368638675";
const DAILY_CHECK_FUNCTION_URL = "https://ruxnqwkcjfxokzsdocns.supabase.co/functions/v1/discord-daily-activity";

async function forwardDailyReaction(reaction, user, type) {
  if (user.bot || reaction.emoji.name !== "✅") return;
  try {
    if (reaction.partial) await reaction.fetch();
    if (reaction.message.partial) await reaction.message.fetch();
    const message = reaction.message;
    if (!message.guild || message.channelId !== DAILY_CHECK_CHANNEL_ID) return;
    const response = await fetch(DAILY_CHECK_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-daily-check-event": "gateway-reaction",
        "x-discord-bot-token": token,
      },
      body: JSON.stringify({
        type,
        guild_id: message.guildId,
        channel_id: message.channelId,
        message_id: message.id,
        user: {
          id: user.id,
          username: user.username,
          global_name: user.globalName,
          bot: user.bot,
        },
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Daily Activity event endpoint ${response.status}: ${detail.slice(0, 250)}`);
    }
    const result = await response.json();
    if (result.logged || result.removed) {
      console.log(`Daily Activity ${type} processed for ${user.id}`);
    }
  } catch (error) {
    console.error("Failed to forward Daily Activity reaction:", error);
  }
}

client.on("messageReactionAdd", (reaction, user) => {
  void forwardDailyReaction(reaction, user, "reaction_add");
});
client.on("messageReactionRemove", (reaction, user) => {
  void forwardDailyReaction(reaction, user, "reaction_remove");
});


const UNAVAILABLE = "Discord Belum Tersedia, Kami Developer sedang membuatnya";

client.once("ready", async () => {
  console.log(`Prefix bot online as ${client.user.tag}`);
  try {
    const guildId = process.env.DISCORD_GUILD_ID || client.guilds.cache.first()?.id;
    if (!guildId) throw new Error("Bot belum berada di server untuk mendaftarkan slash command.");
    const commands = [
      { name: "verify", description: "Tautkan akun Roblox dan sinkronkan role otomatis", options: [
        { type: 3, name: "username", description: "Username Roblox", required: true }
      ] },
      { name: "update", description: "Perbarui sinkronisasi akun Roblox Anda", options: [
        { type: 3, name: "username", description: "Username Roblox yang sudah tertaut (opsional)", required: false }
      ] },
      { name: "bind", description: "Hubungkan Roblox Group dengan role Discord", options: [
        { type: 3, name: "group_id", description: "ID Roblox Group", required: true },
        { type: 3, name: "mode", description: "Pilih metode binding", required: true, choices: [
          { name: "Choose Specific Role", value: "choose_specific_role" },
          { name: "Bind All Current and Future Group Roles", value: "bind_all_current_future_group_roles" }
        ] },
        { type: 8, name: "discord_role", description: "Role Discord untuk semua anggota group (khusus Choose Specific Role)", required: false }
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
    for (const legacyName of ["bindgroup", "bindmode", "bindrole"]) {
      const legacy = existing.find(item => item.name === legacyName);
      if (legacy) {
        await client.application.commands.delete(legacy.id, guildId);
        console.log(`Removed legacy slash command /${legacyName}`);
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
