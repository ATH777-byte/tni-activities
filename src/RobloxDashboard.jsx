import { useState, useCallback, useEffect } from 'react'
import './roblox-dashboard.css'
import { Icon } from './RbxUi.jsx'
import GroupBindings from './RbxGroupBindings.jsx'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const STAFF_NAV = [['groups', 'Group Bindings', 'groups'], ['overview', 'Overview', 'overview'], ['accounts', 'Linked Accounts', 'accounts'], ['details', 'Account Details', 'details'], ['verify', 'Verification', 'verify'], ['sync', 'Role Synchronization', 'sync'], ['audit', 'Audit Logs', 'audit'], ['settings', 'Settings', 'settings']]

function MemberAccountDashboard() {
  return <section className="rbx-member-account" aria-labelledby="rbx-member-title">
    <div className="rbx-intro"><span>INDONESIAN ACTIVITIES / MEMBER AREA</span><h2 id="rbx-member-title">Dashboard akun Roblox</h2><p>Hubungkan akun Roblox dengan identitas Discord milikmu. Kamu tidak perlu dan tidak boleh menggunakan Login Staff untuk proses ini.</p></div>
    <div className="rbx-shell">
      <div className="rbx-main">
        <div className="rbx-member-card">
          <div className="rbx-member-card__eyebrow">PENGHUBUNGAN AKUN</div>
          <h3>Hubungkan Discord dan Roblox</h3>
          <p>Proses penghubungan dimulai dari akun Discord agar sistem mengetahui anggota yang sedang mengajukan koneksi.</p>
          <ol className="rbx-member-steps">
            <li><b>Buka server Discord Indonesian Activities</b><span>Masuk menggunakan akun Discord yang ingin kamu hubungkan.</span></li>
            <li><b>Jalankan perintah /verify</b><span>Bot akan memberikan tautan verifikasi pribadi yang hanya berlaku selama 15 menit.</span></li>
            <li><b>Isi username Roblox di website</b><span>Gunakan tautan dari bot, lalu masukkan username Roblox yang benar.</span></li>
            <li><b>Tunggu pemeriksaan Staff di Discord</b><span>Akun baru berstatus terhubung setelah pengajuan disetujui. Kamu tidak perlu masuk ke Panel Staff.</span></li>
          </ol>
          <div className="rbx-member-notice"><b>Keamanan akun</b><span>Jangan berikan kata sandi Roblox atau Discord kepada siapa pun. Website hanya meminta username Roblox melalui tautan verifikasi pribadi.</span></div>
          <a className="rbx-btn is-solid" href="https://discord.com/channels/1540961131986681886" target="_blank" rel="noreferrer">BUKA DISCORD UNTUK /VERIFY</a>
        </div>
      </div>
    </div>
  </section>
}

export default function RobloxDashboard({ session, onStaff }) {
  const [page, setPage] = useState('groups')
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const toast = useCallback(msg => setNote(msg), [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 4000); return () => clearTimeout(t) }, [note])
  const role = session?.user?.app_metadata?.role
  const canViewStaff = ['admin', 'staff', 'head_of_division'].includes(role)
  const canManage = role === 'admin'
  const request = async (method = 'GET', body) => {
    if (!session?.access_token || !canViewStaff) throw new Error('Sesi Staff yang berwenang diperlukan.')
    const response = await fetch(SUPABASE_URL + '/functions/v1/roblox-group-bindings', {
      method,
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {})
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.error || 'Permintaan Group Bind gagal.')
    return data
  }
  const load = useCallback(async () => {
    if (!session?.access_token || !['admin', 'staff', 'head_of_division'].includes(role)) return
    setLoading(true)
    try { const data = await request(); setGroups(Array.isArray(data?.groups) ? data.groups : []) }
    catch (e) { toast(e.message) }
    finally { setLoading(false) }
  }, [session?.access_token, role])
  useEffect(() => { load() }, [load])
  const refresh = async () => {
    setBusy(true)
    try { const data = await request('POST', { action: 'refresh' }); await load(); toast('Pemeriksaan rank selesai. ' + (data.results || []).reduce((n,x)=>n+Number(x.matched_discord_roles||0),0) + ' mapping role cocok ditemukan.') }
    catch (e) { toast(e.message) }
    finally { setBusy(false) }
  }
  const add = async groupId => {
    setBusy(true)
    try { const data = await request('POST', { action: 'bind', group_id: groupId }); await load(); toast('Group berhasil diikat. ' + Number(data.result?.matched_discord_roles||0) + ' role Discord cocok.') }
    catch (e) { throw e }
    finally { setBusy(false) }
  }
  const labels = { overview: 'Overview', accounts: 'Linked Accounts', details: 'Account Details', verify: 'Verification', sync: 'Role Synchronization', audit: 'Audit Logs', settings: 'Settings' }

  // Member-facing account connection must never be gated by the Staff session.
  if (!canViewStaff) return <MemberAccountDashboard />

  return <section className="rbx" id="roblox-dashboard" aria-labelledby="rbx-title">
    <div className="rbx-intro"><span>ROBLOX ACCOUNT MANAGEMENT</span><h2 id="rbx-title">Dashboard akun Roblox</h2><p>Area anggota tersedia tanpa Login Staff. Panel pengelolaan Group Bind ditampilkan terpisah untuk Staff yang berwenang.</p></div>
    <div className="rbx-shell">
      <nav className="rbx-nav" aria-label="Menu dashboard Roblox">{STAFF_NAV.map(([id, label, icon]) => <button key={id} className={page === id ? 'is-on' : ''} onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined}><Icon name={icon} />{label}</button>)}</nav>
      <div className="rbx-main">
        {page === 'groups' ? <GroupBindings groups={groups} loading={loading} busy={busy} canManage={canManage} onRefresh={refresh} onAdd={add} /> :
          <div className="rbx-empty"><b>{labels[page] || 'Modul dashboard'}</b><span>Modul ini belum diaktifkan karena integrasi backend-nya belum selesai. Data contoh sengaja tidak ditampilkan agar tidak disalahartikan sebagai data nyata.</span></div>}
      </div>
    </div>
    {note && <div className="rbx-toast" role="status">{note}</div>}
  </section>
}
