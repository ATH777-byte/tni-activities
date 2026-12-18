import { useState } from 'react'

const STATUS = {
  pending: { label: 'MENUNGGU', text: 'Pengajuan sedang diproses Admin. Cek kembali beberapa saat lagi.' },
  accepted: { label: 'DITERIMA', text: 'Selamat, pengajuan ini sudah diterima oleh Admin.' },
  rejected: { label: 'DITOLAK', text: 'Mohon maaf, pengajuan ini belum dapat diterima oleh Admin.' },
}
const KIND = { recruitment: 'REKRUTMEN', promotion: 'KENAIKAN PANGKAT', official: 'PENDAFTARAN JABATAN' }
const STAGE = { administrasi: 'Administrasi', interview: 'Interview', akademik: 'Akademik', kesamaptaan: 'Tes Kompetensi', pantukhir: 'Wawancara Akhir' }

const dateLabel = value => value ? new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export default function StatusCheck({ api }) {
  const [form, setForm] = useState({ discord_name: '', roblox_name: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [items, setItems] = useState(null)
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }))

  async function submit(event) {
    event.preventDefault()
    setBusy(true); setError(''); setItems(null)
    try {
      const result = await api('/rest/v1/rpc/check_registration_status', {
        method: 'POST',
        body: { p_roblox_username: form.roblox_name.trim(), p_discord_username: form.discord_name.trim() },
      })
      if (result?.code === 'INVALID_INPUT') throw new Error('Isi nama Discord dan username Roblox dengan benar.')
      if (result?.code !== 'OK') throw new Error('Status belum dapat diperiksa. Coba lagi beberapa saat.')
      setItems(Array.isArray(result.items) ? result.items : [])
    } catch (e) {
      const message = String(e?.message || '')
      setError(message.includes('check_registration_status')
        ? 'Fitur Cek Status belum diaktifkan di database. Jalankan file SQL check_registration_status terlebih dahulu.'
        : message || 'Terjadi kendala saat memeriksa status.')
    } finally { setBusy(false) }
  }

  return <main className="report-workspace attendance-workspace status-workspace">
    <div className="report-breadcrumb"><span>INDONESIAN ACTIVITIES</span><b>/</b><span>CEK STATUS</span><b>/</b><strong>HASIL PENGAJUAN</strong></div>
    <div className="report-layout">
      <aside className="report-rail">
        <div className="report-rail-tag"><span>PUBLIC PORTAL</span><span>02-A</span></div>
        <div className="report-rail-title">CEK<br />STATUS<br /><em>PENGAJUAN.</em></div>
        <p>Pantau keputusan Admin atas pengajuan Rekrutmen, Kenaikan Pangkat, dan Pendaftaran Jabatan.</p>
        <div className="report-steps">
          <div className="report-step active"><span>01</span><div><b>IDENTITAS</b><small>Isi nama Discord dan Roblox</small></div></div>
          <div className="report-step active"><span>02</span><div><b>CEK STATUS</b><small>Data dicocokkan dengan pengajuan</small></div></div>
          <div className="report-step"><span>03</span><div><b>HASIL</b><small>Menunggu, diterima, atau ditolak</small></div></div>
        </div>
        <div className="report-rail-foot"><span>DOCUMENT TYPE</span><b>STATUS CHECK</b><span>ACCESS LEVEL</span><b>PUBLIC LOOKUP</b></div>
      </aside>
      <section className="report-main">
        <header className="report-main-header">
          <div><span>INDONESIAN ACTIVITIES / STATUS</span><h1>Cek status</h1><p>Masukkan nama Discord dan username Roblox yang dipakai saat mengajukan. Status mengikuti keputusan Admin.</p></div>
          <div className="report-form-number"><small>FORM</small><b>02</b><span>STATUS</span></div>
        </header>
        <form className="report-form-new" onSubmit={submit} noValidate>
          <div className="report-section-head"><span>01</span><div><b>IDENTITAS PENGAJU</b><small>Harus sama persis dengan data saat mengajukan</small></div><i>REQUIRED</i></div>
          <div className="report-fields report-identity-fields">
            <label>NAMA DISCORD<input required maxLength={64} autoComplete="nickname" value={form.discord_name} onChange={e => set('discord_name', e.target.value)} placeholder="Masukkan nama Discord" /></label>
            <label>NAMA ROBLOX<input required maxLength={32} value={form.roblox_name} onChange={e => set('roblox_name', e.target.value)} placeholder="Masukkan username Roblox" /></label>
          </div>
          {error && <p className="report-error" role="alert">{error}</p>}
          <div className="report-submit-row">
            <div className="report-submit-info"><div className="report-submit-copy"><strong>PRIVASI</strong><span>Hanya nama pengajuan, tahap, tanggal, dan status yang ditampilkan. Nilai dan catatan penilaian tidak ditampilkan.</span></div></div>
            <button disabled={busy || form.discord_name.trim().length < 2 || form.roblox_name.trim().length < 3}>{busy ? 'MEMERIKSA...' : 'CEK STATUS'}</button>
          </div>
        </form>

        <div className="status-results" aria-live="polite">
          {items && items.length === 0 && <div className="status-empty"><b>Pengajuan tidak ditemukan</b><span>Pastikan nama Discord dan username Roblox sama persis dengan yang diisi saat mengajukan.</span></div>}
          {items && items.length > 0 && <>
            <div className="report-section-head status-results-head"><span>02</span><div><b>HASIL PEMERIKSAAN</b><small>{items.length} pengajuan ditemukan, terbaru di atas</small></div><i>LIVE</i></div>
            <div className="status-list">
              {items.map((item, index) => {
                const status = STATUS[item.status] || STATUS.pending
                const meta = [item.unit, item.stage ? 'Tahap: ' + (STAGE[item.stage] || item.stage) : '', item.submitted_at ? 'Diajukan ' + dateLabel(item.submitted_at) : ''].filter(Boolean).join(' · ')
                return <article key={index} className={'status-card is-' + (STATUS[item.status] ? item.status : 'pending')}>
                  <div className="status-card-main"><span className="status-kind">{KIND[item.kind] || 'PENGAJUAN'}</span><b>{item.title}</b>{meta && <small>{meta}</small>}<p>{status.text}</p></div>
                  <div className="status-pill" role="status">{status.label}</div>
                </article>
              })}
            </div>
          </>}
        </div>
      </section>
    </div>
  </main>
}
