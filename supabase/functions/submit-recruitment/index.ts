import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const origins = new Set(["https://ath777-byte.github.io", "https://tni-activities.vercel.app", "https://indonesian-activities.vercel.app", "http://localhost:5173"]);
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const esc = (s: string) => s.replace(/([\\*_~|>#@\[\]()])/g, "\\$1");
const perms = String(1024 + 2048 + 16384 + 32768 + 65536);
async function discord(path: string, method: string, body?: unknown) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  const res = await fetch("https://discord.com/api/v10" + path, {
    method,
    headers: { Authorization: "Bot " + token, "Content-Type": "application/json", "User-Agent": "IndonesiaActivities (recruitment, 1.0)" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error("Discord API " + res.status + ": " + String(data.message || "request failed"));
  return data;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const headers = {
    "Access-Control-Allow-Origin": origins.has(origin) ? origin : "https://tni-activities.vercel.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "METHOD_NOT_ALLOWED" });
  try {
    const body = await req.json();
    const openingId = clean(body?.opening_id, 64);
    const roblox = clean(body?.roblox_username, 32);
    const discordName = clean(body?.discord_username, 64);
    const profile = clean(body?.roblox_profile_url, 300);
    const age = Number(body?.real_age);
    if (!/^[0-9a-f-]{36}$/i.test(openingId) || !/^[A-Za-z0-9_]{3,32}$/.test(roblox) ||
      discordName.length < 2 || discordName.length > 64 ||
      !/^https:\/\/(www\.)?roblox\.com\/users\/[0-9]{1,15}\/profile\/?$/.test(profile) ||
      !Number.isInteger(age) || age < 1 || age > 99) return reply(400, { code: "INVALID_INPUT" });

    const { data: opening, error: openingError } = await admin.from("recruitment_openings")
      .select("id,title,opening_type,unit_name,target_rank,description,requirements,is_open")
      .eq("id", openingId).maybeSingle();
    if (openingError) {
      console.error("opening lookup:", openingError.message);
      return reply(500, { code: "OPENING_LOOKUP_FAILED" });
    }
    if (!opening) return reply(404, { code: "OPENING_NOT_FOUND" });
    if (opening.is_open !== true) return reply(409, { code: "OPENING_CLOSED" });

    const { data: row, error: insertError } = await admin.from("recruitment_applications").insert({
      opening_id: openingId, roblox_username: roblox, discord_username: discordName,
      roblox_profile_url: profile, real_age: age,
    }).select("id,submitted_at").single();
    if (insertError) {
      if (insertError.code === "23505") return reply(409, { code: "ALREADY_APPLIED" });
      console.error("recruitment insert:", insertError.message);
      return reply(500, { code: "SAVE_FAILED" });
    }

    try {
      const token = Deno.env.get("DISCORD_BOT_TOKEN");
      const guild = Deno.env.get("DISCORD_GUILD_ID");
      const staff = Deno.env.get("DISCORD_STAFF_ROLE_ID");
      const category = Deno.env.get("DISCORD_TICKET_CATEGORY_ID");
      if (!token || !guild || !staff) throw new Error("Discord environment is incomplete");
      const botId = atob(token.split(".")[0]);
      let applicantId: string | null = null;
      try {
        const members = await discord(`/guilds/${guild}/members/search?query=${encodeURIComponent(discordName)}&limit=10`, "GET") as { user: { id: string; username: string; global_name?: string | null } }[];
        applicantId = members.find(m => [m.user.username, m.user.global_name || ""].some(v => v.toLowerCase() === discordName.toLowerCase()))?.user.id || null;
      } catch { /* tiket tetap dibuat untuk ditinjau staff */ }

      const safeName = roblox.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 45) || "pelamar";
      const overwrites = [
        { id: guild, type: 0, deny: "1024" },
        { id: staff, type: 0, allow: perms },
        { id: botId, type: 1, allow: perms },
        ...(applicantId ? [{ id: applicantId, type: 1, allow: perms }] : []),
      ];
      const channel = await discord(`/guilds/${guild}/channels`, "POST", {
        name: "🎟️︱rekrutmen-" + safeName, type: 0, topic: `Lamaran ${opening.title} | ID ${row.id}`.slice(0, 1024),
        ...(category ? { parent_id: category } : {}), permission_overwrites: overwrites,
      }) as { id: string };
      const fields = [
        { name: "IDENTITAS PELAMAR", value: `**Roblox:** ${esc(roblox)}\n**Discord:** ${esc(discordName)}\n**Usia:** ${age} tahun`, inline: false },
        { name: "LOWONGAN DIPILIH", value: `**${esc(opening.title)}**\n${esc(opening.unit_name)}${opening.target_rank ? " / " + esc(opening.target_rank) : ""}\nJenis: ${opening.opening_type === "promotion" ? "Kenaikan peran" : "Rekrutmen"}`, inline: false },
        { name: "PROFIL ROBLOX", value: `[Buka profil](<${profile}>)`, inline: false },
        { name: "DESKRIPSI & PERSYARATAN", value: [opening.description, opening.requirements].filter(Boolean).map((v: string) => esc(v)).join("\n\n").slice(0, 1024) || "-", inline: false },
        { name: "REFERENSI LAMARAN", value: row.id, inline: false },
      ];
      await discord(`/channels/${channel.id}/messages`, "POST", {
        content: `📨 **PUSAT REKRUTMEN — INDONESIA ACTIVITIES**\n<@&${staff}> ${applicantId ? `<@${applicantId}> ` : ""}terdapat pengajuan baru yang memerlukan pemeriksaan.`,
        allowed_mentions: { parse: [], roles: [staff], users: applicantId ? [applicantId] : [] },
        embeds: [{
          color: 0x287A78,
          author: { name: "INDONESIA ACTIVITIES  •  BIRO SUMBER DAYA MANUSIA" },
          title: "📋  BERKAS PENGAJUAN REKRUTMEN",
          description: "Terima kasih telah mengajukan permohonan. Berikut ringkasan data pelamar untuk ditinjau oleh Staff yang berwenang.\n\n━━━━━━━━━━━━━━━━━━━━",
          fields: [
            { name: "👤  IDENTITAS PELAMAR", value: `**Nama Roblox**\n${esc(roblox)}\n\n**Akun Discord**\n${esc(discordName)}\n\n**Usia**\n${age} tahun`, inline: true },
            { name: "🏛️  FORMASI YANG DIPILIH", value: `**${esc(opening.title)}**\n${esc(opening.unit_name)}${opening.target_rank ? "\nTarget jabatan: " + esc(opening.target_rank) : ""}\nJenis: ${opening.opening_type === "promotion" ? "Kenaikan peran" : "Rekrutmen"}`, inline: true },
            { name: "🔗  PROFIL ROBLOX", value: `[Lihat profil pelamar](<${profile}>)`, inline: false },
            { name: "📝  DESKRIPSI & PERSYARATAN", value: [opening.description, opening.requirements].filter(Boolean).map((v: string) => esc(v)).join("\n\n").slice(0, 1024) || "Tidak ada keterangan tambahan.", inline: false },
            { name: "🆔  NOMOR REFERENSI", value: `\`${row.id}\``, inline: false },
            { name: "⏳  STATUS PENGAJUAN", value: "**MENUNGGU PENINJAUAN STAFF**", inline: false }
          ],
          timestamp: new Date().toISOString(),
          footer: { text: "INDONESIA ACTIVITIES  |  SISTEM REKRUTMEN RESMI" }
        }],
        components: [{
          type: 1,
          components: [
            { type: 2, style: 3, label: "Terima Pengajuan", emoji: { name: "✅" }, custom_id: `recruit:accept:${row.id}` },
            { type: 2, style: 4, label: "Tolak Pengajuan", emoji: { name: "❌" }, custom_id: `recruit:reject:${row.id}` },
            { type: 2, style: 2, label: "Hapus Tiket", emoji: { name: "🗑️" }, custom_id: `recruit:delete:${row.id}` }
          ]
        }]
      });
      await admin.from("recruitment_applications").update({ discord_channel_id: channel.id }).eq("id", row.id);
      return reply(200, { code: "OK", application_id: row.id, ticket: true });
    } catch (e) {
      console.error("recruitment ticket:", (e as Error).message);
      return reply(502, { code: "TICKET_FAILED", application_id: row.id });
    }
  } catch (e) {
    console.error("submit-recruitment:", (e as Error).message);
    return reply(500, { code: "SERVER_ERROR" });
  }
});