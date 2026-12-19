import { useState } from 'react'
import { Hero, Panel, Badge, Toggle } from './RbxUi.jsx'
import { VERIFY_HISTORY } from './RbxData.js'

const INFO = { idle: 'Belum ada verifikasi berjalan.', pending: 'Verifikasi sedang diproses. Menunggu konfirmasi.', verified: 'Akun Roblox berhasil dihubungkan.', failed: 'Verifikasi gagal. Periksa kembali kode atau data yang dimasukkan.' }
export default function Verification() {
  const [needUser, setNeedUser] = useState(true), [user, setUser] = useState(''), [code, setCode] = useState(''), [state, setState] = useState('idle'), [history, setHistory] = useState(VERIFY_HISTORY)
  const ready = code.trim().length >= 4 && (!needUser || user.trim().length >= 3)
  const submit = e => { e.preventDefault(); setState('pending'); setHistory(h => [{ id: 'n' + h.length, time: 'Baru saja', roblox: user.trim() || '-', discord: 'akun Anda', status: 'pending', note: 'Contoh lokal, belum diproses backend.' }, ...h]); setCode('') }
  return <>
    <Hero kicker="PENGHUBUNG AKUN" title="Verification" desc="Hubungkan akun Roblox dengan Discord. Metode verifikasi ditentukan oleh administrator." />
    <div className="rbx-cols">
      <Panel title="Hubungkan Akun" subtitle="Metode verifikasi: belum ditentukan">
        <form className="rbx-form" onSubmit={submit}>
          <Toggle checked={needUser} onChange={setNeedUser} label="Metode membutuhkan username" hint="Pratinjau tampilan. Mengikuti metode yang dipilih nanti." />
          {needUser && <label className="rbx-field">USERNAME ROBLOX<input className="rbx-input" value={user} onChange={e => setUser(e.target.value)} placeholder="Masukkan username Roblox" maxLength={32} /></label>}
          <label className="rbx-field">KODE VERIFIKASI<input className="rbx-input" value={code} onChange={e => setCode(e.target.value)} placeholder="Masukkan kode verifikasi" maxLength={64} /></label>
          <button className="rbx-btn is-solid" disabled={!ready}>KIRIM VERIFIKASI</button>
        </form>
        <div className="rbx-status-box" role="status"><span>STATUS</span>{state === 'idle' ? <b>Belum dimulai</b> : <Badge status={state} />}<small>{INFO[state]}</small>
          <div className="rbx-segment" aria-label="Pratinjau status">{['pending', 'verified', 'failed'].map(s => <button key={s} className={state === s ? 'is-on' : ''} onClick={() => setState(s)}>{s.toUpperCase()}</button>)}</div></div>
      </Panel>
      <Panel title="Instruksi Verifikasi">
        <ol className="rbx-steps">
          <li><b>Siapkan akun</b><span>Pastikan akun Discord sudah berada di server dan akun Roblox dapat diakses.</span></li>
          <li><b>Dapatkan kode</b><span>Ikuti petunjuk metode verifikasi yang ditetapkan administrator untuk mendapatkan kode.</span></li>
          <li><b>Masukkan data</b><span>Isi kode verifikasi, dan username Roblox bila metode meminta.</span></li>
          <li><b>Tunggu hasil</b><span>Status akan berubah menjadi Verified bila berhasil, atau Failed bila gagal.</span></li>
        </ol>
      </Panel>
    </div>
    <Panel title="Riwayat Verifikasi" flush><div className="rbx-table-wrap"><table className="rbx-table"><thead><tr><th>WAKTU</th><th>ROBLOX</th><th>DISCORD</th><th>STATUS</th><th>KETERANGAN</th></tr></thead><tbody>{history.map(h => <tr key={h.id}><td>{h.time}</td><td><b>{h.roblox}</b></td><td>{h.discord}</td><td><Badge status={h.status} /></td><td>{h.note}</td></tr>)}</tbody></table></div></Panel>
  </>
}
