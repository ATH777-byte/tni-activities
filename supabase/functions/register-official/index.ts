import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handle, type Db } from "./logic.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { autoRefreshToken: false, persistSession: false } });
const allowedOrigins = new Set(["https://ath777-byte.github.io", "https://tni-activities.vercel.app", "https://indonesian-activities.vercel.app", "http://localhost:5173"]);
const T = "official_registrations";
const db: Db = {
  async countByIp(h, since) { const { count } = await admin.from(T).select("id", { count: "exact", head: true }).eq("ip_hash", h).gte("created_at", since); return count ?? 0; },
  async countByUsername(u, since) { const { count } = await admin.from(T).select("id", { count: "exact", head: true }).ilike("roblox_username", u).gte("created_at", since).neq("status", "rejected"); return count ?? 0; },
  async insert(row) { const { data, error } = await admin.from(T).insert(row).select("id").single(); if (error) throw error; return data.id; },
  async update(id, patch) { await admin.from(T).update(patch).eq("id", id); },
};
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + (Deno.env.get("IP_SALT") ?? "tni-official"))))].map(b => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://tni-activities.vercel.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: cors });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "METHOD_NOT_ALLOWED" });
  if (Number(req.headers.get("content-length") || 0) > 4096) return reply(413, { error: "PAYLOAD_TOO_LARGE" });
  try {
    const body = await req.json();
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    const r = await handle(body ?? {}, ip, { env: Deno.env.toObject(), db, hash });
    return reply(r.status, r.body);
  } catch (e) {
    console.error("register-official fatal:", (e as Error).message);
    return reply(500, { error: "SERVER_ERROR" });
  }
});
