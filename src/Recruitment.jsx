import { useEffect, useMemo, useState } from 'react'
import { normalizeRobloxProfileUrl } from './robloxLink.js'
import { cleanDeep } from './security'

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const STAGES = [
  { value: 'administrasi', label: 'Administrasi' },
  { value: 'interview', label: 'Interview' },
  { value: 'akademik', label: 'Akademik' },
  { value: 'kesamaptaan', label: 'Tes Kompetensi' },
  { value: 'pantukhir', label: 'Wawancara Akhir' },
]

async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(SUPABASE_URL + path, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + (token || SUPABASE_KEY),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    ...(body ? { body: JSON.stringify(cleanDeep(body)) } : {}),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.message || data?.details || data?.hint || 'Permintaan gagal. Periksa koneksi atau izin database.')
  return data
}

const resultLabel = value => value === 'passed' ? 'LOLOS' : value === 'failed' ? 'TIDAK LOLOS' : 'MENUNGGU'
const dateLabel = value => value ? new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-'

export default function Recruitment({ mode = 'public', token }) {
  const isStaff = mode === 'staff'
  const [openings, setOpenings] = useState([])
  const [applications, setApplications] = useState([])
  const [selectedOpening, setSelectedOpening] = useState('')
  const [formOpening, setFormOpening] = useState('')
  const [form, setForm] = useState({ roblox_username: '', discord_username: '', roblox_profile_url: '', real_age: '' })
  const [draft, setDraft] = useState({ title: '', opening_type: 'recruitment', unit_name: 'Indonesian Activities', target_rank: '', description: '', requirements: '' })
  const [reviewDrafts, setReviewDrafts] = useState({})
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState('')

  async function loadOpenings() {
    const rows = await request('/rest/v1/recruitment_openings?select=*&' + (isStaff ? 'order=created_at.desc' : 'is_open=eq.true&order=created_at.desc'), { token })
    setOpenings(rows || [])
    if (!selectedOpening && rows?.length) setSelectedOpening(rows[0].id)
    if (!formOpening && rows?.length) setFormOpening(rows[0].id)
  }

  async function loadApplications(openingId = selectedOpening) {
    if (!isStaff || !openingId) { setApplications([]); return }
    const rows = await request('/rest/v1/recruitment_applications?select=*&opening_id=eq.' + encodeURIComponent(openingId) + '&order=submitted_at.desc', { token })
    setApplications(rows || [])
  }

  useEffect(() => {
    let active = true
    request('/rest/v1/recruitment_openings?select=*&' + (isStaff ? 'order=created_at.desc' : 'is_open=eq.true&order=created_at.desc'), { token })
      .then(rows => { if (active) { setOpenings(rows || []); if (rows?.length) { setSelectedOpening(rows[0].id); setFormOpening(current => current || rows[0].id) } } })
      .catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [isStaff, token])

  useEffect(() => {
    if (!isStaff || !selectedOpening) return
    loadApplications(selectedOpening).catch(e => setError(e.message))
  }, [isStaff, selectedOpening, token])

  const selected = openings.find(item => item.id === (isStaff ? selectedOpening : formOpening))
  const filteredApplications = useMemo(() => applications.filter(item =>
    [item.roblox_username, item.discord_username, item.final_result].join(' ').toLowerCase().includes(search.toLowerCase())
  ), [applications, search])

  async function submitApplication(event) {
    event.preventDefault()
    if (!formOpening) return
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(SUPABASE_URL + '/functions/v1/submit-recruitment', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          opening_id: formOpening,
          roblox_username: form.roblox_username.trim(),
          discord_username: form.discord_username.trim(),
          roblox_profile_url: normalizeRobloxProfileUrl(form.roblox_profile_url),
          real_age: Number(form.real_age),
        }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || result?.code !== 'OK') {
        const messages = {
          ALREADY_APPLIED: 'Username Roblox ini sudah mendaftar pada gelombang tersebut.',
          OPENING_CLOSED: 'Pendaftaran sudah ditutup.',
          OPENING_NOT_FOUND: 'Gelombang tidak ditemukan. Muat ulang halaman dan pilih gelombang yang masih dibuka.',
          OPENING_LOOKUP_FAILED: 'Status pendaftaran gagal diperiksa. Silakan coba kembali beberapa saat lagi.',
          INVALID_INPUT: 'Periksa kembali data pendaftaran dan tautan profil Roblox.',
          TICKET_FAILED: 'Data tersimpan, tetapi tiket Discord gagal dibuat. Hubungi Staff.',
        }
        throw new Error(messages[result?.code] || 'Pendaftaran belum dapat dikirim.')
      }
      setForm({ roblox_username: '', discord_username: '', roblox_profile_url: '', real_age: '' })
      setNotice('Pendaftaran berhasil dikirim dan tiket Discord telah dibuat untuk ditinjau Staff.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  async function createOpening(event) {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      await request('/rest/v1/recruitment_openings', { method: 'POST', token, body: { ...draft, created_by: null } })
      setDraft({ title: '', opening_type: 'recruitment', unit_name: 'Indonesian Activities', target_rank: '', description: '', requirements: '' })
      await loadOpenings()
      setNotice('Gelombang pendaftaran berhasil dibuat.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  async function toggleOpening(opening) {
    setBusy(true); setError(''); setNotice('')
    try {
      await request('/rest/v1/recruitment_openings?id=eq.' + opening.id, { method: 'PATCH', token, body: { is_open: !opening.is_open } })
      await loadOpenings()
      setNotice(opening.is_open ? 'Pendaftaran berhasil ditutup.' : 'Pendaftaran berhasil dibuka.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  async function deleteOpening(opening) {
    setBusy(true); setError(''); setNotice('')
    try {
      const removed = await request('/rest/v1/recruitment_openings?id=eq.' + opening.id, { method: 'DELETE', token })
      if (!Array.isArray(removed) || !removed.length) throw new Error('Gelombang tidak terhapus. Akun ini mungkin tidak punya izin menghapus.')
      const rows = await request('/rest/v1/recruitment_openings?select=*&order=created_at.desc', { token })
      setOpenings(rows || [])
      if (selectedOpening === opening.id) {
        setSelectedOpening(rows?.[0]?.id || '')
        if (!rows?.length) setApplications([])
      }
      setConfirmDelete('')
      setNotice('Gelombang "' + opening.title + '" berhasil dihapus.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  function updateReviewDraft(id, patch) {
    setReviewDrafts(old => ({ ...old, [id]: { stage: old[id]?.stage || 'administrasi', score: old[id]?.score ?? '', note: old[id]?.note || '', result: old[id]?.result || 'pending', ...patch } }))
  }

  async function saveReview(application) {
    const draftValue = reviewDrafts[application.id] || { stage: application.current_stage, score: application.stage_scores?.[application.current_stage] ?? '', note: '', result: application.final_result }
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await request('/rest/v1/rpc/review_recruitment_application', {
        method: 'POST', token,
        body: {
          p_application_id: application.id,
          p_stage: draftValue.stage,
          p_score: Number(draftValue.score),
          p_note: draftValue.note,
          p_result: draftValue.result,
        },
      })
      if (result?.code !== 'OK') throw new Error(result?.code === 'FORBIDDEN' ? 'Akun ini tidak memiliki izin.' : 'Penilaian gagal disimpan. Pastikan nilai 0–100.')
      await loadApplications()
      setNotice('Penilaian dan hasil peserta berhasil disimpan.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  if (!isStaff) {
    return <main className="recruit-public">
      <div className="recruit-kicker">INDONESIAN ACTIVITIES / INFORMASI PENDAFTARAN / 2026</div>
      <section className="recruit-hero">
        <div><span className="recruit-overline">PUSAT INFORMASI & PENDAFTARAN</span><h1>PENDAFTARAN<br/><em>ANGGOTA</em></h1><p>Portal pendaftaran anggota Indonesian Activities. Lihat gelombang yang tersedia, baca persyaratan, lalu kirim data melalui formulir pendaftaran.</p></div>
        <div className="recruit-hero-index"><b>01</b><span>PORTAL<br/>SELEKSI ANGGOTA</span><i>SYS / IND-ACT</i></div>
      </section>
      {error && <div className="recruit-alert error">{error}</div>}
      {notice && <div className="recruit-alert">{notice}</div>}
      <section className="recruit-public-grid">
        <div className="recruit-opening-list">
          <div className="recruit-section-heading"><div><span>OPEN CALL / 01</span><h2>Pendaftaran Tersedia</h2></div><small>{openings.length} PENDAFTARAN DIBUKA</small></div>
          {!openings.length ? <div className="recruit-empty">Saat ini belum ada gelombang pendaftaran yang dibuka. Silakan periksa kembali nanti.</div> : openings.map(item => <button type="button" key={item.id} className={'recruit-opening-card ' + (formOpening === item.id ? 'active' : '')} onClick={() => setFormOpening(item.id)}>
            <span className="opening-type">{item.opening_type === 'promotion' ? 'PENINGKATAN PERAN' : 'PENDAFTARAN ANGGOTA'}</span><b>{item.title}</b><small>{item.unit_name}{item.target_rank ? ' / ' + item.target_rank : ''}</small><p>{item.description}</p><span className="opening-select">{formOpening === item.id ? 'DIPILIH' : 'PILIH PENDAFTARAN'}</span>
          </button>)}
        </div>
        <section className="recruit-form-panel">
          <div className="recruit-section-heading"><div><span>APPLICATION / 02</span><h2>Formulir Pendaftaran</h2></div><small>DATA WAJIB</small></div>
          {!formOpening ? <div className="recruit-empty">Pilih gelombang yang tersedia untuk melihat detail dan melanjutkan pendaftaran.</div> : <>
            <div className="recruit-selected-opening"><span>DETAIL PENDAFTARAN</span><b>{selected?.title}</b><small>{selected?.unit_name}{selected?.target_rank ? ' / ' + selected.target_rank : ''}</small>{selected?.requirements && <div className="recruit-opening-requirements"><strong>PERSYARATAN</strong><p>{selected.requirements}</p></div>}</div>
            <form className="recruit-form" onSubmit={submitApplication}>
              <label>USERNAME ROBLOX<input required minLength="3" maxLength="32" value={form.roblox_username} onChange={e=>setForm(v=>({...v,roblox_username:e.target.value}))} placeholder="Masukkan username Roblox"/></label>
              <label>USERNAME DISCORD<input required minLength="2" maxLength="64" value={form.discord_username} onChange={e=>setForm(v=>({...v,discord_username:e.target.value}))} placeholder="Nama pengguna Discord"/></label>
              <label>TAUTAN PROFIL ROBLOX<input required type="url" value={form.roblox_profile_url} onChange={e=>setForm(v=>({...v,roblox_profile_url:e.target.value}))} placeholder="https://www.roblox.com/users/123456/profile"/></label>
              <label>USIA (TAHUN)<input required type="number" min="1" max="99" value={form.real_age} onChange={e=>setForm(v=>({...v,real_age:e.target.value}))} placeholder="Umur saat ini"/></label>
              <button className="recruit-submit" disabled={busy}>{busy ? 'MENGIRIM PENDAFTARAN...' : 'KIRIM PENDAFTARAN'}</button>
              <p className="recruit-privacy">Data yang dikirim digunakan oleh tim Indonesian Activities untuk proses seleksi. Pastikan seluruh informasi sudah benar sebelum dikirim.</p>
            </form>
          </>}
        </section>
      </section>
      <section className="recruit-steps"><span>ALUR SELEKSI</span><h2>PROSES SELEKSI</h2><div>{STAGES.map((stage,index)=><article key={stage.value}><b>0{index+1}</b><span>{stage.label.toUpperCase()}</span></article>)}</div></section>
    </main>
  }

  const idxOpen = openings.filter(x => x.is_open).length
  const idxTotal = openings.length
  const idxRatio = idxTotal ? Math.round(idxOpen / idxTotal * 100) : 0

  return <main className="recruit-staff">
    <div className="recruit-staff-heading"><div><span className="recruit-overline">INDONESIAN ACTIVITIES / PANEL STAFF</span><h1>Manajemen Rekrutmen</h1><p>Kelola pembukaan pendaftaran, verifikasi data peserta, penilaian setiap tahap, serta hasil akhir seleksi.</p></div><button className="recruit-refresh" onClick={()=>{loadOpenings().then(()=>loadApplications()).catch(e=>setError(e.message))}}>MUAT ULANG DATA</button></div>
    {error && <div className="recruit-alert error">{error}</div>}
    {notice && <div className="recruit-alert">{notice}</div>}
    <section className="recruit-admin-grid">
      <div className="recruit-admin-panel">
        <div className="recruit-section-heading"><div><span>01 / OPENING CONTROL</span><h2>Gelombang Pendaftaran</h2></div><small>{openings.filter(x=>x.is_open).length} TERBUKA</small></div>
        <div className="recruit-managed-list">{openings.map(item=><article key={item.id} className="recruit-managed-item"><div><span className="opening-type">{item.opening_type === 'promotion' ? 'PENINGKATAN PERAN' : 'REKRUTMEN'}</span><b>{item.title}</b><small>{item.unit_name}{item.target_rank ? ' / ' + item.target_rank : ''}</small></div><div className="recruit-managed-actions"><button disabled={busy} className={item.is_open?'recruit-close':'recruit-open'} onClick={()=>toggleOpening(item)}>{item.is_open?'TUTUP PENDAFTARAN':'BUKA PENDAFTARAN'}</button>{confirmDelete===item.id?<><button disabled={busy} className="recruit-delete-confirm" onClick={()=>deleteOpening(item)}>{busy?'MENGHAPUS...':'YA, HAPUS'}</button><button disabled={busy} className="recruit-delete-cancel" onClick={()=>setConfirmDelete('')}>BATAL</button></>:<button disabled={busy} className="recruit-delete" onClick={()=>{setConfirmDelete(item.id);setError('');setNotice('')}}>HAPUS</button>}</div>{confirmDelete===item.id&&<p className="recruit-delete-warning" role="alert">Gelombang ini beserta seluruh data pelamarnya akan dihapus permanen dan tidak bisa dikembalikan.</p>}</article>)}</div>
        <form className="recruit-create-form" onSubmit={createOpening}>
          <div className="idx-board">
            <div className="idx-head"><span>INDEKS REKRUTMEN / INDONESIAN ACTIVITIES</span><span className="idx-live"><i />LIVE</span></div>
            <div className="idx-tiles">
              <div className="idx-tile"><small>GELOMBANG</small><b>{idxTotal}</b></div>
              <div className="idx-tile up"><small>DIBUKA</small><b>{idxOpen}</b></div>
              <div className="idx-tile down"><small>DITUTUP</small><b>{idxTotal - idxOpen}</b></div>
              <div className="idx-tile"><small>PELAMAR TERPILIH</small><b>{applications.length}</b></div>
            </div>
            <div className="idx-ratio"><span>RASIO TERBUKA</span><div className="idx-meter" style={{ '--r': idxRatio + '%' }}><i /></div><b>{idxRatio}%</b></div>
          </div>
          <h3>Buat gelombang baru</h3>
          <label>JENIS PENDAFTARAN<select value={draft.opening_type} onChange={e=>setDraft(v=>({...v,opening_type:e.target.value}))}><option value="recruitment">Pendaftaran anggota</option><option value="promotion">Kenaikan peran</option></select></label>
          <label>NAMA PENDAFTARAN<input required minLength="3" maxLength="120" value={draft.title} onChange={e=>setDraft(v=>({...v,title:e.target.value}))} placeholder="Contoh: Pendaftaran Anggota"/></label>
          <label>UNIT / DIVISI<input required value={draft.unit_name} onChange={e=>setDraft(v=>({...v,unit_name:e.target.value}))} placeholder="Indonesian Activities"/></label>
          {draft.opening_type==='promotion'&&<label>JENJANG PERAN<select value={draft.target_rank} onChange={e=>setDraft(v=>({...v,target_rank:e.target.value}))}><option value="">Pilih jenjang</option><option>Junior</option><option>Madya</option><option>Senior</option></select></label>}
          <label>DESKRIPSI<textarea rows="3" value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))}/></label>
          <label>PERSYARATAN<textarea rows="3" value={draft.requirements} onChange={e=>setDraft(v=>({...v,requirements:e.target.value}))}/></label>
          <button className="recruit-submit" disabled={busy}>SIMPAN GELOMBANG</button>
        </form>
      </div>
      <div className="recruit-admin-panel recruit-candidates-panel">
        <div className="recruit-section-heading"><div><span>02 / CANDIDATE REVIEW</span><h2>Penilaian Peserta</h2></div><small>{applications.length} PESERTA</small></div>
        <label className="recruit-filter">PILIH GELOMBANG<select value={selectedOpening} onChange={e=>setSelectedOpening(e.target.value)}><option value="">Pilih gelombang</option>{openings.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <input className="recruit-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari username Roblox / Discord..."/>
        {!selectedOpening || !filteredApplications.length ? <div className="recruit-empty">Belum ada peserta pada gelombang ini.</div> : <div className="recruit-candidate-list">{filteredApplications.map(application=>{
          const value = reviewDrafts[application.id] || { stage: application.current_stage, score: application.stage_scores?.[application.current_stage] ?? '', note: application.stage_notes?.[application.current_stage] || '', result: application.final_result }
          return <article className="recruit-candidate" key={application.id}>
            <div className="candidate-head"><div><b>{application.roblox_username}</b><small>{application.discord_username} / UMUR {application.real_age}</small><a href={application.roblox_profile_url} target="_blank" rel="noreferrer">BUKA PROFIL ROBLOX </a></div><span className={'candidate-result '+application.final_result}>{resultLabel(application.final_result)}</span></div>
            <div className="candidate-scores">{STAGES.map(stage=><span key={stage.value}>{stage.label}<b>{application.stage_scores?.[stage.value] ?? '—'}</b></span>)}</div>
            <div className="candidate-review-grid">
              <label>TAHAP<select value={value.stage} onChange={e=>updateReviewDraft(application.id,{stage:e.target.value,score:application.stage_scores?.[e.target.value] ?? ''})}>{STAGES.map(stage=><option key={stage.value} value={stage.value}>{stage.label}</option>)}</select></label>
              <label>NILAI (0–100)<input type="number" min="0" max="100" step="0.01" value={value.score} onChange={e=>updateReviewDraft(application.id,{score:e.target.value})} placeholder="0–100"/></label>
              <label>HASIL AKHIR<select value={value.result} onChange={e=>updateReviewDraft(application.id,{result:e.target.value})}><option value="pending">Menunggu</option><option value="passed">Lolos</option><option value="failed">Tidak lolos</option></select></label>
            </div>
            <label className="candidate-note">CATATAN TAHAP INI<textarea rows="2" maxLength="1000" value={value.note} onChange={e=>updateReviewDraft(application.id,{note:e.target.value})} placeholder="Catatan penilaian (opsional)"/></label>
            <div className="candidate-footer"><small>MENDAFTAR {dateLabel(application.submitted_at)}</small><button disabled={busy || value.score === ''} onClick={()=>saveReview(application)}>SIMPAN PENILAIAN</button></div>
          </article>
        })}</div>}
      </div>
    </section>
  </main>
}
