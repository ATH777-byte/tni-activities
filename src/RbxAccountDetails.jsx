import { useState } from 'react'
import { Hero, Panel, Avatar, Badge, Modal, Icon } from './RbxUi.jsx'

export default function AccountDetails({ account, back, unlink }) {
  const [confirm, setConfirm] = useState(false)
  const a = account
  return <>
    <Hero kicker="DETAIL ANGGOTA" title={a.robloxName} desc={'Terhubung dengan Discord ' + a.discordName}>
      <button className="rbx-btn is-ghost" onClick={back}><Icon name="back" size={14} />KEMBALI</button>
      <button className="rbx-btn is-danger" onClick={() => setConfirm(true)}><Icon name="unlink" size={14} />UNLINK ACCOUNT</button>
    </Hero>
    <div className="rbx-detail">
      <Panel title="Profil">
        <div className="rbx-profile"><Avatar name={a.robloxName} size={72} /><div><b>{a.robloxName}</b><Badge status={a.status} /></div></div>
        <dl className="rbx-dl"><div><dt>ROBLOX USER ID</dt><dd>{a.robloxId}</dd></div><div><dt>DISCORD PROFILE</dt><dd>{a.discordName}</dd></div><div><dt>DISCORD ID</dt><dd>{a.discordId}</dd></div><div><dt>TANGGAL VERIFIKASI</dt><dd>{a.verifiedAt}</dd></div><div><dt>LAST SYNC</dt><dd>{a.lastSync}</dd></div></dl>
      </Panel>
      <div className="rbx-stack">
        <Panel title="Roblox Group dan Rank" subtitle="Seluruh group yang diikuti" flush><div className="rbx-table-wrap"><table className="rbx-table"><thead><tr><th>GROUP</th><th>GROUP ID</th><th>RANK</th></tr></thead><tbody>{a.groups.map(g => <tr key={g.gid}><td><b>{g.name}</b></td><td>{g.gid}</td><td>{g.rank}</td></tr>)}</tbody></table></div></Panel>
        <Panel title="Role Discord Terkait"><div className="rbx-chips">{a.discordRoles.map(r => <span key={r}>{r}</span>)}</div></Panel>
      </div>
    </div>
    <div className="rbx-cols">
      <Panel title="Riwayat Sinkronisasi"><ul className="rbx-feed">{a.syncHistory.map((s, i) => <li key={i}><div><b>{s.note}</b><small>{s.time}</small></div><div className="rbx-feed-side"><Badge status={s.result} /></div></li>)}</ul></Panel>
      <Panel title="Riwayat Perubahan Rank"><ul className="rbx-feed">{a.rankHistory.map((r, i) => <li key={i}><div><b>{r.from} ke {r.to}</b><span>Oleh {r.by}</span><small>{r.time}</small></div></li>)}</ul></Panel>
    </div>
    {confirm && <Modal title="Unlink Account" onClose={() => setConfirm(false)} footer={<><button className="rbx-btn is-ghost" onClick={() => setConfirm(false)}>BATAL</button><button className="rbx-btn is-danger" onClick={() => { setConfirm(false); unlink(a.id) }}>YA, UNLINK</button></>}>
      <p className="rbx-modal-text">Akun Roblox <b>{a.robloxName}</b> akan diputus dari Discord <b>{a.discordName}</b>. Pada tampilan contoh ini, perubahan hanya berlaku di halaman dan tidak mengubah data apa pun.</p></Modal>}
  </>
}
