import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const allowedOrigins = new Set(["https://ath777-byte.github.io", "https://tni-activities.vercel.app", "https://indonesian-activities.vercel.app", "http://localhost:5173"]);

// Lapis 4: pembatas laju per akun admin (20 aksi / menit) di memori instance.
const hits = new Map<string, number[]>();
function limited(id: string) {
  const now = Date.now(), recent = (hits.get(id) || []).filter(t => now - t < 60_000);
  recent.push(now); hits.set(id, recent);
  return recent.length > 20;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://tni-activities.vercel.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: cors });

  try {
    const authorization = req.headers.get("authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

    const { data: { user: actor }, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !actor || actor.app_metadata?.role !== "admin") {
      return new Response(JSON.stringify({ error: "Akses hanya untuk Admin." }), { status: 403, headers: cors });
    }

    if (limited(actor.id)) return new Response(JSON.stringify({ error: "Terlalu banyak permintaan. Coba lagi sebentar." }), { status: 429, headers: cors });
    if (Number(req.headers.get("content-length") || 0) > 4096) return new Response(JSON.stringify({ error: "Payload terlalu besar." }), { status: 413, headers: cors });
    const body = await req.json();
    if (body.action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const fullName = String(body.full_name || "").trim();
      const role = String(body.role || "");
      const branch = role === "head_of_division" ? String(body.branch || "") : null;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || fullName.length > 100) {
        return new Response(JSON.stringify({ error: "Nama dan email harus valid." }), { status: 400, headers: cors });
      }
      if (!["staff", "head_of_division", "operator"].includes(role)) {
        return new Response(JSON.stringify({ error: "Role yang dipilih tidak valid." }), { status: 400, headers: cors });
      }
      if (role === "head_of_division" && (!branch || branch.length > 100)) {
        return new Response(JSON.stringify({ error: "Koordinator Wilayah harus memiliki wilayah yang valid." }), { status: 400, headers: cors });
      }

      const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
      });
      if (inviteError || !invited.user) {
        return new Response(JSON.stringify({ error: inviteError?.message || "Undangan tidak dapat dibuat." }), { status: 400, headers: cors });
      }

      const userId = invited.user.id;
      const { error: metadataError } = await adminClient.auth.admin.updateUserById(userId, {
        app_metadata: { ...invited.user.app_metadata, role, branch },
        user_metadata: { ...invited.user.user_metadata, full_name: fullName },
      });
      if (metadataError) {
        await adminClient.auth.admin.deleteUser(userId);
        return new Response(JSON.stringify({ error: "Role akun gagal ditetapkan: " + metadataError.message }), { status: 500, headers: cors });
      }

      const { error: insertError } = await adminClient.from("staff_accounts").insert({
        user_id: userId, staff_name: fullName, role, branch,
      });
      if (insertError) {
        await adminClient.auth.admin.deleteUser(userId);
        return new Response(JSON.stringify({ error: "Data akun Staff gagal disimpan: " + insertError.message }), { status: 500, headers: cors });
      }

      await adminClient.from("audit_logs").insert({
        actor_user_id: actor.id, action: "create", target_type: "staff_accounts", target_id: userId,
        details: { staff_name: fullName, email, role, branch },
      });
      return new Response(JSON.stringify({ success: true, user_id: userId }), { status: 200, headers: cors });
    }

    if (body.action === "remove") {
      const userId = String(body.user_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(userId)) {
        return new Response(JSON.stringify({ error: "ID akun tidak valid." }), { status: 400, headers: cors });
      }
      if (userId === actor.id) return new Response(JSON.stringify({ error: "Admin tidak dapat mencabut akses akunnya sendiri." }), { status: 400, headers: cors });
      const { data: account, error: lookupError } = await adminClient
        .from("staff_accounts").select("user_id,staff_name,role,branch").eq("user_id", userId).maybeSingle();
      if (lookupError || !account) return new Response(JSON.stringify({ error: "Akun Staff tidak ditemukan." }), { status: 404, headers: cors });
      const { data: authData, error: authLookupError } = await adminClient.auth.admin.getUserById(userId);
      if (authLookupError || !authData.user) return new Response(JSON.stringify({ error: "Data akun Auth tidak ditemukan." }), { status: 404, headers: cors });

      const { error: metadataError } = await adminClient.auth.admin.updateUserById(userId, {
        app_metadata: { ...authData.user.app_metadata, role: null, branch: null },
      });
      if (metadataError) return new Response(JSON.stringify({ error: "Akses akun gagal dicabut: " + metadataError.message }), { status: 500, headers: cors });

      const { error: deleteError } = await adminClient.from("staff_accounts").delete().eq("user_id", userId);
      if (deleteError) return new Response(JSON.stringify({ error: "Data Staff gagal dihapus: " + deleteError.message }), { status: 500, headers: cors });
      await adminClient.from("audit_logs").insert({
        actor_user_id: actor.id, action: "revoke_access", target_type: "staff_accounts", target_id: userId,
        details: { staff_name: account.staff_name, role: account.role, branch: account.branch },
      });
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: cors });
    }

    return new Response(JSON.stringify({ error: "Action tidak dikenali." }), { status: 400, headers: cors });
  } catch {
    return new Response(JSON.stringify({ error: "Terjadi kesalahan pada pengelolaan akun." }), { status: 500, headers: cors });
  }
});