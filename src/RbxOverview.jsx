import { Hero, Panel, Stat, Avatar, Badge } from './RbxUi.jsx'


export default function Overview({ accounts, groups, go, open, audit = [] }) {
  const verified = accounts.filter(a => a.status === 'verified').length, pending = accounts.filter(a => a.status === 'pending').length, failed = accounts.filter(a => a.status === 'failed').length
  const bars = [['Verified', verified, 'ok'], ['Pending', pending, 'wait'], ['Failed', failed, 'bad']]
  return <>
    <Hero kicker="RINGKASAN" title="Overview" desc="Ringkasan akun Roblox yang terhubung, status verifikasi, dan aktivitas terbaru." />
    <div className="rbx-stats">
      <Stat label="TOTAL LINKED ACCOUNTS" value={accounts.length} note="Akun Roblox terhubung" icon="accounts" />
      <Stat label="VERIFIED ACCOUNTS" value={verified} note="Verifikasi selesai" icon="verify" />
      <Stat label="PENDING VERIFICATIONS" value={pending} note="Menunggu penyelesaian" icon="audit" />
      <Stat label="BOUND ROBLOX GROUPS" value={groups.filter(g => g.status === 'bound').length} note={groups.length + ' group terdaftar'} icon="groups" />
    </div>
    <div className="rbx-cols">
      <Panel title="Recent Activities" subtitle="Aktivitas terakhir pada sistem" actions={<button className="rbx-btn is-ghost" onClick={() => go('audit')}>LIHAT SEMUA</button>}>
        <ul className="rbx-feed">{audit.length ? audit.slice(0, 6).map(l => <li key={l.id}><div><b>{l.type}</b><span>{l.description}</span><small>{l.roblox} / {l.discord}</small></div><div className="rbx-feed-side"><Badge status={l.status} /><small>{l.time}</small></div></li>) : <li><div><b>Belum ada aktivitas</b><span>Aktivitas backend akan muncul di sini.</span></div></li>}</ul>
      </Panel>
      <Panel title="Recent Account Connections" subtitle="Akun yang terakhir dihubungkan" actions={<button className="rbx-btn is-ghost" onClick={() => go('accounts')}>LIHAT SEMUA</button>}>
        <ul className="rbx-feed is-people">{accounts.slice(0, 5).map(a => <li key={a.id}><button onClick={() => open(a.id)}><Avatar name={a.robloxName} /><span className="rbx-person"><b>{a.robloxName}</b><small>{a.discordName} / {a.rank}</small></span><Badge status={a.status} /></button></li>)}</ul>
      </Panel>
    </div>
    <Panel title="Distribusi Verifikasi" subtitle="Perbandingan status verifikasi seluruh akun">
      <div className="rbx-bars">{bars.map(([label, n, tone]) => <div key={label}><span>{label}</span><div className="rbx-bar"><i className={'is-' + tone} style={{ width: (accounts.length ? n / accounts.length * 100 : 0) + '%' }} /></div><b>{n}</b></div>)}</div>
    </Panel>
  </>
}
