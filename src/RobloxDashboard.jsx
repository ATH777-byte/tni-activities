import { useState, useCallback, useEffect } from 'react'
import './roblox-dashboard.css'
import { Icon } from './ui.jsx'
import { ACCOUNTS, GROUPS, SAMPLE_NOTICE } from './data.js'
import Overview from './pages/Overview.jsx'
import LinkedAccounts from './pages/LinkedAccounts.jsx'
import AccountDetails from './pages/AccountDetails.jsx'
import Verification from './pages/Verification.jsx'
import GroupBindings from './pages/GroupBindings.jsx'
import RoleSync from './pages/RoleSync.jsx'
import AuditLogs from './pages/AuditLogs.jsx'
import Settings from './pages/Settings.jsx'

const NAV = [['overview', 'Overview', 'overview'], ['accounts', 'Linked Accounts', 'accounts'], ['details', 'Account Details', 'details'], ['verify', 'Verification', 'verify'], ['groups', 'Group Bindings', 'groups'], ['sync', 'Role Synchronization', 'sync'], ['audit', 'Audit Logs', 'audit'], ['settings', 'Settings', 'settings']]

export default function RobloxDashboard() {
  const [page, setPage] = useState('overview'), [accounts, setAccounts] = useState(ACCOUNTS), [groups, setGroups] = useState(GROUPS), [selected, setSelected] = useState(ACCOUNTS[0].id), [note, setNote] = useState('')
  const toast = useCallback(msg => setNote(msg), [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 3200); return () => clearTimeout(t) }, [note])
  const open = id => { setSelected(id); setPage('details') }
  const account = accounts.find(a => a.id === selected) || accounts[0]
  const unlink = id => { const rest = accounts.filter(a => a.id !== id); setAccounts(rest); setSelected(rest[0]?.id); setPage('accounts'); toast('Contoh: akun di-unlink secara lokal.') }
  return <section className="rbx" id="roblox-dashboard" aria-labelledby="rbx-title">
    <div className="rbx-intro"><span>ROBLOX ACCOUNT MANAGEMENT</span><h2 id="rbx-title">Dashboard akun Roblox</h2><p>Kelola akun Roblox yang terhubung, group, dan sinkronisasi role Discord dalam satu tempat.</p></div>
    <div className="rbx-shell">
      <nav className="rbx-nav" aria-label="Menu dashboard Roblox">{NAV.map(([id, label, icon]) => <button key={id} className={page === id ? 'is-on' : ''} onClick={() => setPage(id)} aria-current={page === id ? 'page' : undefined}><Icon name={icon} />{label}</button>)}</nav>
      <div className="rbx-main">
        <div className="rbx-sample" role="note"><Icon name="alert" size={16} />{SAMPLE_NOTICE}</div>
        {page === 'overview' && <Overview accounts={accounts} groups={groups} go={setPage} open={open} />}
        {page === 'accounts' && <LinkedAccounts accounts={accounts} open={open} />}
        {page === 'details' && (account ? <AccountDetails key={account.id} account={account} back={() => setPage('accounts')} unlink={unlink} /> : <div className="rbx-empty"><b>Tidak ada akun</b><span>Seluruh akun contoh sudah di-unlink.</span></div>)}
        {page === 'verify' && <Verification />}
        {page === 'groups' && <GroupBindings groups={groups} setGroups={setGroups} toast={toast} />}
        {page === 'sync' && <RoleSync groups={groups} toast={toast} />}
        {page === 'audit' && <AuditLogs />}
        {page === 'settings' && <Settings toast={toast} />}
      </div>
    </div>
    {note && <div className="rbx-toast" role="status">{note}</div>}
  </section>
}
