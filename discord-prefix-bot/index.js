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
    if (!channel) {
      console.error("Welcome channel is unavailable or not text-based:", config.welcomeChannelId);
      return;
    }
    const embed = new EmbedBuilder()
      .setColor(0x3b82a0)
      .setAuthor({ name: "🌐  INDONESIAN ACTIVITIES  /  COMMUNITY" })
      .setTitle("✨  SELAMAT DATANG  ✨")
      .setDescription([
        "╭・🛡️ **PERSONNEL ARRIVAL**",
        "│",
        "│  Selamat datang di **" + member.guild.name + "**!",
        "│  Halo " + member.toString() + ", senang kamu bergabung bersama kami.",
        "│",
        "╰・📌 Silakan baca peraturan server dan selesaikan proses verifikasi."
      ].join("\n"))
      .addFields(
        { name: "👤  ANGGOTA BARU", value: member.user.username, inline: true },
        { name: "🌐  TOTAL ANGGOTA", value: String(member.guild.memberCount), inline: true }
      )
      .setImage("https://cdn.discordapp.com/attachments/1583122047863750837/1583892464719364296/Indonesia.jpg?ex=6b280a4e&is=6b26b8ce&hm=678ad9bc18d50a01de06452a02fb69400dd41336af6e7ef4b871e6986bfba05e")
      .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
      .setFooter({ text: "✨  NGI  •  WELCOME DESK  ✨" })
      .setTimestamp();
    await channel.send({ embeds: [embed], allowedMentions: { users: [member.id] } });
  } catch (error) {
    console.error("Failed to send welcome message:", error);
  }
});

client.on("guildMemberRemove", async member => {
  const config = getGuildConfig(member.guild.id);
  if (!config?.goodbyeChannelId) return;
  try {
    const channel = await getGreetingChannel(member.guild, config.goodbyeChannelId);
    if (!channel) {
      console.error("Goodbye channel is unavailable or not text-based:", config.goodbyeChannelId);
      return;
    }
    const embed = new EmbedBuilder()
      .setColor(0x555b63)
      .setAuthor({ name: "🌐  INDONESIAN ACTIVITIES  /  COMMUNITY" })
      .setTitle("👋  SAMPAI JUMPA  👋")
      .setDescription([
        "╭・📤 **PERSONNEL DEPARTURE**",
        "│",
        "│  **" + (member.user.globalName || member.user.username) + "** telah meninggalkan **" + member.guild.name + "**.",
        "│  Terima kasih telah menjadi bagian dari komunitas kami.",
        "│",
        "╰・🤝 Semoga sukses di mana pun kamu berada."
      ].join("\n"))
      .addFields(
        { name: "👤  USERNAME", value: member.user.username, inline: true },
        { name: "🌐  SISA ANGGOTA", value: String(member.guild.memberCount), inline: true }
      )
      .setImage("https://cdn.discordapp.com/attachments/1583122047863750837/1583892464719364296/Indonesia.jpg?ex=6b280a4e&is=6b26b8ce&hm=678ad9bc18d50a01de06452a02fb69400dd41336af6e7ef4b871e6986bfba05e")
      .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
      .setFooter({ text: "💠  NGI  •  COMMUNITY RECORD  💠" })
      .setTimestamp();
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    console.error("Failed to send goodbye message:", error);
  }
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
          { name: "welcome", description: "Uji pesan welcome ke channel yang telah dikonfigurasi" },
          { name: "goodbye", description: "Uji pesan goodbye ke channel yang telah dikonfigurasi" }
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
      const displayName = member.displayName || member.user.globalName || member.user.username;
      const embed = isWelcome
        ? new EmbedBuilder()
            .setColor(0x3b82a0)
            .setAuthor({ name: "🌐  INDONESIAN ACTIVITIES  /  COMMUNITY" })
            .setTitle("✨  SELAMAT DATANG  ✨")
            .setDescription([
              "╭・🛡️ **PERSONNEL ARRIVAL**",
              "│",
              "│  Selamat datang di **" + interaction.guild.name + "**!",
              "│  Halo " + member.toString() + ", senang kamu bergabung bersama kami.",
              "│",
              "╰・📌 Silakan baca peraturan server dan selesaikan proses verifikasi."
            ].join("\n"))
            .addFields(
              { name: "👤  ANGGOTA BARU", value: member.user.username, inline: true },
              { name: "🌐  TOTAL ANGGOTA", value: String(interaction.guild.memberCount), inline: true }
            )
            .setImage("https://cdn.discordapp.com/attachments/1583122047863750837/1583892464719364296/Indonesia.jpg?ex=6b280a4e&is=6b26b8ce&hm=678ad9bc18d50a01de06452a02fb69400dd41336af6e7ef4b871e6986bfba05e")
            .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
            .setFooter({ text: "✨  NGI  •  WELCOME DESK  ✨" })
            .setTimestamp()
        : new EmbedBuilder()
            .setColor(0x555b63)
            .setAuthor({ name: "🌐  INDONESIAN ACTIVITIES  /  COMMUNITY" })
            .setTitle("👋  SAMPAI JUMPA  👋")
            .setDescription([
              "╭・📤 **PERSONNEL DEPARTURE**",
              "│",
              "│  **" + displayName + "** telah meninggalkan **" + interaction.guild.name + "**.",
              "│  Terima kasih telah menjadi bagian dari komunitas kami.",
              "│",
              "╰・🤝 Semoga sukses di mana pun kamu berada."
            ].join("\n"))
            .addFields(
              { name: "👤  USERNAME", value: member.user.username, inline: true },
              { name: "🌐  SISA ANGGOTA", value: String(Math.max(interaction.guild.memberCount - 1, 0)), inline: true }
            )
            .setImage("https://cdn.discordapp.com/attachments/1583122047863750837/1583892464719364296/Indonesia.jpg?ex=6b280a4e&is=6b26b8ce&hm=678ad9bc18d50a01de06452a02fb69400dd41336af6e7ef4b871e6986bfba05e")
            .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
            .setFooter({ text: "💠  NGI  •  COMMUNITY RECORD  💠" })
            .setTimestamp();

      await interaction.deferReply({ ephemeral: true });
      await targetChannel.send({
        embeds: [embed],
        allowedMentions: isWelcome ? { users: [interaction.user.id] } : { parse: [] }
      });
      return interaction.editReply({ content: "Preview " + (isWelcome ? "Welcome" : "Goodbye") + " berhasil dikirim ke " + targetChannel.toString() + "." });
    }

    if (interaction.isChatInputCommand() && ["verify", "update"].includes(interaction.commandName)) {
      await interaction.deferReply({ ephemeral: true });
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
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
        return interaction.reply({ content: "Kamu tidak memiliki izin memasang panel tiket.", ephemeral: true });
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
      const panelCategoryId = interaction.channel?.parentId;
      const category = await getTicketCategory(interaction.guild, panelCategoryId);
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
