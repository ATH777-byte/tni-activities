import { useEffect, useMemo, useState } from 'react'
import './App.css'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const today = () => new Date().toLocaleDateString('en-CA')

async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token || SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      ...(method === 'POST' || method === 'PATCH' ? { Prefer: 'return=representation' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.message || data?.msg || data?.hint || 'Permintaan gagal. Periksa koneksi dan izin database.')
  return data
}

function App() {
  const [page, setPage] = useState('home')
  const [loginOpen, setLoginOpen] = useState(false)
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('tni_staff_session') || 'null') } catch { return null }
  })
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const role = session?.user?.app_metadata?.role

  useEffect(() => {
    if (session?.access_token) localStorage.setItem('tni_staff_session', JSON.stringify(session))
    else localStorage.removeItem('tni_staff_session')
  }, [session])

  useEffect(() => {
    if (page === 'staff' && session?.access_token) loadReports()
  }, [page, session?.access_token])

  async function loadReports() {
    setLoading(true)
    setNotice('')
    try {
      const rows = await api('/rest/v1/daily_activities?select=id,discord_name,roblox_name,rank,position,branch,activity_date,category,description,status,created_at&order=created_at.desc', { token: session.access_token })
      setReports(rows || [])
    } catch (error) {
      setNotice(error.message)
    } finally { setLoading(false) }
  }

  async function signIn(email, password) {
    const data = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })
    if (!['admin', 'staff'].includes(data?.user?.app_metadata?.role)) {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${data.access_token}` } })
      throw new Error('Akun ini belum memiliki akses Staff atau Admin.')
    }
    setSession(data)
    setLoginOpen(false)
    setPage('staff')
    setNotice('Login berhasil.')
  }

  async function updateStatus(id, status) {
    try {
      await api(`/rest/v1/daily_activities?id=eq.${id}`, { method: 'PATCH', token: session.access_token, body: { status } })
      setReports(items => items.map(item => item.id === id ? { ...item, status } : item))
    } catch (error) { setNotice(error.message) }
  }

  function logout() {
    if (session?.access_token) fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` } }).catch(() => {})
    setSession(null)
    setReports([])
    setPage('home')
  }

  return (
    <main className="portal">
      <div className="top-strip">MABES TNI ◆ TERPADU · TERTIB · TERUKUR ◆ DAILY ACTIVITIES CHECK</div>
      <header className="navbar">
        <button className="brand" onClick={() => setPage('home')}>
          <span className="brand-mark">TNI</span>
          <span><strong>TNI</strong><small>DAILY ACTIVITIES CHECK</small></span>
        </button>
        <nav>
          <button onClick={() => setPage('home')}>BERANDA</button>
          <button onClick={() => setPage('daily')}>DAILY ACTIVITIES</button>
          {session ? <button className="staff-button" onClick={() => setPage('staff')}>PANEL {role?.toUpperCase()}</button> : <button className="staff-button" onClick={() => setLoginOpen(true)}>LOGIN STAFF</button>}
        </nav>
      </header>
      <div className="mobile-nav">
        <button onClick={() => setPage('home')}>⌂ Beranda</button>
        <button onClick={() => setPage('daily')}>＋ Daily</button>
        <button onClick={() => session ? setPage('staff') : setLoginOpen(true)}>▤ Staff</button>
      </div>

      {page === 'home' && <>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">SISTEM PENCATATAN AKTIVITAS HARIAN</span>
            <p className="hero-kicker">TENTARA NASIONAL INDONESIA</p>
            <h1>Disiplin dalam<br />setiap aktivitas.</h1>
            <p className="hero-description">Satu portal untuk pencatatan dan pemantauan aktivitas harian personel TNI.</p>
            <button className="primary-button" onClick={() => setPage('daily')}>ISI DAILY ACTIVITIES ↗</button>
          </div>
          <div className="hero-art"><div className="hero-emblem">TNI</div><span>TERPADU · TERTIB · TERUKUR</span><small>DAILY ACTIVITIES CHECK</small></div>
        </section>
        <section className="ticker">MABES TNI ◆ TERPADU · TERTIB · TERUKUR ◆ DAILY ACTIVITIES CHECK</section>
        <section className="content-section">
          <span className="eyebrow">ALUR PELAPORAN</span>
          <h2>Catat aktivitas harian.</h2>
          <p>Anggota mengisi laporan tanpa perlu membuat akun. Laporan akan diteruskan ke Panel Staff untuk diperiksa.</p>
          <button className="primary-button" onClick={() => setPage('daily')}>BUKA FORMULIR ↗</button>
        </section>
      </>}

      {page === 'daily' && <DailyForm onSuccess={(message) => { setNotice(message); setPage('home') }} />}
      {page === 'staff' && <section className="staff-area">
        <div className="section-heading">
          <span className="eyebrow">AREA TERBATAS / {role?.toUpperCase()}</span>
          <h1>Panel Staff.</h1>
          <p>Daftar laporan Daily Activities yang telah dikirim.</p>
        </div>
        <div className="staff-toolbar">
          <div><strong>{reports.length}</strong><span>Total laporan</span></div>
          <div><strong>{reports.filter(x => x.status === 'pending').length}</strong><span>Menunggu review</span></div>
          <button className="secondary-button" onClick={loadReports}>↻ MUAT ULANG</button>
          <button className="secondary-button" onClick={logout}>KELUAR</button>
        </div>
        {notice && <p className="notice">{notice}</p>}
        {loading ? <p>Memuat laporan...</p> : reports.length === 0 ? <div className="staff-card"><h3>Belum ada laporan</h3><p>Laporan yang dikirim anggota akan muncul di sini.</p></div> :
          <div className="report-list">{reports.map(report => <article className="report-card" key={report.id}>
            <div className="report-head"><div><span className="eyebrow">{report.branch} · {report.category}</span><h3>{report.discord_name}</h3><p>@{report.roblox_name}</p></div><span className={`status-pill ${report.status}`}>{report.status === 'pending' ? 'MENUNGGU' : report.status.toUpperCase()}</span></div>
            <div className="report-meta"><span><b>Pangkat</b>{report.rank}</span><span><b>Jabatan</b>{report.position}</span><span><b>Tanggal</b>{report.activity_date}</span></div>
            <p className="report-description">{report.description}</p>
            <div className="report-actions">
              <button onClick={() => updateStatus(report.id, 'reviewed')} disabled={report.status === 'reviewed'}>TANDAI DITINJAU</button>
              <button onClick={() => updateStatus(report.id, 'rejected')} disabled={report.status === 'rejected'}>TOLAK</button>
              {role === 'admin' && <button className="danger-button" onClick={async () => { if (confirm('Hapus laporan ini?')) { try { await api(`/rest/v1/daily_activities?id=eq.${report.id}`, { method: 'DELETE', token: session.access_token }); setReports(rows => rows.filter(x => x.id !== report.id)) } catch (e) { setNotice(e.message) } } }}>HAPUS</button>}
            </div>
          </article>)}</div>}
      </section>}

      {notice && page !== 'staff' && <div className="global-notice">{notice}<button onClick={() => setNotice('')}>×</button></div>}
      <footer className="footer"><strong>TNI</strong><span>© 2026 TNI DAILY ACTIVITIES CHECK</span><span>TERPADU · TERTIB · TERUKUR</span></footer>

      {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} onLogin={signIn} />}
    </main>
  )
}

function DailyForm({ onSuccess }) {
  const [form, setForm] = useState({ discord_name: '', roblox_name: '', rank: '', position: '', branch: '', activity_date: today(), category: '', description: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }))
  async function submit(event) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await api('/rest/v1/daily_activities', { method: 'POST', body: { ...form, status: 'pending' } })
      setForm({ discord_name: '', roblox_name: '', rank: '', position: '', branch: '', activity_date: today(), category: '', description: '' })
      onSuccess('Laporan berhasil dikirim. Terima kasih telah mengisi Daily Activities.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <section className="content-section">
    <span className="eyebrow">FORMULIR / DAILY ACTIVITIES</span>
    <h2>Isi laporan harian.</h2>
    <p>Lengkapi identitas dan aktivitas yang dilakukan. Tidak perlu login untuk mengirim laporan.</p>
    <form className="portal-form" onSubmit={submit}>
      <label>NAMA DISCORD<input required value={form.discord_name} onChange={e => set('discord_name', e.target.value)} placeholder="Nama Discord" /></label>
      <label>NAMA ROBLOX<input required value={form.roblox_name} onChange={e => set('roblox_name', e.target.value)} placeholder="Username Roblox" /></label>
      <label>PANGKAT<input required value={form.rank} onChange={e => set('rank', e.target.value)} placeholder="Masukkan pangkat" /></label>
      <label>JABATAN<input required value={form.position} onChange={e => set('position', e.target.value)} placeholder="Masukkan jabatan" /></label>
      <label>MATRA<select required value={form.branch} onChange={e => set('branch', e.target.value)}><option value="">Pilih matra</option><option>TNI AD</option><option>TNI AL</option><option>TNI AU</option></select></label>
      <label>TANGGAL AKTIVITAS<input required type="date" value={form.activity_date} onChange={e => set('activity_date', e.target.value)} /></label>
      <label>KATEGORI AKTIVITAS<select required value={form.category} onChange={e => set('category', e.target.value)}><option value="">Pilih kategori</option><option>Latihan</option><option>Operasional</option><option>Administrasi</option><option>Apel / Upacara</option><option>Kegiatan Satuan</option><option>Lainnya</option></select></label>
      <label className="full-field">DESKRIPSI AKTIVITAS<textarea required rows="5" value={form.description} onChange={e => set('description', e.target.value)} placeholder="Jelaskan aktivitas yang dilakukan hari ini..." /></label>
      {error && <p className="form-error full-field">{error}</p>}
      <button className="primary-button full-field" disabled={busy}>{busy ? 'MENGIRIM...' : 'KIRIM LAPORAN ↗'}</button>
    </form>
    <p className="section-note">LAPORAN AKAN MASUK KE PANEL STAFF UNTUK DITINJAU.</p>
  </section>
}

function LoginModal({ onClose, onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    try { await onLogin(email, password) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="login-modal" onSubmit={submit} onMouseDown={e => e.stopPropagation()}>
    <button type="button" className="close-modal" onClick={onClose}>×</button>
    <span className="eyebrow">AKSES TERBATAS / STAFF</span><h2>Login Staff.</h2><p>Masuk menggunakan akun Staff atau Admin.</p>
    <label>EMAIL</label><input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email akun" />
    <label>KATA SANDI</label><input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Kata sandi" />
    {error && <p className="form-error">{error}</p>}
    <button className="primary-button" disabled={busy}>{busy ? 'MEMERIKSA...' : 'MASUK KE PANEL'}</button>
  </form></div>
}

export default App
