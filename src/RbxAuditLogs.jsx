import { useMemo, useState } from 'react'
import { Hero, Panel, Badge, Search, Select, Pagination, Empty } from './RbxUi.jsx'
const AUDIT_TYPES = ['Verification', 'Sync', 'Group Binding', 'Account']

const SIZE = 8
export default function AuditLogs({ logs = [] }) {
  const [q, setQ] = useState(''), [type, setType] = useState('all'), [status, setStatus] = useState('all'), [page, setPage] = useState(1)
  const rows = useMemo(() => logs.map(l => ({id:l.id,time:l.created_at?new Date(l.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'-',discord:l.details?.discord_username||l.target_id||'-',roblox:l.details?.roblox_username||'-',type:l.action||'Activity',description:JSON.stringify(l.details||{}),status:'ok'})).filter(l => (type === 'all' || l.type === type) && (status === 'all' || l.status === status) && (l.discord + l.roblox + l.description).toLowerCase().includes(q.trim().toLowerCase())), [q, type, status])
  const pages = Math.max(1, Math.ceil(rows.length / SIZE)), cur = Math.min(page, pages), view = rows.slice((cur - 1) * SIZE, cur * SIZE)
  const reset = fn => v => { fn(v); setPage(1) }
  return <>
    <Hero kicker="JEJAK AKTIVITAS" title="Audit Logs" desc="Catatan aktivitas verifikasi, sinkronisasi, dan pengelolaan akun." />
    <Panel title="Log Aktivitas" subtitle={rows.length + ' catatan'} flush actions={<div className="rbx-filters"><Search value={q} onChange={reset(setQ)} placeholder="Cari pengguna atau deskripsi" /><Select label="Filter tipe" value={type} onChange={reset(setType)} options={[{ value: 'all', label: 'Semua tipe' }, ...AUDIT_TYPES]} /><Select label="Filter status" value={status} onChange={reset(setStatus)} options={[{ value: 'all', label: 'Semua status' }, { value: 'ok', label: 'Berhasil' }, { value: 'pending', label: 'Pending' }, { value: 'failed', label: 'Failed' }]} /></div>}>
      {view.length === 0 ? <Empty title="Log tidak ditemukan" text="Ubah kata kunci atau filter." /> : <div className="rbx-table-wrap"><table className="rbx-table"><thead><tr><th>WAKTU</th><th>DISCORD USER</th><th>ROBLOX ACCOUNT</th><th>ACTIVITY TYPE</th><th>DESCRIPTION</th><th>STATUS</th></tr></thead><tbody>{view.map(l => <tr key={l.id}><td>{l.time}</td><td>{l.discord}</td><td><b>{l.roblox}</b></td><td>{l.type}</td><td>{l.description}</td><td><Badge status={l.status} /></td></tr>)}</tbody></table></div>}
      <Pagination page={cur} total={rows.length} size={SIZE} onChange={setPage} />
    </Panel>
  </>
}
