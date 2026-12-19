import { useState, useCallback, useEffect } from 'react'
import './roblox-dashboard.css'
import { Icon } from './RbxUi.jsx'
import { ACCOUNTS, GROUPS, SAMPLE_NOTICE } from './RbxData.js'
import Overview from './RbxOverview.jsx'
import LinkedAccounts from './RbxLinkedAccounts.jsx'
import AccountDetails from './RbxAccountDetails.jsx'
import Verification from './RbxVerification.jsx'
import GroupBindings from './RbxGroupBindings.jsx'
import RoleSync from './RbxRoleSync.jsx'
import AuditLogs from './RbxAuditLogs.jsx'
import Settings from './RbxSettings.jsx'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const NAV = [['overview', 'Overview', 'overview'], ['accounts', 'Linked Accounts', 'accounts'], ['details', 'Account Details', 'details'], ['verify', 'Verification', 'verify'], ['groups', 'Group Bindings', 'groups'], ['sync', 'Role Synchronization', 'sync'], ['audit', 'Audit Logs', 'audit'], ['settings', 'Settings', 'settings']]

export default function RobloxDashboard({ session }) {
  const [page, setPage] = useState('overview')
  const [accounts, setAccounts] = useState(ACCOUNTS)
  const [groups, setGroups] = useState(GROUPS)
  const [liveGroups, setLiveGroups] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState(ACCOUNTS[0]?.id)
  const [note, setNote] = useState('')
  const toast = useCallback(msg => setNote(msg), [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 3200); return () => clearTimeout(t) }, [note])
  const open = id => { setSelected(id); setPage('details') }
  const account = accounts.find(a => a.id === selected) || accounts[0]
  const role = session?.user?.app_metadata?.role
  const canManage = role === 'admin'

  const request = async (method = 'GET', body) => {
    if (!session?.access_token) throw new Error('Sesi Staff diperlukan untuk memuat data Group Bind.')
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
    try {
      const data = await request()
      setLiveGroups(Array.isArray(data?.groups) ? data.groups : [])
    } catch (e) { toast(e.message) }
    finally { setLoading(false) }
  }, [session?.access_token])
  useEffect(() => { load() }, [load])

  const refresh = async () => {
    setBusy(true)
    try {
      const data = await request('POST', { action: 'refresh' })
      await load()
      toast('Pemeriksaan rank selesai. ' + (data.results || []).reduce((n, x) => n + Number(x.matched_discord_roles || 0), 0) + ' mapping role cocok ditemukan.')
    } catch (e) { toast(e.message) }
    finally { setBusy(false) }
  }
  const add = async groupId => {
    setBusy(true)
    try {
      const data = await request('POST', { action: 'bind', group_id: groupId })
      await load()
      toast('Group berhasil diikat. ' + Number(data.result?.matched_discord_roles || 0) + ' role Discord cocok.')
    } catch (e) { throw e }
    finally { setBusy(false) }
  }
  const unlink = id => {
    const rest = accounts.filter(a => a.id !== id)
    setAccounts(rest)
    setSelected(rest[0]?.id)
    setPage('accounts')
    toast('Tindakan unlink pada tampilan contoh hanya berlaku lokal dan tidak mengubah backend.')
  }

  return <section className="rbx" id="roblox-dashboard" aria-labelledby="rbx-title">
    <div className="rbx-intro"><span>ROBLOX ACCOUNT MANAGEMENT</span><h2 id="rbx-title">Dashboard akun Roblox</h2><p>Kelola akun Roblox yang terhubung, group, dan sinkronisasi role Discord dalam satu tempat.</p></div>
    <div className="rbx-shell">
      <nav className="rbx-nav" aria-label="Menu dashboard Roblox">{NAV.map(([id, label, icon]) => <button key={id} className={page === id ? 'is-on' : ''} onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined}><Icon name={icon} />{label}</button>)}</nav>
      <div className="rbx-main">
        <div className="rbx-sample" role="note"><Icon name="alert" size={16} />{SAMPLE_NOTICE}</div>
        {page === 'overview' && <Overview accounts={accounts} groups={groups} go={setPage} open={open} />}
        {page === 'accounts' && <LinkedAccounts accounts={accounts} open={open} />}
        {page === 'details' && (account ? <AccountDetails key={account.id} account={account} back={() => setPage('accounts')} unlink={unlink} /> : <div className="rbx-empty"><b>Tidak ada akun contoh</b><span>Belum ada data akun untuk ditampilkan.</span></div>)}
        {page === 'verify' && <Verification />}
        {page === 'groups' && <GroupBindings groups={liveGroups} loading={loading} busy={busy} canManage={canManage} onRefresh={refresh} onAdd={add} />}
        {page === 'sync' && <RoleSync groups={groups} toast={toast} />}
        {page === 'audit' && <AuditLogs />}
        {page === 'settings' && <Settings toast={toast} />}
      </div>
    </div>
    {note && <div className="rbx-toast" role="status">{note}</div>}
  </section>
}
