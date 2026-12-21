import { Client, GatewayIntentBits, Partials, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder, ChannelType, PermissionFlagsBits } from "discord.js";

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
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildEmojisAndStickers,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember],
});

const PREFIX = "?";

const SERVER_CONFIGS = {
  "1540961131986681886": {
    dailyCheckChannelId: "1582612423368638675",
    highRankRoleId: "1546156082034901133",
    ticketPanelChannelId: null,
    ticketParentCategoryIds: ["1565182243012350012", "1583217765555372218"]
  },
  "1583746648100569090": {
    dailyCheckChannelId: "1583746649484689462",
    dailyCheckLogChannelId: "1583877815403810958",
    auditLogChannelId: "1583896962640519350",
    highRankRoleId: "1583746648599830652",
    welcomeChannelId: "1583746649296216121",
    goodbyeChannelId: "1583746649296216122",
    ticketPanelChannelId: null,
    ticketParentCategoryIds: ["1583746650101387364"]
  }
};
const ALLOWED_GUILD_IDS = new Set(Object.keys(SERVER_CONFIGS));
function getGuildConfig(guildId) {
  return SERVER_CONFIGS[guildId] || null;
}
function getHighRankRoleId(guildId) {
  return getGuildConfig(guildId)?.highRankRoleId || null;
}
const TICKET_CATEGORIES = [
  { label: "Bantuan / Support", value: "support", description: "Bantuan terkait server atau layanan", emoji: "🛟" },
  { label: "Pengaduan", value: "pengaduan", description: "Sampaikan pengaduan kepada High Rank", emoji: "📣" },
  { label: "Pelaporan Anggota", value: "pelaporan", description: "Laporkan masalah terkait anggota", emoji: "📝" },
  { label: "Permintaan Kerja Sama", value: "kerja-sama", description: "Ajukan permintaan kerja sama", emoji: "🤝" },
  { label: "Permohonan Perusahaan", value: "permohonan-perusahaan", description: "Ajukan permohonan perusahaan atau organisasi", emoji: "🏢" },
  { label: "Lainnya", value: "lainnya", description: "Keperluan lain", emoji: "🗂️" }
];
const DAILY_CHECK_FUNCTION_URL = "https://ruxnqwkcjfxokzsdocns.supabase.co/functions/v1/discord-daily-activity";
const ROBLOX_COMMAND_BRIDGE_URL = "https://ruxnqwkcjfxokzsdocns.supabase.co/functions/v1/discord-interactions/roblox/discord-command";

async function forwardDailyReaction(reaction, user, type) {
  if (user.bot || reaction.emoji.name !== "✅") return;
  try {
    if (reaction.partial) await reaction.fetch();
    if (reaction.message.partial) await reaction.message.fetch();
    const message = reaction.message;
    if (!message.guild || !ALLOWED_GUILD_IDS.has(message.guildId)) return;
    const guildConfig = getGuildConfig(message.guildId);
    if (!guildConfig || message.channelId !== guildConfig.dailyCheckChannelId) return;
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
      if (guildConfig.dailyCheckLogChannelId) {
        const logChannel = message.guild.channels.cache.get(guildConfig.dailyCheckLogChannelId)
          || await message.guild.channels.fetch(guildConfig.dailyCheckLogChannelId).catch(() => null);
        if (logChannel?.isTextBased() && logChannel.send) {
          const memberName = await getReadableMemberName(message.guild, user.id);
          const actionLabel = type === "reaction_add" ? "Daily Activity ditandai selesai" : "Tanda Daily Activity dibatalkan";
          const logEmbed = new EmbedBuilder()
            .setColor(type === "reaction_add" ? 0x2e8b57 : 0x8b6b2e)
            .setTitle("DAILY ACTIVITIES  /  ACTIVITY LOG")
            .setDescription([
              "**ANGGOTA**  /  " + memberName,
              "**USERNAME**  /  @" + user.username,
              "**AKSI**  /  " + actionLabel,
              "**CHANNEL**  /  " + message.channel.toString(),
              "**PESAN**  /  [Buka pesan Daily Activities](" + message.url + ")"
            ].join("\n"))
            .setTimestamp();
          await logChannel.send({ embeds: [logEmbed], allowedMentions: { parse: [] } });
        } else {
          console.error("Daily Activity log channel is unavailable or not text-based:", guildConfig.dailyCheckLogChannelId);
        }
      }
    }
  } catch (error) {
    console.error("Failed to forward Daily Activity reaction:", error);
  }
}


function clipLog(value, max = 900) {
  const text = String(value ?? "").replace(/\\r/g, "").trim();
  if (!text) return "(kosong)";
  return text.length > max ? text.slice(0, max - 3) + "..." : text;
}

const recentAuditMessages = new Map();
const AUDIT_MESSAGE_CACHE_LIMIT = 2500;

function rememberAuditMessage(message) {
  if (!message?.guild || !message.author || message.author.bot) return;
  const config = getGuildConfig(message.guildId);
  if (!config?.auditLogChannelId || message.channelId === config.auditLogChannelId) return;
  recentAuditMessages.set(message.id, {
    guildId: message.guildId,
    authorId: message.author.id,
    authorTag: message.author.username,
    authorName: message.member?.displayName || message.author.globalName || message.author.username,
    channelId: message.channelId,
    channelName: message.channel?.name || "Channel tidak diketahui",
    content: message.content || "",
    attachments: [...(message.attachments?.values?.() || [])].map(a => a.url),
    createdTimestamp: message.createdTimestamp
  });
  if (recentAuditMessages.size > AUDIT_MESSAGE_CACHE_LIMIT) {
    const oldest = recentAuditMessages.keys().next().value;
    recentAuditMessages.delete(oldest);
  }
}

async function sendAuditLog(guild, title, description, color = 0x4b5563, fields = []) {
  const config = getGuildConfig(guild?.id);
  if (!config?.auditLogChannelId) return;
  try {
    const channel = guild.channels.cache.get(config.auditLogChannelId)
      || await guild.channels.fetch(config.auditLogChannelId).catch(() => null);
    if (!channel?.isTextBased() || !channel.send) {
      console.error("Audit log channel unavailable:", config.auditLogChannelId);
      return;
    }
    const normalizedDescription = String(description ?? "").replace(/\\n/g, "\n");
    const embed = new EmbedBuilder()
      .setColor(color)
      .setAuthor({ name: guild.name + "  /  SECURITY & ACTIVITY CENTER" })
      .setTitle("SERVER AUDIT  •  " + clipLog(title, 220))
      .setDescription(clipLog(normalizedDescription, 3900))
      .addFields(fields.slice(0, 10).map(field => ({
        name: clipLog(field.name, 250),
        value: clipLog(String(field.value ?? "").replace(/\\n/g, "\n"), 1024),
        inline: Boolean(field.inline)
      })))
      .setFooter({ text: "NGI  •  SERVER ACTIVITY LOG  •  " + guild.name })
      .setTimestamp();
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    console.error("Failed to write server audit log:", error);
  }
}

function auditMemberLabel(member) {
  return member?.user
    ? (member.displayName || member.user.globalName || member.user.username) + " (@" + member.user.username + ")"
    : "Identitas pengguna tidak tersedia";
}

client.on("messageCreate", message => {
  if (!message.guild || message.author.bot || !getGuildConfig(message.guildId)?.auditLogChannelId) return;
  if (message.channelId === getGuildConfig(message.guildId).auditLogChannelId) return;
  rememberAuditMessage(message);
  void sendAuditLog(message.guild, "PESAN BARU DITERIMA",
    "**INFORMASI PENGIRIM**\n" + auditMemberLabel({ user: message.author, displayName: message.member?.displayName }) +
    "\n\n**LOKASI PESAN**\n" + message.channel.toString() +
    "\n\n**ISI PESAN**\n" + clipLog(message.content || (message.attachments.size ? "Pesan berisi lampiran tanpa teks." : "Pesan tanpa teks."), 2600) +
    (message.attachments.size ? "\n\n**LAMPIRAN**\n" + [...message.attachments.values()].map(a => a.url).join("\n") : "") +
    "\n\n**WAKTU DIKIRIM**\n<t:" + Math.floor(message.createdTimestamp / 1000) + ":F>", 0x64748b);
});

client.on("messageUpdate", async (oldMessage, newMessage) => {
  try {
    if (oldMessage.partial) await oldMessage.fetch().catch(() => null);
    if (newMessage.partial) await newMessage.fetch().catch(() => null);
    if (!newMessage.guild || newMessage.author?.bot || newMessage.channelId === getGuildConfig(newMessage.guildId)?.auditLogChannelId) return;
    if (oldMessage.content === newMessage.content) return;
    await sendAuditLog(newMessage.guild, "PESAN DIEDIT",
      "**PENGGUNA**\n" + auditMemberLabel({ user: newMessage.author, displayName: newMessage.member?.displayName }) +
      "\n\n**CHANNEL**\n" + (newMessage.channel?.toString?.() || "Channel tidak tersedia") +
      "\n\n**KONTEN SEBELUM**\n" + clipLog(oldMessage.content || "Konten sebelumnya tidak tersimpan.", 1500) +
      "\n\n**KONTEN SESUDAH**\n" + clipLog(newMessage.content || "Pesan sekarang tanpa teks.", 1500) +
      "\n\n**TAUTAN PESAN**\n" + newMessage.url, 0xd6a23a);
    rememberAuditMessage(newMessage);
  } catch (error) { console.error("Message update audit failed:", error); }
});

client.on("messageDelete", async message => {
  try {
    const cached = recentAuditMessages.get(message.id);
    if (message.partial) await message.fetch().catch(() => null);
    const guild = message.guild || (cached ? client.guilds.cache.get(cached.guildId) : null);
    if (!guild || message.channelId === getGuildConfig(guild.id)?.auditLogChannelId) return;
    const authorId = message.author?.id || cached?.authorId;
    if (message.author?.bot) return;
    const authorName = message.member?.displayName || cached?.authorName || message.author?.globalName || message.author?.username;
    const authorTag = message.author?.username || cached?.authorTag;
    const channel = message.channel?.toString?.() || (cached ? "<#" + cached.channelId + ">" : "Channel tidak tersedia");
    const content = message.content || cached?.content || "";
    const attachments = [...(message.attachments?.values?.() || [])].map(a => a.url);
    const allAttachments = attachments.length ? attachments : (cached?.attachments || []);
    const contentStatus = content
      ? clipLog(content, 2600)
      : (allAttachments.length ? "Pesan berisi lampiran tanpa teks." : "Konten tidak tersimpan dalam cache sebelum pesan dihapus.");
    await sendAuditLog(guild, "PESAN DIHAPUS",
      "**INFORMASI PENULIS**\n" + (authorName ? authorName + (authorTag ? " (@" + authorTag + ")" : "") : "Identitas tidak tersedia; pesan tidak berada di cache bot.") +
      (authorId ? "\n**ID PENGGUNA:** " + authorId : "") +
      "\n\n**LOKASI PESAN**\n" + channel +
      "\n\n**KONTEN PESAN**\n" + contentStatus +
      (allAttachments.length ? "\n\n**LAMPIRAN**\n" + allAttachments.join("\n") : "") +
      (cached?.createdTimestamp ? "\n\n**WAKTU PESAN DIBUAT**\n<t:" + Math.floor(cached.createdTimestamp / 1000) + ":F>" : "") +
      "\n\n**CATATAN SISTEM**\nLog ini merekam pesan yang diterima bot sebelum penghapusan. Pesan lama sebelum bot aktif atau yang tidak masuk cache mungkin tidak memiliki konten lengkap.", 0xc65b5b);
    recentAuditMessages.delete(message.id);
  } catch (error) { console.error("Message delete audit failed:", error); }
});

client.on("messageDeleteBulk", messages => {
  const first = messages.first();
  if (!first?.guild) return;
  void sendAuditLog(first.guild, "PENGHAPUSAN PESAN SECARA MASSAL",
    "**CHANNEL TERDAMPAK**\n" + first.channel.toString() +
    "\n\n**JUMLAH PESAN DIHAPUS**\n" + messages.size +
    "\n\n**KETERANGAN**\nDiscord mengirimkan notifikasi penghapusan massal untuk pesan-pesan pada channel ini.", 0xc65b5b);
});

client.on("guildMemberAdd", member => {
  void sendAuditLog(member.guild, "ANGGOTA BERGABUNG", "**Anggota:** " + auditMemberLabel(member), 0x3b9b70);
});
client.on("guildMemberRemove", member => {
  void sendAuditLog(member.guild, "ANGGOTA KELUAR", "**Anggota:** " + auditMemberLabel(member), 0xc65b5b);
});
client.on("guildMemberUpdate", (oldMember, newMember) => {
  const memberLine = "**Anggota:** " + auditMemberLabel(newMember);
  if (oldMember.nickname !== newMember.nickname) {
    void sendAuditLog(newMember.guild, "NICKNAME ANGGOTA DIPERBARUI", memberLine, 0xd6a23a, [
      { name: "Sebelumnya", value: oldMember.nickname || "Tidak ada" },
      { name: "Sekarang", value: newMember.nickname || "Tidak ada" }
    ]);
  }

  const before = new Set(oldMember.roles.cache.keys());
  const after = new Set(newMember.roles.cache.keys());
  // Use the old member's role cache for removals: the role may already be
  // absent from the guild cache when Discord deletes it.
  const added = [...after].filter(id => !before.has(id))
    .map(id => newMember.guild.roles.cache.get(id)?.name || ("Role " + id));
  const removed = [...before].filter(id => !after.has(id))
    .map(id => oldMember.roles.cache.get(id)?.name || ("Role " + id));

  if (added.length) {
    void sendAuditLog(newMember.guild, "ROLE DITAMBAHKAN KE ANGGOTA", memberLine, 0x3b9b70, [
      { name: "Role ditambahkan", value: added.join(", ") }
    ]);
  }
  if (removed.length) {
    void sendAuditLog(newMember.guild, "ROLE DILEPAS DARI ANGGOTA", memberLine, 0xc65b5b, [
      { name: "Role dilepas", value: removed.join(", ") }
    ]);
  }

  if (oldMember.communicationDisabledUntilTimestamp !== newMember.communicationDisabledUntilTimestamp) {
    void sendAuditLog(newMember.guild, "STATUS TIMEOUT ANGGOTA DIPERBARUI", memberLine, 0xd6a23a, [
      { name: "Status", value: newMember.communicationDisabledUntil ? "Sampai " + newMember.communicationDisabledUntil.toISOString() : "Dihapus" }
    ]);
  }
});

client.on("guildBanAdd", ban => {
  void sendAuditLog(ban.guild, "ANGGOTA DIBAN", "**Pengguna:** " + (ban.user.globalName || ban.user.username) + " (@" + ban.user.username + ")\\n**Alasan:** " + (ban.reason || "Tidak dicantumkan"), 0xc65b5b);
});
client.on("guildBanRemove", ban => {
  void sendAuditLog(ban.guild, "BAN DICABUT", "**Pengguna:** " + (ban.user.globalName || ban.user.username) + " (@" + ban.user.username + ")", 0x3b9b70);
});

client.on("voiceStateUpdate", (oldState, newState) => {
  const member = newState.member || oldState.member;
  const guild = newState.guild || oldState.guild;
  if (!guild || !member) return;
  if (oldState.channelId === newState.channelId && oldState.serverMute === newState.serverMute &&
      oldState.serverDeaf === newState.serverDeaf && oldState.selfMute === newState.selfMute &&
      oldState.selfDeaf === newState.selfDeaf && oldState.streaming === newState.streaming &&
      oldState.selfVideo === newState.selfVideo) return;
  let action = "STATUS VOICE BERUBAH";
  let detail = "";
  if (!oldState.channelId && newState.channelId) { action = "MASUK VOICE"; detail = "**Channel:** " + newState.channel.toString(); }
  else if (oldState.channelId && !newState.channelId) { action = "KELUAR VOICE"; detail = "**Channel:** " + oldState.channel.toString(); }
  else if (oldState.channelId !== newState.channelId) { action = "PINDAH VOICE"; detail = "**Dari:** " + oldState.channel.toString() + "\\n**Ke:** " + newState.channel.toString(); }
  else detail = "**Mute server:** " + newState.serverMute + " • **Deaf server:** " + newState.serverDeaf +
    "\\n**Mute sendiri:** " + newState.selfMute + " • **Deaf sendiri:** " + newState.selfDeaf +
    "\\n**Kamera:** " + newState.selfVideo + " • **Streaming:** " + newState.streaming;
  void sendAuditLog(guild, action, "**Anggota:** " + auditMemberLabel(member) + "\\n" + detail, 0x64748b);
});

client.on("channelCreate", channel => {
  if (channel.guild) void sendAuditLog(channel.guild, "CHANNEL DIBUAT", "**Channel:** " + channel.toString() + "\\n**Nama:** " + channel.name + "\\n**Tipe:** " + channel.type, 0x3b9b70);
});
client.on("channelDelete", channel => {
  if (channel.guild) void sendAuditLog(channel.guild, "CHANNEL DIHAPUS", "**Nama:** " + channel.name + "\\n**ID:** " + channel.id, 0xc65b5b);
});
client.on("channelUpdate", (oldChannel, newChannel) => {
  if (!newChannel.guild) return;
  const changes = [];
  for (const key of ["name", "topic", "parentId", "nsfw", "rateLimitPerUser", "bitrate", "userLimit"]) {
    if (oldChannel[key] !== newChannel[key]) changes.push({ name: key, value: String(oldChannel[key] ?? "Tidak ada") + " → " + String(newChannel[key] ?? "Tidak ada") });
  }
  if (changes.length) void sendAuditLog(newChannel.guild, "PENGATURAN CHANNEL DIUBAH", "**Channel:** " + newChannel.toString(), 0xd6a23a, changes);
});

client.on("roleCreate", role => { void sendAuditLog(role.guild, "ROLE DIBUAT", "**Role:** " + role.name, 0x3b9b70); });
client.on("roleDelete", role => { void sendAuditLog(role.guild, "ROLE DIHAPUS", "**Role:** " + role.name, 0xc65b5b); });
client.on("roleUpdate", (oldRole, newRole) => {
  const changes = [];
  for (const key of ["name", "hexColor", "hoist", "mentionable", "position"]) {
    if (oldRole[key] !== newRole[key]) changes.push({ name: key, value: String(oldRole[key]) + " → " + String(newRole[key]) });
  }
  if (changes.length) void sendAuditLog(newRole.guild, "ROLE DIPERBARUI", "**Role:** " + newRole.name, 0xd6a23a, changes);
});

client.on("inviteCreate", invite => {
  if (invite.guild) void sendAuditLog(invite.guild, "INVITE DIBUAT", "**Kode:** " + invite.code + "\\n**Channel:** " + (invite.channel?.toString?.() || "Tidak diketahui") +
    "\\n**Pembuat:** " + (invite.inviter?.username || "Tidak diketahui"), 0x3b9b70);
});
client.on("inviteDelete", invite => {
  if (invite.guild) void sendAuditLog(invite.guild, "INVITE DIHAPUS", "**Kode:** " + invite.code + "\\n**Channel:** " + (invite.channel?.toString?.() || "Tidak diketahui"), 0xc65b5b);
});

client.on("guildEmojisUpdate", (guild, oldEmojis, newEmojis) => {
  void sendAuditLog(guild, "EMOJI SERVER DIPERBARUI", "**Emoji sebelum:** " + oldEmojis.size + "\\n**Emoji sekarang:** " + newEmojis.size, 0xd6a23a);
});
client.on("guildStickersUpdate", (guild, oldStickers, newStickers) => {
  void sendAuditLog(guild, "STICKER SERVER DIPERBARUI", "**Sticker sebelum:** " + oldStickers.size + "\\n**Sticker sekarang:** " + newStickers.size, 0xd6a23a);
});
client.on("webhookUpdate", channel => {
  if (channel.guild) void sendAuditLog(channel.guild, "WEBHOOK CHANNEL DIPERBARUI", "**Channel:** " + channel.toString(), 0xd6a23a);
});


const GREETING_BANNER_URL = "https://cdn.discordapp.com/attachments/1583122047863750837/1583892464719364296/Indonesia.jpg?ex=6b280a4e&is=6b26b8ce&hm=678ad9bc18d50a01de06452a02fb69400dd41336af6e7ef4b871e6986bfba05e";
function buildGreetingPanel({ kind, guildName, memberName, username, memberCount, avatarUrl, mention }) {
  const welcome = kind === "welcome";
  const description = welcome
    ? `Selamat datang di **${guildName}**! Halo ${mention || `**${memberName}**`}, senang kamu bergabung. Baca peraturan dan selesaikan verifikasi untuk memulai.`
    : `**${memberName}** telah meninggalkan **${guildName}**. Terima kasih telah menjadi bagian dari komunitas kami. Semoga sukses di mana pun kamu berada.`;
  return {
    flags: 1 << 15,
    components: [{
      type: 17,
      accent_color: welcome ? 0x3b82a0 : 0x555b63,
      components: [
        { type: 10, content: `**INDONESIAN ACTIVITIES  /  COMMUNITY**\n# ${welcome ? "SELAMAT DATANG" : "SAMPAI JUMPA"}\n${welcome ? "PERSONNEL ARRIVAL" : "PERSONNEL DEPARTURE"}` },
        { type: 14, divider: true, spacing: 1 },
        { type: 9, components: [{ type: 10, content: description }], accessory: { type: 11, media: { url: avatarUrl } } },
        { type: 14, divider: true, spacing: 1 },
        { type: 10, content: `**👤 ${welcome ? "ANGGOTA BARU" : "USERNAME"}**  ${username}     **🌐 ${welcome ? "TOTAL ANGGOTA" : "SISA ANGGOTA"}**  ${memberCount}` },
        { type: 12, items: [{ media: { url: "https://cdn.discordapp.com/attachments/1583122047863750837/1583892464719364296/Indonesia.jpg?ex=6b280a4e&is=6b26b8ce&hm=678ad9bc18d50a01de06452a02fb69400dd41336af6e7ef4b871e6986bfba05e" } }] },
        { type: 10, content: `-# NGI  •  ${welcome ? "WELCOME DESK" : "COMMUNITY RECORD"}  •  ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB` }
      ]
    }]
  };
}

async function getGreetingChannel(guild, channelId) {
  if (!channelId) return null;
  const channel = guild.channels.cache.get(channelId) || await guild.channels.fetch(channelId).catch(() => null);
  return channel?.isTextBased() && channel.send ? channel : null;
}

client.on("guildMemberAdd", async member => {
  const config = getGuildConfig(member.guild.id);
  if (!config?.welcomeChannelId) return;
  try {
    const channel = await getGreetingChannel(member.guild, config.welcomeChannelId);
    if (!channel) return console.error("Welcome channel is unavailable:", config.welcomeChannelId);
    await channel.send(buildGreetingPanel({
      kind: "welcome", guildName: member.guild.name,
      memberName: member.displayName || member.user.globalName || member.user.username,
      username: member.user.username, memberCount: member.guild.memberCount,
      avatarUrl: member.user.displayAvatarURL({ size: 256 }), mention: member.toString()
    }));
  } catch (error) { console.error("Failed to send welcome message:", error); }
});

client.on("guildMemberRemove", async member => {
  const config = getGuildConfig(member.guild.id);
  if (!config?.goodbyeChannelId) return;
  try {
    const channel = await getGreetingChannel(member.guild, config.goodbyeChannelId);
    if (!channel) return console.error("Goodbye channel is unavailable:", config.goodbyeChannelId);
    await channel.send(buildGreetingPanel({
      kind: "goodbye", guildName: member.guild.name,
      memberName: member.user.globalName || member.user.username,
      username: member.user.username, memberCount: member.guild.memberCount,
      avatarUrl: member.user.displayAvatarURL({ size: 256 })
    }));
  } catch (error) { console.error("Failed to send goodbye message:", error); }
});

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
    const guildIds = [...ALLOWED_GUILD_IDS];
    if (!guildIds.length) throw new Error("Belum ada server yang diizinkan untuk mendaftarkan slash command.");
    const commands = [
      { name: "verify", description: "Hubungkan akun Roblox atau perbarui rank dan role yang sudah terhubung" },
      { name: "update", description: "Perbarui rank, nickname, dan role Roblox akun yang sudah terhubung" },
      { name: "bind", description: "Hubungkan Roblox Group dengan role Discord", options: [
        { type: 3, name: "group_id", description: "ID Roblox Group", required: true },
        { type: 3, name: "mode", description: "Pilih metode binding", required: true, choices: [
          { name: "Choose Specific Role", value: "choose_specific_role" },
          { name: "Bind All Current and Future Group Roles", value: "bind_all_current_future_group_roles" }
        ] },
        { type: 8, name: "discord_role", description: "Role Discord untuk semua anggota group (khusus Choose Specific Role)", required: false }
      ] },
      { name: "bindsync", description: "Sinkronkan ulang role seluruh akun Roblox terverifikasi" },
      { name: "ticket-panels", description: "Kirim panel layanan tiket resmi di channel ini" },
      { name: "jurnalis", description: "Publikasikan informasi atau berita ke channel pilihan", options: [
        { type: 3, name: "teks", description: "Isi berita atau informasi yang akan dipublikasikan", required: true, max_length: 1650 },
        { type: 7, name: "tujuan_channel", description: "Channel tujuan publikasi", required: true, channel_types: [0, 5] },
        { type: 11, name: "gambar", description: "Lampiran gambar untuk publikasi (opsional)", required: false }
      ] }
    ];
    for (const guildId of guildIds) {
      const existing = await client.application.commands.fetch({ guildId });
      const guildCommands = guildId === "1583746648100569090"
        ? [...commands,
          { name: "welcome", description: "Uji pesan welcome ke channel yang telah dikonfigurasi" },          { name: "goodbye", description: "Uji pesan goodbye ke channel yang telah dikonfigurasi" }
        ]
        : commands;
      for (const command of guildCommands) {
        const current = existing.find(item => item.name === command.name);
        if (!current) {
          await client.application.commands.create(command, guildId);
          console.log(`Registered slash command /${command.name} in guild ${guildId}`);
        } else {
          await client.application.commands.edit(current.id, command, guildId);
          console.log(`Updated slash command /${command.name} in guild ${guildId}`);
        }
      }
      for (const legacyName of ["bindgroup", "bindmode", "bindrole", "panel-ticket", "ticket-panel"]) {
        const legacy = existing.find(item => item.name === legacyName);
        if (legacy) {
          await client.application.commands.delete(legacy.id, guildId);
          console.log(`Removed legacy slash command /${legacyName} from guild ${guildId}`);
        }
      }
    }
  } catch (error) {
    console.error("Failed to register application slash commands:", error);
  }

});


async function getTicketCategory(guild, categoryId) {
  const config = getGuildConfig(guild.id);
  if (!config) return null;
  if (config.ticketParentCategoryIds.length && !config.ticketParentCategoryIds.includes(categoryId)) return null;
  const category = guild.channels.cache.get(categoryId) || await guild.channels.fetch(categoryId).catch(() => null);
  return category?.type === ChannelType.GuildCategory ? category : null;
}
function hasHighRank(member, guildId) {
  const roleId = getHighRankRoleId(guildId || member?.guild?.id);
  return Boolean(roleId && member?.roles?.cache?.has(roleId));
}
async function getReadableMemberName(guild, userId) {
  const member = await guild.members.fetch(userId).catch(() => null);
  if (member) return member.displayName || member.user.username;
  const user = await client.users.fetch(userId).catch(() => null);
  return user?.globalName || user?.username || "Petugas";
}
client.on("interactionCreate", async interaction => {
  console.log("[INTERACTION RECEIVED]", interaction.isChatInputCommand() ? "/" + interaction.commandName : interaction.customId || "other", "guild:", interaction.guildId);
  try {
    if (!interaction.guildId || !ALLOWED_GUILD_IDS.has(interaction.guildId)) {
      if (interaction.isRepliable()) return interaction.reply({ content: "Bot ini hanya diaktifkan pada server yang telah diizinkan pemiliknya.", ephemeral: true }).catch(() => {});
      return;
    }
    const guildConfig = getGuildConfig(interaction.guildId);

    if (interaction.isChatInputCommand() && ["welcome", "goodbye"].includes(interaction.commandName)) {
      if (interaction.guildId !== "1583746648100569090") {
        return interaction.reply({ content: "Command test welcome/goodbye hanya tersedia di server yang telah dikonfigurasi.", ephemeral: true });
      }
      if (!hasHighRank(interaction.member, interaction.guildId)) {
        return interaction.reply({ content: "Hanya petugas High Rank yang dapat menggunakan command test ini.", ephemeral: true });
      }
      const isWelcome = interaction.commandName === "welcome";
      const targetChannelId = isWelcome ? guildConfig.welcomeChannelId : guildConfig.goodbyeChannelId;
      const targetChannel = await getGreetingChannel(interaction.guild, targetChannelId);
      if (!targetChannel) {
        return interaction.reply({ content: "Channel " + (isWelcome ? "Welcome" : "Goodbye") + " belum tersedia atau bot tidak dapat mengirim pesan ke sana.", ephemeral: true });
      }
      const member = interaction.member;
      const preview = buildGreetingPanel({
        kind: isWelcome ? "welcome" : "goodbye",
        guildName: interaction.guild.name,
        memberName: member.displayName || member.user.globalName || member.user.username,
        username: member.user.username,
        memberCount: isWelcome ? interaction.guild.memberCount : Math.max(interaction.guild.memberCount - 1, 0),
        avatarUrl: member.user.displayAvatarURL({ size: 256 }),
        mention: isWelcome ? member.toString() : undefined
      });

      await interaction.deferReply({ ephemeral: true });
      await targetChannel.send({
        ...preview,
        allowedMentions: isWelcome ? { users: [interaction.user.id] } : { parse: [] }
      });
      return interaction.editReply({ content: "Preview " + (isWelcome ? "Welcome" : "Goodbye") + " berhasil dikirim ke " + targetChannel.toString() + "." });
    }

    if (interaction.isChatInputCommand() && ["verify", "update"].includes(interaction.commandName)) {
      await interaction.deferReply();
      try {
        const response = await fetch(ROBLOX_COMMAND_BRIDGE_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-discord-bot-token": token
          },
          body: JSON.stringify({
            command: interaction.commandName,
            guild_id: interaction.guildId,
            discord_user_id: interaction.user.id
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          console.error("Roblox command bridge failed:", response.status, result);
          return interaction.editReply({ content: result.error || "Layanan verifikasi Roblox sedang tidak tersedia. Coba lagi nanti." });
        }
        const payload = result && typeof result === "object" ? result : { content: "Permintaan selesai." };
        return interaction.editReply({
          content: payload.content || undefined,
          embeds: Array.isArray(payload.embeds) ? payload.embeds : [],
          components: Array.isArray(payload.components) ? payload.components : [],
          allowedMentions: { parse: [], users: [], roles: [] }
        });
      } catch (error) {
        console.error("Roblox command bridge error:", error);
        return interaction.editReply({ content: "Tidak dapat menghubungi layanan verifikasi Roblox. Coba lagi beberapa saat." });
      }
    }

    if (interaction.isChatInputCommand() && interaction.commandName === "jurnalis") {
      if (!hasHighRank(interaction.member, interaction.guildId)) {
        return interaction.reply({ content: "Hanya petugas High Rank yang dapat menggunakan command /jurnalis.", ephemeral: true });
      }
      const text = interaction.options.getString("teks", true).trim();
      const destination = interaction.options.getChannel("tujuan_channel", true);
      const image = interaction.options.getAttachment("gambar");
      if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(destination.type)) {
        return interaction.reply({ content: "Tujuan publikasi harus berupa channel teks atau announcement.", ephemeral: true });
      }
      if (image && !image.contentType?.startsWith("image/")) {
        return interaction.reply({ content: "Lampiran yang dipilih bukan file gambar. Silakan unggah gambar dengan format yang didukung Discord.", ephemeral: true });
      }
      const publishedAt = new Date().toLocaleDateString("id-ID", {
        day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Jakarta"
      });
      const publicationContent = [
        "**INDONESIAN ACTIVITIES  /  OFFICIAL MEDIA**",
        "",
        "# JURNALIS  •  INFORMASI RESMI",
        "**PUBLICATION DESK**  /  " + publishedAt,
        "",
        "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
        "",
        text,
        "",
        "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
        "*NGI  •  OFFICIAL PUBLICATION DESK*"
      ].join("\n");
      await interaction.deferReply({ ephemeral: true });
      await destination.send({
        content: publicationContent,
        files: image ? [image] : [],
        allowedMentions: { parse: [] }
      });
      return interaction.editReply({ content: "Publikasi berhasil dikirim ke " + destination.toString() + "." });
    }

    if (interaction.isChatInputCommand() && interaction.commandName === "ticket-panels") {
      console.log("[TICKET PANELS] Handler matched for", interaction.user.tag);
      if (!hasHighRank(interaction.member, interaction.guildId) &&
          !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: "Hanya High Rank atau pemegang izin Manage Server yang dapat memasang panel tiket.", ephemeral: true });
      }
      if (guildConfig.ticketPanelChannelId && interaction.channelId !== guildConfig.ticketPanelChannelId)
        return interaction.reply({ content: "Panel tiket hanya boleh dipasang di channel yang telah ditentukan.", ephemeral: true });
      if (!guildConfig.ticketPanelChannelId && guildConfig.ticketParentCategoryIds.length && !guildConfig.ticketParentCategoryIds.includes(interaction.channel?.parentId))
        return interaction.reply({ content: "Panel tiket hanya boleh dipasang di channel teks yang berada di dalam kategori tiket yang telah ditentukan.", ephemeral: true });
      const headerEmbed = new EmbedBuilder()
        .setColor(0x17191d)
        .setAuthor({ name: "NGI  /  COMMUNITY ACTIVITIES", iconURL: client.user.displayAvatarURL() })
        .setTitle("🎫  PERSONNEL SUPPORT CENTER")
        .setDescription([
          "**🏛️ TICKET SERVICES  /  OFFICIAL SUPPORT DESK**",
          "",
          "Pusat layanan resmi untuk anggota yang membutuhkan bantuan, ingin menyampaikan pengaduan, atau mengajukan laporan kepada tim High Rank.",
          "",
          "━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
          "**✨ NEW SUPPORT REQUEST**",
          "Pilih layanan yang sesuai melalui menu di bawah. Setiap permohonan akan dibuat sebagai channel privat dan ditangani oleh petugas berwenang."
        ].join("\n"))
        .setFooter({ text: "NGI • PERSONNEL SUPPORT CENTER" })
        .setTimestamp();

      const categoryEmbed = new EmbedBuilder()
        .setColor(0x292d33)
        .setTitle("🧭  01  /  SERVICE DIRECTORY")
        .setDescription("Pilih layanan berdasarkan kebutuhanmu. Kategori akan menentukan jalur penanganan tiket.")
        .addFields(
          { name: "🛟  01  BANTUAN / SUPPORT", value: "Kendala server, akses, dan bantuan layanan.", inline: true },
          { name: "📣  02  PENGADUAN", value: "Penyampaian keluhan kepada High Rank.", inline: true },
          { name: "📝  03  PELAPORAN ANGGOTA", value: "Laporan terkait perilaku atau pelanggaran anggota.", inline: true },
          { name: "🤝  04  PERMINTAAN KERJA SAMA", value: "Pengajuan koordinasi dan kerja sama.", inline: true },
          { name: "🏢  05  PERMOHONAN PERUSAHAAN", value: "Pengajuan permohonan perusahaan atau organisasi.", inline: true },
          { name: "🗂️  06  LAINNYA", value: "Keperluan yang tidak termasuk kategori di atas.", inline: true }
        );

      const guideEmbed = new EmbedBuilder()
        .setColor(0x8f2630)
        .setTitle("📌  02  /  SUBMISSION PROCEDURE")
        .setDescription([
          "**🔎  01 — SELECT SERVICE**",
          "Pilih satu kategori melalui dropdown.",
          "",
          "**✍️  02 — PROVIDE DETAILS**",
          "Isi formulir dengan kronologi dan informasi yang jelas.",
          "",
          "**⏳  03 — WAIT FOR REVIEW**",
          "Tim High Rank akan meninjau tiket melalui channel privat.",
          "",
          "━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
          "**🔒  ACCESS & CONFIDENTIALITY**",
          "Channel tiket hanya dapat diakses oleh pembuat tiket dan petugas berwenang. Sertakan informasi seperlunya dan jangan membagikan data sensitif yang tidak relevan."
        ].join("\n"))
        .setFooter({ text: "SUPPORT OPERATIONS  •  INDONESIAN ACTIVITIES" });
      const menu = new StringSelectMenuBuilder().setCustomId("ticket:create").setPlaceholder("🎫  Pilih kategori layanan tiket").addOptions(TICKET_CATEGORIES);
      return interaction.reply({ embeds: [headerEmbed, categoryEmbed, guideEmbed], components: [new ActionRowBuilder().addComponents(menu)] });
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "ticket:create") {
      const selected = TICKET_CATEGORIES.find(x => x.value === interaction.values[0]);
      if (!selected) return interaction.reply({ content: "Kategori tidak valid.", ephemeral: true });
      const panelCategoryId = interaction.channel?.parentId;      const category = await getTicketCategory(interaction.guild, panelCategoryId);
      if (!category) return interaction.reply({ content: "Panel tiket harus berada di dalam salah satu kategori tiket yang telah ditentukan.", ephemeral: true });
      const active = interaction.guild.channels.cache.find(c => c.type === ChannelType.GuildText &&
        (guildConfig.ticketParentCategoryIds.length ? guildConfig.ticketParentCategoryIds.includes(c.parentId) : c.parentId === panelCategoryId) &&
        c.topic?.includes("ticket-owner:" + interaction.user.id) && c.topic?.includes("ticket-status:open"));
      if (active) return interaction.reply({ content: "Kamu masih memiliki tiket aktif: " + active, ephemeral: true });
      const modal = new ModalBuilder().setCustomId("ticket:details:" + category.id + ":" + selected.value).setTitle("Detail Permohonan");
      const details = new TextInputBuilder().setCustomId("description").setLabel("Jelaskan kebutuhan atau masalahmu").setStyle(TextInputStyle.Paragraph).setPlaceholder("Tuliskan kronologi dan informasi yang diperlukan...").setMinLength(10).setMaxLength(1500).setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(details));
      return interaction.showModal(modal);
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith("ticket:details:")) {
      const [, , panelCategoryId, selectedValue] = interaction.customId.split(":");
      const selected = TICKET_CATEGORIES.find(x => x.value === selectedValue);
      if (!selected) return interaction.reply({ content: "Kategori tidak valid.", ephemeral: true });
      const category = await getTicketCategory(interaction.guild, panelCategoryId);
      if (!category) return interaction.reply({ content: "Kategori tujuan tiket tidak ditemukan atau tidak diizinkan.", ephemeral: true });
      const active = interaction.guild.channels.cache.find(c => c.type === ChannelType.GuildText &&
        (guildConfig.ticketParentCategoryIds.length ? guildConfig.ticketParentCategoryIds.includes(c.parentId) : c.parentId === panelCategoryId) &&
        c.topic?.includes("ticket-owner:" + interaction.user.id) && c.topic?.includes("ticket-status:open"));
      if (active) return interaction.reply({ content: "Kamu masih memiliki tiket aktif: " + active, ephemeral: true });
      await interaction.deferReply({ ephemeral: true });
      const description = interaction.fields.getTextInputValue("description");
      const openerName = await getReadableMemberName(interaction.guild, interaction.user.id);
      const safeName = interaction.user.username.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32) || "member";
      const channel = await interaction.guild.channels.create({
        name: ("🎫︱" + safeName).slice(0, 90), type: ChannelType.GuildText, parent: category.id,
        topic: "ticket-owner:" + interaction.user.id + " | ticket-type:" + selected.value + " | ticket-status:open | ticket-claimed:none | ticket-priority:normal",
        permissionOverwrites: [
          { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
          { id: guildConfig.highRankRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.AttachFiles] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.AttachFiles] }
        ]
      });
      const embed = new EmbedBuilder()
        .setColor(0x343a40)
        .setAuthor({ name: "NGI  /  PERSONNEL SUPPORT CENTER", iconURL: client.user.displayAvatarURL() })
        .setTitle("TIKET DUKUNGAN  /  " + selected.label.toUpperCase())
        .setDescription([
          "Halo **" + openerName.replace(/[*_~`|]/g, "") + "**, permohonanmu berhasil dibuat.",
          "Tim **High Rank** akan meninjau tiket ini dan memberikan tindak lanjut melalui channel ini.",
          "",
          "━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        ].join("\n"))
        .addFields(
          { name: "👤  PEMOHON", value: "**" + openerName.replace(/[*_~`|]/g, "") + "**\n`" + interaction.user.username + "`", inline: true },
          { name: "🗂️  KATEGORI LAYANAN", value: "**" + selected.label + "**", inline: true },
          { name: "📌  STATUS TIKET", value: "🟡 Menunggu petugas", inline: true },
          { name: "⚑  PRIORITAS", value: "Normal", inline: true },
          { name: "📝  DETAIL PERMOHONAN", value: description.slice(0, 1024) || "Tidak ada detail yang diberikan.", inline: false },
          { name: "ALUR PENANGANAN", value: "Mohon tunggu petugas High Rank mengambil tiket ini. Sampaikan informasi tambahan di channel ini jika diperlukan.", inline: false }
        )
        .setFooter({ text: "NGI  •  SUPPORT DESK  •  " + channel.name })
        .setTimestamp();
      const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("ticket:claim").setLabel("Ambil Penanganan").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId("ticket:unclaim").setLabel("Lepas Claim").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ticket:close").setLabel("Tutup Tiket").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ticket:delete").setLabel("Hapus").setStyle(ButtonStyle.Danger)
      );
      const priority = new StringSelectMenuBuilder().setCustomId("ticket:priority").setPlaceholder("Atur prioritas (khusus High Rank)").addOptions(
        { label: "Low", value: "low", description: "Tidak mendesak" },
        { label: "Normal", value: "normal", description: "Prioritas standar", default: true },
        { label: "High", value: "high", description: "Perlu ditangani lebih cepat" },
        { label: "Critical", value: "critical", description: "Kondisi sangat mendesak" }
      );
      await channel.send({ content: interaction.user.toString() + " <@&" + guildConfig.highRankRoleId + ">", embeds: [embed], components: [buttons, new ActionRowBuilder().addComponents(priority)],
        allowedMentions: { users: [interaction.user.id], roles: [guildConfig.highRankRoleId] } });
      return interaction.editReply({ content: "Tiket berhasil dibuat: " + channel });
    }

    if (interaction.isStringSelectMenu() && interaction.customId === "ticket:priority") {
      if (!hasHighRank(interaction.member, interaction.guildId)) return interaction.reply({ content: "Hanya High Rank yang dapat mengubah prioritas tiket.", ephemeral: true });
      const channel = interaction.channel;
      if (!channel?.topic?.includes("ticket-owner:") || !channel.topic.includes("ticket-status:open")) return interaction.reply({ content: "Tiket tidak aktif.", ephemeral: true });
      const priority = interaction.values[0];
      const previous = channel.topic.match(/ticket-priority:([^|]+)/)?.[1]?.trim() || "normal";
      await channel.setTopic(channel.topic.replace("ticket-priority:" + previous, "ticket-priority:" + priority));
      const label = priority.charAt(0).toUpperCase() + priority.slice(1);
      await channel.send({ embeds: [new EmbedBuilder().setColor(0xc62828).setDescription("Prioritas tiket diubah menjadi **" + label + "** oleh " + interaction.user + ".").setTimestamp()] });
      return interaction.reply({ content: "Prioritas tiket diperbarui: **" + label + "**.", ephemeral: true });
    }

    if (interaction.isButton() && interaction.customId.startsWith("ticket:")) {
      const channel = interaction.channel;
      if (!channel?.topic?.includes("ticket-owner:")) return interaction.reply({ content: "Tombol hanya berlaku di channel tiket.", ephemeral: true });
      const ownerId = channel.topic.match(/ticket-owner:(\d+)/)?.[1];
      const status = channel.topic.match(/ticket-status:([^|]+)/)?.[1]?.trim();
      const highRank = hasHighRank(interaction.member, interaction.guildId);

      if (interaction.customId === "ticket:claim") {
        if (!highRank) return interaction.reply({ content: "Hanya High Rank yang dapat claim tiket.", ephemeral: true });
        if (status !== "open") return interaction.reply({ content: "Tiket sudah ditutup.", ephemeral: true });
        const claimed = channel.topic.match(/ticket-claimed:([^|]+)/)?.[1]?.trim();
        if (claimed && claimed !== "none") {
          const claimedName = await getReadableMemberName(interaction.guild, claimed);
          return interaction.reply({ content: "Tiket sudah di-claim oleh **" + claimedName.replace(/[*_~`|]/g, "") + "**.", ephemeral: true });
        }
        await channel.setTopic(channel.topic
          .replace("ticket-claimed:none", "ticket-claimed:" + interaction.user.id)
          .replace(/ticket-work-status:[^|]+/, "ticket-work-status:active"));
        const claimantName = await getReadableMemberName(interaction.guild, interaction.user.id);
        const recentMessages = await channel.messages.fetch({ limit: 100 });
        const ticketMessage = recentMessages.find(message =>
          message.author.id === client.user.id &&
          message.embeds.some(embed => embed.title?.startsWith("TIKET DUKUNGAN  /"))
        );
        if (ticketMessage) {
          const updatedEmbed = EmbedBuilder.from(ticketMessage.embeds[0]);
          const fields = [...(ticketMessage.embeds[0].fields || [])].map(field =>
            field.name.includes("STATUS TIKET") ? { ...field, value: "🟢 Aktif" } : field
          );
          updatedEmbed.setFields(fields);
          await ticketMessage.edit({ embeds: [updatedEmbed] });
        }
        return interaction.reply({ content: "Tiket di-claim oleh **" + claimantName.replace(/[*_~`|]/g, "") + "**. Status tiket otomatis berubah menjadi **Aktif**." });
      }
      if (interaction.customId === "ticket:unclaim") {
        if (!highRank) return interaction.reply({ content: "Hanya High Rank yang dapat melepas claim tiket.", ephemeral: true });
        const claimed = channel.topic.match(/ticket-claimed:([^|]+)/)?.[1]?.trim();
        if (!claimed || claimed === "none") return interaction.reply({ content: "Tiket ini belum di-claim.", ephemeral: true });
        if (claimed !== interaction.user.id && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator))
          return interaction.reply({ content: "Hanya petugas yang melakukan claim atau Administrator yang dapat melepasnya.", ephemeral: true });
        await channel.setTopic(channel.topic.replace("ticket-claimed:" + claimed, "ticket-claimed:none"));
        return interaction.reply({ content: "Claim tiket telah dilepas. Tiket tersedia untuk petugas lain." });
      }
      if (interaction.customId === "ticket:reopen") {
        if (!highRank) return interaction.reply({ content: "Hanya High Rank yang dapat membuka kembali tiket.", ephemeral: true });
        if (status !== "closed") return interaction.reply({ content: "Tiket ini masih berstatus aktif.", ephemeral: true });
        await channel.setTopic(channel.topic.replace("ticket-status:closed", "ticket-status:open").replace(/ticket-claimed:[^|]+/, "ticket-claimed:none"));
        await channel.permissionOverwrites.edit(ownerId, { SendMessages: true });
        const reopenedButtons = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("ticket:claim").setLabel("Ambil Penanganan").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("ticket:unclaim").setLabel("Lepas Claim").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("ticket:close").setLabel("Tutup Tiket").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("ticket:delete").setLabel("Hapus").setStyle(ButtonStyle.Danger)
        );
        const reopenedPriority = new StringSelectMenuBuilder().setCustomId("ticket:priority").setPlaceholder("Atur prioritas (khusus High Rank)").addOptions(
          { label: "Low", value: "low", description: "Tidak mendesak" },
          { label: "Normal", value: "normal", description: "Prioritas standar" },
          { label: "High", value: "high", description: "Perlu ditangani lebih cepat" },
          { label: "Critical", value: "critical", description: "Kondisi sangat mendesak" }
        );
        await channel.send({
          embeds: [new EmbedBuilder().setColor(0x3b414a).setTitle("TIKET DIBUKA KEMBALI").setDescription("Tiket dibuka kembali oleh " + interaction.user + ". Silakan lanjutkan komunikasi di channel ini.").setTimestamp()],
          components: [reopenedButtons, new ActionRowBuilder().addComponents(reopenedPriority)]
        });
        return interaction.reply({ content: "Tiket berhasil dibuka kembali.", ephemeral: true });
      }
      if (interaction.customId === "ticket:close") {
        if (!highRank) return interaction.reply({ content: "Hanya anggota dengan role High Rank yang dapat menutup tiket.", ephemeral: true });
        if (status === "closed") return interaction.reply({ content: "Tiket sudah ditutup.", ephemeral: true });
        await interaction.deferReply();
        const fetched = await channel.messages.fetch({ limit: 100 });
        const transcriptLines = [...fetched.values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp).map(message => {
          const stamp = new Date(message.createdTimestamp).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
          const body = message.content || (message.attachments.size ? "[Lampiran]" : "[Embed/Komponen]");
          return "[" + stamp + "] " + message.author.tag + ": " + body;
        });
        const transcript = new AttachmentBuilder(Buffer.from(transcriptLines.join("\n") || "Tidak ada pesan.", "utf8"), { name: channel.name + "-transcript.txt" });
        await channel.send({ embeds: [new EmbedBuilder().setColor(0xc62828).setTitle("TRANSKRIP TIKET").setDescription("Arsip percakapan sebelum tiket ditutup.").setTimestamp()], files: [transcript] });
        await channel.setTopic(channel.topic.replace("ticket-status:open", "ticket-status:closed"));
        await channel.permissionOverwrites.edit(ownerId, { SendMessages: false });
        await channel.send({
          embeds: [new EmbedBuilder().setColor(0x3b414a).setTitle("TIKET DITUTUP").setDescription("Ditutup oleh " + interaction.user + ". Transcript telah disimpan di channel ini. High Rank dapat membuka kembali tiket jika diperlukan.").setTimestamp()],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("ticket:reopen").setLabel("Buka Kembali Tiket").setStyle(ButtonStyle.Primary)
          )]
        });
        return interaction.editReply({ content: "Tiket ditutup dan transcript berhasil diarsipkan di channel." });
      }
      if (interaction.customId === "ticket:delete") {
        if (!highRank) return interaction.reply({ content: "Hanya High Rank yang dapat menghapus tiket.", ephemeral: true });
        await interaction.reply({ content: "Tiket akan dihapus dalam 3 detik." });
        setTimeout(() => channel.delete("Ticket deleted by High Rank").catch(console.error), 3000);
      }
    }
  } catch (error) {
    console.error("Ticket system error:", error);
    const payload = { content: "Gagal memproses tiket. Pastikan bot memiliki izin Manage Channels, Manage Roles, View Channel, dan Send Messages.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});

client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.guild || !ALLOWED_GUILD_IDS.has(message.guildId) || !message.content.startsWith(PREFIX)) {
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