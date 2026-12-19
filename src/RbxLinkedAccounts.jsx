import { useMemo, useState } from 'react'
import { Hero, Panel, Avatar, Badge, Search, Select, Pagination, Empty } from './RbxUi.jsx'
import { GROUPS } from './RbxData.js'

const SIZE = 6
export default function LinkedAccounts({ accounts, open }) {
  const [q, setQ] = useState(''), [status, setStatus] = useState('all'), [group, setGroup] = useState('all'), [page, setPage] = useState(1)
  const rows = useMemo(() => accounts.filter(a => (status === 'all' || a.status === status) && (group === 'all' || a.mainGroup === group) && (a.robloxName + a.discordName + a.robloxId + a.discordId).toLowerCase().includes(q.trim().toLowerCase())), [accounts, q, status, group])
  const pages = Math.max(1, Math.ceil(rows.length / SIZE)), cur = Math.min(page, pages), view = rows.slice((cur - 1) * SIZE, cur * SIZE)
  const reset = fn => v => { fn(v); setPage(1) }
  return <>
    <Hero kicker="DATABASE AKUN" title="Linked Accounts" desc="Daftar akun Roblox yang terhubung dengan Discord. Pilih anggota untuk melihat detailnya." />
    <Panel title="Daftar Akun Terhubung" subtitle={rows.length + ' akun ditemukan'} flush actions={<div className="rbx-filters"><Search value={q} onChange={reset(setQ)} placeholder="Cari username atau ID" /><Select label="Filter status" value={status} onChange={reset(setStatus)} options={[{ value: 'all', label: 'Semua status' }, { value: 'verified', label: 'Verified' }, { value: 'pending', label: 'Pending' }, { value: 'failed', label: 'Failed' }]} /><Select label="Filter group" value={group} onChange={reset(setGroup)} options={[{ value: 'all', label: 'Semua main group' }, ...GROUPS.slice(0, 2).map(g => ({ value: g.name, label: g.name }))]} /></div>}>
      {view.length === 0 ? <Empty title="Akun tidak ditemukan" text="Ubah kata kunci atau filter pencarian." /> : <div className="rbx-table-wrap"><table className="rbx-table is-wide"><thead><tr><th>AVATAR</th><th>ROBLOX USERNAME</th><th>ROBLOX USER ID</th><th>DISCORD USERNAME</th><th>DISCORD ID</th><th>MAIN GROUP</th><th>OTHER GROUPS</th><th>ROBLOX RANK</th><th>STATUS</th><th>LAST SYNC</th><th className="is-sticky">ACTIONS</th></tr></thead>
        <tbody>{view.map(a => <tr key={a.id}><td><Avatar name={a.robloxName} /></td><td><b>{a.robloxName}</b></td><td>{a.robloxId}</td><td>{a.discordName}</td><td>{a.discordId}</td><td>{a.mainGroup}</td><td>{a.otherGroups.length ? a.otherGroups.join(', ') : '-'}</td><td>{a.rank}</td><td><Badge status={a.status} /></td><td>{a.lastSync}</td><td className="is-sticky"><button className="rbx-btn" onClick={() => open(a.id)}>DETAIL</button></td></tr>)}</tbody></table></div>}
      <Pagination page={cur} total={rows.length} size={SIZE} onChange={setPage} />
    </Panel>
  </>
}
