import { useState } from 'react'
import { clean, cleanDeep } from './security'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const ROBLOX_URL = /^https:\/\/(www\.)?roblox\.com\/users\/[0-9]{1,15}\/profile\/?$/
const ERRORS = {
  ALREADY_REGISTERED: 'Username Roblox ini sudah mendaftar dalam 24 jam terakhir. Tunggu panitia menghubungi Anda di Discord.',
  RATE_LIMITED: 'Terlalu banyak pendaftaran. Silakan coba lagi nanti.',
  INVALID_INPUT: 'Periksa kembali data Anda.',
  PAYLOAD_TOO_LARGE: 'Data terlalu panjang.'
}
const STEPS = [
  'Isi formulir dengan data akun Roblox yang benar.',
  'Setelah dikirim, bot Discord akan mencoba membuka tiket dan mengirimkan format pendaftaran.',
  'Staff akan memeriksa pengajuan dan menghubungi Anda melalui Discord.'
]
const EMPTY_FORM = { roblox_username: '', roblox_rank: '', roblox_profile_url: '', position: '', discord_username: '' }
const roleLabel = value => ({ Pama: 'Junior', Pamen: 'Madya', Pati: 'Senior' }[value] || value || '')

export default function OfficialRegistration({ options = {} }) {
  const ranks = Array.isArray(options.rank) ? options.rank.filter(v => typeof v === 'string' && v.trim()) : []
  const positions = Array.isArray(options.position) ? options.position.filter(v => typeof v === 'string' && v.trim()) : []
  const [form, setForm] = useState(EMPTY_FORM)
  const [trap, setTrap] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)

  const update = key => event => {
    const value = event.target.value
    setForm(current => ({ ...current, [key]: value }))
    if (error) setError('')
  }
  const value = input => clean(input, 200) || '-'
  const preview = [
    'FORMAT PENDAFTARAN PENGELOLA',
    `Nama Roblox       : ${value(form.roblox_username)}`,
    `Peran Roblox      : ${value(form.roblox_rank)}`,
    `Link Akun Roblox  : ${value(form.roblox_profile_url)}`,
    `Jabatan Diajukan  : ${value(form.position)}`
  ].join('\n')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const data = cleanDeep(form)
    const username = typeof data.roblox_username === 'string' ? data.roblox_username.trim() : ''
    const rank = typeof data.roblox_rank === 'string' ? data.roblox_rank.trim() : ''
    const profile = typeof data.roblox_profile_url === 'string' ? data.roblox_profile_url.trim() : ''
    const position = typeof data.position === 'string' ? data.position.trim() : ''
    const discord = typeof data.discord_username === 'string' ? data.discord_username.trim() : ''

    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return setError('Nama Roblox harus 3–20 karakter: huruf, angka, atau garis bawah.')
    if (!rank) return setError('Pilih peran Roblox Anda.')
    if (!ROBLOX_URL.test(profile)) return setError('Gunakan tautan profil Roblox, contoh: https://www.roblox.com/users/123456/profile')
    if (!position) return setError('Pilih atau isi posisi yang ingin diajukan.')
    if (discord && !/^@?[A-Za-z0-9._]{2,32}$/.test(discord)) return setError('Username Discord tidak valid. Contoh: budi.s')

    setBusy(true)
    setError('')
    try {
      const response = await fetch(SUPABASE_URL + '/functions/v1/register-official', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + SUPABASE_KEY
        },
        body: JSON.stringify({
          roblox_username: username,
          roblox_rank: rank,
          roblox_profile_url: profile,
          position,
          discord_username: discord,
          website: trap
        })
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message = ERRORS[result.error] || result.message
        throw new Error(message || 'Pendaftaran gagal dikirim. Silakan coba beberapa saat lagi.')
      }
      setDone({ ticket: result.ticket !== false, name: username })
    } catch (err) {
      setError(err.message === 'Failed to fetch'
        ? 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'
        : err.message || 'Terjadi kesalahan saat mengirim pendaftaran.')
    } finally {
      setBusy(false)
    }
  }

  if (done) return (
    <main className="official-page">
      <section className="panel-card official-panel official-done" aria-live="polite">
        <span className="official-kicker">PENDAFTARAN PENGELOLA / TERKIRIM</span>
        <h1>{done.ticket ? 'Tiket Discord berhasil dibuat.' : 'Pendaftaran berhasil diterima.'}</h1>
        <p>{done.ticket
          ? <>Bot Discord telah membuat tiket untuk <b>{done.name}</b>. Staff akan menghubungi Anda melalui Discord. Pastikan Anda sudah bergabung di server Indonesian Activities.</>
          : <>Data <b>{done.name}</b> sudah diterima. Tiket Discord belum dapat dibuat otomatis, sehingga Staff akan menindaklanjutinya secara manual.</>}</p>
        <button type="button" className="recruit-submit" onClick={() => { setDone(null); setForm(EMPTY_FORM); setError('') }}>DAFTARKAN AKUN LAIN</button>
      </section>
    </main>
  )

  const textField = (key, label, props = {}) => (
    <label className="official-field" key={key}>
      <span>{label}</span>
      <input value={form[key]} onChange={update(key)} {...props} />
    </label>
  )
  const selectField = (key, label, items, placeholder, formatter = value => value) => (
    <label className="official-field" key={key}>
      <span>{label}</span>
      <select required value={form[key]} onChange={update(key)}>
        <option value="">{placeholder}</option>
        {items.map(item => <option key={item} value={item}>{formatter(item)}</option>)}
      </select>
    </label>
  )

  return (
    <main className="official-page">
      <header className="official-head">
        <span className="official-kicker">INDONESIAN ACTIVITIES / PENDAFTARAN PENGELOLA</span>
        <h1>PENDAFTARAN <em>PENGELOLA</em></h1>
        <p>Lengkapi data berikut untuk mengajukan diri sebagai pengelola. Setelah dikirim, bot Discord akan membantu membuat tiket untuk ditinjau Staff.</p>
      </header>
      <div className="official-grid">
        <form className="panel-card official-panel official-form" onSubmit={submit} noValidate>
          <span className="official-kicker">DATA PENGAJUAN</span>
          {textField('roblox_username', 'NAMA ROBLOX', { required: true, minLength: 3, maxLength: 20, autoComplete: 'off', placeholder: 'Masukkan username Roblox' })}
          {ranks.length
            ? selectField('roblox_rank', 'PERAN ROBLOX', ranks, 'Pilih peran Roblox', roleLabel)
            : textField('roblox_rank', 'PERAN ROBLOX', { required: true, maxLength: 80, placeholder: 'Masukkan peran Roblox' })}
          {textField('roblox_profile_url', 'TAUTAN PROFIL ROBLOX', { required: true, type: 'url', maxLength: 200, placeholder: 'https://www.roblox.com/users/123456/profile' })}
          {positions.length
            ? selectField('position', 'POSISI YANG DIAJUKAN', positions, 'Pilih posisi yang tersedia')
            : textField('position', 'POSISI YANG DIAJUKAN', { required: true, maxLength: 80, placeholder: 'Contoh: Moderator, Admin, Koordinator' })}
          {textField('discord_username', 'USERNAME DISCORD (OPSIONAL)', { maxLength: 33, autoComplete: 'off', placeholder: 'Contoh: budi.s' })}
          <div className="official-trap" aria-hidden="true">
            <label>Situs web<input tabIndex={-1} autoComplete="off" value={trap} onChange={event => setTrap(event.target.value)} /></label>
          </div>
          {error && <p className="official-alert" role="alert">{error}</p>}
          <button type="submit" className="recruit-submit" disabled={busy}>
            {busy ? 'MENGIRIM PENDAFTARAN...' : 'KIRIM PENDAFTARAN'}
          </button>
          <p className="official-form-note">Pastikan username dan tautan profil Roblox benar sebelum mengirim formulir.</p>
        </form>
        <aside className="official-side">
          <section className="panel-card official-panel">
            <span className="official-kicker">ALUR PENGAJUAN</span>
            <ol className="official-steps">{STEPS.map((step, index) => <li key={step}><span>{String(index + 1).padStart(2, '0')}</span>{step}</li>)}</ol>
          </section>
          <section className="panel-card official-panel">
            <span className="official-kicker">PRATINJAU FORMAT DISCORD</span>
            <pre className="official-preview">{preview}</pre>
          </section>
        </aside>
      </div>
    </main>
  )
}
