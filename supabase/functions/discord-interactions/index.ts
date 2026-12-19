import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { autoRefreshToken: false, persistSession: false } });
const hex = (s: string) => new Uint8Array((s.match(/.{1,2}/g) ?? []).map(x => parseInt(x, 16)));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function verify(req: Request, raw: string) {
  const key = Deno.env.get("DISCORD_PUBLIC_KEY");
  const signature = req.headers.get("x-signature-ed25519");
  const timestamp = req.headers.get("x-signature-timestamp");
  if (!key || !signature || !timestamp) return false;
  try {
    const pub = await crypto.subtle.importKey("raw", hex(key), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, pub, hex(signature), new TextEncoder().encode(timestamp + raw));
  } catch { return false; }
}
async function discord(path: string, method: string, body: unknown) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  if (!token) throw new Error("Bot token is not configured");
  const res = await fetch("https://discord.com/api/v10" + path, { method, headers: { Authorization: "Bot " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Discord API failure:", method, path, res.status, detail.slice(0, 500));
    throw new Error("Discord API returned " + res.status + " for " + method + " " + path + (detail ? ": " + detail.slice(0, 300) : ""));
  }
  return res.status === 204 ? null : await res.json();
}

const HIGH_RANK_ROLE_ID = "1546156082034901133";
const TICKET_CATEGORY_ID = "1565182243012350012";
function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${v.year}-${v.month}-${v.day}`;
}
async function refreshReactionSnapshot(date: string, channelId: string, messageId: string) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  if (!token) throw new Error("Bot token is not configured");
  const users: any[] = [];
  let after = "";
  for (let page = 0; page < 100; page++) {
    const query = new URLSearchParams({ limit: "100" });
    if (after) query.set("after", after);
    const res = await fetch("https://discord.com/api/v10/channels/" + channelId + "/messages/" + messageId + "/reactions/%E2%9C%85?" + query.toString(), {
      headers: { Authorization: "Bot " + token }
    });
    if (!res.ok) throw new Error("Discord reaction refresh failed: " + res.status);
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    users.push(...batch.filter((u: any) => !u.bot));
    if (batch.length < 100) break;
    after = String(batch[batch.length - 1].id);
  }
  const previous = await admin.from("discord_daily_check_reactions")
    .select("discord_user_id,reacted_at").eq("activity_date", date);
  if (previous.error) throw previous.error;
  const old = new Map((previous.data ?? []).map((r: any) => [String(r.discord_user_id), r]));
  const rows = users.map((u: any) => ({
    activity_date: date,
    discord_user_id: String(u.id),
    username: String(u.username ?? u.id),
    display_name: String(u.global_name ?? u.username ?? u.id),
    reacted_at: old.get(String(u.id))?.reacted_at ?? new Date().toISOString()
  }));
  const active = new Set(rows.map((r: any) => r.discord_user_id));
  const removed = [...old.keys()].filter((id: string) => !active.has(id));
  for (const id of removed) {
    const result = await admin.from("discord_daily_check_reactions").delete()
      .eq("activity_date", date).eq("discord_user_id", id);
    if (result.error) throw result.error;
  }
  if (rows.length) {
    const saved = await admin.from("discord_daily_check_reactions").upsert(rows, { onConflict: "activity_date,discord_user_id" });
    if (saved.error) throw saved.error;
  }
  const updated = await admin.from("discord_daily_checks")
    .update({ last_synced_at: new Date().toISOString() }).eq("activity_date", date);
  if (updated.error) throw updated.error;
  return users.length;
}

async function getGuildMembers(guildId: string) {
  const all: any[] = [];
  let after = "";
  for (let page = 0; page < 100; page++) {
    const query = new URLSearchParams({ limit: "1000" });
    if (after) query.set("after", after);
    const batch = await discord(`/guilds/${guildId}/members?${query.toString()}`, "GET", undefined);
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 1000) break;
    after = batch[batch.length - 1].user.id;
  }
  return all.filter(m => m.user && !m.user.bot);
}


function commandAudit(i: any, action: string, target?: string, details: any = {}) {
  const u = i.member?.user || i.user || {};
  EdgeRuntime.waitUntil((async () => {
    const r = await admin.from("discord_command_audit").insert({ guild_id: String(i.guild_id), actor_user_id: String(u.id || ""), actor_tag: String(u.global_name || u.username || u.id || "Unknown"), action, target_user_id: target || null, details: { ...details, actor_roles: i.member?.roles || [] } });
    if (r.error) console.error("command audit:", r.error.message);
  })());
}
function commandOption(i: any, name: string) { return i.data?.options?.find((x: any) => x.name === name)?.value; }
function oauthHtml(title: string, message: string, status = 200) {
  const safe = (v: string) => v.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  return new Response("<!doctype html><html lang='id'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>" + safe(title) + "</title><body style='margin:0;background:#111827;color:#f9fafb;font:16px system-ui;display:grid;min-height:100vh;place-items:center'><main style='max-width:560px;margin:24px;padding:32px;border:1px solid #374151;border-radius:16px;background:#1f2937'><h1 style='font-size:22px'>" + safe(title) + "</h1><p style='line-height:1.7;color:#d1d5db'>" + safe(message) + "</p><p style='color:#9ca3af;font-size:13px'>INDONESIA ACTIVITIES</p></main></body></html>", { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
async function getRobloxOAuthClientId() {
  const envValue = Deno.env.get("ROBLOX_CLIENT_ID");
  if (envValue) return envValue.trim();
  const config = await admin.from("roblox_sync_internal_config")
    .select("roblox_client_id").eq("id", true).maybeSingle();
  if (config.error) throw config.error;
  return String(config.data?.roblox_client_id || "").trim();
}
function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).split("+").join("-").split("/").join("_").replace(/=+$/g, "");
}
async function sha256Hex(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
async function createRobloxUsernameConnectUrl(guildId: string, discordUserId: string) {
  const linked = await admin.from("roblox_verified_accounts").select("roblox_user_id")
    .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
  if (linked.error) throw linked.error;
  if (linked.data) throw new Error("Akun Roblox kamu sudah terhubung. Jalankan /verify untuk sinkronisasi ulang.");

  // One-time, short-lived link binds the username form to the Discord account that ran /verify.
  const state = crypto.randomUUID();
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const cleared = await admin.from("roblox_oauth_states")
    .delete().eq("guild_id", guildId).eq("discord_user_id", discordUserId);
  if (cleared.error) throw cleared.error;
  const saved = await admin.from("roblox_oauth_states").insert({
    state, guild_id: guildId, discord_user_id: discordUserId,
    code_verifier: verifier, expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString()
  });
  if (saved.error) throw saved.error;

  const siteUrl = new URL(Deno.env.get("ROBLOX_CONNECT_PAGE_URL") || "https://indonesian-activities.vercel.app/roblox-connect");
  siteUrl.searchParams.delete("token");
  siteUrl.searchParams.set("state", state);
  return siteUrl.toString();
}

async function submitRobloxUsername(req: Request) {
  const configuredUrl = Deno.env.get("ROBLOX_CONNECT_PAGE_URL") || "https://indonesian-activities.vercel.app/roblox-connect";
  const allowedOrigin = new URL(configuredUrl).origin;
  const origin = req.headers.get("origin") || allowedOrigin;
  if (origin !== allowedOrigin) return robloxSubmissionJson({ error: "Asal permintaan tidak diizinkan." }, 403);

  const body: any = await req.json().catch(() => ({}));
  const state = String(body.state || "");
  const username = String(body.username || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(state) || !/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return robloxSubmissionJson({ error: "Tautan atau username Roblox tidak valid." }, 400);
  }

  const pending = await admin.from("roblox_oauth_states")
    .select("state,guild_id,discord_user_id,expires_at")
    .eq("state", state).maybeSingle();
  if (pending.error) throw pending.error;
  if (!pending.data || new Date(pending.data.expires_at).getTime() < Date.now()) {
    if (pending.data) await admin.from("roblox_oauth_states").delete().eq("state", state);
    return robloxSubmissionJson({ error: "Tautan sudah digunakan atau kedaluwarsa. Jalankan /verify lagi di Discord." }, 410);
  }

  const lookupResponse = await fetch("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: true })
  });
  const lookup: any = await lookupResponse.json().catch(() => ({}));
  if (!lookupResponse.ok) return robloxSubmissionJson({ error: "Roblox belum dapat memeriksa username. Coba beberapa saat lagi." }, 502);
  const profile = Array.isArray(lookup.data) ? lookup.data[0] : null;
  if (!profile?.id || !profile?.name) return robloxSubmissionJson({ error: "Username Roblox tidak ditemukan. Periksa ejaannya." }, 404);

  const guildId = String(pending.data.guild_id);
  const discordUserId = String(pending.data.discord_user_id);
  const robloxUserId = String(profile.id);
  const [linkedRoblox, linkedDiscord] = await Promise.all([
    admin.from("roblox_verified_accounts").select("discord_user_id")
      .eq("guild_id", guildId).eq("roblox_user_id", robloxUserId).maybeSingle(),
    admin.from("roblox_verified_accounts").select("roblox_user_id")
      .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle()
  ]);
  if (linkedRoblox.error || linkedDiscord.error) throw linkedRoblox.error || linkedDiscord.error;
  if (linkedRoblox.data && String(linkedRoblox.data.discord_user_id) !== discordUserId) {
    return robloxSubmissionJson({ error: "Akun Roblox ini sudah terhubung ke anggota Discord lain." }, 409);
  }
  if (linkedDiscord.data && String(linkedDiscord.data.roblox_user_id) !== robloxUserId) {
    return robloxSubmissionJson({ error: "Discord kamu sudah memiliki akun Roblox tertaut. Hubungi Staff jika ingin menggantinya." }, 409);
  }

  const saved = await admin.from("roblox_verified_accounts").upsert({
    guild_id: guildId,
    discord_user_id: discordUserId,
    roblox_user_id: robloxUserId,
    roblox_username: String(profile.name),
    link_method: "username_entry",
    verified_at: new Date().toISOString()
  }, { onConflict: "guild_id,discord_user_id" });
  if (saved.error) {
    if (String(saved.error.code || "") === "23505") {
      return robloxSubmissionJson({ error: "Akun Roblox ini sudah terhubung ke anggota Discord lain." }, 409);
    }
    throw saved.error;
  }

  const consumed = await admin.from("roblox_oauth_states").delete().eq("state", state);
  if (consumed.error) console.error("Roblox username link state cleanup:", consumed.error.message);
  return robloxSubmissionJson({
    success: true,
    username: String(profile.name),
    roblox_user_id: robloxUserId,
    message: "Akun Roblox berhasil disimpan. Kembali ke Discord dan jalankan /verify untuk sinkronisasi rank, role, dan nickname."
  });
}

const ROBLOX_REVIEW_ROLE_ID = "1581277794338340934";
const ROBLOX_REVIEW_CHANNEL_ID = "1583698807017705512";
const ROBLOX_REVIEW_GUILD_ID = "1540961131986681886";

function robloxSubmissionCors(origin: string) {
  const configuredUrl = Deno.env.get("ROBLOX_CONNECT_PAGE_URL") || "https://indonesian-activities.vercel.app/roblox-connect";
  const allowedOrigin = new URL(configuredUrl).origin;
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
}
function robloxSubmissionJson(body: unknown, status = 200) {
  const configuredUrl = Deno.env.get("ROBLOX_CONNECT_PAGE_URL") || "https://indonesian-activities.vercel.app/roblox-connect";
  return new Response(JSON.stringify(body), { status, headers: robloxSubmissionCors(new URL(configuredUrl).origin) });
}
async function submitRobloxLinkRequest(req: Request) {
  const configuredUrl = Deno.env.get("ROBLOX_CONNECT_PAGE_URL") || "https://indonesian-activities.vercel.app/roblox-connect";
  const allowedOrigin = new URL(configuredUrl).origin;
  const origin = req.headers.get("origin") || allowedOrigin;
  if (origin !== allowedOrigin) return robloxSubmissionJson({ error: "Asal permintaan tidak diizinkan." }, 403);

  const body: any = await req.json().catch(() => ({}));
  const token = String(body.token || "");
  const username = String(body.username || "").trim();
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token) || !/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return robloxSubmissionJson({ error: "Tautan atau username Roblox tidak valid." }, 400);
  }

  const tokenHash = await sha256Hex(token);
  const pending = await admin.from("roblox_link_requests")
    .select("id,guild_id,discord_user_id,status,expires_at")
    .eq("token_hash", tokenHash).eq("status", "link_pending").maybeSingle();
  if (pending.error) throw pending.error;
  if (!pending.data || new Date(pending.data.expires_at).getTime() < Date.now()) {
    if (pending.data) await admin.from("roblox_link_requests").update({ status: "expired", token_hash: null }).eq("id", pending.data.id);
    return robloxSubmissionJson({ error: "Tautan sudah digunakan atau kedaluwarsa. Jalankan /verify lagi di Discord." }, 410);
  }

  const lookupResponse = await fetch("https://users.roblox.com/v1/usernames/users", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: true })
  });
  const lookup: any = await lookupResponse.json().catch(() => ({}));
  if (!lookupResponse.ok) return robloxSubmissionJson({ error: "Roblox belum dapat memeriksa username. Coba beberapa saat lagi." }, 502);
  const profile = Array.isArray(lookup.data) ? lookup.data[0] : null;
  if (!profile?.id || !profile?.name) return robloxSubmissionJson({ error: "Username Roblox tidak ditemukan. Periksa ejaannya." }, 404);

  const guildId = String(pending.data.guild_id);
  const discordUserId = String(pending.data.discord_user_id);
  const robloxUserId = String(profile.id);
  const [linkedRoblox, linkedDiscord, bindingResult, membershipsResponse] = await Promise.all([
    admin.from("roblox_verified_accounts").select("discord_user_id").eq("guild_id", guildId).eq("roblox_user_id", robloxUserId).maybeSingle(),
    admin.from("roblox_verified_accounts").select("roblox_user_id").eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle(),
    admin.from("roblox_group_bindings").select("group_id").eq("guild_id", guildId),
    fetch("https://groups.roblox.com/v2/users/" + encodeURIComponent(robloxUserId) + "/groups/roles")
  ]);
  if (linkedRoblox.error || linkedDiscord.error || bindingResult.error) throw linkedRoblox.error || linkedDiscord.error || bindingResult.error;
  if (linkedRoblox.data && String(linkedRoblox.data.discord_user_id) !== discordUserId) {
    return robloxSubmissionJson({ error: "Akun Roblox ini sudah terhubung ke anggota lain. Hubungi Staff." }, 409);
  }
  if (linkedDiscord.data && String(linkedDiscord.data.roblox_user_id) !== robloxUserId) {
    return robloxSubmissionJson({ error: "Discord kamu sudah memiliki akun Roblox tertaut. Hubungi Staff untuk perubahan akun." }, 409);
  }
  const memberships: any = await membershipsResponse.json().catch(() => ({}));
  const boundIds = new Set((bindingResult.data || []).map((item: any) => String(item.group_id)));
  const matchedGroups = (Array.isArray(memberships.data) ? memberships.data : [])
    .filter((item: any) => boundIds.has(String(item.group?.id)))
    .map((item: any) => String(item.group?.name || item.group?.id) + " — " + String(item.role?.name || "Rank tidak diketahui"));
  const groupText = matchedGroups.length ? matchedGroups.join("\n").slice(0, 1000) : "Belum terdeteksi pada group yang terikat.";

  const saved = await admin.from("roblox_link_requests").update({
    roblox_username: String(profile.name), roblox_user_id: robloxUserId,
    status: "pending", submitted_at: new Date().toISOString(), token_hash: null, updated_at: new Date().toISOString()
  }).eq("id", pending.data.id).eq("status", "link_pending").select("id").maybeSingle();
  if (saved.error) {
    if (String(saved.error.code || "") === "23505") return robloxSubmissionJson({ error: "Akun Roblox ini sudah memiliki pengajuan aktif." }, 409);
    throw saved.error;
  }
  if (!saved.data) return robloxSubmissionJson({ error: "Tautan sudah digunakan. Jalankan /verify lagi jika belum ada pengajuan." }, 410);

  try {
    const message = await discord("/channels/" + ROBLOX_REVIEW_CHANNEL_ID + "/messages", "POST", {
      content: "<@&" + ROBLOX_REVIEW_ROLE_ID + "> Pengajuan penghubungan akun Roblox baru memerlukan pemeriksaan.",
      embeds: [{
        color: 0x5865F2,
        title: "PENGAJUAN VERIFIKASI ROBLOX",
        description: "Panel ini sudah tidak digunakan untuk pengaitan akun. Anggota menghubungkan akun secara langsung melalui autentikasi Roblox.",
        fields: [
          { name: "ANGGOTA DISCORD", value: "<@" + discordUserId + ">\nID: " + discordUserId, inline: true },
          { name: "AKUN ROBLOX", value: "**@" + String(profile.name) + "**\n[BUKA PROFIL](https://www.roblox.com/users/" + robloxUserId + "/profile)\nUser ID: " + robloxUserId, inline: true },
          { name: "KEANGGOTAAN GROUP TERIKAT", value: groupText, inline: false },
          { name: "STATUS", value: "MENUNGGU PEMERIKSAAN STAFF", inline: false }
        ],
        footer: { text: "INDONESIAN ACTIVITIES / ROBLOX REVIEW" },
        timestamp: new Date().toISOString()
      }],
      components: [{
        type: 1,
        components: [
          { type: 2, style: 3, label: "Setujui", custom_id: "roblox-request:approve:" + pending.data.id },
          { type: 2, style: 4, label: "Tolak", custom_id: "roblox-request:reject:" + pending.data.id }
        ]
      }],
      allowed_mentions: { parse: [], roles: [ROBLOX_REVIEW_ROLE_ID] }
    });
    const messageId = String(message?.id || "");
    if (!messageId) throw new Error("Discord tidak mengembalikan ID pesan pengajuan.");
    const updated = await admin.from("roblox_link_requests").update({ discord_message_id: messageId })
      .eq("id", pending.data.id).eq("status", "pending");
    if (updated.error) throw updated.error;
    return robloxSubmissionJson({ success: true, status: "pending", message: "Pengajuan berhasil dikirim. Staff akan memeriksa data melalui Discord." });
  } catch (error) {
    await admin.from("roblox_link_requests").update({ status: "notification_failed", token_hash: null, updated_at: new Date().toISOString() })
      .eq("id", pending.data.id).eq("status", "pending");
    console.error("Roblox review notification:", (error as Error).message);
    return robloxSubmissionJson({ error: "Pengajuan belum dapat dikirim ke Staff. Jalankan /verify lagi atau hubungi Staff." }, 502);
  }
}

async function handleRobloxLinkDecision(i: any) {
  const customId = String(i.data?.custom_id || "");
  const [prefix, action, requestId] = customId.split(":");
  const guildId = String(i.guild_id || "");
  const channelId = String(i.channel_id || "");
  const actorId = String(i.member?.user?.id || i.user?.id || "");
  const roles: string[] = i.member?.roles ?? [];
  if (guildId !== ROBLOX_REVIEW_GUILD_ID || guildId !== String(Deno.env.get("DISCORD_GUILD_ID") || "") ||
      channelId !== ROBLOX_REVIEW_CHANNEL_ID || !roles.includes(ROBLOX_REVIEW_ROLE_ID)) {
    return json({ type: 4, data: { content: "Hanya Staff dengan role yang ditentukan di channel pengajuan yang dapat memproses tombol ini.", flags: 64 } });
  }
  if (!["approve", "reject"].includes(action) || !/^[0-9a-f-]{36}$/i.test(requestId || "")) {
    return json({ type: 4, data: { content: "Tombol pengajuan tidak valid.", flags: 64 } });
  }
  EdgeRuntime.waitUntil((async () => {
    try {
      const result = await admin.from("roblox_link_requests")
        .select("id,guild_id,discord_user_id,roblox_user_id,roblox_username,status,discord_message_id")
        .eq("id", requestId).maybeSingle();
      if (result.error) throw result.error;
      const request = result.data;
      if (!request || String(request.guild_id) !== guildId || String(request.discord_message_id) !== String(i.message?.id || "")) {
        throw new Error("Pengajuan tidak cocok dengan pesan Discord ini.");
      }
      if (request.status !== "pending") throw new Error("Pengajuan ini sudah diproses atau tidak lagi menunggu.");

      const nextStatus = action === "approve" ? "approved" : "rejected";
      const claimed = await admin.from("roblox_link_requests").update({
        status: nextStatus, reviewed_at: new Date().toISOString(), reviewed_by: actorId, updated_at: new Date().toISOString()
      }).eq("id", requestId).eq("status", "pending").select("id").maybeSingle();
      if (claimed.error) throw claimed.error;
      if (!claimed.data) throw new Error("Pengajuan sudah diproses oleh Staff lain.");

      let syncNote = "";
      if (action === "approve") {
        try {
          const [sameDiscord, sameRoblox] = await Promise.all([
            admin.from("roblox_verified_accounts").select("roblox_user_id").eq("guild_id", guildId).eq("discord_user_id", String(request.discord_user_id)).maybeSingle(),
            admin.from("roblox_verified_accounts").select("discord_user_id").eq("guild_id", guildId).eq("roblox_user_id", String(request.roblox_user_id)).maybeSingle()
          ]);
          if (sameDiscord.error || sameRoblox.error) throw sameDiscord.error || sameRoblox.error;
          if (sameDiscord.data && String(sameDiscord.data.roblox_user_id) !== String(request.roblox_user_id)) {
            throw new Error("Discord anggota sudah tertaut ke akun Roblox lain.");
          }
          if (sameRoblox.data && String(sameRoblox.data.discord_user_id) !== String(request.discord_user_id)) {
            throw new Error("Akun Roblox sudah tertaut ke anggota Discord lain.");
          }
          const saved = await admin.from("roblox_verified_accounts").upsert({
            guild_id: guildId, discord_user_id: String(request.discord_user_id),
            roblox_user_id: String(request.roblox_user_id), roblox_username: String(request.roblox_username),
            link_method: "staff_approved", verified_at: new Date().toISOString()
          }, { onConflict: "guild_id,discord_user_id" });
          if (saved.error) throw saved.error;
        } catch (error) {
          await admin.from("roblox_link_requests").update({ status: "pending", reviewed_at: null, reviewed_by: null, updated_at: new Date().toISOString() })
            .eq("id", requestId).eq("status", "approved");
          throw error;
        }
        try {
          await syncVerifiedRobloxMember(guildId, String(request.discord_user_id), String(request.roblox_user_id));
          await admin.from("roblox_verified_accounts").update({ last_synced_at: new Date().toISOString() })
            .eq("guild_id", guildId).eq("discord_user_id", String(request.discord_user_id));
        } catch (error) {
          syncNote = " Sinkronisasi rank akan dicoba kembali oleh pemeriksaan otomatis.";
          console.error("Roblox approval initial sync:", (error as Error).message);
        }
      }

      const actor = i.member?.user || i.user || {};
      const audit = await admin.from("discord_command_audit").insert({
        guild_id: guildId, actor_user_id: actorId,
        actor_tag: String(actor.global_name || actor.username || actorId),
        action: action === "approve" ? "roblox_link_approved" : "roblox_link_rejected",
        target_user_id: String(request.discord_user_id),
        details: { request_id: requestId, roblox_user_id: String(request.roblox_user_id), roblox_username: String(request.roblox_username), channel_id: channelId }
      });
      if (audit.error) console.error("Roblox link decision audit:", audit.error.message);

      const label = action === "approve" ? "DISETUJUI" : "DITOLAK";
      const embeds = (i.message?.embeds || []).map((embed: any) => ({
        ...embed,
        color: action === "approve" ? 0x3F6B52 : 0x765252,
        description: String(embed.description || "") + "\n\n**KEPUTUSAN: " + label + "** oleh <@" + actorId + ">." + syncNote,
        fields: (embed.fields || []).map((field: any) => field.name === "STATUS" ? { ...field, value: label } : field),
        footer: { text: "INDONESIAN ACTIVITIES / ROBLOX REVIEW | " + label }
      }));
      const components = (i.message?.components || []).map((row: any) => ({
        ...row, components: (row.components || []).map((component: any) => ({ ...component, disabled: true }))
      }));
      const patch = await fetch("https://discord.com/api/v10/webhooks/" + i.application_id + "/" + i.token + "/messages/@original", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ embeds, components, allowed_mentions: { parse: [] } })
      });
      if (!patch.ok) throw new Error("Gagal memperbarui pesan keputusan: " + patch.status);
    } catch (error) {
      console.error("Roblox link decision:", (error as Error).message);
      await fetch("https://discord.com/api/v10/webhooks/" + i.application_id + "/" + i.token, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "Pengajuan gagal diproses: " + (error as Error).message, flags: 64 })
      }).catch(() => {});
    }
  })());
  return json({ type: 6 });
}
async function startRobloxOAuth(req: Request) {
  const url = new URL(req.url);
  const state = url.searchParams.get("state") || "";
  if (!/^[0-9a-f-]{36}$/i.test(state)) return oauthHtml("Tautan tidak valid", "Sesi penghubungan akun tidak valid. Kembali ke Discord dan jalankan /verify lagi.", 400);
  const pending = await admin.from("roblox_oauth_states")
    .select("state,code_verifier,expires_at").eq("state", state).maybeSingle();
  if (pending.error) throw pending.error;
  if (!pending.data || new Date(pending.data.expires_at).getTime() < Date.now()) {
    await admin.from("roblox_oauth_states").delete().eq("state", state);
    return oauthHtml("Sesi kedaluwarsa", "Kembali ke Discord dan jalankan /verify untuk membuat tautan baru.", 400);
  }
  const clientId = await getRobloxOAuthClientId();
  const redirectUri = Deno.env.get("ROBLOX_REDIRECT_URI") || "https://ruxnqwkcjfxokzsdocns.supabase.co/functions/v1/discord-interactions/roblox/oauth/callback";
  if (!clientId) return oauthHtml("Konfigurasi belum lengkap", "Administrator perlu mengisi Roblox OAuth Client ID pada konfigurasi server.", 500);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(pending.data.code_verifier)));
  const challenge = base64Url(new Uint8Array(digest));
  const authorize = new URL("https://apis.roblox.com/oauth/v1/authorize");
  authorize.searchParams.set("client_id", clientId);
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("scope", "openid profile");
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "S256");
  authorize.searchParams.set("prompt", "consent");
  return Response.redirect(authorize.toString(), 302);
}
async function completeRobloxOAuth(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const oauthError = url.searchParams.get("error");
  if (oauthError) return oauthHtml("Koneksi dibatalkan", "Kamu membatalkan izin Roblox. Tidak ada akun yang dihubungkan.");
  if (!code || !state || state.length > 200) return oauthHtml("Tautan tidak valid", "Sesi koneksi tidak lengkap atau sudah kedaluwarsa. Kembali ke Discord dan coba lagi.", 400);

  const pending = await admin.from("roblox_oauth_states")
    .select("state,guild_id,discord_user_id,code_verifier,expires_at").eq("state", state).maybeSingle();
  if (pending.error) throw pending.error;
  if (!pending.data || new Date(pending.data.expires_at).getTime() < Date.now()) {
    await admin.from("roblox_oauth_states").delete().eq("state", state);
    return oauthHtml("Sesi kedaluwarsa", "Kembali ke Discord dan tekan Hubungkan Roblox sekali lagi.", 400);
  }
  await admin.from("roblox_oauth_states").delete().eq("state", state);

  const clientId = await getRobloxOAuthClientId();
  const redirectUri = Deno.env.get("ROBLOX_REDIRECT_URI") || "https://ruxnqwkcjfxokzsdocns.supabase.co/functions/v1/discord-interactions/roblox/oauth/callback";
  if (!clientId) return oauthHtml("Konfigurasi belum lengkap", "Administrator perlu mengisi Roblox OAuth Client ID pada konfigurasi server.", 500);

  // This flow always uses PKCE; Roblox's PKCE token exchange uses the code verifier instead of a client secret.
  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code", code, redirect_uri: redirectUri,
    client_id: clientId, code_verifier: String(pending.data.code_verifier)
  });
  const tokenResponse = await fetch("https://apis.roblox.com/oauth/v1/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: tokenBody.toString()
  });
  const tokenData: any = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) {
    console.error("Roblox OAuth token exchange:", tokenResponse.status, tokenData.error || tokenData.message || "failed");
    return oauthHtml("Koneksi Roblox gagal", "Roblox tidak dapat menyelesaikan izin aplikasi. Periksa konfigurasi OAuth dan coba lagi.", 400);
  }

  const profileResponse = await fetch("https://apis.roblox.com/oauth/v1/userinfo", {
    headers: { Authorization: "Bearer " + String(tokenData.access_token) }
  });
  const profile: any = await profileResponse.json().catch(() => ({}));
  if (!profileResponse.ok || !/^\d{1,20}$/.test(String(profile.sub || ""))) {
    console.error("Roblox OAuth userinfo:", profileResponse.status);
    return oauthHtml("Identitas Roblox tidak terbaca", "Roblox tidak mengirim identitas akun yang valid. Silakan ulangi proses.", 400);
  }

  const guildId = String(pending.data.guild_id);
  const discordUserId = String(pending.data.discord_user_id);
  const robloxUserId = String(profile.sub);
  const robloxUsername = String(profile.preferred_username || profile.nickname || profile.name || "Roblox User");
  const existing = await admin.from("roblox_verified_accounts")
    .select("discord_user_id").eq("guild_id", guildId).eq("roblox_user_id", robloxUserId).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data && String(existing.data.discord_user_id) !== discordUserId) {
    return oauthHtml("Akun Roblox sudah digunakan", "Akun Roblox ini sudah tertaut ke anggota Discord lain. Hubungi High Rank jika tautan tersebut keliru.", 409);
  }

  const saved = await admin.from("roblox_verified_accounts").upsert({
    guild_id: guildId, discord_user_id: discordUserId,
    roblox_user_id: robloxUserId, roblox_username: robloxUsername,
    link_method: "roblox_oauth", verified_at: new Date().toISOString()
  }, { onConflict: "guild_id,discord_user_id" });
  if (saved.error) {
    if (String(saved.error.code || "") === "23505") return oauthHtml("Akun sudah tertaut", "Akun Roblox ini sudah digunakan oleh akun Discord lain.", 409);
    throw saved.error;
  }

  try {
    const synced = await syncVerifiedRobloxMember(guildId, discordUserId, robloxUserId);
    await admin.from("roblox_verified_accounts").update({ last_synced_at: new Date().toISOString() })
      .eq("guild_id", guildId).eq("discord_user_id", discordUserId);
    return oauthHtml("Akun berhasil dihubungkan", "Roblox @" + robloxUsername + " berhasil ditautkan ke Discord. Sinkronisasi awal selesai; " + String(synced.addedRoles?.length || 0) + " role ditambahkan dan " + String(synced.removedRoles?.length || 0) + " role disesuaikan. Kamu bisa kembali ke Discord.");
  } catch (e) {
    console.error("Roblox OAuth initial sync:", (e as Error).message);
    return oauthHtml(
      "Akun berhasil dihubungkan",
      "Roblox @" + robloxUsername + " sudah tersimpan dan tidak perlu dihubungkan ulang. Sinkronisasi rank/role awal belum berhasil: " +
        String((e as Error).message || "kendala sementara").slice(0, 180) +
        ". Pastikan akun Roblox kamu sudah menjadi anggota salah satu Group yang terhubung, lalu kembali ke Discord dan jalankan /verify lagi. Jika masih gagal, hubungi Staff.",
      200
    );
  }
}

async function completeRobloxDiscordOAuth(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const oauthError = url.searchParams.get("error");
  if (oauthError) return oauthHtml("Koneksi dibatalkan", "Kamu membatalkan izin koneksi Discord. Tidak ada akun yang dihubungkan.");
  if (!code || !state || state.length > 200) return oauthHtml("Tautan tidak valid", "Sesi koneksi tidak lengkap atau sudah kedaluwarsa.", 400);

  const pending = await admin.from("roblox_discord_oauth_states")
    .select("state,guild_id,discord_user_id,expires_at").eq("state", state).maybeSingle();
  if (pending.error) throw pending.error;
  if (!pending.data || new Date(pending.data.expires_at).getTime() < Date.now()) {
    await admin.from("roblox_discord_oauth_states").delete().eq("state", state);
    return oauthHtml("Sesi kedaluwarsa", "Kembali ke Discord dan tekan Hubungkan Roblox sekali lagi.", 400);
  }
  await admin.from("roblox_discord_oauth_states").delete().eq("state", state);

  const botToken = Deno.env.get("DISCORD_BOT_TOKEN") || "";
  const clientId = Deno.env.get("DISCORD_CLIENT_ID") || atob(botToken.split(".")[0] || "");
  const clientSecret = Deno.env.get("DISCORD_CLIENT_SECRET");
  const redirectUri = Deno.env.get("DISCORD_REDIRECT_URI") || "https://ruxnqwkcjfxokzsdocns.supabase.co/functions/v1/discord-interactions/oauth/callback";
  if (!clientId || !clientSecret) return oauthHtml("Konfigurasi belum lengkap", "Administrator perlu mengisi Discord Client Secret pada Supabase Edge Function Secrets.", 500);

  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code", code, redirect_uri: redirectUri
  });
  const basic = btoa(clientId + ":" + clientSecret);
  const tokenResponse = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenBody.toString()
  });
  const tokenData: any = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) {
    console.error("Discord OAuth token exchange:", tokenResponse.status, tokenData.error || tokenData.message || "failed");
    return oauthHtml("Koneksi gagal", "Discord tidak dapat menyelesaikan izin aplikasi. Coba ulangi dari panel bot.", 400);
  }

  const authHeaders = { Authorization: "Bearer " + String(tokenData.access_token) };
  const [meResponse, connectionsResponse] = await Promise.all([
    fetch("https://discord.com/api/v10/users/@me", { headers: authHeaders }),
    fetch("https://discord.com/api/v10/users/@me/connections", { headers: authHeaders })
  ]);
  const me: any = await meResponse.json().catch(() => ({}));
  const connections: any = await connectionsResponse.json().catch(() => []);
  if (!meResponse.ok || String(me.id || "") !== String(pending.data.discord_user_id)) {
    return oauthHtml("Akun Discord tidak cocok", "Selesaikan koneksi menggunakan akun Discord yang sama dengan akun yang menekan tombol di server.", 403);
  }
  if (!connectionsResponse.ok || !Array.isArray(connections)) {
    return oauthHtml("Koneksi tidak dapat dibaca", "Discord belum memberikan akses untuk membaca Connections. Ulangi proses dan setujui izin yang diminta.", 400);
  }
  const roblox = connections.find((c: any) => String(c.type || "").toLowerCase() === "roblox" && /^\d{1,20}$/.test(String(c.id || "")));
  if (!roblox) return oauthHtml("Akun Roblox belum terhubung", "Hubungkan Roblox terlebih dahulu melalui Discord Settings → Connections, lalu tekan Hubungkan Roblox di server.");
  
  const guildId = String(pending.data.guild_id);
  const discordUserId = String(pending.data.discord_user_id);
  const robloxUserId = String(roblox.id);
  const existing = await admin.from("roblox_verified_accounts")
    .select("discord_user_id").eq("guild_id", guildId).eq("roblox_user_id", robloxUserId).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data && String(existing.data.discord_user_id) !== discordUserId) {
    return oauthHtml("Akun Roblox sudah digunakan", "Akun Roblox ini sudah tertaut ke anggota Discord lain. Hubungi High Rank jika tautan tersebut keliru.", 409);
  }

  const profileResponse = await fetch("https://users.roblox.com/v1/users/" + encodeURIComponent(robloxUserId));
  const profile: any = await profileResponse.json().catch(() => ({}));
  const robloxUsername = String(profile.name || roblox.name || "Roblox User");
  const saved = await admin.from("roblox_verified_accounts").upsert({
    guild_id: guildId, discord_user_id: discordUserId,
    roblox_user_id: robloxUserId, roblox_username: robloxUsername,
    link_method: "discord_connection",
    verified_at: new Date().toISOString()
  }, { onConflict: "guild_id,discord_user_id" });
  if (saved.error) {
    if (String(saved.error.code || "") === "23505") return oauthHtml("Akun sudah tertaut", "Akun Roblox ini sudah digunakan oleh akun Discord lain.", 409);
    throw saved.error;
  }

  try {
    const synced = await syncVerifiedRobloxMember(guildId, discordUserId, robloxUserId);
    await admin.from("roblox_verified_accounts").update({ last_synced_at: new Date().toISOString() })
      .eq("guild_id", guildId).eq("discord_user_id", discordUserId);
    return oauthHtml("Akun berhasil dihubungkan", "Roblox @" + robloxUsername + " sudah terhubung ke Discord. Sinkronisasi awal berhasil; " + String(synced.addedRoles?.length || 0) + " role ditambahkan dan " + String(synced.removedRoles?.length || 0) + " role disesuaikan. Kamu bisa kembali ke Discord.");
  } catch (e) {
    console.error("Roblox OAuth initial sync:", (e as Error).message);
    return oauthHtml("Akun terhubung, sinkronisasi perlu diperiksa", "Roblox @" + robloxUsername + " sudah tertaut, tetapi sinkronisasi rank/role gagal. Hubungi High Rank untuk memeriksa konfigurasi group dan API Key.", 500);
  }
}


const TEMP_DOC_COMMAND = "kirim-dokumentasi";
const TEMP_DOC_CHUNKS = [
`DOKUMENTASI PROYEK DISCORD BOT INDONESIA ACTIVITIES — 1/4

IDENTITAS
Repository: ATH777-byte/tni-activities
Branch: main
Guild ID: 1540961131986681886
Roblox Group ID: 361147369
High Rank Role ID: 1546156082034901133
Supabase Project: ruxnqwkcjfxokzsdocns
Edge Function: discord-interactions

INSTRUKSI UTAMA
Jangan membuat ulang bot dari nol. Audit kode, struktur repository, database, command, dan sistem yang tersedia. Pertahankan fitur lama yang masih berfungsi.

ROBLOX VERIFICATION & ROLE SYNC
Pertahankan /verify, /update, /bind, /bindsync.
- /verify membuat tautan satu kali ke formulir website untuk mengajukan username Roblox; akun baru tertaut setelah Staff menyetujui melalui Discord.
- Pengajuan dikirim ke channel 1583698807017705512; hanya role 1581277794338340934 yang dapat menyetujui atau menolak.
- Setelah disetujui, sistem memulai sinkronisasi rank dan pemeriksaan otomatis menggunakan Roblox User ID yang tersimpan.
- /update memperbarui nama dan role tanpa mengulang verifikasi.
- /bind mendukung Bind All Current and Future Group Roles.
- /bindsync menyinkronkan role yang dikonfigurasi.
- Dukung beberapa role bila konfigurasi mengizinkan.
- Warna role mengikuti warna asli Discord.

DASHBOARD VERIFIKASI
Tampilkan Discord Name, Roblox Name, Roblox ID, Rank, Discord Roles, status Sinkron/Tidak Sinkron/Belum Diverifikasi, tombol Sync Role, dan riwayat perubahan.`,
`DOKUMENTASI INDONESIA ACTIVITIES — 2/4

ACTIVITY CHECK
Pantau reaksi anggota secara real-time menggunakan Discord Gateway apabila tersedia.
1. Bot mengirim pesan Activity Check.
2. Anggota memberi reaksi ✅.
3. Bot mencatat aktivitas.
4. Setiap reaksi baru dicatat.
5. Penghapusan reaksi memperbarui status.
6. Sistem menampilkan hasil pemeriksaan.

ACTIVITY LOG
Catat anggota yang memberi/menghapus reaksi, waktu aktivitas, status, dan seluruh perubahan selama pemeriksaan. Hindari log duplikat dan waktu yang tidak akurat. Buat log akhir sebelum data sementara dibersihkan.

REKAP & RESET
Simpan rekap akhir, bersihkan data sementara setelah rekap, reset sesuai jadwal WIB, dan jangan hapus riwayat yang masih diperlukan.

COMMAND AKTIVITAS
/dailyactivities
/attendance
/activityprofile
/leaderboard
/activityreset
/activityexport
/activitylog
Fungsi harus mengikuti implementasi aktual.

DASHBOARD ADMINISTRASI
Tampilkan tabel Discord Name, Roblox Name, Roblox ID, Pangkat, Jabatan, Matra, Status Aktivitas, dan Riwayat Aktivitas. Sediakan pencarian anggota.`,
`DOKUMENTASI INDONESIA ACTIVITIES — 3/4

ADMINISTRASI & MODERASI
Moderasi: /warn, /warnings, /clearwarn, /timeout, /ban, /baneverytime, /unban, /userinfo.
Evaluasi: /staffevaluation, /ticketstats.
Personel: /inactive, /attendancehistory, /memberstats.
Audit: /modlogs, /systemstatus.
Informasi: /serverinfo, /stafflist, /rules, /help.
Anggota biasa tidak boleh menjalankan command khusus High Rank/admin.

TICKET SYSTEM
Pertahankan /ticket-panel dan kategori:
1. Bantuan / Support
2. Pengaduan
3. Pelaporan Anggota
4. Permintaan Kerja Sama
5. Lainnya
6. Pendaftaran Umum
7. Pendaftaran Pemerintahan & TNI/POLRI
8. Pengajuan Wirausaha
Label kategori menggunakan Unicode bold sesuai desain sebelumnya.

Channel tiket privat dengan akses pemilik, High Rank, dan bot. Format: 🎟️︱nama-pembuka-ticket. Nama harus aman untuk channel Discord.

ROUTING
Category pertama: 1565182243012350012
Category kedua: 1583217765555372218
Panel di category pertama membuat tiket di category pertama; panel di category kedua membuat tiket di category kedua; panel di luar keduanya memakai category pertama sebagai fallback. Jangan ubah aturan ini.

BATASAN & TOMBOL
Satu anggota maksimal satu tiket aktif per category tujuan. Pisahkan tiket bantuan dari alur tiket pendaftaran.
Claim Ticket menandai petugas; Close Ticket menutup; Delete Ticket menghapus sesuai izin. Status dan pemilik harus konsisten.`,
`DOKUMENTASI INDONESIA ACTIVITIES — 4/4

ANNOUNCEMENT
Pertahankan /announcement dengan parameter Channel, Judul, Pesan, Ping, dan Proof/lampiran. Pilihan ping: none, everyone, here.
Admin/High Rank memilih channel, mengisi judul/pesan, memilih ping, mengunggah lampiran bila perlu, lalu bot mengirim dan memberi konfirmasi.
@everyone dan @here harus benar-benar memicu notifikasi sesuai perilaku Discord. none tidak boleh mention. allowed_mentions harus konsisten untuk pesan biasa maupun multipart upload.
Implementasi sebelumnya disebut menggunakan allowed_mentions parse everyone/here saat ping aktif. Deployment versi 80 pernah dilaporkan ACTIVE; periksa kode dan kondisi terbaru.

KEAMANAN
Validasi role dan izin. Jangan mengekspos token bot atau secret Supabase. Jangan menghapus data historis sembarangan. Hindari data ganda. Isolasi kegagalan antarfitur.

STANDAR PENGEMBANGAN
Audit seluruh repository, command, database, dan integrasi sebelum mengubah kode. Jangan membuat command duplikat, menghapus fitur aktif, mengganti nama command tanpa persetujuan, mengarang ID, atau mengubah database tanpa alasan jelas. Periksa TypeScript, Discord API, permission, lalu uji sebelum deploy.

HASIL AUDIT
Dokumentasikan semua fitur, fungsi command, alur kerja, hubungan antarfitur, struktur, hak akses role, integrasi Discord/Roblox/Supabase, bug, konflik, dan rekomendasi.
Gunakan status: BERJALAN, PERLU PERBAIKAN, BELUM TERSEDIA, BELUM TERVERIFIKASI.

INSTRUKSI TERAKHIR
JANGAN LANGSUNG MELAKUKAN PERUBAHAN BESAR. Mulai dengan audit kode dan laporan kondisi sistem. Informasi yang tidak terbukti dari kode/pengujian harus ditandai BELUM TERVERIFIKASI. Jangan membuat asumsi sendiri.`
];

async function ensureTemporaryDocumentationCommand(applicationId: string, guildId: string) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  if (!token || !applicationId || !guildId) return;
  const base = "https://discord.com/api/v10/applications/" + applicationId + "/guilds/" + guildId + "/commands";
  const headers = { Authorization: "Bot " + token, "Content-Type": "application/json" };
  const listed = await fetch(base, { headers: { Authorization: "Bot " + token } });
  if (!listed.ok) throw new Error("Cannot inspect guild commands: " + listed.status);
  const commands = await listed.json();
  if (Array.isArray(commands) && commands.some((c: any) => c.name === TEMP_DOC_COMMAND)) return;
  const created = await fetch(base, {
    method: "POST", headers,
    body: JSON.stringify({ name: TEMP_DOC_COMMAND, description: "Kirim dokumentasi lengkap proyek INDONESIA ACTIVITIES ke channel ini" })
  });
  if (!created.ok) throw new Error("Cannot register temporary documentation command: " + created.status);
}



const ROLE_CHECK_COMMAND = "rolecheck";
async function ensureRobloxVerifyCommand(applicationId: string, guildId: string) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  if (!token || !applicationId || !guildId) return;
  const base = "https://discord.com/api/v10/applications/" + applicationId + "/guilds/" + guildId + "/commands";
  const headers = { Authorization: "Bot " + token, "Content-Type": "application/json" };
  const listed = await fetch(base, { headers: { Authorization: "Bot " + token } });
  if (!listed.ok) throw new Error("Cannot inspect /verify command: " + listed.status);
  const commands = await listed.json();
  const existing = Array.isArray(commands) ? commands.find((c: any) => c.name === "verify") : null;
  const payload = { name: "verify", description: "Hubungkan akun Roblox atau perbarui rank dan role yang sudah terhubung" };
  if (!existing) {
    const created = await fetch(base, { method: "POST", headers, body: JSON.stringify(payload) });
    if (!created.ok) throw new Error("Cannot register /verify: " + created.status);
    return;
  }
  if (existing.description !== payload.description || (Array.isArray(existing.options) && existing.options.length > 0)) {
    const updated = await fetch(base + "/" + String(existing.id), { method: "PATCH", headers, body: JSON.stringify(payload) });
    if (!updated.ok) throw new Error("Cannot update /verify: " + updated.status);
  }
}

async function ensureRoleCheckCommand(applicationId: string, guildId: string) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  if (!token || !applicationId || !guildId) return;
  const base = "https://discord.com/api/v10/applications/" + applicationId + "/guilds/" + guildId + "/commands";
  const listed = await fetch(base, { headers: { Authorization: "Bot " + token } });
  if (!listed.ok) throw new Error("Cannot inspect guild commands for /rolecheck: " + listed.status);
  const commands = await listed.json();
  if (Array.isArray(commands) && commands.some((c: any) => c.name === ROLE_CHECK_COMMAND)) return;
  const created = await fetch(base, {
    method: "POST",
    headers: { Authorization: "Bot " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ name: ROLE_CHECK_COMMAND, description: "Periksa role Discord yang cocok dengan KEMENHAN (read-only)" })
  });
  if (!created.ok) throw new Error("Cannot register /rolecheck: " + created.status);
}

const VERIFY_PANEL_COMMAND = "panel-verify";
async function ensureVerificationPanelCommand(applicationId: string, guildId: string) {
  const token = Deno.env.get("DISCORD_BOT_TOKEN");
  if (!token || !applicationId || !guildId) return;
  const base = "https://discord.com/api/v10/applications/" + applicationId + "/guilds/" + guildId + "/commands";
  const headers = { Authorization: "Bot " + token, "Content-Type": "application/json" };
  const listed = await fetch(base, { headers: { Authorization: "Bot " + token } });
  if (!listed.ok) throw new Error("Cannot inspect panel command: " + listed.status);
  const commands = await listed.json();
  if (Array.isArray(commands) && commands.some((c: any) => c.name === VERIFY_PANEL_COMMAND)) return;
  const created = await fetch(base, {
    method: "POST", headers,
    body: JSON.stringify({ name: VERIFY_PANEL_COMMAND, description: "Kirim panel verifikasi Roblox ke channel ini" })
  });
  if (!created.ok) throw new Error("Cannot register /panel: " + created.status);
}
async function sendVerificationPanel(i: any) {
  const guildId = Deno.env.get("DISCORD_GUILD_ID");
  const roles: string[] = i.member?.roles ?? [];
  if (!guildId || String(i.guild_id || "") !== guildId || !roles.includes(HIGH_RANK_ROLE_ID)) {
    await sendInteractionFollowup(i, { content: "Command /panel hanya dapat digunakan High Rank di server resmi.", flags: 64 });
    return;
  }
  const channelId = String(i.channel_id || "");
  if (!channelId) throw new Error("Channel tujuan tidak ditemukan.");
  await discord("/channels/" + channelId + "/messages", "POST", {
    embeds: [{
      color: 0x287A78,
      title: "🏛️ PUSAT VERIFIKASI ANGGOTA",
      description: [
        "*INDONESIA ACTIVITIES*",
        "",
        "Selamat datang di **INDONESIA ACTIVITIES!**",
        "",
        "Untuk memenuhi ketentuan keanggotaan, seluruh anggota diwajibkan menghubungkan akun **Discord** dengan akun **Roblox** melalui sistem verifikasi resmi.",
        "",
        "> **TATA CARA MENGHUBUNGKAN AKUN**",
        "> 1. Tekan tombol **Hubungkan Roblox** di bawah panel.",
        "> 2. Buka halaman verifikasi resmi INDONESIAN ACTIVITIES.",
        "> 3. Masukkan username Roblox yang ingin dihubungkan.",
        "> 4. Bot mengirim data dan informasi group ke channel pemeriksaan Staff.",
        "> 5. Staff memeriksa data lalu memilih **Setujui** atau **Tolak** melalui Discord.",
        "> 6. Jika disetujui, akun tertaut dan sinkronisasi rank dimulai.",
        "",
        "**TIDAK PERLU**",
        "Login Roblox OAuth dan kode bio tidak diperlukan. Username yang dikirim belum otomatis dianggap terverifikasi.",
        "",
        "Anggota menghubungkan akun Roblox secara langsung melalui autentikasi resmi. Tidak diperlukan persetujuan manual Staff."
      ].join("\n"),
      footer: { text: "INDONESIA ACTIVITIES  |  AUTOMATED ACCOUNT LINKING" }
    }],
    components: [{
      type: 1,
      components: [{ type: 2, style: 1, label: "Hubungkan Roblox", custom_id: "roblox:connect" }]
    }],
    allowed_mentions: { parse: [] }
  });
  commandAudit(i, "verification_panel_send", undefined, { channel_id: channelId });
  await sendInteractionFollowup(i, { content: "Panel verifikasi berhasil dikirim ke channel ini.", flags: 64 });
}
async function submitVerificationModal(_i: any) {
  return json({ type: 4, data: {
    content: "Gunakan tombol Hubungkan Roblox untuk mengaitkan akun secara langsung melalui autentikasi Roblox. Tidak diperlukan persetujuan Staff.",
    flags: 64
  } });
}

async function sendTemporaryDocumentation(i: any) {
  const guildId = Deno.env.get("DISCORD_GUILD_ID");
  const roles: string[] = i.member?.roles ?? [];
  if (!guildId || String(i.guild_id || "") !== guildId) {
    await sendInteractionFollowup(i, { content: "Command hanya dapat digunakan di server resmi.", flags: 64 });
    return;
  }
  if (!roles.includes(HIGH_RANK_ROLE_ID)) {
    await sendInteractionFollowup(i, { content: "Command ini hanya untuk High Rank.", flags: 64 });
    return;
  }
  const channelId = String(i.channel_id || "");
  if (!channelId) {
    await sendInteractionFollowup(i, { content: "Channel tujuan tidak ditemukan.", flags: 64 });
    return;
  }
  try {
    for (let index = 0; index < TEMP_DOC_CHUNKS.length; index++) {
      await discord("/channels/" + channelId + "/messages", "POST", {
        content: TEMP_DOC_CHUNKS[index],
        allowed_mentions: { parse: [] }
      });
      if (index < TEMP_DOC_CHUNKS.length - 1) await new Promise(resolve => setTimeout(resolve, 3500));
    }
    commandAudit(i, "send_project_documentation", undefined, { channel_id: channelId, message_count: TEMP_DOC_CHUNKS.length });
    await sendInteractionFollowup(i, { content: "Dokumentasi berhasil dikirim dalam " + TEMP_DOC_CHUNKS.length + " pesan.", flags: 64 });
  } catch (e) {
    console.error("temporary documentation command:", (e as Error).message);
    await sendInteractionFollowup(i, { content: "Pengiriman berhenti karena Discord/API mengalami kendala. Coba lagi setelah beberapa saat.", flags: 64 }).catch(() => {});
  }
}


async function resolveBanTarget(input: string, guildId: string) {
  const value = input.trim().replace(/^@/, "");
  if (!value) throw new Error("Masukkan Discord ID atau username Discord.");
  if (/^\d{17,20}$/.test(value)) {
    let user: any = { id: value, username: value };
    try { user = await discord("/users/" + value, "GET", undefined); } catch {}
    return { id: value, user };
  }
  const members = await getGuildMembers(guildId);
  const matches = members.filter((m: any) => String(m.user?.username || "").toLowerCase() === value.toLowerCase());
  if (matches.length === 0) throw new Error("Username Discord asli tidak ditemukan di server. Gunakan Discord ID jika anggota sudah tidak berada di server.");
  if (matches.length > 1) throw new Error("Username cocok lebih dari satu akun. Gunakan Discord ID agar tidak salah sasaran.");
  return { id: String(matches[0].user.id), user: matches[0].user };
}


async function isProtectedByHighRank(targetId: string, guildId: string) {
  const guildRoles = await discord("/guilds/" + guildId + "/roles", "GET", undefined);
  if (!Array.isArray(guildRoles)) throw new Error("Gagal memeriksa hierarki role server.");
  const highRankRole = guildRoles.find((role: any) => String(role.id) === HIGH_RANK_ROLE_ID);
  if (!highRankRole) throw new Error("Role High Rank tidak ditemukan. Proses ban dibatalkan demi keamanan.");

  let member: any;
  try {
    member = await discord("/guilds/" + guildId + "/members/" + targetId, "GET", undefined);
  } catch (error) {
    if (String((error as Error).message || error).includes("404")) return false;
    throw new Error("Gagal memeriksa role target. Proses ban dibatalkan demi keamanan.");
  }

  const memberRoleIds: string[] = Array.isArray(member?.roles) ? member.roles.map((id: any) => String(id)) : [];
  const protectedRoleIds = guildRoles
    .filter((role: any) => Number(role.position) >= Number(highRankRole.position))
    .map((role: any) => String(role.id));
  return memberRoleIds.some((id: string) => protectedRoleIds.includes(id));
}


async function resolveUnbanTarget(input: string, guildId: string) {
  const value = input.trim().replace(/^@/, "");
  if (!value) throw new Error("Masukkan Discord ID atau username Discord.");
  if (/^\d{17,20}$/.test(value)) {
    let user: any = { id: value, username: value };
    try { user = await discord("/users/" + value, "GET", undefined); } catch {}
    return { id: value, user };
  }
  const matches: any[] = [];
  let after = "";
  for (let page = 0; page < 20; page++) {
    const query = new URLSearchParams({ limit: "1000" });
    if (after) query.set("after", after);
    const batch = await discord("/guilds/" + guildId + "/bans?" + query.toString(), "GET", undefined);
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const entry of batch) {
      if (String(entry.user?.username || "").toLowerCase() === value.toLowerCase()) matches.push(entry.user);
    }
    if (batch.length < 1000) break;
    after = String(batch[batch.length - 1].user?.id || "");
    if (!after) break;
  }
  if (matches.length === 0) throw new Error("Username Discord asli tidak ditemukan pada daftar ban. Gunakan Discord ID jika tersedia.");
  if (matches.length > 1) throw new Error("Username cocok dengan lebih dari satu akun yang diban. Gunakan Discord ID.");
  return { id: String(matches[0].id), user: matches[0] };
}

function commandReply(message: string) {
  const raw = String(message || "Tidak ada informasi.").trim().slice(0, 3800);
  const lines = raw.split("\n");
  const first = (lines[0] || "").trim();
  const hasHeading = first.length > 0 && first.length <= 90 && (/^[A-Z0-9 /—–|•_-]+$/.test(first) || /^(ATTENDANCE|MEMBER|STAFF|SERVER|ACTIVITY|MODERATION|TICKET|WARNING|SYSTEM|LEADERBOARD|DAILY)/i.test(first));
  const title = (hasHeading ? first : "INDONESIAN ACTIVITIES").replace(/^[#*_\s]+|[#*_\s]+$/g, "").slice(0, 240);
  const description = (hasHeading ? lines.slice(1).join("\n").trim() : raw).slice(0, 3900) || "Informasi berhasil dimuat.";
  const lower = raw.toLowerCase();
  const failed = /gagal|ditolak|tidak dapat|tidak ditemukan|belum tersedia|akses ditolak|kendala|error|invalid/.test(lower);
  const success = /berhasil|sukses|dibersihkan|dihapus|diperbarui|diterima|terkirim/.test(lower);
  const warning = /peringatan|warning|belum|batas penggunaan|tidak aktif|pending/.test(lower);
  const color = failed ? 0xD94F55 : success ? 0x35A477 : warning ? 0xD9A441 : 0x5865F2;
  const icon = failed ? "⛔" : success ? "✅" : warning ? "⚠️" : "📋";
  const embed = {
    color,
    title: icon + "  " + title,
    description,
    footer: { text: "INDONESIAN ACTIVITIES  •  COMMAND CENTER" },
    timestamp: new Date().toISOString()
  };
  return json({ type: 4, data: { embeds: [embed], flags: 64, allowed_mentions: { parse: [] } } });
}

function commandFileReply(filename: string, content: string) {
  const form = new FormData();
  form.append("payload_json", JSON.stringify({ type: 4, data: { content: "📎 **Activity Check berhasil diekspor**\\nFile: `" + filename + "`", flags: 64, attachments: [{ id: 0, filename }] } }));
  form.append("files[0]", new Blob([content], { type: "text/csv;charset=utf-8" }), filename);
  return new Response(form, { headers: { "Cache-Control": "no-store" } });
}

function commandTag(u: any) { return String(u?.global_name || u?.username || u?.id || "Unknown").slice(0, 80); }
function commandTime(v: any) { return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short", hour12: false }).format(new Date(v)) + " WIB"; }

const askRate = new Map<string, number[]>();
async function processAsk(i: any) {
  const token = (Deno.env.get("GROQ_API_KEY") || "").replace(/\s+/g, "");
  const userId = String(i.member?.user?.id || i.user?.id || "unknown");
  const question = String(i.data?.options?.find((x: any) => x.name === "pertanyaan")?.value || "").trim();
  const followup = async (content: string) => {
    const appId = String(i.application_id || "");
    const interactionToken = String(i.token || "");
    if (!appId || !interactionToken) return;
    const res = await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [{
          color: 0x5865F2,
          title: "🤖  JAWABAN AI",
          description: content.slice(0, 3900),
          footer: { text: "INDONESIAN ACTIVITIES  •  AI ASSISTANT" },
          timestamp: new Date().toISOString()
        }],
        allowed_mentions: { parse: [] }
      })
    });
    if (!res.ok) console.error("AI answer follow-up failed:", res.status, (await res.text()).slice(0, 300));
  };
  try {
    if (!question || question.length < 2) return await followup("Tuliskan pertanyaan yang ingin diajukan.");
    if (question.length > 1200) return await followup("Pertanyaan terlalu panjang. Batas maksimal 1.200 karakter.");
    const now = Date.now();
    const recent = (askRate.get(userId) || []).filter(t => now - t < 60_000);
    if (recent.length >= 5) return await followup("Batas penggunaan tercapai. Coba lagi dalam satu menit (maksimal 5 pertanyaan per menit).");
    recent.push(now);
    askRate.set(userId, recent);
    if (!token) return await followup("Fitur AI belum aktif karena API key belum dikonfigurasi oleh pengelola server.");
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: "Kamu adalah asisten AI untuk komunitas Indonesian Activities. Jawab pertanyaan dengan akurat, jelas, sopan, dan ringkas dalam bahasa yang digunakan penanya (utamakan bahasa Indonesia). Untuk pertanyaan pengetahuan umum, jelaskan konteks seperlunya. Jika tidak yakin atau informasi dapat berubah, nyatakan keterbatasan dan jangan mengarang fakta. Jangan mengaku memiliki akses ke data privat server atau informasi real-time yang tidak diberikan. Tolak permintaan yang berbahaya atau melanggar hukum secara aman. Maksimal sekitar 1.700 karakter." },
          { role: "user", content: question }
        ],
        max_completion_tokens: 650,
        temperature: 0.4
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Groq API error:", response.status, JSON.stringify(data).slice(0, 500));
      return await followup("Maaf, layanan AI sedang tidak dapat menjawab. Coba lagi beberapa saat.");
    }
    const answer = String(data.choices?.[0]?.message?.content || "").trim();
    return await followup(answer || "Maaf, AI belum menghasilkan jawaban. Silakan coba pertanyaan lain.");
  } catch (e) {
    console.error("AI question handler:", (e as Error).message);
    return await followup("Terjadi kendala saat memproses pertanyaan. Silakan coba lagi.");
  }
}


const ROBLOX_GROUP_ID = "361147369";
async function robloxRequest(path: string, method = "GET", body?: unknown) {
  const key = Deno.env.get("ROBLOX_API_KEY");
  if (!key) throw new Error("ROBLOX_API_KEY belum tersedia pada Edge Function.");
  const response = await fetch("https://apis.roblox.com" + path, {
    method,
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 300) }; }
  if (!response.ok) throw new Error("Roblox API " + response.status + ": " + String(data.message || data.error || "permintaan ditolak").slice(0, 240));
  return data;
}
async function getRobloxGroupMembershipForUser(groupId: string, robloxUserId: string) {
  const filter = "user == 'users/" + String(robloxUserId) + "'";
  const query = new URLSearchParams({ maxPageSize: "10", filter });
  const data = await robloxRequest("/cloud/v2/groups/" + encodeURIComponent(String(groupId)) + "/memberships?" + query.toString());
  const membership = Array.isArray(data.groupMemberships) ? data.groupMemberships[0] : null;
  if (!membership) return null;
  const rolePath = String(membership.role || "");
  const roleId = rolePath.split("/").pop() || "";
  if (!roleId) throw new Error("Roblox membership tidak mengembalikan role ID yang valid.");
  return { group: { id: String(groupId) }, role: { id: roleId }, membership };
}
async function getRobloxGroupRoles() {
  const all: any[] = [];
  let pageToken = "";
  for (let page = 0; page < 20; page++) {
    const query = new URLSearchParams({ maxPageSize: "20" });
    if (pageToken) query.set("pageToken", pageToken);
    const data = await robloxRequest("/cloud/v2/groups/" + ROBLOX_GROUP_ID + "/roles?" + query.toString());
    all.push(...(Array.isArray(data.groupRoles) ? data.groupRoles : []));
    pageToken = String(data.nextPageToken || "");
    if (!pageToken) break;
  }
  return all;
}
async function handleRobloxAutocomplete(i: any) {
  const guildId = Deno.env.get("DISCORD_GUILD_ID");
  const roles: string[] = i.member?.roles ?? [];
  if (!guildId || i.guild_id !== guildId || !roles.includes(HIGH_RANK_ROLE_ID)) return json({ type: 8, data: { choices: [] } });
  const command = String(i.data?.name || "");
  const focused = (i.data?.options || []).find((o: any) => o.focused);

  if (command === "__legacy_bindrole_removed__" && focused?.name === "roblox_role") {
    try {
      const binding = await admin.from("roblox_group_bindings").select("group_id").eq("guild_id", guildId).maybeSingle();
      if (binding.error || !binding.data) return json({ type: 8, data: { choices: [] } });
      const term = String(focused.value || "").toLowerCase();
      const groupRoles = await getRobloxGroupRolesFor(String(binding.data.group_id));
      const choices = groupRoles.filter((role: any) => role && role.id && String(role.displayName || role.name || "").toLowerCase().includes(term))
        .slice(0, 25).map((role: any) => ({ name: (String(role.displayName || role.name) + " (Rank " + String(role.rank ?? "?") + ")").slice(0, 100), value: String(role.id) }));
      return json({ type: 8, data: { choices } });
    } catch (e) { console.error("Roblox bind autocomplete:", (e as Error).message); return json({ type: 8, data: { choices: [] } }); }
  }
  if (!["promote", "unpromote"].includes(command) || focused?.name !== "role_tujuan") return json({ type: 8, data: { choices: [] } });
  try {
    const term = String(focused.value || "").toLowerCase();
    const groupRoles = await getRobloxGroupRoles();
    const choices = groupRoles
      .filter((role: any) => role && role.id && role.name && String(role.name).toLowerCase().includes(term))
      .slice(0, 25)
      .map((role: any) => ({ name: (String(role.name) + " (Rank " + String(role.rank ?? "?") + ")").slice(0, 100), value: String(role.id) }));
    return json({ type: 8, data: { choices } });
  } catch (e) {
    console.error("Roblox role autocomplete:", (e as Error).message);
    return json({ type: 8, data: { choices: [] } });
  }
}
async function resolveRobloxMember(username: string) {
  const clean = username.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,20}$/.test(clean)) throw new Error("Username Roblox tidak valid. Masukkan username, bukan display name.");
  const userResponse = await fetch("https://users.roblox.com/v1/usernames/users", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [clean], excludeBannedUsers: false })
  });
  const userData: any = await userResponse.json().catch(() => ({}));
  if (!userResponse.ok) throw new Error("Gagal mencari username Roblox.");
  const user = userData.data?.[0];
  if (!user?.id) throw new Error("Username Roblox tidak ditemukan.");
  const filter = "user == 'users/" + String(user.id) + "'";
  const query = new URLSearchParams({ maxPageSize: "10", filter });
  const membershipData = await robloxRequest("/cloud/v2/groups/" + ROBLOX_GROUP_ID + "/memberships?" + query.toString());
  const membership = (membershipData.groupMemberships || [])[0];
  if (!membership) throw new Error("Akun Roblox tersebut bukan anggota Group " + ROBLOX_GROUP_ID + ".");
  return { userId: String(user.id), username: String(user.name || clean), membership };
}
async function changeRobloxRank(i: any, command: "promote" | "unpromote") {
  const username = String(commandOption(i, "username_roblox") || "").trim();
  const targetRoleId = String(commandOption(i, "role_tujuan") || "").trim();
  if (!username || !targetRoleId) return commandReply("Username Roblox dan role tujuan wajib diisi.");
  const [member, groupRoles] = await Promise.all([resolveRobloxMember(username), getRobloxGroupRoles()]);
  const targetRole = groupRoles.find((role: any) => String(role.id) === targetRoleId);
  if (!targetRole) return commandReply("Role tujuan tidak ditemukan. Buka ulang pilihan role dan pilih dari daftar terbaru.");
  const currentRolePath = String(member.membership.role || "");
  const currentRoleId = currentRolePath.split("/").pop() || "";
  const currentRole = groupRoles.find((role: any) => String(role.id) === currentRoleId);
  if (!currentRole) throw new Error("Role anggota saat ini tidak dapat dicocokkan dengan daftar role grup.");
  if (currentRoleId === targetRoleId) return commandReply("Tidak ada perubahan. " + member.username + " sudah memiliki role " + String(currentRole.name) + ".");
  const currentRank = Number(currentRole.rank);
  const targetRank = Number(targetRole.rank);
  if (!Number.isFinite(currentRank) || !Number.isFinite(targetRank)) throw new Error("Data rank Roblox tidak valid.");
  if (command === "promote" && targetRank <= currentRank) return commandReply("Promote ditolak. Role tujuan harus lebih tinggi dari pangkat anggota saat ini.");
  if (command === "unpromote" && targetRank >= currentRank) return commandReply("Unpromote ditolak. Role tujuan harus lebih rendah dari pangkat anggota saat ini.");
  const membershipPath = String(member.membership.path || "");
  const membershipId = membershipPath.split("/").pop() || "";
  if (!membershipId) throw new Error("Membership ID Roblox tidak ditemukan.");
  await robloxRequest("/cloud/v2/groups/" + ROBLOX_GROUP_ID + "/memberships/" + encodeURIComponent(membershipId) + ":assignRole", "POST", {
    role: "groups/" + ROBLOX_GROUP_ID + "/roles/" + targetRoleId
  });
  await commandAudit(i, command, undefined, {
    platform: "Roblox", group_id: ROBLOX_GROUP_ID, roblox_user_id: member.userId,
    roblox_username: member.username, previous_role: currentRole.name, previous_rank: currentRank,
    new_role: targetRole.name, new_rank: targetRank
  });
  return commandReply((command === "promote" ? "PROMOTE BERHASIL" : "UNPROMOTE BERHASIL") +
    "\nUsername Roblox: " + member.username +
    "\nRoblox User ID: " + member.userId +
    "\nPangkat sebelumnya: " + currentRole.name + " (" + currentRank + ")" +
    "\nPangkat baru: " + targetRole.name + " (" + targetRank + ")" +
    "\nGroup ID: " + ROBLOX_GROUP_ID);
}


async function getRobloxGroupRolesFor(groupId: string) {
  // Use Roblox's public group-role endpoint so every current rank is included,
  // independent of Open Cloud pagination/role response differences.
  const response = await fetch("https://groups.roblox.com/v1/groups/" + encodeURIComponent(groupId) + "/roles");
  const data: any = await response.json().catch(() => ({}));
  if (response.ok && Array.isArray(data.roles) && data.roles.length) {
    return data.roles.map((role: any) => ({
      id: String(role.id || ""),
      displayName: String(role.name || ""),
      rank: Number(role.rank)
    })).filter((role: any) => role.id && role.displayName && Number.isInteger(role.rank));
  }
  // Keep Open Cloud as a fallback if Roblox's public endpoint is unavailable.
  const all: any[] = [];
  let pageToken = "";
  for (let page = 0; page < 20; page++) {
    const query = new URLSearchParams({ maxPageSize: "20" });
    if (pageToken) query.set("pageToken", pageToken);
    const cloud = await robloxRequest("/cloud/v2/groups/" + encodeURIComponent(groupId) + "/roles?" + query.toString());
    all.push(...(Array.isArray(cloud.groupRoles) ? cloud.groupRoles : []));
    pageToken = String(cloud.nextPageToken || "");
    if (!pageToken) break;
  }
  const normalized = all.map((role: any) => ({
    id: String(role.id || ""),
    displayName: String(role.displayName || role.name || ""),
    rank: Number(role.rank)
  })).filter((role: any) => role.id && role.displayName && Number.isInteger(role.rank));
  if (!normalized.length) throw new Error("Daftar role Roblox Group tidak berhasil dibaca.");
  return normalized;
}
const roleMappingRefreshCache = new Map<string, { at: number; matched: number }>();
// Serialize role refreshes per guild within the same Edge Function isolate.
// Cron sync processes multiple accounts concurrently; without this queue, two
// accounts can both observe a missing role and create duplicate Discord roles.
const roleMappingRefreshQueues = new Map<string, Promise<number>>();
async function refreshAutomaticRoleMappings(guildId: string, groupId: string, force = false) {
  const cacheKey = guildId + ":" + groupId;
  const cached = roleMappingRefreshCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.at < 45_000) return cached.matched;

  const previous = roleMappingRefreshQueues.get(guildId) ?? Promise.resolve(0);
  const task = previous.catch(() => 0).then(async () => {
    const latest = roleMappingRefreshCache.get(cacheKey);
    if (!force && latest && Date.now() - latest.at < 45_000) return latest.matched;

    const binding = await admin.from("roblox_group_bindings").select("group_id").eq("guild_id", guildId).eq("group_id", groupId).maybeSingle();
    if (binding.error) throw binding.error;
    if (!binding.data) { roleMappingRefreshCache.delete(cacheKey); return 0; }
    const [groupRoles, discordRoles] = await Promise.all([
      getRobloxGroupRolesFor(groupId),
      discord("/guilds/" + guildId + "/roles", "GET", undefined)
    ]);
    if (!Array.isArray(discordRoles)) throw new Error("Daftar role Discord tidak dapat dibaca.");
    const normalizeRoleName = (value: string) => String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
    const existingMappings = await admin.from("roblox_role_mappings").select("roblox_role_id,discord_role_id,mapping_source").eq("guild_id", guildId).eq("group_id", groupId);
    if (existingMappings.error) throw existingMappings.error;
    let matched = 0;
    const rows: any[] = [];
    for (const role of groupRoles) {
      const rid = String(role.id || ""), roleName = String(role.displayName || role.name || "").trim(), rank = Number(role.rank);
      if (!rid || !roleName || !Number.isInteger(rank)) continue;
      const normalizedName = normalizeRoleName(roleName);
      const candidates = discordRoles.filter((x: any) => String(x.id) !== guildId && normalizeRoleName(String(x.name || "")) === normalizedName);
      const prior = (existingMappings.data || []).find((m: any) => String(m.roblox_role_id) === rid && candidates.some((candidate: any) => String(candidate.id) === String(m.discord_role_id)));
      let dr = prior
        ? candidates.find((candidate: any) => String(candidate.id) === String(prior.discord_role_id))
        : candidates.length === 1 ? candidates[0] : null;
      if (!dr && candidates.length > 1) {
        console.warn("Ambiguous exact Discord role name; skipped to avoid assigning the wrong role:", { groupId, rid, roleName, candidates: candidates.map((candidate: any) => String(candidate.id)) });
        continue;
      }
      if (!dr) {
        dr = await discord("/guilds/" + guildId + "/roles", "POST", {
          name: roleName.slice(0, 100),
          permissions: "0",
          mentionable: false,
          hoist: false
        });
        if (!dr?.id) throw new Error("Discord role creation returned no role ID for Roblox rank: " + roleName);
        discordRoles.push(dr);
        console.log("Created missing Discord role for exact Roblox rank:", { groupId, robloxRoleId: rid, discordRoleId: String(dr.id), roleName });
      }
      rows.push({
        guild_id: guildId, group_id: groupId, roblox_role_id: rid, roblox_role_name: roleName,
        roblox_rank: rank, discord_role_id: String(dr.id), mapping_source: "automatic", updated_at: new Date().toISOString()
      });
      matched++;
    }
    if (rows.length) {
      const saved = await admin.from("roblox_role_mappings").upsert(rows, { onConflict: "guild_id,group_id,roblox_role_id" });
      if (saved.error) throw saved.error;
    }
    roleMappingRefreshCache.set(cacheKey, { at: Date.now(), matched });
    console.log("Exact-match Roblox role mapping refresh:", { groupId, groupRoleCount: groupRoles.length, matched, cacheTtlMs: 45000 });
    return matched;
  });

  roleMappingRefreshQueues.set(guildId, task);
  try {
    return await task;
  } finally {
    if (roleMappingRefreshQueues.get(guildId) === task) roleMappingRefreshQueues.delete(guildId);
  }
}
async function syncVerifiedRobloxMember(guildId: string, discordUserId: string, robloxUserId: string) {
  // A sync is allowed only while this exact Roblox account is actively linked.
  // This blocks stale jobs or commands that started before an administrator unlinked the member.
  const activeLink = await admin.from("roblox_verified_accounts")
    .select("roblox_user_id")
    .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
  if (activeLink.error) throw activeLink.error;
  if (!activeLink.data || String(activeLink.data.roblox_user_id) !== String(robloxUserId)) {
    throw new Error("Akun Roblox sudah diputus atau tautannya berubah. Anggota wajib menjalankan /verify dan menghubungkan akun kembali.");
  }
  const br = await admin.from("roblox_group_bindings").select("group_id,bind_mode").eq("guild_id", guildId);
  if (br.error) throw br.error;
  const bindings = br.data || [];
  if (!bindings.length) throw new Error("Group Roblox belum diatur oleh High Rank.");

  // Refresh sequentially so identical rank names across bound groups reuse an existing role.
  for (const binding of bindings) {
    await refreshAutomaticRoleMappings(guildId, String(binding.group_id));
  }

  const [membershipResults, mappingsResponse, dm, roleData, profileResponse] = await Promise.all([
    Promise.all(bindings.map((binding: any) =>
      getRobloxGroupMembershipForUser(String(binding.group_id), robloxUserId)
    )),
    admin.from("roblox_role_mappings").select("group_id,roblox_role_id,discord_role_id,roblox_role_name,roblox_rank,mapping_source").eq("guild_id", guildId),
    discord("/guilds/" + guildId + "/members/" + discordUserId, "GET", undefined),
    discord("/guilds/" + guildId + "/roles", "GET", undefined),
    fetch("https://users.roblox.com/v1/users/" + encodeURIComponent(robloxUserId))
  ]);
  if (mappingsResponse.error) throw mappingsResponse.error;
  const roleById = new Map<string, any>((roleData || []).map((r: any) => [String(r.id), r]));
  const normalizeRoleName = (value: string) => String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
  const mappings = (mappingsResponse.data || []).filter((m: any) => {
    if (String(m.mapping_source || "") !== "automatic") return false;
    const discordRole = roleById.get(String(m.discord_role_id));
    return Boolean(discordRole) && normalizeRoleName(String(discordRole.name || "")) === normalizeRoleName(String(m.roblox_role_name || ""));
  });
  const memberships = membershipResults.filter(Boolean).map((entry: any) => {
    const groupId = String(entry.group.id), roleId = String(entry.role.id);
    const roleMapping = mappings.find((m: any) => String(m.group_id) === groupId && String(m.roblox_role_id) === roleId);
    return { ...entry, role: { ...entry.role, name: String(roleMapping?.roblox_role_name || entry.role.name || "") } };
  });
  const membershipByGroup = new Map(memberships.map((x: any) => [String(x.group?.id), x]));
  const configuredGroupIds = new Set(bindings.map((x: any) => String(x.group_id)));
  const memberBindings = bindings.filter((b: any) => membershipByGroup.has(String(b.group_id)));
  if (!memberBindings.length) throw new Error("Akun Roblox tidak tergabung dalam satu pun group yang dihubungkan.");

  const desiredMappings: any[] = [];
  for (const binding of memberBindings) {
    const groupId = String(binding.group_id);
    const membership: any = membershipByGroup.get(groupId);
    const groupMappings = mappings.filter((m: any) => String(m.group_id) === groupId);
    const currentRoleId = String(membership.role?.id || "");
    const match = groupMappings.find((m: any) => String(m.roblox_role_id) === currentRoleId);
    if (match) desiredMappings.push(match);
  }

  // A Discord role may be shared by multiple Roblox groups; deduplicate it.
  const desiredByDiscordId = new Map<string, any>();
  for (const mapping of desiredMappings) desiredByDiscordId.set(String(mapping.discord_role_id), mapping);
  // Manage every mapped rank from every currently bound group the system owns.
  // This also removes stale rank roles when a member changes to an unmapped rank or leaves a bound group.
  const managedMappings = mappings.filter((m: any) => configuredGroupIds.has(String(m.group_id)));
  const managedIds = [...new Set(managedMappings.map((m: any) => String(m.discord_role_id)))];
  const existing = new Set<string>((dm.roles || []).map((id: any) => String(id)));
  const mappingByDiscordId = new Map<string, any>();
  for (const mapping of managedMappings) {
    if (!mappingByDiscordId.has(String(mapping.discord_role_id))) mappingByDiscordId.set(String(mapping.discord_role_id), mapping);
  }
  const addedRoles: { id: string; name: string }[] = [];
  const confirmedRoles: { id: string; name: string }[] = [];
  const assignedRoles: { id: string; name: string }[] = [];
  const removedRoles: { id: string; name: string }[] = [];
  const roleOperations: Promise<unknown>[] = [];
  for (const rid of managedIds) {
    const desired = desiredByDiscordId.has(rid);
    const has = existing.has(rid);
    const role = roleById.get(rid);
    const roleName = String(role?.name || mappingByDiscordId.get(rid)?.roblox_role_name || rid);
    if (desired) {
      // Always send PUT for the rank-matched role. Discord role assignment is idempotent:
      // it adds a missing role and safely leaves an already-held role in place.
      if (role) {
        roleOperations.push(discord("/guilds/" + guildId + "/members/" + discordUserId + "/roles/" + rid, "PUT", undefined));
        assignedRoles.push({ id: rid, name: roleName });
        if (!has) addedRoles.push({ id: rid, name: roleName });
        else confirmedRoles.push({ id: rid, name: roleName });
      }
    } else if (has) {
      roleOperations.push(discord("/guilds/" + guildId + "/members/" + discordUserId + "/roles/" + rid, "DELETE", undefined));
      removedRoles.push({ id: rid, name: roleName });
    }
  }
  // Re-check immediately before mutating Discord roles to stop a sync racing with unlink.
  const stillLinked = await admin.from("roblox_verified_accounts")
    .select("roblox_user_id")
    .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
  if (stillLinked.error) throw stillLinked.error;
  if (!stillLinked.data || String(stillLinked.data.roblox_user_id) !== String(robloxUserId)) {
    throw new Error("Akun Roblox sudah diputus. Sinkronisasi dibatalkan; anggota harus melakukan verify ulang.");
  }
  // Apply independent role changes concurrently; Discord.js/REST rate limits are handled by the API.
  await Promise.all(roleOperations);

  const profile: any = await profileResponse.json().catch(() => ({}));
  const robloxUsername = String(profile.name || "Roblox Member");
  const discordUsername = String(dm.user?.username || discordUserId);
  const currentNickname = String(dm.nick || dm.user?.global_name || dm.user?.username || "");
  const firstDesired = desiredMappings[0];
  // The primary group is the configured main Roblox group when it is bound;
  // otherwise use the first bound group that this member belongs to.
  const mainBinding = memberBindings.find((b: any) => String(b.group_id) === ROBLOX_GROUP_ID) || memberBindings[0];
  const mainMembership: any = membershipByGroup.get(String(mainBinding.group_id));
  const mainRankName = String(mainMembership?.role?.name || mainMembership?.role?.displayName || "Rank");
  // Nickname uses only the short label inside square brackets in the main group's rank name.
  // Example: "[KEMENKO] Kementrian Koordi..." becomes "[KEMENKO]".
  const bracketLabel = mainRankName.match(/\[([^\]]+)\]/)?.[1]?.trim();
  const nicknameRankLabel = bracketLabel || mainRankName;
  let nickname = currentNickname;
  let nicknameStatus = "Tidak ada perubahan";
  let warning = "";
  // Discord nicknames are limited to 32 characters. Keep the rank prefix intact
  // whenever possible, then fit the linked Roblox username into the remaining space.
  const nicknamePrefix = "[" + nicknameRankLabel + "] ";
  const clipped = nicknamePrefix.length >= 32
    ? nicknamePrefix.slice(0, 31).trimEnd()
    : nicknamePrefix + robloxUsername.slice(0, 32 - nicknamePrefix.length);
  if (memberBindings.length && currentNickname !== clipped) {
    try {
      await discord("/guilds/" + guildId + "/members/" + discordUserId, "PATCH", { nick: clipped });
      nickname = clipped;
      nicknameStatus = "Berhasil diperbarui";
    } catch (_e) {
      warning = "Bot tidak memiliki izin untuk mengubah nickname anggota.";
      nicknameStatus = "Gagal diperbarui";
    }
  } else if (memberBindings.length) {
    nicknameStatus = "Sudah sesuai";
  }
  const up = await admin.from("roblox_verified_accounts").update({ last_synced_at: new Date().toISOString() }).eq("guild_id", guildId).eq("discord_user_id", discordUserId);
  if (up.error) throw up.error;
  return {
    roleName: mainRankName,
    rank: Number(mainMembership?.role?.rank || 0),
    discordRoleName: firstDesired ? String(firstDesired.roblox_role_name) : "",
    addedRoles, confirmedRoles, assignedRoles, removedRoles, nickname, nicknameStatus, warning, robloxUsername, discordUsername,
    matchedGroupCount: memberBindings.length,
    groupNames: memberBindings.map((b: any) => String((membershipByGroup.get(String(b.group_id)) as any)?.group?.name || b.group_id))
  };
}
async function handleRobloxUpdate(i: any) {
  const guildId = Deno.env.get("DISCORD_GUILD_ID"), discordUserId = String(i.member?.user?.id || i.user?.id || "");
  if (!guildId || i.guild_id !== guildId || !discordUserId) return commandReply("Command ini hanya dapat digunakan di server resmi.");
  const username = String(commandOption(i, "username") || "").trim().replace(/^@/, "");
  const linked = await admin.from("roblox_verified_accounts").select("roblox_user_id,roblox_username").eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
  if (linked.error) throw linked.error;
  if (!linked.data) return commandReply("Akun Roblox belum tertaut. Jalankan /verify terlebih dahulu.");
  if (username && username.toLowerCase() !== String(linked.data.roblox_username || "").toLowerCase()) {
    return commandReply("Username tersebut bukan akun Roblox yang tertaut ke Discord Anda. Gunakan /verify untuk menautkan akun lain.");
  }
  const profileResponse = await fetch("https://users.roblox.com/v1/users/" + encodeURIComponent(String(linked.data.roblox_user_id)));
  const profile: any = await profileResponse.json().catch(() => ({}));
  if (!profileResponse.ok || !profile?.id) return commandReply("Profil Roblox tidak dapat diperbarui. Coba lagi nanti.");
  const latestUsername = String(profile.name || linked.data.roblox_username);
  const saved = await admin.from("roblox_verified_accounts").update({ roblox_username: latestUsername }).eq("guild_id", guildId).eq("discord_user_id", discordUserId);
  if (saved.error) throw saved.error;
  const synced = await syncVerifiedRobloxMember(guildId, discordUserId, String(linked.data.roblox_user_id));
  const avatarResponse = await fetch("https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + encodeURIComponent(String(linked.data.roblox_user_id)) + "&size=150x150&format=Png&isCircular=false");
  const avatarData: any = await avatarResponse.json().catch(() => ({}));
  const avatarUrl = String(avatarData.data?.[0]?.imageUrl || "");
  const roleFields = (label: string, roles: { id: string; name: string }[]) => ({
    name: label,
    value: roles.length
      ? roles.map((role) => "<@&" + role.id + ">").join("\n").slice(0, 1024)
      : "Tidak ada perubahan",
    inline: false
  });
  const addedCount = synced.addedRoles.length;
  const removedCount = synced.removedRoles.length;
  const fields: any[] = [
    { name: "IDENTITAS ROBLOX", value: "**@" + synced.robloxUsername + "**", inline: true },
    { name: "AKUN DISCORD", value: "<@" + discordUserId + ">\n`" + synced.discordUsername + "`", inline: true },
    { name: "RANK GROUP UTAMA", value: "`" + String(synced.roleName || "Tidak tersedia").slice(0, 240) + "`", inline: false },
    { name: "NICKNAME DISCORD", value: "**" + String(synced.nickname || "Tidak tersedia").slice(0, 240) + "**\nStatus: " + String(synced.nicknameStatus || "Tidak diketahui"), inline: false },
    { name: "ROLE DITAMBAHKAN  ·  " + addedCount, value: addedCount ? synced.addedRoles.map((role: any) => "<@&" + role.id + ">").join("\n").slice(0, 1024) : "Tidak ada perubahan", inline: true },
    { name: "ROLE DICABUT  ·  " + removedCount, value: removedCount ? synced.removedRoles.map((role: any) => "<@&" + role.id + ">").join("\n").slice(0, 1024) : "Tidak ada perubahan", inline: true },
    { name: "GROUP TERDETEKSI", value: String(synced.matchedGroupCount || 0) + " Group berhasil diperiksa", inline: false }
  ];
  if (synced.warning) fields.push({ name: "CATATAN", value: String(synced.warning).slice(0, 1024), inline: false });
  return json({ type: 4, data: { embeds: [{
    color: 0x244A73,
    author: {
      name: "INDONESIA ACTIVITIES  |  MEMBER SERVICES",
      ...(avatarUrl ? { icon_url: avatarUrl } : {})
    },
    title: "VERIFIKASI & SINKRONISASI SELESAI",
    description: [
      "Pemeriksaan identitas Roblox dan sinkronisasi role Discord telah diproses.",
      "",
      addedCount || removedCount
        ? "**Terdapat perubahan pada role anggota.**"
        : "**Role Discord sudah sesuai dengan konfigurasi Group Bind.**"
    ].join("\n"),
    fields,
    ...(avatarUrl ? { thumbnail: { url: avatarUrl } } : {}),
    footer: {
      text: "AUTOMATED VERIFICATION SYSTEM  •  " + (synced.groupNames || []).join("  |  ").slice(0, 150)
    },
    timestamp: new Date().toISOString()
  }], allowed_mentions: { parse: [], users: [], roles: [] } } });
}
async function executeAutomaticGroupBind(guildId: string, groupId: string) {
  const groupRoles = await getRobloxGroupRolesFor(groupId);
  if (!groupRoles.length) throw new Error("Daftar rank Roblox tidak dapat dibaca.");
  const saved = await admin.from("roblox_group_bindings").upsert({
    guild_id: guildId, group_id: groupId, bind_mode: "bind_all_current_future_group_roles",
    updated_at: new Date().toISOString()
  }, { onConflict: "guild_id,group_id" });
  if (saved.error) throw saved.error;
  // Keep existing mappings so the refresh can reuse the Discord roles already linked.
  const matched = await refreshAutomaticRoleMappings(guildId, groupId, true);
  const accounts = await admin.from("roblox_verified_accounts").select("discord_user_id,roblox_user_id").eq("guild_id", guildId);
  if (accounts.error) throw accounts.error;
  for (const account of accounts.data || []) await syncVerifiedRobloxMember(guildId, String(account.discord_user_id), String(account.roblox_user_id));
  return { rankCount: groupRoles.length, created: matched, synced: (accounts.data || []).length };
}
async function handleRobloxBindingCommand(i: any, name: string) {
  const guildId = Deno.env.get("DISCORD_GUILD_ID"), roles: string[] = i.member?.roles ?? [];
  if (!guildId || i.guild_id !== guildId) return commandReply("Command hanya dapat digunakan di server resmi.");
  if (!roles.includes(HIGH_RANK_ROLE_ID)) return commandReply("Akses ditolak. Khusus High Rank.");
  if (name === "bind") {
    const groupId = String(commandOption(i, "group_id") || "").trim();
    const mode = String(commandOption(i, "mode") || "");
    const discordRoleId = String(commandOption(i, "discord_role") || "").trim();
    if (!/^[0-9]{1,20}$/.test(groupId)) return commandReply("Group ID harus berupa angka.");
    if (mode !== "bind_all_current_future_group_roles") return commandReply("Mode mapping manual dinonaktifkan. Gunakan bind seluruh rank group; bot hanya memakai role Discord yang sudah ada.");
    if (discordRoleId) return commandReply("Jangan pilih role Discord manual. Bot akan mencari role yang namanya cocok persis dengan rank Roblox.");
    if (mode === "bind_all_current_future_group_roles" && discordRoleId) return commandReply("discord_role tidak perlu diisi untuk Bind All Current and Future Group Roles.");
    const groupRoles = await getRobloxGroupRolesFor(groupId);
    if (!groupRoles.length) return commandReply("Group tidak ditemukan atau daftar rank tidak dapat dibaca.");
    if (mode === "bind_all_current_future_group_roles") {
      const [groupResponse, iconResponse] = await Promise.all([
        fetch("https://groups.roblox.com/v1/groups/" + encodeURIComponent(groupId)),
        fetch("https://thumbnails.roblox.com/v1/groups/icons?groupIds=" + encodeURIComponent(groupId) + "&size=150x150&format=Png&isCircular=false")
      ]);
      const groupInfo: any = await groupResponse.json().catch(() => ({}));
      const iconInfo: any = await iconResponse.json().catch(() => ({}));
      if (!groupResponse.ok || !groupInfo?.id) return commandReply("Informasi group Roblox tidak dapat dimuat.");
      const iconUrl = String(iconInfo.data?.[0]?.imageUrl || "");
      const actorId = String(i.member?.user?.id || "");
      return json({ type: 4, data: {
        embeds: [{
          color: 0x5865F2,
          title: "Bind Roblox Group",
          description: "Bot mencocokkan rank Roblox dengan role Discord yang namanya sama persis. Jika role belum tersedia, bot akan membuat role dengan nama rank tersebut. Bot tidak memilih role berdasarkan posisi.",
          fields: [
            { name: "Group", value: "[" + String(groupInfo.name) + "](https://www.roblox.com/groups/" + groupId + ")" },
            { name: "Group ID", value: groupId, inline: true },
            { name: "Mode", value: "Bind All Current and Future Group Roles", inline: true },
            { name: "Rank ditemukan", value: String(groupRoles.length), inline: true }
          ],
          ...(iconUrl ? { thumbnail: { url: iconUrl } } : {}),
          footer: { text: "Konfirmasi binding. Role yang belum tersedia akan dibuat otomatis." }
        }],
        components: [{
          type: 1,
          components: [
            { type: 2, style: 3, label: "Bind Group", custom_id: "bind:accept:" + groupId + ":" + actorId },
            { type: 2, style: 4, label: "Tolak", custom_id: "bind:reject:" + groupId + ":" + actorId },
            { type: 2, style: 2, label: "Tutup", custom_id: "bind:close:" + groupId + ":" + actorId }
          ]
        }],
        allowed_mentions: { parse: [] }
      } });
    }
    let selectedDiscordRole: any = null;
    if (mode === "choose_specific_role") {
      const discordRoles = await discord("/guilds/" + guildId + "/roles", "GET", undefined);
      selectedDiscordRole = (discordRoles || []).find((role: any) => String(role.id) === discordRoleId);
      if (!selectedDiscordRole || String(selectedDiscordRole.id) === guildId) return commandReply("Role Discord yang dipilih tidak ditemukan atau tidak valid.");
    }
    const saved = await admin.from("roblox_group_bindings").upsert({
      guild_id: guildId, group_id: groupId, bind_mode: mode,
      created_by: String(i.member?.user?.id || ""), updated_at: new Date().toISOString()
    }, { onConflict: "guild_id,group_id" });
    if (saved.error) throw saved.error;
    const cleared = await admin.from("roblox_role_mappings").delete().eq("guild_id", guildId).eq("group_id", groupId);
    if (cleared.error) throw cleared.error;
    if (mode === "bind_all_current_future_group_roles") return commandReply("Konfirmasi pembuatan role diperlukan.");
    const mappings = groupRoles.filter((role: any) => role?.id && Number.isInteger(Number(role.rank))).map((role: any) => ({
      guild_id: guildId, group_id: groupId, roblox_role_id: String(role.id),
      roblox_role_name: String(selectedDiscordRole.name), roblox_rank: Number(role.rank),
      discord_role_id: discordRoleId, mapping_source: "manual", updated_at: new Date().toISOString()
    }));
    if (!mappings.length) throw new Error("Daftar rank Roblox tidak valid.");
    const mapped = await admin.from("roblox_role_mappings").upsert(mappings, { onConflict: "guild_id,group_id,roblox_role_id" });
    if (mapped.error) throw mapped.error;
    const accounts = await admin.from("roblox_verified_accounts").select("discord_user_id,roblox_user_id").eq("guild_id", guildId);
    if (accounts.error) throw accounts.error;
    for (const account of accounts.data || []) await syncVerifiedRobloxMember(guildId, String(account.discord_user_id), String(account.roblox_user_id));
    return commandReply("BIND BERHASIL\nGroup ID: " + groupId + "\nMode: Choose Specific Role\nRole Discord: " + String(selectedDiscordRole.name) + "\nRank group terhubung: " + mappings.length + "\nAkun disinkronkan: " + (accounts.data || []).length);
  }
  if (name === "bindsync") {
    const binding = await admin.from("roblox_group_bindings").select("group_id,bind_mode").eq("guild_id", guildId);
    if (binding.error) throw binding.error;
    if (!binding.data?.length) return commandReply("Gunakan /bind terlebih dahulu untuk mengatur Group ID dan mode binding.");
    for (const item of binding.data) await refreshAutomaticRoleMappings(guildId, String(item.group_id));
    const accounts = await admin.from("roblox_verified_accounts").select("discord_user_id,roblox_user_id").eq("guild_id", guildId);
    if (accounts.error) throw accounts.error;
    let count = 0;
    for (const a of accounts.data || []) { await syncVerifiedRobloxMember(guildId, String(a.discord_user_id), String(a.roblox_user_id)); count++; }
    return commandReply("BIND SYNC SELESAI\nAkun diproses: " + count);
  }
  return commandReply("Command binding tidak dikenali.");
}

async function handleHighRankCommand(i: any) {
  const guildId = Deno.env.get("DISCORD_GUILD_ID");
  const roles: string[] = i.member?.roles ?? [];
  if (!guildId || i.guild_id !== guildId) return commandReply("Command hanya dapat digunakan di server resmi.");
  if (!roles.includes(HIGH_RANK_ROLE_ID)) return commandReply("Akses ditolak. Command ini khusus role High Rank.");
  const name = String(i.data?.name || "");
  const target = String(commandOption(i, "target") || commandOption(i, "anggota") || "");
  const targetUser = i.data?.resolved?.users?.[target] || { id: target };
  const date = String(commandOption(i, "tanggal") || jakartaDate());
  if (["attendance", "activityexport"].includes(name) && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return commandReply("Format tanggal harus YYYY-MM-DD.");
  try {
    if (name === "dailyactivities") return null;

    if (name === "rolecheck") {
      const [discordRoles, bindingsResult, mappingsResult] = await Promise.all([
        discord("/guilds/" + guildId + "/roles", "GET", undefined),
        admin.from("roblox_group_bindings").select("group_id,bind_mode").eq("guild_id", guildId).order("group_id"),
        admin.from("roblox_role_mappings")
          .select("group_id,roblox_role_name,roblox_role_id,roblox_rank,discord_role_id,mapping_source")
          .eq("guild_id", guildId).order("group_id").order("roblox_rank")
      ]);
      if (!Array.isArray(discordRoles)) throw new Error("Daftar role Discord tidak valid.");
      if (bindingsResult.error) throw bindingsResult.error;
      if (mappingsResult.error) throw mappingsResult.error;
      const roleById = new Map<string, any>(discordRoles.map((x: any) => [String(x.id), x]));
      const bindings = bindingsResult.data || [];
      const mappings = mappingsResult.data || [];
      if (!bindings.length) return commandReply("ROLECHECK — READ ONLY\\nBelum ada Roblox Group yang di-bind.");
      const lines: string[] = [
        "ROLECHECK — READ ONLY",
        "Memeriksa SEMUA Roblox Group yang sudah di-bind.",
        "Tidak ada role, mapping, atau anggota yang diubah."
      ];
      for (const binding of bindings) {
        const groupId = String(binding.group_id);
        const groupMappings = mappings.filter((x: any) => String(x.group_id) === groupId);
        lines.push("", "GROUP ID: " + groupId + " | MODE: " + String(binding.bind_mode));
        if (binding.bind_mode === "bind_all_current_future_group_roles") {
          const groupRoles = await getRobloxGroupRolesFor(groupId);
          lines.push("Role Roblox: " + String(groupRoles.length));
        }
        if (!groupMappings.length) {
          lines.push("Belum ada mapping role.");
          continue;
        }
        for (const mapping of groupMappings.slice(0, 35)) {
          const discordRole = roleById.get(String(mapping.discord_role_id));
          lines.push("- " + String(mapping.roblox_role_name) +
            " | Roblox ID: " + String(mapping.roblox_role_id) +
            " | Rank: " + String(mapping.roblox_rank) +
            " | Discord: " + String(discordRole?.name || "ROLE ID TIDAK DITEMUKAN") +
            " | Discord ID: " + String(mapping.discord_role_id) +
            " | Sumber: " + String(mapping.mapping_source));
        }
        if (groupMappings.length > 35) lines.push("... +" + String(groupMappings.length - 35) + " mapping lainnya.");
      }
      return commandReply(lines.join("\\n").slice(0, 3900));
    }
    if (["bind", "bindsync"].includes(name)) return await handleRobloxBindingCommand(i, name);
    if (name === "attendance" || name === "activityexport") {
      const c = await admin.from("discord_daily_checks").select("*").eq("activity_date", date).maybeSingle();
      if (c.error) throw c.error;
      const r = await admin.from("discord_daily_check_reactions").select("discord_user_id,username,display_name,reacted_at").eq("activity_date", date).order("reacted_at", { ascending: true });
      if (r.error) throw r.error;
      const rows = r.data || [];
      await commandAudit(i, name, undefined, { date: date, count: rows.length });
      if (!c.data) return commandReply("Belum ada data Activity Check untuk " + date + ".");
      if (name === "attendance") {
        const members = await getGuildMembers(guildId);
        const memberMap = new Map(members.map((m: any) => [String(m.user.id), m.user]));
        const lines = rows.filter((x: any) => memberMap.has(String(x.discord_user_id))).slice(0, 35).map((x: any, n: number) => (n + 1) + ". " + commandTag(memberMap.get(String(x.discord_user_id))) + " — " + commandTime(x.reacted_at));
        return commandReply("ATTENDANCE — " + date + " WIB\nStatus: " + c.data.status + "\nTotal konfirmasi: " + rows.length + "\n\n" + (lines.join("\n") || "Belum ada konfirmasi."));
      }
      const csv = ["date,discord_user_id,display_name,username,reacted_at"].concat(rows.map((x: any) => [date, x.discord_user_id, x.display_name, x.username, x.reacted_at].map((v: any) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(","))).join("\n");
      return commandFileReply("activity-check-" + date + ".csv", csv);
    }
    if (name === "inactive") {
      const days = Math.min(90, Math.max(1, Number(commandOption(i, "hari") || 7)));
      const since = new Date(Date.now() - days * 86400000);
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(since);
      const sv = Object.fromEntries(parts.map((p: any) => [p.type, p.value]));
      const sinceDate = String(sv.year) + "-" + String(sv.month) + "-" + String(sv.day);
      const [members, activity] = await Promise.all([
        getGuildMembers(guildId),
        admin.from("discord_daily_check_reactions").select("discord_user_id,activity_date").gte("activity_date", sinceDate).limit(20000)
      ]);
      if (activity.error) throw activity.error;
      const active = new Set((activity.data || []).map((x: any) => String(x.discord_user_id)));
      const rows = members.filter((m: any) => !active.has(String(m.user.id)));
      await commandAudit(i, name, undefined, { days, count: rows.length });
      const lines = rows.slice(0, 25).map((m: any, n: number) => (n + 1) + ". " + commandTag(m.user));
      return commandReply("INACTIVE MEMBERS — " + days + " HARI TERAKHIR\nTidak ada konfirmasi dalam periode sejak " + sinceDate + " WIB.\nTotal tidak aktif: " + rows.length + "\n\n" + (lines.join("\n") || "Semua anggota memiliki konfirmasi dalam periode tersebut.") + (rows.length > 25 ? "\nDan " + (rows.length - 25) + " anggota lainnya." : ""));
    }
    if (name === "attendancehistory") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      const r = await admin.from("discord_daily_check_reactions").select("activity_date,reacted_at").eq("discord_user_id", target).order("activity_date", { ascending: false }).limit(30);
      if (r.error) throw r.error;
      await commandAudit(i, name, target, { count: r.data?.length || 0 });
      const lines = (r.data || []).slice(0, 15).map((x: any, n: number) => (n + 1) + ". " + x.activity_date + " — " + commandTime(x.reacted_at));
      return commandReply("ATTENDANCE HISTORY — " + commandTag(targetUser) + "\nTotal tercatat (maks. 30): " + (r.data?.length || 0) + "\n\n" + (lines.join("\n") || "Belum ada riwayat absensi."));
    }
    if (name === "memberstats") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      const [r, member] = await Promise.all([
        admin.from("discord_daily_check_reactions").select("activity_date,reacted_at").eq("discord_user_id", target).order("activity_date", { ascending: false }).limit(10000),
        discord("/guilds/" + guildId + "/members/" + target, "GET", undefined).catch(() => null)
      ]);
      if (r.error) throw r.error;
      const rows = r.data || [];
      const jakartaDateOffset = (days: number) => {
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(Date.now() - days * 86400000));
        const v = Object.fromEntries(parts.map((p: any) => [p.type, p.value]));
        return String(v.year) + "-" + String(v.month) + "-" + String(v.day);
      };
      const since7 = jakartaDateOffset(7);
      const since30 = jakartaDateOffset(30);
      const last = rows[0];
      await commandAudit(i, name, target, { total: rows.length });
      return commandReply("MEMBER STATISTICS — " + commandTag(member?.user || targetUser) + "\nDiscord ID: " + target + "\nTotal konfirmasi: " + rows.length + "\n7 hari terakhir: " + rows.filter((x: any) => x.activity_date >= since7).length + "\n30 hari terakhir: " + rows.filter((x: any) => x.activity_date >= since30).length + "\nKonfirmasi terakhir: " + (last ? last.activity_date + " — " + commandTime(last.reacted_at) : "Belum ada") + "\nBergabung: " + (member?.joined_at ? commandTime(member.joined_at) : "Tidak tersedia"));
    }
    if (name === "modlogs") {
      const q = admin.from("discord_command_audit").select("action,actor_tag,target_user_id,details,created_at").eq("guild_id", guildId).in("action", ["warn", "clearwarn", "timeout", "ban", "baneverytime", "unban"]).order("created_at", { ascending: false }).limit(30);
      const r = target ? await q.eq("target_user_id", target) : await q;
      if (r.error) throw r.error;
      await commandAudit(i, name, target || undefined, { count: r.data?.length || 0 });
      const lines = (r.data || []).slice(0, 15).map((x: any, n: number) => {
        const action = x.action === "warn" ? "WARNING" : x.action === "clearwarn" ? "CLEAR WARNING" : x.action === "timeout" ? "TIMEOUT" : x.action === "ban" ? "BAN SEMENTARA" : x.action === "baneverytime" ? "BAN PERMANEN" : "UNBAN";
        const reason = String(x.details?.reason || (x.details?.minutes ? x.details.minutes + " menit" : "")).slice(0, 100);
        return (n + 1) + ". " + action + " — " + (x.target_user_id ? "<@" + x.target_user_id + ">" : "—") + "\nOleh: " + x.actor_tag + (reason ? "\nDetail: " + reason : "") + "\n" + commandTime(x.created_at);
      });
      return commandReply("MODERATION LOGS — " + (target ? commandTag(targetUser) : "SERVER") + "\n" + (lines.join("\n\n") || "Belum ada tindakan moderasi tercatat."));
    }
    if (name === "systemstatus") {
      const started = Date.now();
      const [db, bot, check] = await Promise.all([
        admin.from("discord_daily_checks").select("activity_date").limit(1),
        discord("/users/@me", "GET", undefined),
        admin.from("discord_daily_checks").select("activity_date,status").order("activity_date", { ascending: false }).limit(1)
      ]);
      if (db.error) throw db.error;
      if (check.error) throw check.error;
      const latency = Date.now() - started;
      await commandAudit(i, name, undefined, { latency_ms: latency });
      return commandReply("SYSTEM STATUS — INDONESIAN ACTIVITIES\nBot Discord: ONLINE (" + String(bot.username || "connected") + ")\nDatabase: ONLINE\nAPI response: " + latency + " ms\nDaily Activity Check: " + (check.data?.[0] ? check.data[0].activity_date + " — " + check.data[0].status : "Belum ada data") + "\nZona waktu: Asia/Jakarta (WIB)\nAkses command: High Rank only");
    }
    if (name === "activityprofile") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      const r = await admin.from("discord_daily_check_reactions").select("activity_date,reacted_at").eq("discord_user_id", target).order("activity_date", { ascending: false }).limit(500);
      if (r.error) throw r.error;
      await commandAudit(i, name, target);
      const latest = r.data?.[0];
      return commandReply("ACTIVITY PROFILE — " + commandTag(targetUser) + "\nDiscord ID: " + target + "\nTotal konfirmasi: " + (r.data?.length || 0) + "\nTanggal terakhir: " + (latest?.activity_date || "—") + "\nKonfirmasi terakhir: " + (latest?.reacted_at ? commandTime(latest.reacted_at) : "Belum ada"));
    }
    if (name === "leaderboard") {
      const r = await admin.from("discord_daily_check_reactions").select("discord_user_id,display_name,username").limit(10000);
      if (r.error) throw r.error;
      const counts = new Map<string, any>();
      for (const x of r.data || []) { const id = String(x.discord_user_id); const v = counts.get(id) || { name: x.display_name || x.username || id, count: 0 }; v.count++; counts.set(id, v); }
      const lines = [...counts.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 15).map((x, n) => (n + 1) + ". " + String(x[1].name).slice(0, 80) + " — " + x[1].count);
      await commandAudit(i, name);
      return commandReply("ACTIVITY LEADERBOARD — TOTAL KONFIRMASI\n" + (lines.join("\n") || "Belum ada data."));
    }
    if (name === "activityreset") {
      if (commandOption(i, "konfirmasi") !== true) return commandReply("Reset memerlukan konfirmasi Ya. Ini menghapus reaksi dan rekap hari ini.");
      const r = await admin.from("discord_daily_checks").select("*").eq("activity_date", jakartaDate()).maybeSingle();
      if (r.error) throw r.error;
      const check = r.data;
      if (!check?.message_id || check.status !== "open") return commandReply("Tidak ada Activity Check yang sedang terbuka untuk direset.");
      await discord("/channels/" + check.channel_id + "/messages/" + check.message_id + "/reactions/%E2%9C%85", "DELETE", undefined);
      const del = await admin.from("discord_daily_check_reactions").delete().eq("activity_date", check.activity_date);
      if (del.error) throw del.error;
      await commandAudit(i, name, undefined, { date: check.activity_date });
      return commandReply("Rekap " + check.activity_date + " berhasil direset. Pesan tetap terbuka.");
    }


    if (name === "unban") {
      const targetInput = String(commandOption(i, "target") || "").trim();
      const reason = String(commandOption(i, "alasan") || "Unban oleh High Rank").trim().slice(0, 900);
      if (!targetInput) return commandReply("Masukkan Discord ID atau username Discord asli.");
      const resolved = await resolveUnbanTarget(targetInput, guildId);
      const targetId = resolved.id;
      const targetUsername = String(resolved.user?.username || targetId);
      await discord("/guilds/" + guildId + "/bans/" + targetId, "DELETE", undefined);
      const actor = i.member?.user || i.user || {};
      const updated = await admin.from("discord_ban_records")
        .update({ status: "revoked", expired_at: new Date().toISOString() })
        .eq("guild_id", guildId).eq("target_user_id", targetId).eq("status", "active")
        .select("id,ban_type");
      if (updated.error) throw updated.error;
      await commandAudit(i, name, targetId, {
        target_username: targetUsername,
        reason,
        records_revoked: updated.data?.length || 0,
        actor_username: String(actor.username || actor.id || "Unknown")
      });
      return commandReply(
        "UNBAN BERHASIL" +
        "\\nUsername Discord: @" + targetUsername +
        "\\nDiscord ID: " + targetId +
        "\\nCatatan ban aktif yang dinonaktifkan: " + (updated.data?.length || 0) +
        "\\nKeterangan: " + reason
      );
    }
    if (name === "ban" || name === "baneverytime") {
      const targetInput = String(commandOption(i, "target") || "").trim();
      const reason = String(commandOption(i, "alasan") || "").trim().slice(0, 900);
      if (!targetInput || reason.length < 3) return commandReply("Discord ID/username dan alasan minimal 3 karakter wajib diisi.");
      const resolved = await resolveBanTarget(targetInput, guildId);
      const targetId = resolved.id;
      const targetUsername = String(resolved.user?.username || targetId);
      if (await isProtectedByHighRank(targetId, guildId)) {
        return commandReply("BAN DITOLAK\nAnggota ini memiliki role High Rank atau role yang posisinya setara/lebih tinggi. Role tersebut tidak dapat dikenai /ban maupun /baneverytime.");
      }
      const permanent = name === "baneverytime";
      const days = permanent ? null : Number(commandOption(i, "hari"));
      if (!permanent && (!Number.isInteger(days) || days < 1 || days > 3650)) {
        return commandReply("Durasi ban harus 1–3650 hari.");
      }
      const expiresAt = permanent ? null : new Date(Date.now() + days! * 86400000).toISOString();
      await discord("/guilds/" + guildId + "/bans/" + targetId, "PUT", { delete_message_seconds: 0 });
      const existing = await admin.from("discord_ban_records").select("id")
        .eq("guild_id", guildId).eq("target_user_id", targetId).eq("status", "active").maybeSingle();
      if (existing.error) throw existing.error;
      const actor = i.member?.user || i.user || {};
      const record = {
        guild_id: guildId,
        target_user_id: targetId,
        target_username: targetUsername,
        ban_type: permanent ? "permanent" : "temporary",
        reason,
        actor_user_id: String(actor.id || ""),
        actor_username: String(actor.username || actor.id || "Unknown"),
        expires_at: expiresAt,
        expired_at: null,
        status: "active"
      };
      const saved = existing.data
        ? await admin.from("discord_ban_records").update(record).eq("id", existing.data.id)
        : await admin.from("discord_ban_records").insert(record);
      if (saved.error) throw saved.error;
      await commandAudit(i, name, targetId, {
        target_username: targetUsername, ban_type: permanent ? "permanent" : "temporary",
        days, expires_at: expiresAt, reason
      });
      const banActorUsername = String(actor.username || "Tidak tersedia");
      const banActorDisplay = String(actor.global_name || actor.username || actor.id || "Tidak diketahui");
      const banTargetDisplay = String(resolved.user?.global_name || resolved.user?.username || targetId);
      const banIssuedAt = new Date().toISOString();
      let banDmSent = false;
      try {
        const dm = await discord("/users/@me/channels", "POST", { recipient_id: targetId });
        await discord("/channels/" + dm.id + "/messages", "POST", {
          embeds: [{
            color: permanent ? 0x992D22 : 0xC27C2C,
            title: permanent ? "PEMBERITAHUAN BAN PERMANEN" : "PEMBERITAHUAN BAN SEMENTARA",
            description: permanent
              ? "Anda telah menerima ban permanen dari server Indonesian Activities."
              : "Anda telah menerima ban sementara dari server Indonesian Activities.",
            fields: [
              { name: "DATA ANGGOTA", value: "**Nama tampilan:** " + banTargetDisplay.slice(0, 100) + "\\n**Username Discord:** " + targetUsername.slice(0, 100) + "\\n**Discord ID:** " + targetId, inline: false },
              { name: "ALASAN BAN", value: reason.slice(0, 1000), inline: false },
              { name: "DURASI BAN", value: permanent ? "Permanen (tidak ada masa kedaluwarsa)" : days + " hari\\nBerakhir: " + commandTime(expiresAt), inline: false },
              { name: "DIBERIKAN OLEH", value: "**Nama tampilan:** " + banActorDisplay.slice(0, 100) + "\\n**Username Discord:** " + banActorUsername.slice(0, 100) + "\\n**Discord ID:** " + String(actor.id || "—"), inline: false },
              { name: "WAKTU", value: commandTime(banIssuedAt), inline: true }
            ],
            footer: { text: "INDONESIAN ACTIVITIES | MODERATION NOTICE" },
            timestamp: banIssuedAt
          }],
          allowed_mentions: { parse: [] }
        });
        banDmSent = true;
      } catch (e) {
        console.error("ban notification DM failed:", (e as Error).message);
      }
      return commandReply(
        (permanent ? "BAN PERMANEN BERHASIL DITERAPKAN" : "BAN SEMENTARA BERHASIL DITERAPKAN") +
        "\nUsername Discord: @" + targetUsername +
        "\nDiscord ID: " + targetId +
        (permanent ? "\nDurasi: Selamanya (tidak ada masa kedaluwarsa)\nBanding: Tidak tersedia sesuai kebijakan server." :
          "\nDurasi: " + days + " hari\nBerakhir: " + commandTime(expiresAt)) +
        "\nAlasan: " + reason
      );
    }
    if (name === "warn") {
      const reason = String(commandOption(i, "alasan") || "").trim().slice(0, 1000);
      if (!target || reason.length < 3) return commandReply("Anggota dan alasan minimal 3 karakter wajib diisi.");
      const u = i.member?.user || i.user || {};
      const r = await admin.from("discord_warnings").insert({ guild_id: guildId, target_user_id: target, target_tag: commandTag(targetUser), actor_user_id: String(u.id), actor_tag: commandTag(u), reason }).select("id,created_at").single();
      if (r.error) throw r.error;
      await commandAudit(i, name, target, { reason: reason, warning_id: r.data?.id });
      const warningTime = commandTime(r.data?.created_at || new Date().toISOString());
      const targetUsername = String(targetUser.username || "Tidak tersedia");
      const targetDisplay = String(targetUser.global_name || targetUser.username || target);
      const actorUsername = String(u.username || "Tidak tersedia");
      const actorDisplay = String(u.global_name || u.username || u.id || "Tidak diketahui");
      let dmSent = false;
      try {
        const dm = await discord("/users/@me/channels", "POST", { recipient_id: target });
        await discord("/channels/" + dm.id + "/messages", "POST", {
          embeds: [{
            color: 0xB7791F,
            title: "PEMBERITAHUAN WARNING",
            description: "Anda telah menerima peringatan resmi (Warning) di server Indonesian Activities.",
            fields: [
              { name: "DATA ANGGOTA", value: "**Nama tampilan:** " + targetDisplay.slice(0, 100) + "\n**Username Discord:** " + targetUsername.slice(0, 100) + "\n**Discord ID:** " + target, inline: false },
              { name: "ALASAN WARNING", value: reason.slice(0, 1000), inline: false },
              { name: "DIBERIKAN OLEH", value: "**Nama tampilan:** " + actorDisplay.slice(0, 100) + "\n**Username Discord:** " + actorUsername.slice(0, 100) + "\n**Discord ID:** " + String(u.id || "—"), inline: false },
              { name: "ID PERINGATAN", value: String(r.data?.id || "—").slice(0, 100), inline: false }
            ],
            footer: { text: "INDONESIAN ACTIVITIES | MODERATION NOTICE" },
            timestamp: r.data?.created_at || new Date().toISOString()
          }],
          allowed_mentions: { parse: [] }
        });
        dmSent = true;
      } catch (e) {
        console.error("warning DM failed:", (e as Error).message);
      }
      return commandReply("Peringatan tercatat untuk " + commandTag(targetUser) + ".\nAlasan: " + reason + (dmSent ? "\nDM pemberitahuan berhasil dikirim." : "\nWarning tetap tercatat, tetapi DM gagal dikirim. Periksa pengaturan privasi DM anggota tersebut."));
    }
    if (name === "warnings") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      const r = await admin.from("discord_warnings").select("reason,actor_tag,created_at").eq("guild_id", guildId).eq("target_user_id", target).is("cleared_at", null).order("created_at", { ascending: false }).limit(15);
      if (r.error) throw r.error;
      await commandAudit(i, name, target);
      return commandReply("ACTIVE WARNINGS — " + commandTag(targetUser) + "\n" + ((r.data || []).map((x: any, n: number) => (n + 1) + ". " + String(x.reason).slice(0, 230) + "\nOleh " + x.actor_tag + " • " + commandTime(x.created_at)).join("\n") || "Tidak ada peringatan aktif."));
    }
    if (name === "clearwarn") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      if (commandOption(i, "konfirmasi") !== true) return commandReply("Jalankan kembali dengan konfirmasi Ya untuk menonaktifkan peringatan aktif.");
      const u = i.member?.user || i.user || {};
      const r = await admin.from("discord_warnings").update({ cleared_at: new Date().toISOString(), cleared_by_user_id: String(u.id), cleared_by_tag: commandTag(u) }).eq("guild_id", guildId).eq("target_user_id", target).is("cleared_at", null).select("id");
      if (r.error) throw r.error;
      await commandAudit(i, name, target, { count: r.data?.length || 0 });
      return commandReply((r.data?.length || 0) + " peringatan aktif dinonaktifkan. Riwayat tetap tersimpan.");
    }
    if (name === "timeout") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      const mins = Number(commandOption(i, "durasi_menit") || 0);
      const reason = String(commandOption(i, "alasan") || "Moderasi oleh High Rank").slice(0, 450);
      if (!Number.isInteger(mins) || mins < 1 || mins > 40320) return commandReply("Durasi harus 1–40320 menit (maksimal 28 hari).");
      const until = new Date(Date.now() + mins * 60000).toISOString();
      await discord("/guilds/" + guildId + "/members/" + target, "PATCH", { communication_disabled_until: until });
      await commandAudit(i, name, target, { minutes: mins, reason: reason, until: until });
      return commandReply("Timeout diterapkan kepada " + commandTag(targetUser) + " selama " + mins + " menit.\nAlasan: " + reason + "\nBerakhir: " + commandTime(until));
    }
    if (name === "userinfo") {
      if (!target) return commandReply("Pilih anggota terlebih dahulu.");
      const m = await discord("/guilds/" + guildId + "/members/" + target, "GET", undefined);
      const u = m.user || targetUser;
      const created = (() => { try { return new Date(Number((BigInt(target) >> 22n) + 1420070400000n)); } catch { return null; } })();
      const rs = await discord("/guilds/" + guildId + "/roles", "GET", undefined);
      const roleNames = (rs || []).filter((x: any) => (m.roles || []).includes(x.id)).map((x: any) => x.name).slice(0, 15);
      await commandAudit(i, name, target);
      return commandReply("USER INFORMATION — " + commandTag(u) + "\nID: " + target + "\nUsername: " + u.username + "\nNickname: " + (m.nick || "—") + "\nBot: " + (u.bot ? "Ya" : "Tidak") + "\nBergabung: " + (m.joined_at ? commandTime(m.joined_at) : "—") + "\nAkun dibuat: " + (created ? commandTime(created) : "—") + "\nRole: " + (roleNames.join(", ") || "—"));
    }
    if (name === "promote" || name === "unpromote") {
      try { return await changeRobloxRank(i, name); }
      catch (e) {
        console.error(name + " Roblox rank change:", (e as Error).message);
        return commandReply("Perubahan pangkat gagal. " + String((e as Error).message || "Periksa izin Roblox Open Cloud dan coba lagi.").slice(0, 500));
      }
    }
    if (name === "announcement") {
      const title = String(commandOption(i, "judul") || "PENGUMUMAN RESMI").trim().slice(0, 240);
      const message = String(commandOption(i, "pesan") || "").trim().slice(0, 3800);
      const ping = String(commandOption(i, "ping") || "none");
      const proofId = commandOption(i, "proof");
      const targetChannels = ["1565180082111127622", "1582615660670885888"];
      if (!message) return commandReply("Isi pengumuman wajib diisi.");
      if (!["none", "everyone", "here"].includes(ping)) return commandReply("Pilihan ping tidak valid.");
      const attachment = proofId ? i.data?.resolved?.attachments?.[String(proofId)] : null;
      if (proofId && !attachment?.url) return commandReply("File proof tidak dapat dibaca. Silakan lampirkan ulang.");
      let proofBlob: Blob | null = null;
      let proofName = "";
      if (attachment) {
        const fileResponse = await fetch(String(attachment.url));
        if (!fileResponse.ok) throw new Error("Proof attachment could not be fetched: " + fileResponse.status);
        proofBlob = await fileResponse.blob();
        if (proofBlob.size > 8 * 1024 * 1024) return commandReply("Ukuran proof maksimal 8 MB.");
        proofName = String(attachment.filename || "proof").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "proof";
      }
      const pingText = ping === "everyone" ? "@everyone" : ping === "here" ? "@here" : "";
      const announcementText = [pingText, "**" + title + "**", message].filter(Boolean).join("\n\n");
      if (announcementText.length > 2000) return commandReply("Pengumuman terlalu panjang. Format pesan biasa Discord maksimal 2.000 karakter termasuk judul dan ping.");
      const payload: any = {
        content: announcementText,
        allowed_mentions: { parse: ping === "none" ? [] : ["everyone"] }
      };
      const token = Deno.env.get("DISCORD_BOT_TOKEN");
      if (proofBlob && !token) throw new Error("Bot token is not configured");
      const results: { channel: string; id?: string; error?: string }[] = [];
      for (const targetChannel of targetChannels) {
        try {
          let sent: any;
          if (proofBlob) {
            const form = new FormData();
            form.append("payload_json", JSON.stringify(payload));
            form.append("files[0]", proofBlob, proofName);
            const response = await fetch("https://discord.com/api/v10/channels/" + targetChannel + "/messages", {
              method: "POST",
              headers: { Authorization: "Bot " + token },
              body: form
            });
            if (!response.ok) throw new Error("Discord API " + response.status + ": " + (await response.text()).slice(0, 180));
            sent = await response.json();
          } else {
            sent = await discord("/channels/" + targetChannel + "/messages", "POST", payload);
          }
          results.push({ channel: targetChannel, id: String(sent.id) });
        } catch (error) {
          results.push({ channel: targetChannel, error: String((error as Error).message || error).slice(0, 220) });
        }
      }
      await commandAudit(i, name, undefined, {
        channel_ids: results.filter(x => x.id).map(x => x.channel),
        messages: results.filter(x => x.id).map(x => ({ channel_id: x.channel, message_id: x.id })),
        failed_channels: results.filter(x => x.error).map(x => ({ channel_id: x.channel, error: x.error })),
        ping, proof: proofName || null, title
      });
      const sentChannels = results.filter(x => x.id).map(x => "<#" + x.channel + ">");
      const failedChannels = results.filter(x => x.error).map(x => "<#" + x.channel + ">");
      return commandReply(
        "PENGUMUMAN OTOMATIS\nBerhasil dikirim: " + (sentChannels.join(", ") || "Tidak ada") +
        (failedChannels.length ? "\nGagal dikirim: " + failedChannels.join(", ") : "") +
        (proofName ? "\nProof: " + proofName : "") +
        "\nPing: " + (ping === "none" ? "Tidak ada" : ping === "here" ? "@here" : "@everyone")
      );
    }
    if (name === "rules") {
      await commandAudit(i, name);
      return commandReply("COMMUNITY CODE OF CONDUCT\n1. Hormati seluruh anggota dan jaga komunikasi yang sopan.\n2. Dilarang spam, provokasi, pelecehan, atau diskriminasi.\n3. Jangan menyebarkan data pribadi atau informasi internal tanpa izin.\n4. Gunakan kanal sesuai fungsinya dan ikuti arahan moderator.\n5. Dilarang menyalahgunakan bot, command, atau sistem laporan.\n6. Berikan laporan aktivitas yang jujur dan dapat dipertanggungjawabkan.\n7. Pelanggaran dapat ditindak sesuai tingkat dan riwayat pelanggaran.");
    }
    if (name === "help") {
      await commandAudit(i, name);
      return commandReply("HIGH RANK COMMAND CENTER\nAKTIVITAS: /dailyactivities, /attendance, /activityprofile, /leaderboard, /activityreset, /activityexport, /activitylog\nMODERASI: /warn, /warnings, /clearwarn, /timeout, /ban, /baneverytime, /unban, /userinfo\nINFORMASI: /announcement, /rules, /help, /serverinfo, /stafflist\nEVALUASI: /staffevaluation, /ticketstats\nPERSONEL: /inactive, /attendancehistory, /memberstats\nAUDIT & SISTEM: /modlogs, /systemstatus\nSeluruh command hanya dapat dijalankan oleh role High Rank.");
    }
    if (name === "serverinfo") {
      const [g, channels] = await Promise.all([
        discord("/guilds/" + guildId + "?with_counts=true", "GET", undefined),
        discord("/guilds/" + guildId + "/channels", "GET", undefined)
      ]);
      const created = new Date(Number((BigInt(guildId) >> 22n) + 1420070400000n));
      const owner = await discord("/users/" + g.owner_id, "GET", undefined).catch(() => null);
      const channelList = Array.isArray(channels) ? channels : [];
      const countType = (types: number[]) => channelList.filter((c: any) => types.includes(c.type)).length;
      const textChannels = countType([0, 5, 10, 11, 12]);
      const voiceChannels = countType([2, 13]);
      const categories = countType([4]);
      const forums = countType([15, 16]);
      const roles = Array.isArray(g.roles) ? g.roles : [];
      const emojis = Array.isArray(g.emojis) ? g.emojis : [];
      const stickers = Array.isArray(g.stickers) ? g.stickers : [];
      const memberCount = g.approximate_member_count ?? "Tidak tersedia";
      const onlineCount = g.approximate_presence_count ?? "Tidak tersedia";
      const icon = g.icon ? "https://cdn.discordapp.com/icons/" + guildId + "/" + g.icon + ".png?size=256" : null;
      const embed: any = {
        color: 0x5865F2,
        title: "SERVER INFORMATION",
        description: "**" + String(g.name || "Discord Server").slice(0, 180) + "**\nInformasi lengkap server komunitas.",
        fields: [
          { name: "👑 SERVER OWNER", value: owner ? String(owner.global_name || owner.username || "Unknown") + "\n<@" + g.owner_id + ">" : "<@" + g.owner_id + ">", inline: true },
          { name: "🆔 SERVER ID", value: "`" + guildId + "`", inline: true },
          { name: "📅 CREATED ON", value: commandTime(created), inline: true },
          { name: "👥 MEMBERS", value: "Total: **" + memberCount + "**\nOnline: **" + onlineCount + "**", inline: true },
          { name: "💬 CHANNELS", value: "Text: **" + textChannels + "**\nVoice: **" + voiceChannels + "**\nForum: **" + forums + "**\nCategory: **" + categories + "**", inline: true },
          { name: "🎨 SERVER ASSETS", value: "Roles: **" + roles.length + "**\nEmojis: **" + emojis.length + "**\nStickers: **" + stickers.length + "**", inline: true },
          { name: "🚀 BOOST STATUS", value: "Level: **" + (g.premium_tier ?? 0) + "**\nBoosts: **" + (g.premium_subscription_count ?? 0) + "**", inline: true },
          { name: "⚙️ SERVER SETTINGS", value: "Verification: **" + (g.verification_level ?? "—") + "**\nContent filter: **" + (g.explicit_content_filter ?? "—") + "**\nMFA: **" + (g.mfa_level ?? "—") + "**", inline: true },
          { name: "🌐 REGION / LOCALE", value: String(g.preferred_locale || "id").toUpperCase(), inline: true }
        ],
        footer: { text: "INDONESIAN ACTIVITIES • SERVER OVERVIEW" },
        timestamp: new Date().toISOString()
      };
      if (icon) embed.thumbnail = { url: icon };
      if (g.description) embed.fields.splice(3, 0, { name: "📝 DESCRIPTION", value: String(g.description).slice(0, 1024), inline: false });
      await commandAudit(i, name);
      return json({ type: 4, data: { embeds: [embed], flags: 64, allowed_mentions: { parse: [] } } });
    }
    if (name === "stafflist") {
      const members = await getGuildMembers(guildId);
      const staffRole = Deno.env.get("DISCORD_STAFF_ROLE_ID");
      const staff = members.filter((x: any) => (x.roles || []).includes(HIGH_RANK_ROLE_ID) || (staffRole && (x.roles || []).includes(staffRole))).slice(0, 40);
      await commandAudit(i, name);
      return commandReply("STAFF DIRECTORY — " + staff.length + " ditampilkan\n" + (staff.map((x: any, n: number) => (n + 1) + ". " + commandTag(x.user) + ((x.roles || []).includes(HIGH_RANK_ROLE_ID) ? " — High Rank" : " — Staff")).join("\n") || "Tidak ditemukan anggota dengan role staff."));
    }
    if (name === "activitylog") {
      const r = await admin.from("discord_daily_check_reactions").select("activity_date,discord_user_id,display_name,username,reacted_at").order("reacted_at", { ascending: false }).limit(20);
      if (r.error) throw r.error;
      await commandAudit(i, name);
      return commandReply("LIVE ACTIVITY LOG — 20 TERAKHIR\n" + ((r.data || []).map((x: any, n: number) => (n + 1) + ". " + String(x.display_name || x.username) + " (<@" + x.discord_user_id + ">) — " + x.activity_date + " • " + commandTime(x.reacted_at)).join("\n") || "Belum ada log."));
    }
    if (name === "staffevaluation") {
      const r = await admin.from("discord_command_audit").select("actor_user_id,actor_tag,action,details").eq("guild_id", guildId).gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()).limit(5000);
      if (r.error) throw r.error;
      const staffRole = Deno.env.get("DISCORD_STAFF_ROLE_ID");
      const staffRows = (r.data || []).filter((x: any) => {
        const actorRoles = x.details?.actor_roles || [];
        return actorRoles.includes(HIGH_RANK_ROLE_ID) || (staffRole && actorRoles.includes(staffRole));
      });
      const map = new Map<string, any>();
      for (const x of staffRows) { const v = map.get(x.actor_user_id) || { tag: x.actor_tag, count: 0, actions: new Set<string>() }; v.count++; v.actions.add(x.action); map.set(x.actor_user_id, v); }
      const lines = [...map.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 15).map((x, n) => (n + 1) + ". " + x[1].tag + " (<@" + x[0] + ">) — " + x[1].count + " aktivitas, " + x[1].actions.size + " jenis tindakan");
      await commandAudit(i, name);
      return commandReply("STAFF ACTIVITY REVIEW — 30 HARI\nBerdasarkan jumlah tindakan tercatat, bukan kualitas keputusan.\n" + (lines.join("\n") || "Belum ada aktivitas staf tercatat."));
    }
    if (name === "ticketstats") {
      const r = await admin.from("official_registrations").select("status").limit(10000);
      if (r.error) throw r.error;
      const counts = new Map<string, number>(); for (const x of r.data || []) counts.set(x.status, (counts.get(x.status) || 0) + 1);
      await commandAudit(i, name);
      return commandReply("TICKET STATISTICS\nTotal tiket: " + (r.data?.length || 0) + "\n" + [...counts.entries()].map((x) => x[0] + ": " + x[1]).join("\n"));
    }
    return commandReply("Command tidak dikenali.");
  } catch (e) {
    console.error("High Rank command " + name + ":", (e as Error).message);
    return commandReply("Command /" + name + " gagal diproses. Periksa izin bot, kanal, atau database.");
  }
}

async function finishDeferredHighRankCommand(i: any) {
  const appId = String(i.application_id || "");
  const interactionToken = String(i.token || "");
  if (!appId || !interactionToken) return;
  try {
    const response = await handleHighRankCommand(i);
    const result = await response.json();
    const data = result?.data ?? { content: "Perintah selesai diproses.", flags: 64 };
    const followup = await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    if (!followup.ok) throw new Error("Discord follow-up returned " + followup.status);
  } catch (e) {
    console.error("Deferred High Rank command:", (e as Error).message);
    try {
      await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "Command gagal diproses. Silakan coba kembali.", flags: 64 })
      });
    } catch (followupError) {
      console.error("High Rank command error follow-up:", (followupError as Error).message);
    }
  }
}

async function finishDeferredBindingCommand(i: any) {
  try {
    const response = await handleHighRankCommand(i);
    const result = await response.json();
    const data = result?.data ?? { content: "Perintah selesai diproses.", flags: 64 };
    const appId = String(i.application_id || "");
    const interactionToken = String(i.token || "");
    if (!appId || !interactionToken) throw new Error("Interaction follow-up credentials missing");
    const followup = await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    if (!followup.ok) throw new Error("Discord follow-up returned " + followup.status);
  } catch (e) {
    console.error("Deferred binding command:", (e as Error).message);
  }
}


const TICKET_CATEGORIES = [
  { label: "𝐁𝐚𝐧𝐭𝐮𝐚𝐧 / 𝐒𝐮𝐩𝐩𝐨𝐫𝐭", value: "support", description: "Bantuan terkait server atau layanan", emoji: { name: "🛠️" } },
  { label: "𝐏𝐞𝐧𝐠𝐚𝐝𝐮𝐚𝐧", value: "pengaduan", description: "Sampaikan pengaduan kepada High Rank", emoji: { name: "📣" } },
  { label: "𝐏𝐞𝐥𝐚𝐩𝐨𝐫𝐚𝐧 𝐀𝐧𝐠𝐠𝐨𝐭𝐚", value: "pelaporan", description: "Laporkan masalah terkait anggota", emoji: { name: "📋" } },
  { label: "𝐏𝐞𝐫𝐦𝐢𝐧𝐭𝐚𝐚𝐧 𝐊𝐞𝐫𝐣𝐚 𝐒𝐚𝐦𝐚", value: "kerja-sama", description: "Ajukan permintaan kerja sama", emoji: { name: "🤝" } },
  { label: "𝐏𝐞𝐧𝐝𝐚𝐟𝐭𝐚𝐫𝐚𝐧 𝐔𝐦𝐮𝐦", value: "pendaftaran-umum", description: "Pendaftaran umum", emoji: { name: "📝" } },
      { label: "𝐏𝐞𝐧𝐝𝐚𝐟𝐭𝐚𝐫𝐚𝐧 𝐏𝐞𝐦𝐞𝐫𝐢𝐧𝐭𝐚𝐡𝐚𝐧 & 𝐓𝐍𝐈/𝐏𝐎𝐋𝐑𝐈", value: "pendaftaran-pemerintahan-tni-polri", description: "Pendaftaran keanggotaan atau instansi", emoji: { name: "🪖" } },
      { label: "𝐏𝐞𝐧𝐠𝐚𝐣𝐮𝐚𝐧 𝐖𝐢𝐫𝐚𝐮𝐬𝐚𝐡𝐚", value: "pengajuan-wirausaha", description: "Pengajuan usaha atau kerja sama bisnis", emoji: { name: "💼" } },
  { label: "𝐋𝐚𝐢𝐧𝐧𝐲𝐚", value: "lainnya", description: "Keperluan lain", emoji: { name: "🗂️" } }
];
const TICKET_VIEW = 1024, TICKET_SEND = 2048, TICKET_ATTACH = 32768, TICKET_HISTORY = 65536;
const TICKET_STAFF_ALLOW = String(TICKET_VIEW + TICKET_SEND + TICKET_ATTACH + TICKET_HISTORY + 8192);
const TICKET_BOT_ALLOW = String(TICKET_VIEW + TICKET_SEND + TICKET_ATTACH + TICKET_HISTORY + 16 + 8192);

function hasTicketStaffAccess(i: any) {
  const roles: string[] = i.member?.roles ?? [];
  let permissions = 0n;
  try { permissions = BigInt(String(i.member?.permissions || "0")); } catch {}
  const administrator = (permissions & 8n) === 8n;
  const manageGuild = (permissions & 32n) === 32n;
  return roles.includes(HIGH_RANK_ROLE_ID) || administrator || manageGuild;
}

async function sendInteractionFollowup(i: any, payload: any) {
  const appId = String(i.application_id || ""), token = String(i.token || "");
  if (!appId || !token) throw new Error("Interaction token tidak tersedia.");
  const response = await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + token, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error("Discord follow-up returned " + response.status + ": " + (await response.text()).slice(0, 300));
}

async function createTicketPanel(i: any) {
  const guildId = String(i.guild_id || ""), channelId = String(i.channel_id || "");
  if (!guildId || guildId !== Deno.env.get("DISCORD_GUILD_ID")) throw new Error("Panel hanya dapat dipasang di server resmi.");
  if (!channelId) throw new Error("Channel tujuan tidak ditemukan.");
  if (!hasTicketStaffAccess(i)) throw new Error("Hanya High Rank atau administrator yang dapat memasang panel tiket.");
  const payload = {
    embeds: [{
      color: 0x8B1E24,
      author: { name: "PERSONNEL SUPPORT CENTER  /  INDONESIAN ACTIVITIES" },
      title: "🎫 TICKET SUPPORT",
      description: "**PILIH KATEGORI TIKET**\nSistem akan membuat channel privat untuk pembuat tiket dan tim High Rank.\n\n📌 **PANDUAN PENGGUNAAN**\n**01.** Pilih kategori yang sesuai.\n**02.** Jelaskan kebutuhan secara jelas di channel tiket.\n**03.** Tunggu tanggapan tim High Rank.",
      footer: { text: "PERSONNEL SUPPORT CENTER  |  TICKET SERVICES" }
    }],
    components: [{
      type: 1,
      components: [{
        type: 3, custom_id: "ticket:create", placeholder: "🎫 Pilih kategori tiket", min_values: 1, max_values: 1,
        options: TICKET_CATEGORIES.map(x => ({ label: x.label, value: x.value, description: x.description }))
      }]
    }]
  };
  await discord("/channels/" + channelId + "/messages", "POST", payload);
}

async function createMemberTicket(i: any) {
  const guildId = String(i.guild_id || ""), userId = String(i.member?.user?.id || i.user?.id || "");
  if (!guildId || guildId !== Deno.env.get("DISCORD_GUILD_ID") || !userId) throw new Error("Tiket hanya dapat dibuat di server resmi.");
  const categoryValue = String(i.data?.values?.[0] || "");
  const selected = TICKET_CATEGORIES.find(x => x.value === categoryValue);
  if (!selected) throw new Error("Kategori tiket tidak valid.");
  const channels = await discord("/guilds/" + guildId + "/channels", "GET", undefined);
  const sourceChannel = Array.isArray(channels) ? channels.find((x: any) => String(x.id) === String(i.channel_id)) : null;
  const allowedTicketCategoryIds = [TICKET_CATEGORY_ID, "1583217765555372218"];
  const destinationCategoryId = allowedTicketCategoryIds.includes(String(sourceChannel?.parent_id || ""))
    ? String(sourceChannel.parent_id)
    : TICKET_CATEGORY_ID;
  const category = Array.isArray(channels) ? channels.find((x: any) => x.type === 4 && String(x.id) === destinationCategoryId) : null;
  if (!category) throw new Error("Kategori tiket tujuan tidak ditemukan atau bot tidak dapat mengaksesnya.");
  const active = channels.find((x: any) => x.type === 0 && String(x.parent_id) === String(category.id) &&
    String(x.topic || "").includes("ticket-owner:" + userId) && String(x.topic || "").includes("ticket-status:open"));
  if (active) return { content: "Kamu masih memiliki tiket aktif: <#" + active.id + ">.", flags: 64 };

  const token = Deno.env.get("DISCORD_BOT_TOKEN") || "";
  const botId = atob(token.split(".")[0]);
  const openerName = String(i.member?.user?.global_name || i.user?.global_name || i.member?.user?.username || i.user?.username || "member");
  const safeName = openerName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "member";
  const channel = await discord("/guilds/" + guildId + "/channels", "POST", {
    name: ("🎟️︱" + safeName).slice(0, 100),
    type: 0,
    parent_id: category.id,
    topic: "ticket-owner:" + userId + " | ticket-type:" + selected.value + " | ticket-status:open | ticket-claimed:none",
    permission_overwrites: [
      { id: guildId, type: 0, deny: String(TICKET_VIEW), allow: "0" },
      { id: userId, type: 1, allow: String(TICKET_VIEW + TICKET_SEND + TICKET_HISTORY + TICKET_ATTACH), deny: "0" },
      { id: HIGH_RANK_ROLE_ID, type: 0, allow: TICKET_STAFF_ALLOW, deny: "0" },
      { id: botId, type: 1, allow: TICKET_BOT_ALLOW, deny: "0" }
    ]
  });
  const buttons = {
    type: 1,
    components: [
      { type: 2, style: 1, label: "Claim Ticket", emoji: { name: "🙋" }, custom_id: "ticket:claim" },
      { type: 2, style: 2, label: "Close Ticket", emoji: { name: "🔒" }, custom_id: "ticket:close" },
      { type: 2, style: 4, label: "Delete Ticket", emoji: { name: "🗑️" }, custom_id: "ticket:delete" }
    ]
  };
  await discord("/channels/" + channel.id + "/messages", "POST", {
    content: "<@" + userId + "> <@&" + HIGH_RANK_ROLE_ID + ">",
    allowed_mentions: { parse: [], users: [userId], roles: [HIGH_RANK_ROLE_ID] },
    embeds: [{
      color: 0x30343B,
      author: { name: "PERSONNEL SUPPORT CENTER  /  BIRO PERSONEL" },
      title: "🎫 TIKET BARU  /  " + selected.label.toUpperCase(),
      description: "Halo <@" + userId + ">, silakan jelaskan kebutuhanmu. Tim High Rank akan membantu.\n\n📂 **KATEGORI TIKET**\n**" + selected.label + "**\n\n🟢 **STATUS TIKET  /  OPEN**\nMenunggu penanganan tim High Rank.",
      footer: { text: "PERSONNEL SUPPORT CENTER  |  TICKET SUPPORT" },
      timestamp: new Date().toISOString()
    }],
    components: [buttons]
  });
  return { content: "Tiket berhasil dibuat: <#" + channel.id + ">.", flags: 64 };
}

async function handleMemberTicketButton(i: any) {
  const channelId = String(i.channel_id || ""), guildId = String(i.guild_id || "");
  if (!channelId || guildId !== Deno.env.get("DISCORD_GUILD_ID")) return { content: "Tombol hanya berlaku di tiket server resmi.", flags: 64 };
  const channel = await discord("/channels/" + channelId, "GET", undefined);
  const topic = String(channel?.topic || "");
  const ownerId = topic.match(/ticket-owner:(\d{17,20})/)?.[1];
  const status = topic.match(/ticket-status:([^|]+)/)?.[1]?.trim();
  if (!ownerId) return { content: "Channel ini bukan tiket yang valid.", flags: 64 };
  const userId = String(i.member?.user?.id || i.user?.id || "");
  const roles: string[] = i.member?.roles ?? [];
  const highRank = roles.includes(HIGH_RANK_ROLE_ID) || hasTicketStaffAccess(i);

  if (i.data.custom_id === "ticket:claim") {
    if (!highRank) return { content: "Hanya High Rank yang dapat claim tiket.", flags: 64 };
    if (status !== "open") return { content: "Tiket sudah ditutup.", flags: 64 };
    const claimed = topic.match(/ticket-claimed:([^|]+)/)?.[1]?.trim();
    if (claimed && claimed !== "none") return { content: "Tiket sudah di-claim oleh <@" + claimed + ">.", flags: 64 };
    await discord("/channels/" + channelId, "PATCH", { topic: topic.replace("ticket-claimed:none", "ticket-claimed:" + userId) });
    return { content: "Tiket berhasil di-claim oleh <@" + userId + ">.", flags: 64 };
  }
  if (i.data.custom_id === "ticket:close") {
    if (!highRank && userId !== ownerId) return { content: "Hanya pemilik tiket atau High Rank yang dapat menutup tiket.", flags: 64 };
    if (status === "closed") return { content: "Tiket sudah ditutup.", flags: 64 };
    await discord("/channels/" + channelId, "PATCH", { topic: topic.replace("ticket-status:open", "ticket-status:closed") });
    await discord("/channels/" + channelId + "/permissions/" + ownerId, "PUT", { type: 1, allow: "0", deny: String(TICKET_SEND) });
    await discord("/channels/" + channelId + "/messages", "POST", {
      embeds: [{
        color: 0x8B1E24, title: "TIKET DITUTUP",
        description: "Ditutup oleh <@" + userId + ">. Riwayat tiket tetap tersimpan di kategori tiket.",
        timestamp: new Date().toISOString()
      }],
      allowed_mentions: { parse: [] }
    });
    return { content: "Tiket ditutup. Channel tetap disimpan untuk dokumentasi.", flags: 64 };
  }
  if (i.data.custom_id === "ticket:delete") {
    if (!highRank) return { content: "Hanya High Rank yang dapat menghapus tiket.", flags: 64 };
    await discord("/channels/" + channelId, "DELETE", undefined);
    return { content: "Tiket berhasil dihapus.", flags: 64 };
  }
  return { content: "Aksi tiket tidak dikenali.", flags: 64 };
}

Deno.serve(async (req: Request) => {
  const requestUrl = new URL(req.url);
  if (req.method === "POST" && requestUrl.pathname.endsWith("/roblox/discord-command")) {
    const expectedToken = Deno.env.get("DISCORD_BOT_TOKEN") || "";
    const suppliedToken = req.headers.get("x-discord-bot-token") || "";
    if (!expectedToken || suppliedToken !== expectedToken) return json({ error: "UNAUTHORIZED" }, 401);
    try {
      const body: any = await req.json().catch(() => ({}));
      const command = String(body.command || "");
      const guildId = String(body.guild_id || "");
      const discordUserId = String(body.discord_user_id || "");
      if (!["verify", "update"].includes(command) || !/^\\d{15,22}$/.test(guildId) || !/^\\d{15,22}$/.test(discordUserId)) {
        return json({ content: "Permintaan verifikasi tidak valid." }, 400);
      }
      const officialGuildId = Deno.env.get("DISCORD_GUILD_ID") || "";
      if (!officialGuildId || guildId !== officialGuildId) {
        return json({ content: "Fitur verifikasi Roblox hanya aktif di server resmi INDONESIAN ACTIVITIES." });
      }
      if (command === "verify") {
        const linked = await admin.from("roblox_verified_accounts")
          .select("roblox_user_id,roblox_username")
          .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
        if (linked.error) throw linked.error;
        if (!linked.data) {
          const connectUrl = await createRobloxUsernameConnectUrl(guildId, discordUserId);
          return json({
            content: "Gunakan tombol berikut untuk menghubungkan akun Roblox milikmu. Tautan ini khusus untuk akun Discord kamu, hanya dapat digunakan satu kali, dan berlaku selama 15 menit.",
            components: [{ type: 1, components: [{ type: 2, style: 5, label: "Masukkan Username Roblox", url: connectUrl }] }]
          });
        }
      }
      const syntheticInteraction = {
        guild_id: guildId,
        member: { user: { id: discordUserId }, roles: [] },
        user: { id: discordUserId },
        data: { options: [] }
      };
      const updateResponse = await handleRobloxUpdate(syntheticInteraction);
      const updateBody: any = await updateResponse.json().catch(() => ({}));
      return json(updateBody?.data || { content: "Pembaruan akun selesai." });
    } catch (error) {
      console.error("Roblox gateway command bridge:", (error as Error).message);
      return json({ content: "Proses Roblox belum berhasil. Periksa apakah akun sudah terhubung dan Group Bind sudah dikonfigurasi, lalu coba lagi." }, 500);
    }
  }

  if (req.method === "POST" && requestUrl.pathname.endsWith("/internal/refresh-verify-command")) {
    const supplied = req.headers.get("x-cron-token") || "";
    const config = await admin.from("roblox_sync_internal_config").select("cron_token").eq("id", true).maybeSingle();
    if (config.error || !config.data?.cron_token || supplied !== String(config.data.cron_token)) {
      return json({ error: "UNAUTHORIZED" }, 401);
    }
    const guildId = Deno.env.get("DISCORD_GUILD_ID") || "";
    const botToken = Deno.env.get("DISCORD_BOT_TOKEN") || "";
    if (!guildId || !botToken) return json({ error: "DISCORD_BOT_CONFIG_MISSING" }, 500);
    let applicationId = Deno.env.get("DISCORD_APPLICATION_ID") || "";
    if (!applicationId) {
      try { applicationId = atob(botToken.split(".")[0] || ""); } catch { applicationId = ""; }
    }
    if (!applicationId) return json({ error: "DISCORD_APPLICATION_ID_MISSING" }, 500);
    await ensureRobloxVerifyCommand(applicationId, guildId);
    return json({ ok: true, command: "verify", options: [] });
  }
  if (req.method === "OPTIONS" && requestUrl.pathname.endsWith("/roblox/submit")) {
    return new Response(null, { status: 204, headers: robloxSubmissionCors(requestUrl.origin) });
  }
  if (req.method === "POST" && requestUrl.pathname.endsWith("/roblox/submit")) {
    try { return await submitRobloxUsername(req); }
    catch (e) {
      console.error("Roblox username submission:", (e as Error).message);
      return robloxSubmissionJson({ error: "Username Roblox belum dapat disimpan. Coba lagi beberapa saat." }, 500);
    }
  }
  if (req.method === "GET" && requestUrl.pathname.endsWith("/roblox/oauth/start")) {
    return oauthHtml("Roblox OAuth dinonaktifkan", "Penghubungan akun sekarang menggunakan username Roblox melalui formulir INDONESIAN ACTIVITIES. Jalankan /verify di Discord untuk mendapatkan tautan baru.", 410);
  }
  if (req.method === "GET" && requestUrl.pathname.endsWith("/roblox/oauth/callback")) {
    return oauthHtml("Roblox OAuth dinonaktifkan", "Penghubungan akun tidak lagi menggunakan OAuth. Kembali ke Discord dan jalankan /verify untuk mendapatkan tautan username Roblox.", 410);
  }
  if (req.method === "GET" && requestUrl.pathname.endsWith("/oauth/callback")) {
    try { return await completeRobloxDiscordOAuth(req); }
    catch (e) {
      console.error("Discord OAuth callback:", (e as Error).message);
      return oauthHtml("Koneksi Discord gagal", "Koneksi Discord belum dapat diselesaikan. Silakan ulangi dari panel bot.", 500);
    }
  }
  if (req.method === "POST" && requestUrl.pathname.endsWith("/cron/roblox-sync")) {
    const supplied = req.headers.get("x-cron-token") || "";
    const config = await admin.from("roblox_sync_internal_config").select("cron_token").eq("id", true).maybeSingle();
    if (config.error || !config.data?.cron_token || supplied !== String(config.data.cron_token)) {
      return json({ error: "UNAUTHORIZED" }, 401);
    }
    const startedAt = new Date();
    const leaseUntil = new Date(startedAt.getTime() + 120000).toISOString();
    const lock = await admin.from("roblox_sync_internal_config")
      .update({ worker_locked_until: leaseUntil, worker_last_started_at: startedAt.toISOString() })
      .eq("id", true)
      .or("worker_locked_until.is.null,worker_locked_until.lt." + startedAt.toISOString())
      .select("id").maybeSingle();
    if (lock.error) return json({ error: "WORKER_LOCK_FAILED" }, 500);
    if (!lock.data) return json({ ok: true, skipped: "worker_already_running" });
    let checked = 0, synced = 0, failed = 0, backlog = false;
    try {
      const accounts = await admin.from("roblox_verified_accounts")
        .select("guild_id,discord_user_id,roblox_user_id")
        .in("link_method", ["roblox_oauth", "staff_approved"])
        .not("roblox_user_id", "is", null)
        .order("last_sync_attempt_at", { ascending: true, nullsFirst: true })
        .order("last_synced_at", { ascending: true, nullsFirst: true })
        .limit(500);
      if (accounts.error) return json({ error: "ACCOUNT_QUERY_FAILED" }, 500);
      const queue = accounts.data || [];
      const batch = queue.slice(0, 5);
      backlog = queue.length > batch.length || queue.length === 500;
      checked = batch.length;
      for (const account of batch) {
        const attemptAt = new Date().toISOString();
        const attempt = await admin.from("roblox_verified_accounts")
          .update({ last_sync_attempt_at: attemptAt })
          .eq("guild_id", String(account.guild_id)).eq("discord_user_id", String(account.discord_user_id));
        if (attempt.error) {
          failed++;
          console.error("Scheduled Roblox rank sync attempt marker failed:", attempt.error.message);
          continue;
        }
        try {
          await syncVerifiedRobloxMember(String(account.guild_id), String(account.discord_user_id), String(account.roblox_user_id));
          synced++;
        } catch (e) {
          failed++;
          console.error("Scheduled Roblox rank sync failed:", String(account.discord_user_id), (e as Error).message);
        }
      }
      return json({
        ok: true, interval_seconds: 5, checked, synced, failed, backlog,
        elapsed_ms: Date.now() - startedAt.getTime()
      });
    } finally {
      const releasedAt = new Date().toISOString();
      const released = await admin.from("roblox_sync_internal_config")
        .update({ worker_locked_until: null, worker_last_finished_at: releasedAt })
        .eq("id", true);
      if (released.error) console.error("Roblox sync worker lock release failed:", released.error.message);
    }
  }
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const raw = await req.text();
  if (raw.length > 100_000 || !await verify(req, raw)) return json({ error: "INVALID_SIGNATURE" }, 401);
  let i: any;
  try { i = JSON.parse(raw); } catch { return json({ error: "INVALID_JSON" }, 400); }
  if (i.type === 1) return json({ type: 1 });
  if (i.application_id && i.guild_id === Deno.env.get("DISCORD_GUILD_ID")) {
    EdgeRuntime.waitUntil(Promise.all([
      ensureTemporaryDocumentationCommand(String(i.application_id), String(i.guild_id)),
      ensureVerificationPanelCommand(String(i.application_id), String(i.guild_id)),
      ensureRoleCheckCommand(String(i.application_id), String(i.guild_id)),
      ensureRobloxVerifyCommand(String(i.application_id), String(i.guild_id))
    ]).catch(e => console.error("command registration:", (e as Error).message)));
  }

  if (i.type === 3 && typeof i.data?.custom_id === "string" && i.data.custom_id.startsWith("roblox-request:")) {
    return json({ type: 4, data: { content: "Persetujuan manual sudah dinonaktifkan. Anggota menghubungkan akun langsung dengan memasukkan username Roblox di website; tidak diperlukan OAuth atau persetujuan Staff.", flags: 64 } });
  }
  if (i.type === 5 && i.data?.custom_id === "roblox:verify:submit") return await submitVerificationModal(i);
  if (i.type === 4) return await handleRobloxAutocomplete(i);
  if (i.type === 2 && i.data?.name === "verify") {
    const guildId = String(i.guild_id || ""), discordUserId = String(i.member?.user?.id || i.user?.id || "");
    if (!guildId || guildId !== Deno.env.get("DISCORD_GUILD_ID") || !discordUserId) {
      return json({ type: 4, data: { content: "Command hanya dapat digunakan di server resmi." } });
    }

    // Acknowledge Discord immediately (<3 seconds). Database, Roblox, and role-sync
    // work continues after the acknowledgement to prevent "Application did not respond".
    const appId = String(i.application_id || ""), interactionToken = String(i.token || "");
    const webhookUrl = "https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken;
    const originalUrl = webhookUrl + "/messages/@original";
    EdgeRuntime.waitUntil((async () => {
      async function updatePublicResponse(payload: any) {
        const response = await fetch(originalUrl, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, allowed_mentions: { parse: [], users: [], roles: [] } })
        });
        if (!response.ok) throw new Error("Discord original response update returned " + response.status + ": " + (await response.text()).slice(0, 250));
      }
      try {
        const linked = await admin.from("roblox_verified_accounts")
          .select("roblox_user_id,roblox_username")
          .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
        if (linked.error) throw linked.error;

        if (!linked.data) {
          const connectUrl = await createRobloxUsernameConnectUrl(guildId, discordUserId);
          await updatePublicResponse({
            content: "<@" + discordUserId + ">, gunakan tombol di bawah untuk menghubungkan akun Roblox. Tautan ini khusus untuk akun Discord kamu, hanya dapat digunakan satu kali, dan berlaku selama 15 menit. Setelah selesai, jalankan /verify kembali.",
            components: [{ type: 1, components: [{ type: 2, style: 5, label: "Masukkan Username Roblox", url: connectUrl }] }]
          });
          return;
        }

        const profileResponse = await fetch("https://users.roblox.com/v1/users/" + encodeURIComponent(String(linked.data.roblox_user_id)));
        const profile: any = await profileResponse.json().catch(() => ({}));
        if (!profileResponse.ok || !profile?.id) throw new Error("Profil Roblox tidak dapat diperiksa.");
        const latestUsername = String(profile.name || linked.data.roblox_username || "Roblox Member");
        const saved = await admin.from("roblox_verified_accounts")
          .update({ roblox_username: latestUsername })
          .eq("guild_id", guildId).eq("discord_user_id", discordUserId);
        if (saved.error) throw saved.error;

        const synced = await syncVerifiedRobloxMember(guildId, discordUserId, String(linked.data.roblox_user_id));
        const addedCount = synced.addedRoles.length;
        const removedCount = synced.removedRoles.length;
        const embed = {
          color: 0x244A73,
          author: { name: "INDONESIA ACTIVITIES  |  MEMBER SERVICES" },
          title: "VERIFIKASI & SINKRONISASI SELESAI",
          description: [
            "Pemeriksaan username Roblox dan sinkronisasi role Discord telah diproses.",
            "",
            addedCount || removedCount
              ? "**Terdapat perubahan pada role anggota.**"
              : "**Role Discord sudah sesuai dengan konfigurasi Group Bind.**"
          ].join("\n"),
          fields: [
            { name: "IDENTITAS ROBLOX", value: "**@" + latestUsername + "**", inline: true },
            { name: "AKUN DISCORD", value: "<@" + discordUserId + ">\n`" + String(synced.discordUsername || "Discord Member") + "`", inline: true },
            { name: "RANK GROUP UTAMA", value: "`" + String(synced.roleName || "Tidak tersedia").slice(0, 240) + "`", inline: false },
            { name: "NICKNAME DISCORD", value: "**" + String(synced.nickname || "Tidak tersedia").slice(0, 240) + "**\nStatus: " + String(synced.nicknameStatus || "Diproses"), inline: false },
            { name: "ROLE SESUAI RANK  ·  " + (synced.assignedRoles || []).length, value: (synced.assignedRoles || []).length ? synced.assignedRoles.map((r: any) => "<@&" + r.id + ">").join("\n").slice(0, 1024) : "Tidak ada role rank yang cocok dengan mapping Group Bind.", inline: false },
            { name: "ROLE BARU DITAMBAHKAN  ·  " + addedCount, value: addedCount ? synced.addedRoles.map((r: any) => "<@&" + r.id + ">").join("\n").slice(0, 1024) : "Semua role yang cocok sudah dimiliki anggota.", inline: true },
            { name: "ROLE DICABUT  ·  " + removedCount, value: removedCount ? synced.removedRoles.map((r: any) => "<@&" + r.id + ">").join("\n").slice(0, 1024) : "Tidak ada perubahan", inline: true },
            { name: "GROUP TERDETEKSI", value: String((synced.groupNames || []).length) + " Group berhasil diperiksa", inline: false },
            ...(Number(synced.matchedGroupCount || 0) === 0 ? [{ name: "GROUP BELUM DIIKUTI", value: "Akun Roblox kamu belum terdeteksi bergabung dengan Group resmi. Silakan bergabung terlebih dahulu melalui tautan berikut:\n[ RIMF Government — Republic Indonesia ](https://www.roblox.com/communities/361147369/RIMF-Government-Republic-Indonesia)", inline: false }] : []),
            ...(synced.warning ? [{ name: "CATATAN", value: String(synced.warning).slice(0, 1024), inline: false }] : [])
          ],
          footer: { text: "AUTOMATED VERIFICATION SYSTEM  •  " + (synced.groupNames || []).join("  |  ").slice(0, 150) },
          timestamp: new Date().toISOString()
        };
        const patched = await fetch(originalUrl, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ embeds: [embed], allowed_mentions: { parse: [], users: [], roles: [] } })
        });
        if (!patched.ok) throw new Error("Discord original response update returned " + patched.status + ": " + (await patched.text()).slice(0, 250));
      } catch (e) {
        console.error("/verify background:", (e as Error).message);
        if (appId && interactionToken) {
          await updatePublicResponse({ content: "<@" + discordUserId + ">, proses /verify belum berhasil diselesaikan. Coba jalankan kembali. Jika masih gagal, hubungi Staff." }).catch(err => {
            console.error("/verify error response:", (err as Error).message);
          });
        }
      }
    })());
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 2 && i.data?.name === "update") {
    EdgeRuntime.waitUntil((async () => {
      const appId = String(i.application_id || ""), interactionToken = String(i.token || "");
      try {
        const response = await handleRobloxUpdate(i);
        const result = await response.json();
        const followup = await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(result?.data ?? { content: "Pembaruan akun selesai.", flags: 64 })
        });
        if (!followup.ok) throw new Error("Discord follow-up returned " + followup.status);
      } catch (e) {
        console.error("Roblox account update:", (e as Error).message);
        if (appId && interactionToken) await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: "Pembaruan akun gagal diproses. Coba lagi atau hubungi Staff.", flags: 64 })
        });
      }
    })());
    return json({ type: 5 });
  }
  if (i.type === 2 && i.data?.name === TEMP_DOC_COMMAND) {
    EdgeRuntime.waitUntil(sendTemporaryDocumentation(i).catch(e => console.error("documentation sender:", (e as Error).message)));
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 2 && i.data?.name === VERIFY_PANEL_COMMAND) {
    EdgeRuntime.waitUntil(sendVerificationPanel(i).catch(async e => {
      console.error("/panel:", (e as Error).message);
      await sendInteractionFollowup(i, { content: "Gagal mengirim panel verifikasi. Periksa izin bot dan coba lagi.", flags: 64 }).catch(() => {});
    }));
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 2 && i.data?.name === "ticket-panel") {
    EdgeRuntime.waitUntil((async () => {
      try {
        await createTicketPanel(i);
        await sendInteractionFollowup(i, { content: "Panel tiket berhasil dikirim ke channel ini.", flags: 64 });
      } catch (e) {
        console.error("ticket-panel:", (e as Error).message);
        await sendInteractionFollowup(i, { content: "Gagal mengirim panel tiket: " + (e as Error).message, flags: 64 }).catch(() => {});
      }
    })());
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 2 && i.data?.name === "bertanya") { EdgeRuntime.waitUntil(processAsk(i)); return json({ type: 5 }); }
  if (i.type === 2 && ["bind", "bindsync"].includes(String(i.data?.name || ""))) {
    EdgeRuntime.waitUntil(finishDeferredBindingCommand(i));
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 2 && i.data?.name !== "dailyactivities") {
    EdgeRuntime.waitUntil(finishDeferredHighRankCommand(i));
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 2 && i.data?.name === "dailyactivities") {
    const roles: string[] = i.member?.roles ?? [];
    if (!roles.includes(HIGH_RANK_ROLE_ID)) {
      return json({ type: 4, data: { content: "Command ini hanya dapat digunakan oleh pemegang role High Rank.", flags: 64 } });
    }
    const guildId = Deno.env.get("DISCORD_GUILD_ID");
    if (!guildId || i.guild_id !== guildId) {
      return json({ type: 4, data: { content: "Command hanya dapat digunakan di server resmi.", flags: 64 } });
    }
    try {
      const date = jakartaDate();
      const { data: check, error: checkError } = await admin.from("discord_daily_checks")
        .select("*").eq("activity_date", date).maybeSingle();
      if (checkError) throw checkError;
      if (!check || !check.message_id) {
        return json({ type: 4, data: { content: "Activity Check hari ini belum dibuka. Jadwal pembukaan pukul 06.00 WIB.", flags: 64 } });
      }
      // Refresh directly from Discord whenever the report command is requested, so the report does not rely only on the one-minute cron snapshot.
      await refreshReactionSnapshot(date, check.channel_id, check.message_id);
      const [{ data: reactions, error: reactionError }, members] = await Promise.all([
        admin.from("discord_daily_check_reactions").select("discord_user_id,username,display_name,reacted_at").eq("activity_date", date),
        getGuildMembers(guildId)
      ]);
      if (reactionError) throw reactionError;
      const currentMemberIds = new Set(members.map((m: any) => String(m.user.id)));
      // Only count reactions from current, non-bot guild members.
      // This prevents stale reactions from former members appearing in the log.
      const uniqueReactions = [...new Map((reactions ?? [])
        .filter((r: any) => currentMemberIds.has(String(r.discord_user_id)))
        .map((r: any) => [String(r.discord_user_id), r])).values()]
        .sort((a: any, b: any) => new Date(a.reacted_at).getTime() - new Date(b.reacted_at).getTime());
      const reacted = new Set(uniqueReactions.map((r: any) => String(r.discord_user_id)));
      const respondedMembers = members.filter((m: any) => reacted.has(String(m.user.id)));
      const missing = members.filter((m: any) => !reacted.has(String(m.user.id)));
      const status = check.status === "closed" ? "REKAP FINAL" : "REKAP SEMENTARA";
      const formatName = (member: any, fallback: string) =>
        String(member?.nick || member?.user?.global_name || member?.user?.username || fallback)
          .replace(/\s+/g, " ").trim();
      // Exclude display names beginning with U+0674; keep member IDs in summary totals.
      const isReportableName = (name: string) => name.length > 0 && !name.startsWith("\u0674");
      const confirmedRows = uniqueReactions.map((reaction: any) => {
        const member = members.find((m: any) => String(m.user.id) === String(reaction.discord_user_id));
        const name = formatName(member, String(reaction.display_name || reaction.username || reaction.discord_user_id));
        return { reaction, name };
      }).filter((row: any) => isReportableName(row.name));
      const skippedConfirmed = uniqueReactions.length - confirmedRows.length;
      const confirmedLines: string[] = [];
      for (const [index, row] of confirmedRows.entries()) {
        if (confirmedLines.length >= 25) break;
        const { reaction, name } = row;
        const time = reaction.reacted_at
          ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(reaction.reacted_at))
          : "--:--";
        const line = "``" + String(index + 1).padStart(2, "0") + "``  " + name + "  |  " + time + " WIB";
        if ((confirmedLines.join("\n") + "\n" + line).length > 2600) break;
        confirmedLines.push(line);
      }
      const confirmedRemaining = confirmedRows.length - confirmedLines.length;
      if (!confirmedLines.length) confirmedLines.push("Tidak ada nama personel yang dapat ditampilkan.");
      if (confirmedRemaining > 0) confirmedLines.push("Dan " + confirmedRemaining + " personel lainnya.");
      if (skippedConfirmed > 0) confirmedLines.push(skippedConfirmed + " nama dilewati karena format nama.");

      const missingRows = missing.map((member: any) => ({
        name: formatName(member, String(member.user.id))
      })).filter((row: any) => isReportableName(row.name));
      const skippedMissing = missing.length - missingRows.length;
      const missingLines: string[] = [];
      for (const [index, row] of missingRows.entries()) {
        if (missingLines.length >= 20) break;
        const line = "``" + String(index + 1).padStart(2, "0") + "``  " + row.name;
        if ((missingLines.join("\n") + "\n" + line).length > 2600) break;
        missingLines.push(line);
      }
      const missingRemaining = missingRows.length - missingLines.length;
      if (!missingLines.length) missingLines.push("Tidak ada nama personel yang dapat ditampilkan.");
      if (missingRemaining > 0) missingLines.push("Dan " + missingRemaining + " personel lainnya belum ditampilkan.");
      if (skippedMissing > 0) missingLines.push(skippedMissing + " nama dilewati karena format nama.");

      const confirmationRate = members.length
        ? ((respondedMembers.length / members.length) * 100).toFixed(1).replace(".", ",")
        : "0,0";
      const reportColor = check.status === "closed" ? 0x555555 : 0x8B1E24;
      return json({ type: 4, data: {
        flags: 64,
        embeds: [
          {
            color: reportColor,
            author: { name: "PERSONNEL SUPPORT CENTER  /  BIRO PERSONEL" },
            title: "📊 DAILY ACTIVITY CHECK",
            description: [
              `**${status}**`,
              `LAPORAN KEHADIRAN PERSONEL  |  ${date} WIB`,
              "Data konfirmasi harian seluruh personel."
            ].join("\n"),
            fields: [
              { name: "👥 TOTAL PERSONEL", value: `**${members.length}**\nTerdata`, inline: true },
              { name: "✅ TERKONFIRMASI", value: `**${respondedMembers.length}**\nSudah merespons`, inline: true },
              { name: "⏳ BELUM KONFIRMASI", value: `**${missing.length}**\nBelum merespons`, inline: true },
              { name: "📈 PERSENTASE KONFIRMASI", value: `**${confirmationRate}%**\n${respondedMembers.length} dari ${members.length} personel`, inline: false }
            ],
            footer: { text: "BIRO PERSONEL  |  DAILY ACTIVITY CONTROL" },
            timestamp: new Date().toISOString()
          },
          {
            color: 0x555555,
            title: `✅  PERSONEL TERKONFIRMASI  —  ${respondedMembers.length}`,
            description: confirmedLines.join("\n"),
            footer: { text: "PERSONNEL SUPPORT CENTER  |  KONFIRMASI" }
          },
          {
            color: 0x8B1E24,
            title: `⏳  BELUM MELAKUKAN KONFIRMASI  —  ${missing.length}`,
            description: missingLines.join("\n"),
            footer: { text: "PERSONNEL SUPPORT CENTER  |  STATUS PERSONEL" }
          }
        ],
        allowed_mentions: { parse: [] }
      } });
    } catch (e) {
      console.error("dailyactivities command:", (e as Error).message);
      return json({ type: 4, data: { content: "Gagal mengambil rekap. Pastikan bot memiliki Server Members Intent dan izin yang diperlukan.", flags: 64 } });
    }
  }
  if (i.type === 3 && typeof i.data?.custom_id === "string" && i.data.custom_id.startsWith("bind:")) {
    const [prefix, action, groupId, actorId] = i.data.custom_id.split(":");
    const guildId = Deno.env.get("DISCORD_GUILD_ID");
    const roles: string[] = i.member?.roles ?? [];
    const clicker = String(i.member?.user?.id || i.user?.id || "");
    if (!guildId || i.guild_id !== guildId || !roles.includes(HIGH_RANK_ROLE_ID)) return json({ type: 4, data: { content: "Aksi ini hanya untuk High Rank.", flags: 64 } });
    if (clicker !== actorId) return json({ type: 4, data: { content: "Konfirmasi ini hanya dapat digunakan oleh High Rank yang menjalankan /bind.", flags: 64 } });
    if (!/^[0-9]{1,20}$/.test(groupId || "") || !["accept", "reject", "close"].includes(action)) return json({ type: 4, data: { content: "Tombol konfirmasi tidak valid.", flags: 64 } });
    if (action === "close") return json({ type: 7, data: { content: "Konfirmasi ditutup.", embeds: [], components: [] } });
    if (action === "reject") return json({ type: 7, data: { content: "Binding dibatalkan. Tidak ada role Discord yang dibuat.", embeds: (i.message?.embeds || []).map((e: any) => ({ ...e, color: 0x747F8D, footer: { text: "Konfirmasi ditolak." } })), components: [] } });
    EdgeRuntime.waitUntil((async () => {
      const appId = String(i.application_id || ""), token = String(i.token || "");
      try {
        const result = await executeAutomaticGroupBind(guildId, groupId);
        await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + token + "/messages/@original", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: "Your group binding for [" + String((i.message?.embeds?.[0]?.fields || []).find((f: any) => f.name === "Group")?.value || "Roblox group").replace(/\\[|\\]/g, "") + "] has been saved. When people join your server, they will receive a Discord role that corresponds to their group rank.",
            embeds: (i.message?.embeds || []).map((e: any) => ({ ...e, color: 0x3BA55D, title: "Group Binding Saved", description: "Binding berhasil disimpan. Anggota server akan menerima Discord Role yang sesuai dengan rank mereka di group Roblox.", fields: [...(e.fields || []), { name: "Role Discord cocok", value: String(result.created), inline: true }, { name: "Rank group", value: String(result.rankCount), inline: true }], footer: { text: "BINDING AKTIF  |  " + String(result.synced) + " akun disinkronkan." } })),
            components: []
          })
        });
      } catch (e) {
        console.error("Bind confirmation:", (e as Error).message);
        await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + token + "/messages/@original", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: "Binding gagal diproses: " + (e as Error).message, components: [] })
        });
      }
    })());
    return json({ type: 6 });
  }
  if (i.type === 3 && typeof i.data?.custom_id === "string" && i.data.custom_id.startsWith("recruit:")) {
    const [prefix, action, applicationId] = i.data.custom_id.split(":");
    const staffRole = Deno.env.get("DISCORD_STAFF_ROLE_ID");
    const guildId = Deno.env.get("DISCORD_GUILD_ID");
    const roles: string[] = i.member?.roles ?? [];
    const channelId = String(i.channel_id || "");
    const actorId = String(i.member?.user?.id || i.user?.id || "");
    if (!staffRole || !guildId || i.guild_id !== guildId || !roles.includes(staffRole)) {
      return json({ type: 4, data: { content: "Aksi ini hanya untuk Staff yang berwenang.", flags: 64 } });
    }
    if (!["accept", "reject", "delete"].includes(action) || !/^[0-9a-f-]{36}$/i.test(applicationId || "") || !channelId) {
      return json({ type: 4, data: { content: "Tombol tiket tidak valid.", flags: 64 } });
    }
    EdgeRuntime.waitUntil((async () => {
      try {
        const { data: application, error } = await admin.from("recruitment_applications")
          .select("id,final_result,discord_channel_id").eq("id", applicationId)
          .eq("discord_channel_id", channelId).maybeSingle();
        if (error) throw error;
        if (!application) throw new Error("Data lamaran tidak cocok dengan channel tiket ini.");

        const actor = i.member?.user || i.user || {};
        const auditAction = "recruitment_ticket_" + action;
        if (action === "delete") {
          await discord("/channels/" + channelId, "DELETE", undefined);
          const cleared = await admin.from("recruitment_applications").update({ discord_channel_id: null })
            .eq("id", applicationId).eq("discord_channel_id", channelId);
          if (cleared.error) throw cleared.error;
          const audit = await admin.from("discord_command_audit").insert({
            guild_id: guildId, actor_user_id: actorId,
            actor_tag: String(actor.global_name || actor.username || actorId),
            action: auditAction, target_user_id: null,
            details: { application_id: applicationId, channel_id: channelId, actor_roles: roles }
          });
          if (audit.error) console.error("recruitment ticket audit:", audit.error.message);
          return;
        }

        if (application.final_result !== "pending") throw new Error("Lamaran ini sudah memiliki keputusan.");
        const finalResult = action === "accept" ? "passed" : "failed";
        const updated = await admin.from("recruitment_applications")
          .update({ final_result: finalResult, reviewed_at: new Date().toISOString() })
          .eq("id", applicationId).eq("discord_channel_id", channelId).eq("final_result", "pending")
          .select("id").maybeSingle();
        if (updated.error) throw updated.error;
        if (!updated.data) throw new Error("Keputusan tidak tersimpan; lamaran mungkin sudah diproses.");

        const label = action === "accept" ? "DITERIMA" : "DITOLAK";
        const embeds = (i.message?.embeds ?? []).map((embed: any) => ({
          ...embed,
          color: action === "accept" ? 0x3f6b52 : 0x765252,
          fields: (embed.fields ?? []).map((field: any) =>
            field.name === "STATUS PENDAFTARAN" ? { ...field, value: label } : field
          ),
          footer: { ...(embed.footer ?? {}), text: "INDONESIA ACTIVITIES / REKRUTMEN | " + label }
        }));
        const components = (i.message?.components ?? []).map((row: any) => ({
          ...row,
          components: (row.components ?? []).map((component: any) => ({
            ...component,
            disabled: String(component.custom_id ?? "").startsWith("recruit:") &&
              !String(component.custom_id ?? "").startsWith("recruit:delete:")
          }))
        }));
        const patch = await fetch("https://discord.com/api/v10/webhooks/" + i.application_id + "/" + i.token + "/messages/@original", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ embeds, components, allowed_mentions: { parse: [] } })
        });
        if (!patch.ok) throw new Error("Gagal memperbarui pesan tiket: " + patch.status);
        const audit = await admin.from("discord_command_audit").insert({
          guild_id: guildId, actor_user_id: actorId,
          actor_tag: String(actor.global_name || actor.username || actorId),
          action: auditAction, target_user_id: null,
          details: { application_id: applicationId, channel_id: channelId, actor_roles: roles }
        });
        if (audit.error) console.error("recruitment ticket audit:", audit.error.message);
      } catch (e) {
        console.error("recruitment ticket action:", (e as Error).message);
        await fetch("https://discord.com/api/v10/webhooks/" + i.application_id + "/" + i.token, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: "Aksi gagal: " + (e as Error).message, flags: 64 })
        }).catch(() => {});
      }
    })());
    return json({ type: 6 });
  }

  if (i.type === 3 && ["roblox:connect", "roblox:verify:open"].includes(String(i.data?.custom_id || ""))) {
    const guildId = String(i.guild_id || ""), discordUserId = String(i.member?.user?.id || i.user?.id || "");
    if (!guildId || guildId !== Deno.env.get("DISCORD_GUILD_ID") || !discordUserId) {
      return json({ type: 4, data: { content: "Command hanya dapat digunakan di server resmi." } });
    }

    // Match /verify account checks and sync, but keep this button interaction private:
    // same private DM link flow, same sync function and same result embed.
    const appId = String(i.application_id || ""), interactionToken = String(i.token || "");
    const originalUrl = "https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken + "/messages/@original";
    EdgeRuntime.waitUntil((async () => {
      async function updatePrivateResponse(payload: any) {
        const response = await fetch(originalUrl, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, allowed_mentions: { parse: [], users: [], roles: [] } })
        });
        if (!response.ok) throw new Error("Discord original response update returned " + response.status + ": " + (await response.text()).slice(0, 250));
      }
      try {
        const linked = await admin.from("roblox_verified_accounts")
          .select("roblox_user_id,roblox_username")
          .eq("guild_id", guildId).eq("discord_user_id", discordUserId).maybeSingle();
        if (linked.error) throw linked.error;

        if (!linked.data) {
          const connectUrl = await createRobloxUsernameConnectUrl(guildId, discordUserId);
          await updatePrivateResponse({
            content: "<@" + discordUserId + ">, gunakan tombol di bawah untuk menghubungkan akun Roblox. Tautan ini khusus untuk akun Discord kamu, hanya dapat digunakan satu kali, dan berlaku selama 15 menit. Setelah selesai, jalankan /verify kembali.",
            components: [{ type: 1, components: [{ type: 2, style: 5, label: "Masukkan Username Roblox", url: connectUrl }] }]
          });
          return;
        }

        const profileResponse = await fetch("https://users.roblox.com/v1/users/" + encodeURIComponent(String(linked.data.roblox_user_id)));
        const profile: any = await profileResponse.json().catch(() => ({}));
        if (!profileResponse.ok || !profile?.id) throw new Error("Profil Roblox tidak dapat diperiksa.");
        const latestUsername = String(profile.name || linked.data.roblox_username || "Roblox Member");
        const saved = await admin.from("roblox_verified_accounts")
          .update({ roblox_username: latestUsername })
          .eq("guild_id", guildId).eq("discord_user_id", discordUserId);
        if (saved.error) throw saved.error;

        const synced = await syncVerifiedRobloxMember(guildId, discordUserId, String(linked.data.roblox_user_id));
        const addedCount = synced.addedRoles.length;
        const removedCount = synced.removedRoles.length;
        const embed = {
          color: 0x244A73,
          author: { name: "INDONESIA ACTIVITIES  |  MEMBER SERVICES" },
          title: "VERIFIKASI & SINKRONISASI SELESAI",
          description: [
            "Pemeriksaan username Roblox dan sinkronisasi role Discord telah diproses.",
            "",
            addedCount || removedCount
              ? "**Terdapat perubahan pada role anggota.**"
              : "**Role Discord sudah sesuai dengan konfigurasi Group Bind.**"
          ].join("\n"),
          fields: [
            { name: "IDENTITAS ROBLOX", value: "**@" + latestUsername + "**", inline: true },
            { name: "AKUN DISCORD", value: "<@" + discordUserId + ">\n`" + String(synced.discordUsername || "Discord Member") + "`", inline: true },
            { name: "RANK GROUP UTAMA", value: "`" + String(synced.roleName || "Tidak tersedia").slice(0, 240) + "`", inline: false },
            { name: "NICKNAME DISCORD", value: "**" + String(synced.nickname || "Tidak tersedia").slice(0, 240) + "**\nStatus: " + String(synced.nicknameStatus || "Diproses"), inline: false },
            { name: "ROLE SESUAI RANK  ·  " + (synced.assignedRoles || []).length, value: (synced.assignedRoles || []).length ? synced.assignedRoles.map((r: any) => "<@&" + r.id + ">").join("\n").slice(0, 1024) : "Tidak ada role rank yang cocok dengan mapping Group Bind.", inline: false },
            { name: "ROLE BARU DITAMBAHKAN  ·  " + addedCount, value: addedCount ? synced.addedRoles.map((r: any) => "<@&" + r.id + ">").join("\n").slice(0, 1024) : "Semua role yang cocok sudah dimiliki anggota.", inline: true },
            { name: "ROLE DICABUT  ·  " + removedCount, value: removedCount ? synced.removedRoles.map((r: any) => "<@&" + r.id + ">").join("\n").slice(0, 1024) : "Tidak ada perubahan", inline: true },
            { name: "GROUP TERDETEKSI", value: String((synced.groupNames || []).length) + " Group berhasil diperiksa", inline: false },
            ...(Number(synced.matchedGroupCount || 0) === 0 ? [{ name: "GROUP BELUM DIIKUTI", value: "Akun Roblox kamu belum terdeteksi bergabung dengan Group resmi. Silakan bergabung terlebih dahulu melalui tautan berikut:\n[ RIMF Government — Republic Indonesia ](https://www.roblox.com/communities/361147369/RIMF-Government-Republic-Indonesia)", inline: false }] : []),
            ...(synced.warning ? [{ name: "CATATAN", value: String(synced.warning).slice(0, 1024), inline: false }] : [])
          ],
          footer: { text: "AUTOMATED VERIFICATION SYSTEM  •  " + (synced.groupNames || []).join("  |  ").slice(0, 150) },
          timestamp: new Date().toISOString()
        };
        await updatePrivateResponse({ embeds: [embed] });
      } catch (e) {
        console.error("/verify panel background:", (e as Error).message);
        if (appId && interactionToken) {
          await updatePrivateResponse({ content: "<@" + discordUserId + ">, proses /verify belum berhasil diselesaikan. Coba jalankan kembali. Jika masih gagal, hubungi Staff." }).catch(err => {
            console.error("/verify panel error response:", (err as Error).message);
          });
        }
      }
    })());
    return json({ type: 5, data: { flags: 64 } });
  }

  if (i.type === 3 && i.data?.custom_id === "ticket:create") {
    EdgeRuntime.waitUntil((async () => {
      try {
        const result = await createMemberTicket(i);
        await sendInteractionFollowup(i, result);
      } catch (e) {
        console.error("ticket:create:", (e as Error).message);
        await sendInteractionFollowup(i, { content: "Gagal membuat tiket: " + (e as Error).message, flags: 64 }).catch(() => {});
      }
    })());
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type === 3 && typeof i.data?.custom_id === "string" && i.data.custom_id.startsWith("ticket:")) {
    EdgeRuntime.waitUntil((async () => {
      try {
        const result = await handleMemberTicketButton(i);
        await sendInteractionFollowup(i, result);
      } catch (e) {
        console.error("ticket button:", (e as Error).message);
        await sendInteractionFollowup(i, { content: "Gagal memproses tiket. Periksa izin bot dan coba lagi.", flags: 64 }).catch(() => {});
      }
    })());
    return json({ type: 5, data: { flags: 64 } });
  }
  if (i.type !== 3 || typeof i.data?.custom_id !== "string") return json({ type: 4, data: { content: "Interaksi tidak didukung.", flags: 64 } });
  const parts = i.data.custom_id.split(":");
  const action = parts[1], regId = parts[2];
  const staffRole = Deno.env.get("DISCORD_STAFF_ROLE_ID");
  const guildId = Deno.env.get("DISCORD_GUILD_ID");
  const roles: string[] = i.member?.roles ?? [];
  if (!staffRole || !guildId || i.guild_id !== guildId || !roles.includes(staffRole)) {
    return json({ type: 4, data: { content: "Aksi ini hanya untuk Staff yang berwenang.", flags: 64 } });
  }
  if (!["accept", "reject", "close"].includes(action) || !/^[0-9a-f-]{36}$/i.test(regId)) return json({ type: 4, data: { content: "Tombol tidak valid.", flags: 64 } });
  const channelId = String(i.channel_id || "");
  const message = i.message;
  if (!channelId || !message?.id) return json({ type: 4, data: { content: "Konteks tiket tidak ditemukan.", flags: 64 } });

  // Acknowledge the component immediately. Database and Discord API calls continue in the background,
  // preventing Discord's 3-second interaction timeout.
  EdgeRuntime.waitUntil((async () => {
    const appId = String(i.application_id || "");
    const interactionToken = String(i.token || "");
    try {
      if (action === "accept" || action === "reject") {
        const status = action === "accept" ? "done" : "rejected";
        const updated = await admin.from("official_registrations")
          .update({ status }).eq("id", regId).eq("discord_channel_id", channelId).select("id").maybeSingle();
        if (updated.error) throw updated.error;
        if (!updated.data) throw new Error("Data pendaftaran tidak ditemukan untuk tiket ini.");

        const decisionLabel = action === "accept" ? "DITERIMA" : "DITOLAK";
        const embeds = (message.embeds ?? []).map((e: any) => ({
          ...e,
          color: action === "accept" ? 0x3f6b52 : 0x765252,
          description: (e.description ?? "")
            .replace("**STATUS  /  OPEN**", "**STATUS  /  " + decisionLabel + "**")
            .replace("Peninjauan belum diselesaikan.", "Keputusan peninjauan telah ditetapkan."),
          footer: { ...(e.footer ?? {}), text: (e.footer?.text ?? "PERSONNEL INTAKE") + "  |  " + decisionLabel }
        }));
        // Lock decision buttons after a decision; keep Close Ticket active.
        const components = (message.components ?? []).map((row: any) => ({
          ...row,
          components: (row.components ?? []).map((component: any) => ({
            ...component,
            disabled: !String(component.custom_id ?? "").startsWith("reg:close:")
          }))
        }));
        const audit = await admin.from("discord_command_audit").insert({
          guild_id: guildId,
          actor_user_id: String(i.member?.user?.id || i.user?.id || ""),
          actor_tag: String(i.member?.user?.global_name || i.member?.user?.username || i.user?.username || "Unknown"),
          action: "ticket_" + action,
          target_user_id: null,
          details: { registration_id: regId, channel_id: channelId, actor_roles: roles }
        });
        if (audit.error) console.error("ticket audit:", audit.error.message);

        const patch = await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken + "/messages/@original", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ embeds, components, allowed_mentions: { parse: [] } })
        });
        if (!patch.ok) throw new Error("Discord ticket message update returned " + patch.status);
        return;
      }

      const updated = await admin.from("official_registrations")
        .update({ status: "done" }).eq("id", regId).eq("discord_channel_id", channelId).select("id").maybeSingle();
      if (updated.error) throw updated.error;
      if (!updated.data) throw new Error("Data pendaftaran tidak ditemukan untuk tiket ini.");
      const audit = await admin.from("discord_command_audit").insert({
        guild_id: guildId,
        actor_user_id: String(i.member?.user?.id || i.user?.id || ""),
        actor_tag: String(i.member?.user?.global_name || i.member?.user?.username || i.user?.username || "Unknown"),
        action: "ticket_close",
        target_user_id: null,
        details: { registration_id: regId, channel_id: channelId, actor_roles: roles }
      });
      if (audit.error) console.error("ticket audit:", audit.error.message);
      await discord("/channels/" + channelId, "DELETE", undefined);
    } catch (e) {
      console.error("registration ticket action:", (e as Error).message);
      if (appId && interactionToken) {
        await fetch("https://discord.com/api/v10/webhooks/" + appId + "/" + interactionToken, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: "Aksi tiket gagal diproses. Periksa izin bot atau hubungi administrator.", flags: 64 })
        }).catch(() => {});
      }
    }
  })());
  return json({ type: 6 });
});