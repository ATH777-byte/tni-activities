import { useState, useCallback, useEffect, useMemo } from 'react'
import './roblox-dashboard.css'
import { Icon } from './RbxUi.jsx'
import { GROUPS } from './RbxData.js'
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

export default function RobloxDashboard({ session, data, loading: externalLoading, busy: externalBusy, groupData = [], groupLoading = false, onRefresh: externalRefresh, onRefreshGroups, onSync }) {
  const [page, setPage] = useState('overview')
  const accounts = useMemo(() => (data?.accounts || []).map(a => ({ id:a.discord_user_id, robloxName:a.roblox_username, robloxId:a.roblox_user_id, discordName:a.discord_display_name || a.discord_username, discordId:a.discord_user_id, mainGroup:a.groups?.[0]?.group_name || '-', otherGroups:(a.groups||[]).slice(1).map(g=>g.group_name), rank:a.groups?.[0]?.rank_name || '-', status:a.status==='synced'?'verified':a.status==='role_mismatch'?'failed':'pending', lastSync:a.last_synced_at?new Date(a.last_synced_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'-', verifiedAt:a.verified_at?new Date(a.verified_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'-', groups:(a.groups||[]).map(g=>({name:g.group_name,gid:g.group_id,rank:g.rank_name})), discordRoles:(a.actual_roles||[]).map(r=>r.name), syncHistory:[], rankHistory:[], raw:a })), [data?.accounts])
  const groups = GROUPS
  const liveGroups = Array.isArray(groupData) ? groupData : []
  const [groupBusy, setGroupBusy] = useState(false)
  const loading = externalLoading || groupLoading
  const busy = externalBusy || groupBusy
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  const toast = useCallback(msg => setNote(msg), [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 3200); return () => clearTimeout(t) }, [note])
  const open = id => { setSelected(id); setPage('details') }
  const account = accounts.find(a => a.id === selected) || accounts[0]
  const role = session?.user?.app_metadata?.role
  const canManage = role === 'admin'

  const request = useCallback(async (method = 'GET', body) => {
    if (!session?.access_token) throw new Error('Sesi Staff diperlukan untuk memuat data Group Bind.')
    const response = await fetch(SUPABASE_URL + '/functions/v1/roblox-group-bindings', {
      method,
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {})
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.error || 'Permintaan Group Bind gagal.')
    return data
  }, [session?.access_token])


  const refresh = async () => {
    setGroupBusy(true)
    try {
      const data = await request('POST', { action: 'refresh' })
      await onRefreshGroups?.()
      toast('Pemeriksaan rank selesai. ' + (data.results || []).reduce((n, x) => n + Number(x.matched_discord_roles || 0), 0) + ' mapping role cocok ditemukan.')
    } catch (e) { toast(e.message) }
    finally { setGroupBusy(false) }
  }
  const add = async groupId => {
    setGroupBusy(true)
    try {
      const data = await request('POST', { action: 'bind', group_id: groupId })
      await onRefreshGroups?.()
      toast('Group berhasil diikat. ' + Number(data.result?.matched_discord_roles || 0) + ' role Discord cocok.')
    } catch (e) { throw e }
    finally { setGroupBusy(false) }
  }
  const unlink = async discordUserId => {
    if (!canManage) throw new Error('Hanya Administrator yang dapat memutus akun Roblox.')
    const response = await fetch(SUPABASE_URL + '/functions/v1/roblox-verification-dashboard', {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'unlink', discord_user_id: discordUserId })
    })
    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.success) throw new Error(result?.error || 'Akun Roblox gagal diputus.')
    await externalRefresh?.()
    setSelected('')
    setPage('accounts')
    toast('Akun Roblox berhasil diputus dari Discord. Role Discord yang sudah ada tidak diubah.')
  }

  return <section className="rbx" id="roblox-dashboard" aria-labelledby="rbx-title">
    <div className="rbx-intro"><span>ROBLOX ACCOUNT MANAGEMENT</span><h2 id="rbx-title">Dashboard akun Roblox</h2><p>Kelola akun Roblox yang terhubung, group, dan sinkronisasi role Discord dalam satu tempat.</p></div>
    <div className="rbx-shell">
      <nav className="rbx-nav" aria-label="Menu dashboard Roblox">{NAV.map(([id, label, icon]) => <button key={id} className={page === id ? 'is-on' : ''} onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined}><Icon name={icon} />{label}</button>)}</nav>
      <div className="rbx-main">
        
        {page === 'overview' && <Overview accounts={accounts} groups={liveGroups} go={setPage} open={open} audit={data?.audit || []} summary={data?.summary || {}} />}
        {page === 'accounts' && <LinkedAccounts accounts={accounts} groups={liveGroups} open={open} />}
        {page === 'details' && (account ? <AccountDetails key={account.id} account={account} back={() => setPage('accounts')} unlink={unlink} canUnlink={canManage} /> : <div className="rbx-empty"><b>Belum ada akun tertaut</b><span>Belum ada data akun untuk ditampilkan.</span></div>)}
        {page === 'verify' && <Verification accounts={accounts} />}
        {page === 'groups' && <GroupBindings groups={liveGroups} loading={loading} busy={busy} canManage={canManage} onRefresh={refresh} onAdd={add} />}
        {page === 'sync' && <RoleSync groups={liveGroups} accounts={accounts} busy={busy} onSync={onSync} />}
        {page === 'audit' && <AuditLogs logs={data?.audit || []} />}
        {page === 'settings' && <Settings />}
      </div>
    </div>
    {note && <div className="rbx-toast" role="status">{note}</div>}
  </section>
}
