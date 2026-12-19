import { useState } from 'react'
import { Hero, Panel, Stat, Badge, Icon } from './RbxUi.jsx'
import { SYNC_HISTORY } from './RbxData.js'

export default function RoleSync({ groups, toast }) {
  const [gid, setGid] = useState(groups[0]?.id), [busy, setBusy] = useState(false)
  const g = groups.find(x => x.id === gid) || groups[0]
  const all = groups.flatMap(x => x.ranks.map(r => ({ ...r, group: x.name }))), bad = all.filter(r => !r.matched)
  const run = () => { setBusy(true); setTimeout(() => { setBusy(false); toast('Contoh: sinkronisasi dijalankan secara lokal.') }, 1000) }
  return <>
    <Hero kicker="SINKRONISASI" title="Role Synchronization" desc="Rank Roblox dicocokkan otomatis dengan role Discord yang sudah ada dan bernama sama.">
      <button className="rbx-btn" onClick={run} disabled={busy}><Icon name="sync" size={14} />{busy ? 'MENYINKRONKAN...' : 'JALANKAN SINKRONISASI'}</button>
    </Hero>
    <p className="rbx-callout">Sistem hanya memakai role Discord yang sudah tersedia dan namanya cocok dengan rank Roblox. Tidak ada pembuatan role baru dan tidak ada pemetaan manual.</p>
    <div className="rbx-stats">
      <Stat label="STATUS SINKRONISASI" value={bad.length ? 'Perlu cek' : 'Sehat'} note="Berdasarkan data contoh" icon="sync" />
      <Stat label="RANK COCOK" value={all.length - bad.length} note={'dari ' + all.length + ' rank'} icon="verify" />
      <Stat label="RANK TIDAK COCOK" value={bad.length} note="Role Discord tidak ditemukan" icon="audit" />
      <Stat label="LAST SYNC" value="08:16" note="18 Des 2026" icon="clock" />
    </div>
    <Panel title="Kecocokan Rank dan Role" subtitle="Pilih group untuk melihat detailnya" flush actions={<div className="rbx-tabs">{groups.map(x => <button key={x.id} className={x.id === g.id ? 'is-on' : ''} onClick={() => setGid(x.id)}>{x.name}</button>)}</div>}>
      <div className="rbx-table-wrap"><table className="rbx-table"><thead><tr><th>ROBLOX RANK</th><th>DISCORD ROLE</th><th>KECOCOKAN</th><th>LAST SYNC</th></tr></thead><tbody>{g.ranks.length ? g.ranks.map(r => <tr key={r.rank}><td><b>{r.name}</b></td><td>{r.matched ? r.name : 'Tidak ditemukan'}</td><td><Badge status={r.matched ? 'match' : 'mismatch'} /></td><td>{g.updated}</td></tr>) : <tr><td colSpan="4">Belum ada rank terdeteksi.</td></tr>}</tbody></table></div>
    </Panel>
    <div className="rbx-cols">
      <Panel title="Sync History"><ul className="rbx-feed">{SYNC_HISTORY.map(s => <li key={s.id}><div><b>{s.scope}</b><span>{s.note}</span><small>{s.time}</small></div><div className="rbx-feed-side"><Badge status={s.result} /></div></li>)}</ul></Panel>
      <Panel title="Error Details" subtitle="Rank yang belum memiliki role Discord">{bad.length ? <ul className="rbx-feed">{bad.map((r, i) => <li key={i}><div><b>{r.name}</b><span>Role Discord dengan nama ini tidak ditemukan di server.</span><small>{r.group}</small></div><div className="rbx-feed-side"><Badge status="mismatch" /></div></li>)}</ul> : <p className="rbx-note">Tidak ada error.</p>}</Panel>
    </div>
  </>
}
