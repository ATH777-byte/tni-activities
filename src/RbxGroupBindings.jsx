import { useState } from 'react'
import { Hero, Panel, Avatar, Badge, Toggle, Modal, Icon } from './RbxUi.jsx'

export default function GroupBindings({ groups, setGroups, toast }) {
  const [openId, setOpenId] = useState(''), [adding, setAdding] = useState(false), [gid, setGid] = useState(''), [busy, setBusy] = useState(false)
  const refresh = () => { setBusy(true); setTimeout(() => { setBusy(false); setGroups(g => g.map(x => ({ ...x, updated: 'Baru saja (contoh)' }))); toast('Contoh: role group diperbarui secara lokal.') }, 1000) }
  const add = e => { e.preventDefault(); setGroups(g => [...g, { id: 'n' + g.length, name: 'Group Baru ' + gid.trim(), gid: gid.trim(), members: 0, status: 'pending', bindAll: false, updated: 'Baru saja (contoh)', ranks: [] }]); setAdding(false); setGid(''); toast('Contoh: group ditambahkan secara lokal.') }
  const flip = (id, v) => setGroups(g => g.map(x => x.id === id ? { ...x, bindAll: v } : x))
  return <>
    <Hero kicker="INTEGRASI" title="Group Bindings" desc="Roblox Group yang terhubung ke server Discord beserta rank yang terdeteksi.">
      <button className="rbx-btn is-ghost" onClick={refresh} disabled={busy}><Icon name="sync" size={14} />{busy ? 'MEMPERBARUI...' : 'REFRESH GROUP ROLES'}</button>
      <button className="rbx-btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} />BIND NEW GROUP</button>
    </Hero>
    <div className="rbx-grid">{groups.map(g => <article key={g.id} className="rbx-group">
      <div className="rbx-group-top"><Avatar name={g.name} size={52} square /><div><b>{g.name}</b><small>Group ID {g.gid}</small></div><Badge status={g.status === 'bound' ? 'bound' : 'pending'} /></div>
      <dl className="rbx-dl is-compact"><div><dt>MEMBER COUNT</dt><dd>{g.members.toLocaleString('id-ID')}</dd></div><div><dt>LAST UPDATED</dt><dd>{g.updated}</dd></div><div><dt>RANK TERDETEKSI</dt><dd>{g.ranks.length}</dd></div></dl>
      <Toggle checked={g.bindAll} onChange={v => flip(g.id, v)} label="Bind All Current and Future Roles" hint="Rank baru ikut terhubung otomatis." />
      <button className="rbx-btn is-ghost" onClick={() => setOpenId(openId === g.id ? '' : g.id)}>{openId === g.id ? 'SEMBUNYIKAN RANK' : 'LIHAT RANK TERDETEKSI'}</button>
      {openId === g.id && (g.ranks.length ? <ul className="rbx-ranks">{g.ranks.map(r => <li key={r.rank}><span>{r.rank}</span><b>{r.name}</b></li>)}</ul> : <p className="rbx-note">Belum ada rank yang terdeteksi.</p>)}
    </article>)}</div>
    {adding && <Modal title="Bind New Group" onClose={() => setAdding(false)} footer={<><button className="rbx-btn is-ghost" onClick={() => setAdding(false)}>BATAL</button><button className="rbx-btn is-solid" form="rbx-add-group" disabled={!/^\d{3,}$/.test(gid.trim())}>TAMBAHKAN</button></>}>
      <form id="rbx-add-group" className="rbx-form" onSubmit={add}><label className="rbx-field">ROBLOX GROUP ID<input className="rbx-input" inputMode="numeric" value={gid} onChange={e => setGid(e.target.value)} placeholder="Contoh: 10000004" /></label><p className="rbx-note">Pratinjau tampilan. Group belum diikat ke backend.</p></form></Modal>}
  </>
}
