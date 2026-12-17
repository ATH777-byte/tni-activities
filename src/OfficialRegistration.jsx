import { useEffect, useRef, useState } from 'react'
import { clean, cleanDeep } from './security'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const ROBLOX_URL = /^https:\/\/(www\.)?roblox\.com\/users\/[0-9]{1,15}\/profile\/?$/
const LOG = 'indonesia_official_log'
const ERRORS = {
  ALREADY_REGISTERED: 'Username Roblox ini sudah mendaftar dalam 24 jam terakhir. Tunggu panitia menghubungi Anda di Discord.',
  RATE_LIMITED: 'Terlalu banyak pendaftaran dari jaringan ini. Coba lagi satu jam lagi.',
  INVALID_INPUT: 'Periksa kembali data Anda.',
  PAYLOAD_TOO_LARGE: 'Data terlalu panjang.'
}
const STEPS = ['Isi format di samping dengan data akun Roblox Anda.', 'Bot Discord otomatis membuka tiket dan menuliskan format sesuai isian Anda.', 'Staff memeriksa tiket dan menghubungi Anda di Discord.']

export default function OfficialRegistration({ options = {} }) {
  const ranks = options.rank || []
  const displayRole = value => ({ Pama: 'Junior', Pamen: 'Madya', Pati: 'Senior' }[value] || value)
  const [f, setF] = useState({ roblox_username: '', roblox_rank: '', roblox_profile_url: '', position: '', discord_username: '' })
  const [trap, setTrap] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)
  const opened = useRef(0)
  useEffect(() => { opened.current = Date.now() }, [])
  const set = k => e => setF(v => ({ ...v, [k]: e.target.value }))
  const val = v => clean(v, 200) || '-'
  const preview = ['FORMAT PENDAFTARAN PENGELOLA', `Nama Roblox       : ${val(f.roblox_username)}`, `Peran Roblox      : ${val(f.roblox_rank)}`, `Link Akun Roblox  : ${val(f.roblox_profile_url)}`, `Jabatan Diajukan  : ${val(f.position)}`].join('\n')

  async function submit(e) {
    e.preventDefault()
    const d = cleanDeep(f)
    if (!/^[A-Za-z0-9_]{3,20}$/.test(d.roblox_username)) return setErr('Nama Roblox harus 3-20 karakter: huruf, angka, atau garis bawah.')
    if (!d.roblox_rank) return setErr('Pilih atau isi peran Roblox Anda.')
    if (!ROBLOX_URL.test(d.roblox_profile_url)) return setErr('Link akun harus berbentuk https://www.roblox.com/users/123456/profile')
    if (!d.position.trim()) return setErr('Isi posisi yang ingin Anda isi.')
    if (d.discord_username && !/^@?[A-Za-z0-9._]{2,32}$/.test(d.discord_username)) return setErr('Username Discord tidak valid (tanpa tagar, contoh: budi.s).')
    if (Date.now() - opened.current < 2500) return setErr('Periksa kembali data Anda, lalu kirim sekali lagi.')
    let log = []; try { log = JSON.parse(localStorage.getItem(LOG) || '[]').filter(t => Date.now() - t < 10 * 60_000) } catch { /* abaikan */ }
    if (log.length && Date.now() - log[log.length - 1] < 60_000) return setErr('Tunggu satu menit sebelum mengirim lagi.')
    if (log.length >= 3) return setErr('Batas pendaftaran dari perangkat ini tercapai. Coba lagi nanti.')
    setBusy(true); setErr('')
    try {
      const res = await fetch(SUPABASE_URL + '/functions/v1/register-official', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }, body: JSON.stringify({ ...d, website: trap }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(ERRORS[j.error] || 'Pendaftaran gagal dikirim. Coba lagi beberapa saat lagi.')
      try { localStorage.setItem(LOG, JSON.stringify([...log, Date.now()])) } catch { /* abaikan */ }
      setDone({ ticket: j.ticket !== false, name: d.roblox_username })
    } catch (x) { setErr(x.message === 'Failed to fetch' ? 'Tidak dapat terhubung ke server. Periksa koneksi Anda.' : x.message) }
    setBusy(false)
  }

  if (done) return (
    <main className="official-page">
      <section className="panel-card official-panel official-done">
        <span className="official-kicker">PENDAFTARAN PENGELOLA / TERKIRIM</span>
        <h1>{done.ticket ? 'Tiket Discord sudah dibuka.' : 'Pendaftaran tersimpan.'}</h1>
        <p>{done.ticket ? <>Bot Discord telah membuat tiket untuk <b>{done.name}</b> dan menuliskan format sesuai isian Anda. Staff akan menghubungi Anda di Discord. Pastikan Anda sudah bergabung di server Indonesian Activities.</> : <>Data <b>{done.name}</b> sudah kami terima, tetapi tiket Discord belum bisa dibuat otomatis. Panitia akan membukanya secara manual dan menghubungi Anda.</>}</p>
        <button className="recruit-submit" onClick={() => { setDone(null); setF({ roblox_username: '', roblox_rank: '', roblox_profile_url: '', position: '', discord_username: '' }) }}>DAFTARKAN AKUN LAIN <span>→</span></button>
      </section>
    </main>
  )

  const field = (k, label, props) => <label>{label}<input value={f[k]} onChange={set(k)} {...props} /></label>
  const pick = (k, label, list, ph) => list.length
    ? <label>{label}<select required value={f[k]} onChange={set(k)}><option value="">{ph}</option>{list.map(o => <option key={o} value={o}>{displayRole(o)}</option>)}</select></label>
    : field(k, label, { required: true, maxLength: 80, placeholder: ph })

  return (
    <main className="official-page">
      <header className="official-head">
        <span className="official-kicker">INDONESIAN ACTIVITIES / PENDAFTARAN PENGELOLA</span>
        <h1>PENDAFTARAN<em>PENGELOLA</em></h1>
        <p>Isi formulir di bawah. Setelah dikirim, bot Discord akan membuka tiket dan mengirimkan data Anda agar Staff dapat memproses pengajuan.</p>
      </header>
      <div className="official-grid">
        <form className="panel-card official-panel official-form" onSubmit={submit} noValidate>
          <span className="official-kicker">FORMAT PENDAFTARAN</span>
          {field('roblox_username', 'NAMA ROBLOX', { required: true, maxLength: 20, autoComplete: 'off', placeholder: 'Username Roblox Anda' })}
          {pick('roblox_rank', 'PERAN ROBLOX', ranks, 'Pilih peran Roblox saat ini')}
          {field('roblox_profile_url', 'LINK AKUN ROBLOX', { required: true, type: 'url', maxLength: 200, placeholder: 'https://www.roblox.com/users/123456/profile' })}
          {field('position', 'POSISI YANG DIAJUKAN', { required: true, maxLength: 80, placeholder: 'Contoh: Admin, Moderator, Koordinator...' })}
          {field('discord_username', 'USERNAME DISCORD (OPSIONAL)', { maxLength: 33, autoComplete: 'off', placeholder: 'contoh: budi.s, agar ikut ditambahkan ke tiket' })}
          <div className="official-trap" aria-hidden="true"><label>Situs web<input tabIndex={-1} autoComplete="off" value={trap} onChange={e => setTrap(e.target.value)} /></label></div>
          {err && <p className="official-alert" role="alert">{err}</p>}
          <button className="recruit-submit" disabled={busy}>{busy ? 'MEMBUKA TIKET DISCORD...' : 'KIRIM & BUKA TIKET'} <span>→</span></button>
        </form>
        <aside className="official-side">
          <section className="panel-card official-panel">
            <span className="official-kicker">ALUR</span>
            <ol className="official-steps">{STEPS.map(s => <li key={s}>{s}</li>)}</ol>
          </section>
          <section className="panel-card official-panel">
            <span className="official-kicker">PRATINJAU DI DISCORD</span>
            <pre className="official-preview">{preview}</pre>
          </section>
        </aside>
      </div>
    </main>
  )
}
