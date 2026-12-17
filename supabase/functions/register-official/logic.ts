// Logika murni Registrasi Pejabat (tanpa Deno/Supabase) supaya mudah diuji.
export type Reg = { roblox_username: string; roblox_rank: string; roblox_profile_url: string; position: string; discord_username: string | null }
export type Env = { DISCORD_BOT_TOKEN?: string; DISCORD_GUILD_ID?: string; DISCORD_STAFF_ROLE_ID?: string; DISCORD_TICKET_CATEGORY_ID?: string }
export type Db = {
  countByIp(ipHash: string, sinceISO: string): Promise<number>
  countByUsername(username: string, sinceISO: string): Promise<number>
  insert(row: Record<string, unknown>): Promise<string>
  update(id: string, patch: Record<string, unknown>): Promise<void>
}
const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g
const clean = (v: unknown, max: number) => String(v ?? '').replace(UNSAFE, '').replace(/`/g, "'").replace(/\s+/g, ' ').trim().slice(0, max)
const URL_RE = /^https:\/\/(www\.)?roblox\.com\/users\/[0-9]{1,15}\/profile\/?$/

export function validate(b: Record<string, unknown>): { ok: true; data: Reg } | { ok: false; field: string } {
  const roblox_username = clean(b.roblox_username, 20)
  if (!/^[A-Za-z0-9_]{3,20}$/.test(roblox_username)) return { ok: false, field: 'roblox_username' }
  const roblox_rank = clean(b.roblox_rank, 80); if (!roblox_rank) return { ok: false, field: 'roblox_rank' }
  const roblox_profile_url = clean(b.roblox_profile_url, 200); if (!URL_RE.test(roblox_profile_url)) return { ok: false, field: 'roblox_profile_url' }
  const position = clean(b.position, 120); if (!position) return { ok: false, field: 'position' }
  const d = clean(b.discord_username, 32).replace(/^@/, '')
  if (d && !/^[A-Za-z0-9._]{2,32}$/.test(d)) return { ok: false, field: 'discord_username' }
  return { ok: true, data: { roblox_username, roblox_rank, roblox_profile_url, position, discord_username: d || null } }
}

// Cegah Markdown/mention dari input pengguna mengubah tampilan atau memanggil @everyone.
const esc = (s: string) => s.replace(/([\\*_~|>#@\[\]()])/g, '\\$1')

const VIEW = 1024, SEND = 2048, EMBED = 16384, ATTACH = 32768, HISTORY = 65536
const ALLOW = String(VIEW + SEND + EMBED + ATTACH + HISTORY)

export function ticketFormat(r: Reg) {
  return ['FORMAT REGISTRASI PEJABAT', `Nama Roblox       : ${r.roblox_username}`, `Pangkat Roblox    : ${r.roblox_rank}`, `Link Akun Roblox  : ${r.roblox_profile_url}`, `Jabatan Diajukan  : ${r.position}`].join('\n')
}

async function discord(env: Env, f: typeof fetch, path: string, method: string, body?: unknown) {
  const call = () => f('https://discord.com/api/v10' + path, { method, headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'MabesTNI (register-official, 1.0)' }, body: body ? JSON.stringify(body) : undefined })
  let res = await call()
  if (res.status === 429) { const j = await res.json().catch(() => ({})); const wait = Math.min(3, Number(j.retry_after) || 1); await new Promise(r => setTimeout(r, wait * 1000)); res = await call() }
  if (!res.ok) throw new Error(`Discord ${method} ${path} -> ${res.status}`)
  return res.json()
}

export async function openTicket(r: Reg, regId: string, env: Env, f: typeof fetch = fetch) {
  const { DISCORD_BOT_TOKEN: tok, DISCORD_GUILD_ID: guild, DISCORD_STAFF_ROLE_ID: staff, DISCORD_TICKET_CATEGORY_ID: cat } = env
  if (!tok || !guild || !staff) throw new Error('Konfigurasi Discord belum lengkap')
  const botId = atob(tok.split('.')[0]) // bagian pertama token bot = ID bot
  let applicantId: string | null = null
  if (r.discord_username) { // opsional: tambahkan pendaftar ke tiket bila ditemukan di server
    try {
      const found = await discord(env, f, `/guilds/${guild}/members/search?query=${encodeURIComponent(r.discord_username)}&limit=5`, 'GET')
      applicantId = (found as { user: { id: string; username: string } }[]).find(m => m.user.username.toLowerCase() === r.discord_username!.toLowerCase())?.user.id ?? null
    } catch { /* abaikan, tiket tetap dibuat */ }
  }
  const overwrites = [
    { id: guild, type: 0, deny: String(VIEW) },
    { id: staff, type: 0, allow: ALLOW },
    { id: botId, type: 1, allow: ALLOW },
    ...(applicantId ? [{ id: applicantId, type: 1, allow: ALLOW }] : [])
  ]
  const name = ('pejabat-' + r.roblox_username.toLowerCase().replace(/[^a-z0-9_-]/g, '')).slice(0, 90)
  const ch = await discord(env, f, `/guilds/${guild}/channels`, 'POST', { name, type: 0, topic: `Registrasi pejabat: ${r.position}`.slice(0, 1000), ...(cat ? { parent_id: cat } : {}), permission_overwrites: overwrites }) as { id: string }
  await discord(env, f, `/channels/${ch.id}/messages`, 'POST', {
    content: `<@&${staff}> ${applicantId ? `<@${applicantId}> ` : ''}tiket registrasi pejabat baru.`,
    allowed_mentions: { parse: [], roles: [staff], users: applicantId ? [applicantId] : [] },
    components: [{
      type: 1,
      components: [
        { type: 2, style: 3, label: 'Terima', custom_id: `reg:accept:${regId}` },
        { type: 2, style: 4, label: 'Tolak', custom_id: `reg:reject:${regId}` },
        { type: 2, style: 2, label: 'Tutup Tiket', custom_id: `reg:close:${regId}` }
      ]
    }],
    embeds: [{
      author: { name: 'MABES TNI  /  PERSONNEL INTAKE' },
      title: 'PERSONNEL SUPPORT CENTER',
      color: 0x292d33,
      timestamp: new Date().toISOString(),
      description: [
        '**PERMOHONAN PERSONEL BARU**',
        'Tiket ini dibuat otomatis melalui portal. Staf yang bertugas dapat meninjau informasi berikut sebelum mengambil keputusan.',
        '',
        '**STATUS: OPEN**  |  **PRIORITAS: REVIEW PERSONNEL**'
      ].join('\n'),
      fields: [
        { name: '01  /  IDENTITAS PERSONEL', value: [
          '**Nama Roblox**\n' + esc(r.roblox_username),
          '**Pangkat Roblox**\n' + esc(r.roblox_rank)
        ].join('\n\n'), inline: true },
        { name: '02  /  POSISI DIAJUKAN', value: esc(r.position), inline: true },
        { name: '03  /  PROFIL ROBLOX', value: '[Buka profil personel](<' + r.roblox_profile_url + '>)', inline: false },
        { name: '04  /  KONTAK DISCORD', value: r.discord_username ? '@' + esc(r.discord_username) + (applicantId ? '  •  sudah ditambahkan ke tiket' : '  •  belum ditemukan di server, undang manual') : 'Tidak dicantumkan', inline: false },
        { name: 'PROSEDUR PENINJAUAN', value: 'Periksa kecocokan identitas dan kelengkapan data. Pilih **Terima** atau **Tolak** setelah peninjauan selesai. Gunakan **Tutup Tiket** setelah proses dinyatakan selesai.', inline: false },
        { name: 'KETENTUAN', value: 'Jaga kerahasiaan data pendaftar. Keputusan harus berdasarkan informasi yang tersedia dan tidak boleh disalahgunakan.', inline: false }
      ],
      footer: { text: 'PERSONNEL INTAKE  •  ID ' + regId }
    }]
  })
  return { channelId: ch.id, channelName: name, applicantAdded: !!applicantId }
}

export type Result = { status: number; body: Record<string, unknown> }
export async function handle(raw: Record<string, unknown>, ip: string, deps: { env: Env; db: Db; fetch?: typeof fetch; hash: (s: string) => Promise<string>; now?: () => number }): Promise<Result> {
  if (raw.website) return { status: 200, body: { ok: true, ticket: true } } // jebakan bot: pura-pura berhasil
  const v = validate(raw); if (!v.ok) return { status: 400, body: { error: 'INVALID_INPUT', field: v.field } }
  const now = (deps.now ?? Date.now)()
  const ipHash = await deps.hash(ip || 'unknown')
  if (await deps.db.countByIp(ipHash, new Date(now - 3600_000).toISOString()) >= 5) return { status: 429, body: { error: 'RATE_LIMITED' } }
  if (await deps.db.countByUsername(v.data.roblox_username, new Date(now - 86400_000).toISOString()) >= 1) return { status: 409, body: { error: 'ALREADY_REGISTERED' } }
  const id = await deps.db.insert({ ...v.data, ip_hash: ipHash, status: 'pending' })
  try {
    const t = await openTicket(v.data, id, deps.env, deps.fetch)
    await deps.db.update(id, { status: 'ticket_opened', discord_channel_id: t.channelId })
    return { status: 200, body: { ok: true, ticket: true, channel: t.channelName, applicantAdded: t.applicantAdded } }
  } catch (e) {
    console.error('register-official:', (e as Error).message)
    await deps.db.update(id, { status: 'ticket_failed' })
    return { status: 200, body: { ok: true, ticket: false } } // data tersimpan, panitia menindaklanjuti manual
  }
}
