import { Hero, Panel, Stat, Badge, Icon } from './RbxUi.jsx'

export default function RoleSync({ groups = [], accounts = [], busy = false, onSync }) {
  async function runAll(){ for (const account of accounts) await onSync?.(account.discordId) }
  const all = groups.flatMap(x => (x.ranks || []).map(r => ({ ...r, group: x.name })))
  const bad = all.filter(r => !r.matched)
  const synced = accounts.filter(a => a.status === 'verified').length
  return <>
    <Hero kicker="SINKRONISASI" title="Role Synchronization" desc="Status sinkronisasi aktual dari Roblox dan Discord.">
      <button className="rbx-btn" onClick={runAll} disabled={busy || !accounts.length}><Icon name="sync" size={14} />{busy ? 'MENYINKRONKAN...' : 'SINKRONKAN SEMUA'}</button>
    </Hero>
    <p className="rbx-callout">Sinkronisasi menggunakan Group Bind dan mapping otomatis yang tersimpan di backend. Hanya role Discord yang sudah dipetakan yang dikelola sistem.</p>
    <div className="rbx-stats">
      <Stat label="AKUN TERTAUT" value={accounts.length} note="Data dari Supabase" icon="accounts" />
      <Stat label="AKUN SESUAI" value={synced} note="Status pemeriksaan terbaru" icon="verify" />
      <Stat label="RANK TIDAK COCOK" value={bad.length} note="Perlu pemeriksaan mapping" icon="audit" />
      <Stat label="GROUP TERIKAT" value={groups.length} note="Binding aktif" icon="groups" />
    </div>
    <Panel title="Kecocokan Rank dan Role" subtitle="Mapping yang dibaca langsung dari Roblox dan Discord" flush>
      {groups.length ? groups.map(g=><div key={g.id} className="rbx-table-wrap"><h4>{g.name}</h4><table className="rbx-table"><thead><tr><th>ROBLOX RANK</th><th>ROLE DISCORD</th><th>KECOCOKAN</th></tr></thead><tbody>{(g.ranks||[]).map(r=><tr key={r.roleId}><td><b>{r.name}</b></td><td>{r.discordRoleName || 'Tidak ditemukan'}</td><td><Badge status={r.matched?'match':'mismatch'}/></td></tr>)}</tbody></table></div>) : <p className="rbx-note">Belum ada Group Bind yang dapat ditampilkan.</p>}
    </Panel>
    <Panel title="Error Details">{bad.length ? <ul className="rbx-feed">{bad.map((r,i)=><li key={i}><div><b>{r.name}</b><span>Role Discord dengan nama yang sama tidak ditemukan.</span><small>{r.group}</small></div><Badge status="mismatch"/></li>)}</ul> : <p className="rbx-note">Tidak ada ketidakcocokan pada mapping yang dimuat.</p>}</Panel>
  </>
}
