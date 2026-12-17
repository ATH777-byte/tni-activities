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

client.once("ready", () => {
  console.log(`Prefix bot online as ${client.user.tag}`);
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
      case "mabestni": {
        const embed = new EmbedBuilder()
          .setColor(0x263746)
          .setTitle("MARKAS BESAR TENTARA NASIONAL INDONESIA")
          .setDescription(
            "Mabes TNI merupakan unsur pimpinan dan staf pembantu pimpinan di tingkat pusat dalam organisasi Tentara Nasional Indonesia.\n\n" +
            "Mabes TNI mendukung pelaksanaan tugas pokok TNI serta koordinasi unsur TNI Angkatan Darat, Angkatan Laut, dan Angkatan Udara.\n\n" +
            "Gabung Discord Mabes TNI: https://discord.gg/pUqbRUKZB"
          )
          .setFooter({ text: "INDONESIAN ACTIVITIES" });
        await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } });
        break;
      }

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
