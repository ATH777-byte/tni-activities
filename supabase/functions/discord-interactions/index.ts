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
  if (!res.ok) throw new Error("Discord API returned " + res.status);
  return res.status === 204 ? null : await res.json();
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const raw = await req.text();
  if (raw.length > 100_000 || !await verify(req, raw)) return json({ error: "INVALID_SIGNATURE" }, 401);
  let i: any;
  try { i = JSON.parse(raw); } catch { return json({ error: "INVALID_JSON" }, 400); }
  if (i.type === 1) return json({ type: 1 });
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
  const channelId = i.channel_id;
  const message = i.message;
  if (!channelId || !message?.id) return json({ type: 4, data: { content: "Konteks tiket tidak ditemukan.", flags: 64 } });
  try {
    if (action === "accept" || action === "reject") {
      const status = action === "accept" ? "done" : "rejected";
      const { error } = await admin.from("official_registrations").update({ status }).eq("id", regId).eq("discord_channel_id", channelId);
      if (error) throw error;
      const decisionLabel = action === "accept" ? "DITERIMA" : "DITOLAK";
      const embeds = (message.embeds ?? []).map((e: any) => ({
        ...e,
        color: action === "accept" ? 0x3f6b52 : 0x765252,
        description: (e.description ?? "").replace("**STATUS  /  OPEN**", "**STATUS  /  " + decisionLabel + "**").replace("Peninjauan belum diselesaikan.", "Keputusan peninjauan telah ditetapkan."),
        footer: { ...(e.footer ?? {}), text: (e.footer?.text ?? "PERSONNEL INTAKE") + "  |  " + decisionLabel }
      }));
      // Tombol keputusan dikunci, tetapi Tutup Tiket tetap aktif sampai petugas menutupnya.
      const components = (message.components ?? []).map((row: any) => ({
        ...row,
        components: (row.components ?? []).map((c: any) => ({ ...c, disabled: !String(c.custom_id ?? "").startsWith("reg:close:") }))
      }));
      return json({ type: 7, data: { embeds, components, allowed_mentions: { parse: [] } } });
    }
    const { error } = await admin.from("official_registrations").update({ status: "done" }).eq("id", regId).eq("discord_channel_id", channelId);
    if (error) throw error;
    const perms = String(1024 + 65536 + 16384);
    await discord(`/channels/${channelId}/permissions/${staffRole}`, "PUT", { type: 0, allow: perms, deny: String(2048) });
    const channel = await discord(`/channels/${channelId}`, "PATCH", { name: ("closed-" + (i.channel?.name ?? "ticket")).slice(0, 100) }) as any;
    const embeds = (message.embeds ?? []).map((e: any) => ({
      ...e,
      color: 0x555b63,
      description: (e.description ?? "").replace("**STATUS  /  OPEN**", "**STATUS  /  CLOSED**").replace("**STATUS  /  DITERIMA**", "**STATUS  /  CLOSED**").replace("**STATUS  /  DITOLAK**", "**STATUS  /  CLOSED**").replace("Peninjauan belum diselesaikan.", "Tiket telah ditutup oleh petugas."),
      footer: { ...(e.footer ?? {}), text: (e.footer?.text ?? "PERSONNEL INTAKE") + "  |  TIKET DITUTUP" }
    }));
    // Tombol tetap ditampilkan pada tiket tertutup, tetapi seluruh aksi dinonaktifkan.
    const components = (message.components ?? []).map((row: any) => ({ ...row, components: (row.components ?? []).map((c: any) => ({ ...c, disabled: true })) }));
    return json({ type: 7, data: { embeds, components, allowed_mentions: { parse: [] } } });
  } catch (e) {
    console.error("discord-interactions:", (e as Error).message);
    return json({ type: 4, data: { content: "Aksi gagal diproses. Periksa izin bot dan coba lagi.", flags: 64 } });
  }
});