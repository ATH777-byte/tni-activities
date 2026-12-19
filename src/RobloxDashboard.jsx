import { useState, useCallback, useEffect } from 'react'
import './roblox-dashboard.css'
import { Icon } from './RbxUi.jsx'
import GroupBindings from './RbxGroupBindings.jsx'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const NAV = [['groups', 'Group Bindings', 'groups'], ['overview', 'Overview', 'overview'], ['accounts', 'Linked Accounts', 'accounts'], ['details', 'Account Details', 'details'], ['verify', 'Verification', 'verify'], ['sync', 'Role Synchronization', 'sync'], ['audit', 'Audit Logs', 'audit'], ['settings', 'Settings', 'settings']]

export default function RobloxDashboard({ session, onStaff }) {
  const [page, setPage] = useState('groups')
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const toast = useCallback(msg => setNote(msg), [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 4000); return () => clearTimeout(t) }, [note])
  const role = session?.user?.app_metadata?.role
  const canManage = role === 'admin'
  const request = async (method = 'GET', body) => {
    if (!session?.access_token) throw new Error('Masuk ke Panel Staff terlebih dahulu.')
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
    if (!session?.access_token) return
    setLoading(true)
    try { const data = await request(); setGroups(Array.isArray(data?.groups) ? data.groups : []) }
    catch (e) { toast(e.message) }
    finally { setLoading(false) }
  }, [session?.access_token])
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
  return <section className="rbx" id="roblox-dashboard" aria-labelledby="rbx-title">
    <div className="rbx-intro"><span>ROBLOX ACCOUNT MANAGEMENT</span><h2 id="rbx-title">Dashboard akun Roblox</h2><p>Kelola Group Bind dan integrasi Roblox dengan Discord. Data Group Bind diambil langsung dari layanan aktif.</p></div>
    <div className="rbx-shell">
      <nav className="rbx-nav" aria-label="Menu dashboard Roblox">{NAV.map(([id, label, icon]) => <button key={id} className={page === id ? 'is-on' : ''} onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined}><Icon name={icon} />{label}</button>)}</nav>
      <div className="rbx-main">
        {!session?.access_token ? <div className="rbx-empty"><b>Login Staff diperlukan</b><span>Informasi akun, konfigurasi binding, dan aktivitas integrasi hanya dapat diakses oleh Staff yang berwenang.</span><button className="rbx-btn is-solid" onClick={onStaff}>LOGIN STAFF</button></div> :
          page === 'groups' ? <GroupBindings groups={groups} loading={loading} busy={busy} canManage={canManage} onRefresh={refresh} onAdd={add} /> :
          <div className="rbx-empty"><b>{labels[page] || 'Modul dashboard'}</b><span>Modul ini belum diaktifkan karena integrasi backend-nya belum selesai. Data contoh sengaja tidak ditampilkan agar tidak disalahartikan sebagai data nyata.</span></div>}
      </div>
    </div>
    {note && <div className="rbx-toast" role="status">{note}</div>}
  </section>
}
