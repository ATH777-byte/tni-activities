import { useState } from 'react'
import { Hero, Panel, Avatar, Badge, Modal, Icon } from './RbxUi.jsx'

export default function GroupBindings({ groups, loading, busy, canManage, onRefresh, onAdd }) {
  const [openId, setOpenId] = useState('')
  const [adding, setAdding] = useState(false)
  const [gid, setGid] = useState('')
  const [error, setError] = useState('')
  const submit = async e => {
    e.preventDefault()
    setError('')
    try { await onAdd(gid.trim()); setAdding(false); setGid('') }
    catch (err) { setError(err.message || 'Group gagal diikat.') }
  }
  return <>
    <Hero kicker="INTEGRASI" title="Group Bindings" desc="Daftar group Roblox yang benar-benar terikat ke server Discord beserta rank dan kecocokan role yang terdeteksi.">
      {canManage && <button className="rbx-btn is-ghost" onClick={onRefresh} disabled={loading || busy}><Icon name="sync" size={14} />{busy ? 'MEMPERBARUI...' : 'REFRESH GROUP ROLES'}</button>}
      {canManage && <button className="rbx-btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} />BIND NEW GROUP</button>}
    </Hero>
    {loading ? <Panel title="Memuat Group Bind"><p className="rbx-note">Mengambil data binding dari Supabase, Roblox, dan Discord...</p></Panel> :
      groups.length === 0 ? <Panel title="Belum ada Group Bind"><p className="rbx-note">Belum ada group yang terikat pada server ini.</p></Panel> :
      <div className="rbx-grid">{groups.map(g => <article key={g.id} className="rbx-group">
        <div className="rbx-group-top"><Avatar name={g.name} size={52} square /><div><b>{g.name}</b><small>Group ID {g.groupId}</small></div><Badge status={g.status === 'bound' ? 'bound' : 'pending'} /></div>
        <dl className="rbx-dl is-compact"><div><dt>MEMBER COUNT</dt><dd>{Number(g.members || 0).toLocaleString('id-ID')}</dd></div><div><dt>LAST UPDATED</dt><dd>{g.updated ? new Date(g.updated).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}) : 'Belum tersedia'}</dd></div><div><dt>RANK TERDETEKSI</dt><dd>{g.ranks?.length || 0}</dd></div></dl>
        <div className="rbx-toggle-row"><span><b>Bind All Current and Future Roles</b><small>Rank saat ini dan rank baru akan diperiksa otomatis.</small></span><Badge status={g.bindAll ? 'bound' : 'pending'} /></div>
        {g.error && <p className="rbx-note" role="alert">{g.error}</p>}
        <button className="rbx-btn is-ghost" onClick={() => setOpenId(openId === g.id ? '' : g.id)}>{openId === g.id ? 'SEMBUNYIKAN RANK' : 'LIHAT RANK TERDETEKSI'}</button>
        {openId === g.id && (g.ranks?.length ? <div className="rbx-table-wrap"><table className="rbx-table"><thead><tr><th>RANK ROBLOX</th><th>ROLE DISCORD</th><th>STATUS</th></tr></thead><tbody>{g.ranks.map(r => <tr key={r.roleId}><td><b>{r.name}</b><small>Rank {r.rank} · ID {r.roleId}</small></td><td>{r.discordRoleName || 'Tidak ada role bernama sama'}</td><td><Badge status={r.matched ? 'match' : 'mismatch'} /></td></tr>)}</tbody></table></div> : <p className="rbx-note">Daftar rank belum tersedia.</p>)}
      </article>)}</div>}
    {adding && <Modal title="Bind New Group" onClose={() => setAdding(false)} footer={<><button className="rbx-btn is-ghost" onClick={() => setAdding(false)}>BATAL</button><button className="rbx-btn is-solid" form="rbx-add-group" disabled={!/^\d{3,20}$/.test(gid.trim())}>TAMBAHKAN</button></>}>
      <form id="rbx-add-group" className="rbx-form" onSubmit={submit}><label className="rbx-field">ROBLOX GROUP ID<input className="rbx-input" inputMode="numeric" value={gid} onChange={e => setGid(e.target.value.replace(/\D/g,''))} placeholder="Masukkan Roblox Group ID" maxLength={20}/></label>{error && <p className="rbx-note" role="alert">{error}</p>}<p className="rbx-note">Sistem hanya mencocokkan nama rank Roblox dengan role Discord yang sudah ada. Sistem tidak membuat role baru dan tidak menggunakan mapping manual.</p></form>
    </Modal>}
  </>
}
