import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BOT_TOKEN = Deno.env.get("DISCORD_BOT_TOKEN")!;
const GUILD_ID = Deno.env.get("DISCORD_GUILD_ID")!;
const db = createClient(URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const cleanId = (v: unknown) => String(v ?? "").trim();
const norm = (v: unknown) => String(v ?? "").normalize("NFKC").trim().toLocaleLowerCase("id-ID");

async function authorize(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return { error: "Sesi login tidak ditemukan.", status: 401 };
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return { error: "Sesi tidak valid atau sudah berakhir.", status: 401 };
  const role = String(data.user.app_metadata?.role || "");
  if (!["admin", "staff", "head_of_division"].includes(role)) return { error: "Akses dashboard tidak diizinkan.", status: 403 };
  return { user: data.user, role };
}

async function discord(path: string) {
  const response = await fetch("https://discord.com/api/v10" + path, {
    headers: { Authorization: "Bot " + BOT_TOKEN }
  });
  if (!response.ok) throw new Error("Discord API gagal (" + response.status + ").");
  return await response.json();
}
async function roblox(path: string) {
  const response = await fetch("https://groups.roblox.com" + path);
  if (!response.ok) throw new Error("Roblox Groups API gagal (" + response.status + ").");
  return await response.json();
}

async function loadGroup(groupId: string, mappings: any[], discordRoles: any[]) {
  const [info, roleData] = await Promise.all([
    roblox("/v1/groups/" + encodeURIComponent(groupId)),
    roblox("/v1/groups/" + encodeURIComponent(groupId) + "/roles")
  ]);
  const roles = Array.isArray(roleData?.roles) ? roleData.roles : [];
  const discordByName = new Map<string, any[]>();
  for (const role of discordRoles) {
    const key = norm(role.name);
    if (!discordByName.has(key)) discordByName.set(key, []);
    discordByName.get(key)!.push(role);
  }
  const current = mappings.filter(m => String(m.group_id) === groupId);
  return {
    id: groupId,
    groupId,
    name: String(info?.name || "Group " + groupId),
    members: Number(info?.memberCount || 0),
    status: "bound",
    bindAll: true,
    updated: current[0]?.updated_at || null,
    ranks: roles.map((role: any) => {
      const matches = discordByName.get(norm(role.name)) || [];
      const mapping = current.find(m => String(m.roblox_role_id) === String(role.id));
      const uniqueMatch = matches.length === 1 ? matches[0] : null;
      return {
        rank: Number(role.rank || 0),
        name: String(role.name || "Unknown role"),
        roleId: String(role.id),
        matched: !!uniqueMatch,
        discordRoleId: uniqueMatch ? String(uniqueMatch.id) : null,
        discordRoleName: uniqueMatch ? String(uniqueMatch.name) : null,
        mappedDiscordRoleId: mapping ? String(mapping.discord_role_id) : null
      };
    })
  };
}

async function refreshOne(groupId: string, actorId: string, bindIfMissing = false) {
  const [roleData, discordRoles] = await Promise.all([
    roblox("/v1/groups/" + encodeURIComponent(groupId) + "/roles"),
    discord("/guilds/" + GUILD_ID + "/roles")
  ]);
  const roles = Array.isArray(roleData?.roles) ? roleData.roles : null;
  if (!roles) throw new Error("Daftar rank Roblox tidak valid.");
  const discordByName = new Map<string, any[]>();
  for (const role of discordRoles) {
    const key = norm(role.name);
    if (!discordByName.has(key)) discordByName.set(key, []);
    discordByName.get(key)!.push(role);
  }
  if (bindIfMissing) {
    const { error } = await db.from("roblox_group_bindings").upsert({
      guild_id: GUILD_ID,
      group_id: groupId,
      bind_mode: "bind_all_current_future_group_roles",
      created_by: actorId,
      updated_at: new Date().toISOString()
    }, { onConflict: "guild_id,group_id" });
    if (error) throw error;
  }
  const rows = roles.flatMap((role: any) => {
    const matches = discordByName.get(norm(role.name)) || [];
    if (matches.length !== 1) return [];
    return [{
      guild_id: GUILD_ID,
      group_id: groupId,
      roblox_role_id: String(role.id),
      roblox_role_name: String(role.name),
      roblox_rank: Number(role.rank || 0),
      discord_role_id: String(matches[0].id),
      mapping_source: "automatic",
      updated_at: new Date().toISOString()
    }];
  });
  if (!bindIfMissing && roles.length > 0 && rows.length === 0) throw new Error("Tidak ditemukan role Discord yang cocok. Mapping lama dipertahankan.");
  const { error: deleteError } = await db.from("roblox_role_mappings")
    .delete().eq("guild_id", GUILD_ID).eq("group_id", groupId).eq("mapping_source", "automatic");
  if (deleteError) throw deleteError;
  if (rows.length) {
    const { error: insertError } = await db.from("roblox_role_mappings").insert(rows);
    if (insertError) throw insertError;
  }
  await db.from("audit_logs").insert({
    actor_user_id: actorId,
    action: bindIfMissing ? "roblox_group_bound" : "roblox_group_roles_refreshed",
    target_type: "roblox_group",
    target_id: groupId,
    details: { discovered_roles: roles.length, matched_discord_roles: rows.length, mapping: "exact_name_automatic" }
  });
  return { group_id: groupId, discovered_roles: roles.length, matched_discord_roles: rows.length };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return json({ error: "Method tidak didukung." }, 405);
  try {
    if (!BOT_TOKEN || !GUILD_ID) return json({ error: "Konfigurasi Discord belum lengkap." }, 503);
    const auth = await authorize(req);
    if (auth.error) return json({ error: auth.error }, auth.status);
    if (req.method === "POST") {
      if (auth.role !== "admin") return json({ error: "Hanya Administrator yang dapat mengubah Group Bind." }, 403);
      const body = await req.json().catch(() => ({}));
      const action = String(body.action || "");
      if (action === "bind") {
        const groupId = cleanId(body.group_id);
        if (!/^\d{3,20}$/.test(groupId)) return json({ error: "Roblox Group ID tidak valid." }, 400);
        const result = await refreshOne(groupId, auth.user.id, true);
        return json({ success: true, result });
      }
      if (action === "refresh") {
        const { data: bindings, error } = await db.from("roblox_group_bindings")
          .select("group_id").eq("guild_id", GUILD_ID);
        if (error) throw error;
        const results = [];
        for (const binding of bindings || []) results.push(await refreshOne(String(binding.group_id), auth.user.id));
        return json({ success: true, results });
      }
      return json({ error: "Aksi tidak dikenal." }, 400);
    }

    const [bindingResult, mappingResult, discordRoles] = await Promise.all([
      db.from("roblox_group_bindings").select("group_id,bind_mode,updated_at").eq("guild_id", GUILD_ID),
      db.from("roblox_role_mappings").select("group_id,roblox_role_id,roblox_role_name,roblox_rank,discord_role_id,updated_at,mapping_source").eq("guild_id", GUILD_ID).eq("mapping_source", "automatic"),
      discord("/guilds/" + GUILD_ID + "/roles")
    ]);
    if (bindingResult.error) throw bindingResult.error;
    if (mappingResult.error) throw mappingResult.error;
    const groups = [];
    for (const binding of bindingResult.data || []) {
      try {
        const group = await loadGroup(String(binding.group_id), mappingResult.data || [], discordRoles);
        group.bindAll = binding.bind_mode === "bind_all_current_future_group_roles";
        group.updated = binding.updated_at;
        groups.push(group);
      } catch (error) {
        groups.push({
          id: String(binding.group_id), groupId: String(binding.group_id),
          name: "Group " + String(binding.group_id), members: 0,
          status: "unavailable", bindAll: binding.bind_mode === "bind_all_current_future_group_roles",
          updated: binding.updated_at, ranks: [],
          error: error instanceof Error ? error.message : "Data group tidak dapat dimuat."
        });
      }
    }
    return json({ success: true, groups, discord_role_count: discordRoles.length });
  } catch (error) {
    console.error("Roblox Group Bind dashboard:", error);
    return json({ error: error instanceof Error ? error.message : "Terjadi kesalahan pada Group Bind." }, 500);
  }
});
