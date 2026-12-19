import { useState } from 'react'
import { Hero, Panel, Toggle, Select } from './RbxUi.jsx'
import { PERMISSIONS, ADMIN_ROLES } from './RbxData.js'

export default function Settings({ toast }) {
  const [s, setS] = useState({ name: 'Indonesian Activities', tz: 'WIB', method: 'unset', expiry: '15', needUser: false, attempts: '5', auto: true, interval: '60', notifyErr: true, selfUnlink: false, cooldown: '24' })
  const [perm, setPerm] = useState(ADMIN_ROLES.map(r => r.grants))
  const set = (k, v) => setS(o => ({ ...o, [k]: v }))
  const flip = (ri, pi) => setPerm(p => p.map((row, i) => i === ri ? row.map((v, j) => j === pi ? !v : v) : row))
  return <>
    <Hero kicker="KONFIGURASI" title="Settings" desc="Pengaturan umum, verifikasi, sinkronisasi, dan hak akses administrator."><button className="rbx-btn" onClick={() => toast('Contoh: pengaturan hanya tersimpan di halaman ini.')}>SIMPAN PERUBAHAN</button></Hero>
    <p className="rbx-callout">Pengaturan pada halaman ini adalah pratinjau tampilan dan belum tersimpan ke backend.</p>
    <div className="rbx-cols">
      <Panel title="General Settings">
        <div className="rbx-form"><label className="rbx-field">NAMA DASHBOARD<input className="rbx-input" value={s.name} onChange={e => set('name', e.target.value)} maxLength={60} /></label><label className="rbx-field">ZONA WAKTU<Select label="Zona waktu" value={s.tz} onChange={v => set('tz', v)} options={['WIB', 'WITA', 'WIT']} /></label></div>
      </Panel>
      <Panel title="Verification Settings">
        <div className="rbx-form"><label className="rbx-field">METODE VERIFIKASI<Select label="Metode verifikasi" value={s.method} onChange={v => set('method', v)} options={[{ value: 'unset', label: 'Belum ditentukan' }, { value: 'code', label: 'Kode verifikasi' }, { value: 'other', label: 'Metode lain' }]} /></label>
          <label className="rbx-field">MASA BERLAKU KODE (MENIT)<input className="rbx-input" inputMode="numeric" value={s.expiry} onChange={e => set('expiry', e.target.value.replace(/\D/g, ''))} /></label>
          <label className="rbx-field">BATAS PERCOBAAN<input className="rbx-input" inputMode="numeric" value={s.attempts} onChange={e => set('attempts', e.target.value.replace(/\D/g, ''))} /></label>
          <Toggle checked={s.needUser} onChange={v => set('needUser', v)} label="Minta username Roblox" hint="Aktifkan bila metode membutuhkannya." /></div>
      </Panel>
      <Panel title="Synchronization Settings">
        <div className="rbx-form"><Toggle checked={s.auto} onChange={v => set('auto', v)} label="Sinkronisasi otomatis" hint="Jalankan sinkronisasi berkala." />
          <label className="rbx-field">INTERVAL (MENIT)<Select label="Interval" value={s.interval} onChange={v => set('interval', v)} options={['15', '30', '60', '180']} /></label>
          <Toggle checked={s.notifyErr} onChange={v => set('notifyErr', v)} label="Beri tahu saat terjadi error" hint="Tampilkan peringatan pada dashboard." /></div>
      </Panel>
      <Panel title="Account Management">
        <div className="rbx-form"><Toggle checked={s.selfUnlink} onChange={v => set('selfUnlink', v)} label="Izinkan anggota unlink sendiri" hint="Bila mati, hanya administrator yang dapat unlink." />
          <label className="rbx-field">JEDA UNLINK ULANG (JAM)<input className="rbx-input" inputMode="numeric" value={s.cooldown} onChange={e => set('cooldown', e.target.value.replace(/\D/g, ''))} /></label></div>
      </Panel>
    </div>
    <Panel title="Administrator Permissions" subtitle="Hak akses per peran administrator" flush>
      <div className="rbx-table-wrap"><table className="rbx-table"><thead><tr><th>PERAN</th>{PERMISSIONS.map(p => <th key={p}>{p.toUpperCase()}</th>)}</tr></thead><tbody>{ADMIN_ROLES.map((r, ri) => <tr key={r.name}><td><b>{r.name}</b></td>{PERMISSIONS.map((p, pi) => <td key={p}><label className="rbx-check"><input type="checkbox" checked={perm[ri][pi]} disabled={r.locked} onChange={() => flip(ri, pi)} aria-label={r.name + ' ' + p} /><i /></label></td>)}</tr>)}</tbody></table></div>
    </Panel>
  </>
}
