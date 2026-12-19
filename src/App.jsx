import { useEffect, useMemo, useState, createContext, useContext } from 'react'
import logoUrl from './assets/logo-mabes.png'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import Recruitment from './Recruitment'
import OfficialRegistration from './OfficialRegistration'
import StrategicHome from './StrategicHome.jsx'
import { clean, cleanDeep, isEmail, loginGate, loginFail, loginOk, useSessionGuard } from './security'
import StatusCheck from './StatusCheck.jsx'
import RobloxDashboard from './RobloxDashboard.jsx'

gsap.registerPlugin(ScrollTrigger)

const SUPABASE_URL = 'https://ruxnqwkcjfxokzsdocns.supabase.co'
const SUPABASE_KEY = 'sb_publishable_7a6US-HslHxNxCp7c1hblQ_jswMgWUZ'
const today = () => new Date().toLocaleDateString('en-CA')
const currentAttendanceDate = () => { const shifted = new Date(Date.now() - 6 * 60 * 60 * 1000); const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(shifted); const v = Object.fromEntries(p.map(x => [x.type, x.value])); return `${v.year}-${v.month}-${v.day}` }
const INDONESIAN_PROVINCES = ["Aceh","Sumatera Utara","Sumatera Barat","Riau","Kepulauan Riau","Jambi","Sumatera Selatan","Kepulauan Bangka Belitung","Bengkulu","Lampung","DKI Jakarta","Jawa Barat","Jawa Tengah","DI Yogyakarta","Jawa Timur","Banten","Bali","Nusa Tenggara Barat","Nusa Tenggara Timur","Kalimantan Barat","Kalimantan Tengah","Kalimantan Selatan","Kalimantan Timur","Kalimantan Utara","Sulawesi Utara","Gorontalo","Sulawesi Tengah","Sulawesi Barat","Sulawesi Selatan","Sulawesi Tenggara","Maluku","Maluku Utara","Papua","Papua Barat","Papua Selatan","Papua Tengah","Papua Pegunungan","Papua Barat Daya"]
const REGION_OPTIONS = ['Seluruh Indonesia', ...INDONESIAN_PROVINCES]
const displayRegion = value => /^TNI\s+(AD|AL|AU)$/i.test(value || '') || value === 'Indonesia' ? 'Seluruh Indonesia' : (value || '-')
const displayRole = value => ({ Pama: 'Junior', Pamen: 'Madya', Pati: 'Senior' }[value] || value || '-')
const fmtDate = value => value ? new Date(value + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'

async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(SUPABASE_URL + path, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + (token || SUPABASE_KEY),
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(path.startsWith('/auth/') ? body : cleanDeep(body)) } : {}),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.message || data?.msg || data?.hint || 'Permintaan gagal. Periksa koneksi dan izin database.')
  return data
}

function App() {
  const isRobloxConnectPage = window.location.pathname.replace(/\/+$/, '') === '/roblox-connect'
  const isRobloxVerificationHost = window.location.hostname === 'indonesian-roblox-verify.vercel.app'
  const [page, setPage] = useState(() => isRobloxConnectPage ? 'roblox-connect' : isRobloxVerificationHost ? 'roblox-verification' : 'home')
  const [showIntro, setShowIntro] = useState(() => { if (isRobloxConnectPage) return false; try { return sessionStorage.getItem('ia-intro') !== '1' } catch { return true } })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [introReady, setIntroReady] = useState(false)
  const [introPct, setIntroPct] = useState(0)
  useEffect(() => {
    if (!showIntro) return
    try { sessionStorage.setItem('ia-intro', '1') } catch { /* penyimpanan tidak tersedia */ }
    const total = window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 500 : 2000
    const start = performance.now()
    const lock = document.body.style.overflow
    let raf = 0
    let closer = 0
    const tick = () => {
      const t = Math.min(1, Math.max(0, (performance.now() - start) / total))
      setIntroPct(Math.round((1 - Math.pow(1 - t, 3)) * 100))
      if (t < 1) { raf = requestAnimationFrame(tick); return }
      setIntroReady(true)
      closer = window.setTimeout(() => setShowIntro(false), 500)
    }
    document.body.style.overflow = 'hidden'
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); clearTimeout(closer); document.body.style.overflow = lock }
  }, [showIntro])
  const [mode3d, setMode3d] = useState(() => { try { return localStorage.getItem('ia-mode3d') === 'on' } catch { return false } })
  useEffect(() => {
    document.documentElement.dataset.mode3d = mode3d ? 'on' : 'off'
    try { localStorage.setItem('ia-mode3d', mode3d ? 'on' : 'off') } catch { /* penyimpanan tidak tersedia */ }
    const fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches
    const calm = window.matchMedia('(prefers-reduced-motion:reduce)').matches
    if (!mode3d || !fine || calm) return
    const sel = '.stat-card,.command-hero-main,.command-side,.recruit-opening-card,.settings-card,.official-side,.recruit-hero,.attendance-summary-card,.report-rail'
    let last = null
    const reset = el => { el?.style.removeProperty('--rx'); el?.style.removeProperty('--ry') }
    const move = e => {
      const el = e.target.closest?.(sel) || null
      if (last && last !== el) reset(last)
      last = el
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 9).toFixed(2) + 'deg')
      el.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 7).toFixed(2) + 'deg')
    }
    document.addEventListener('pointermove', move, { passive: true })
    return () => { document.removeEventListener('pointermove', move); reset(last) }
  }, [mode3d])
  const [loginOpen, setLoginOpen] = useState(false)
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('tni_staff_session') || 'null') } catch { return null }
  })
  const [reports,setReports]=useState([])
  const [attendanceRecords,setAttendanceRecords]=useState([])
  const [attendanceLoading,setAttendanceLoading]=useState(false)
  const [members,setMembers]=useState([])
  const [staffAccounts,setStaffAccounts]=useState([])
  const [fieldOptions,setFieldOptions]=useState({branch:REGION_OPTIONS,division:[],rank:[],position:[]})
  const [auditLogs,setAuditLogs]=useState([])
  const [verificationData,setVerificationData]=useState({summary:{},accounts:[]})
  const [verificationLoading,setVerificationLoading]=useState(false)
  const [groupBindingsData,setGroupBindingsData]=useState([])
  const [groupBindingsLoading,setGroupBindingsLoading]=useState(false)
  const [verificationBusy,setVerificationBusy]=useState('')
  const [loading,setLoading]=useState(false)
  const [notice, setNotice] = useState('')
  const [detail, setDetail] = useState(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 1101px)')
  const sidebarShut = sidebarCollapsed && isDesktop
  useEffect(() => {
    const titles = { home: 'Beranda', attendance: 'Cek Status', daily: 'Daily Activities', recruitment: 'Rekrutmen', official: 'Pendaftaran Jabatan', dashboard: 'Dashboard Staff', activities: 'Daily Activities', notifications: 'Notifikasi', staff: 'Kelola Staff', audit: 'Audit Log', settings: 'Pengaturan', 'attendance-admin': 'Absensi Website', members: 'Data Pengguna', 'roblox-verification': 'Roblox Verification', 'roblox-connect': 'Hubungkan Roblox' }
    document.title = 'INDONESIAN ACTIVITIES — ' + (titles[page] || 'Panel')
  }, [page])
  const role = session?.user?.app_metadata?.role
  useEffect(() => {
    if (isRobloxVerificationHost && !session) setLoginOpen(true)
  }, [isRobloxVerificationHost, session?.access_token])
  const staffName = session?.user?.user_metadata?.full_name || session?.user?.email?.split('@')[0] || (role === 'admin' ? 'Administrator' : 'Staff')

  useEffect(() => {
    const onScroll = () => document.body.classList.toggle('is-scrolled', window.scrollY > 24)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (session?.user?.app_metadata?.role === 'operator' && page === 'home') setPage('recruitment-admin')
  }, [session?.access_token])

  useEffect(() => {
    if (session?.access_token) localStorage.setItem('tni_staff_session', JSON.stringify(session))
    else localStorage.removeItem('tni_staff_session')
  }, [session])
  useSessionGuard(session, reason => { logout(); setNotice(reason) })

  // Refresh persisted sessions on startup so app_metadata role claims stay current.
  useEffect(() => {
    if (!session?.refresh_token) return
    let cancelled = false
    async function refreshPersistedSession() {
      try {
        const refreshed = await api('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: { refresh_token: session.refresh_token },
        })
        if (!cancelled) setSession(refreshed)
      } catch {
        if (!cancelled) {
          setSession(null)
          setReports([])
          setPage('home')
          setNotice('Sesi berakhir. Silakan masuk kembali ke Panel Staff.')
        }
      }
    }
    refreshPersistedSession()
    return () => { cancelled = true }
    // Run once for the session restored from local storage at application startup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.15,
    })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = time => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    const refresh = () => ScrollTrigger.refresh()
    requestAnimationFrame(refresh)
    return () => {
      gsap.ticker.remove(tick)
      lenis.destroy()
      ScrollTrigger.getAll().forEach(trigger => trigger.kill())
    }
  }, [])

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion || window.matchMedia('(pointer: coarse)').matches) return
    const surfaces = gsap.utils.toArray('.command-hero-main, .report-rail, .report-main')
    const tilt = surfaces.map(element => {
      gsap.set(element, { transformPerspective: 1100, transformOrigin: 'center center' })
      return {
        x: gsap.quickTo(element, 'rotateY', { duration: 0.62, ease: 'power3.out' }),
        y: gsap.quickTo(element, 'rotateX', { duration: 0.62, ease: 'power3.out' }),
      }
    })
    const onPointerMove = event => {
      const x = (event.clientX / window.innerWidth - 0.5) * 2
      const y = (event.clientY / window.innerHeight - 0.5) * 2
      tilt.forEach((quick, index) => {
        const depth = index % 2 === 0 ? 1 : -0.55
        quick.x(x * 0.7 * depth)
        quick.y(y * -0.55 * depth)
      })
    }
    const reset = () => tilt.forEach(quick => { quick.x(0); quick.y(0) })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', reset)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('pointerleave', reset)
      gsap.killTweensOf(surfaces)
    }
  }, [page, mode3d])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      const targets = document.querySelectorAll(
        '.top-strip, .public-nav, .public-nav .brand, .public-nav nav button, .public-footer > *, .home-hero-copy > *, .home-hero-visual, .home-section-heading > *, .home-service-card, .process-intro > *, .process-steps > *, .home-contact-strip > *, .command-breadcrumb, .command-index, .command-title-wrap > *, .command-hero-foot > *, .command-side-head, .command-side-title, .command-side-desc, .command-metrics > div, .command-protocol-heading > *, .command-protocol-list > article, .command-bottom > *, .report-breadcrumb > *, .report-rail > *, .report-main-header > *, .report-section-head, .report-fields > label, .report-submit-row > *, .report-error, .staff-topbar, .command-context > *, .notice-banner, .page-title > *, .intel-dashboard-heading > *, .welcome-line > *, .stats-grid > .stat-card, .dashboard-grid > .panel-card, .list-toolbar, .filter-panel > *, .table-summary > *, .table-panel, .pagination > *, .notification-panel, .notification-item, .settings-grid > .settings-card, .settings-action, .staff-footer > *, .public-footer > *, .empty-state, .global-notice'
      )
      targets.forEach((element, index) => {
        gsap.fromTo(element,
          { autoAlpha: 0, y: 22 },
          {
            autoAlpha: 1,
            y: 0,
            clearProps: 'transform',
            duration: 0.64,
            delay: Math.min(index % 8, 7) * 0.035,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: element,
              start: 'top 91%',
              once: true,
            },
          }
        )
      })
      gsap.utils.toArray('.holo-card img, .parallax-image').forEach(image => {
        gsap.fromTo(image, { yPercent: -4 }, {
          yPercent: 4,
          ease: 'none',
          scrollTrigger: {
            trigger: image.closest('.command-side, .parallax-frame, .holo-card') || image,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7,
          },
        })
      })
      ScrollTrigger.refresh()
    })
    return () => ctx.revert()
  }, [page, session?.access_token])


  useEffect(()=>{loadFieldOptions()},[])

  useEffect(()=>{
    if(!session?.access_token)return
    if(['dashboard','activities','notifications'].includes(page))loadReports()
    if(page==='roblox-verification')loadRobloxVerification()
    if(role==='admin'&&page==='members')loadMembers()
    if(role==='admin'&&page==='staff')loadStaffAccounts()
    if(role==='admin'&&page==='audit')loadAuditLogs()
  },[page,session?.access_token,role])

  useEffect(() => {
    if (!session?.access_token || page !== 'attendance-admin') return
    loadAttendance()
    const timer = window.setInterval(loadAttendance, 15000)
    return () => window.clearInterval(timer)
  }, [page, session?.access_token])

  async function loadReports() {
    setLoading(true)
    setNotice('')
    try {
      const rows = await api('/rest/v1/daily_activities?select=id,member_id,discord_name,roblox_name,roblox_profile_url,rank,position,branch,division,activity_date,category,description,status,created_at,division_reviewed_by,division_reviewed_at,division_note,admin_reviewed_by,admin_reviewed_at,admin_note&order=created_at.desc', { token: session.access_token })
      setReports(rows || [])
    } catch (error) { setNotice(error.message) }
    finally { setLoading(false) }
  }

  async function loadAttendance(){
    setAttendanceLoading(true)
    try {
      const rows = await api('/rest/v1/web_attendance?select=id,attendance_date,discord_name,roblox_name,roblox_profile_url,status,submitted_at,discord_notified_at,notification_error&order=submitted_at.desc&limit=1000', { token: session.access_token })
      setAttendanceRecords(rows || [])
    } catch (error) { setNotice(error.message) }
    finally { setAttendanceLoading(false) }
  }

  async function loadMembers(){try{setMembers(await api('/rest/v1/members?select=*&order=created_at.desc',{token:session.access_token})||[])}catch(e){setNotice(e.message)}}
  async function loadFieldOptions(){try{const rows=await api('/rest/v1/personnel_field_options?select=field_key,options');setFieldOptions(old=>({...old,...Object.fromEntries((rows||[]).map(row=>[row.field_key,row.field_key==='branch'&&(row.options||[]).some(value=>/^TNI\s/i.test(value))?REGION_OPTIONS:(row.options||[])]))}))}catch(e){setNotice(e.message)}}
  async function saveFieldOptions(fieldKey,options){await api('/rest/v1/personnel_field_options?field_key=eq.'+encodeURIComponent(fieldKey),{method:'PATCH',token:session.access_token,body:{options}});setFieldOptions(old=>({...old,[fieldKey]:options}));setNotice('Pilihan '+({branch:'Wilayah',division:'Divisi',rank:'Peran',position:'Jabatan'}[fieldKey])+' berhasil diperbarui.')}
  async function loadStaffAccounts(){try{setStaffAccounts(await api('/rest/v1/staff_accounts?select=id,user_id,staff_name,role,branch,created_at&order=created_at.desc',{token:session.access_token})||[])}catch(e){setNotice(e.message)}}
  async function loadAuditLogs(){try{setAuditLogs(await api('/rest/v1/audit_logs?select=*&order=created_at.desc&limit=150',{token:session.access_token})||[])}catch(e){setNotice(e.message)}}
  async function loadRobloxVerification(){
    if(!session?.access_token)return
    setVerificationLoading(true)
    setGroupBindingsLoading(true)
    setNotice('')
    const headers={apikey:SUPABASE_KEY,Authorization:'Bearer '+session.access_token}
    const [verificationResult,groupResult]=await Promise.allSettled([
      fetch(SUPABASE_URL+'/functions/v1/roblox-verification-dashboard',{headers}),
      fetch(SUPABASE_URL+'/functions/v1/roblox-group-bindings',{headers})
    ])
    const errors=[]
    try{
      if(verificationResult.status!=='fulfilled')throw verificationResult.reason
      const response=verificationResult.value
      const data=await response.json().catch(()=>null)
      if(!response.ok)throw new Error(data?.error||'Data Linked Accounts gagal dimuat.')
      if(!Array.isArray(data?.accounts))throw new Error('Format data Linked Accounts dari server tidak valid.')
      setVerificationData(data)
    }catch(e){errors.push(e.message||'Linked Accounts gagal dimuat.')}
    finally{setVerificationLoading(false)}
    try{
      if(groupResult.status!=='fulfilled')throw groupResult.reason
      const response=groupResult.value
      const data=await response.json().catch(()=>null)
      if(!response.ok)throw new Error(data?.error||'Data Group Bind gagal dimuat.')
      if(!Array.isArray(data?.groups))throw new Error('Format data Group Bind dari server tidak valid.')
      setGroupBindingsData(data.groups)
      if(data.warning)errors.push('Group Bind: '+data.warning)
    }catch(e){setGroupBindingsData([]);errors.push(e.message||'Group Bind gagal dimuat.')}
    finally{setGroupBindingsLoading(false)}
    if(errors.length)setNotice(errors.join(' | '))
  }
  async function syncRobloxAccount(discordUserId){
    setVerificationBusy(discordUserId);setNotice('')
    try{
      const response=await fetch(SUPABASE_URL+'/functions/v1/roblox-verification-dashboard',{method:'POST',headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'sync',discord_user_id:discordUserId})})
      const data=await response.json().catch(()=>null)
      if(!response.ok)throw new Error(data?.error||'Sinkronisasi role gagal.')
      setNotice('Role Discord berhasil diperiksa dan disinkronkan.')
      await loadRobloxVerification()
    }catch(e){setNotice(e.message)}finally{setVerificationBusy('')}
  }
  async function saveMember(member,id){await api(id?'/rest/v1/members?id=eq.'+id:'/rest/v1/members',{method:id?'PATCH':'POST',token:session.access_token,body:member});await loadMembers();setNotice(id?'Data pengguna diperbarui.':'Pengguna berhasil ditambahkan.')}
  async function removeMember(id){if(!window.confirm('Hapus data pengguna ini?'))return;try{await api('/rest/v1/members?id=eq.'+id,{method:'DELETE',token:session.access_token});await loadMembers();setNotice('Data pengguna dihapus.')}catch(e){setNotice(e.message)}}
  async function manageStaff(payload){const response=await fetch(SUPABASE_URL+'/functions/v1/manage-staff',{method:'POST',headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json().catch(()=>null);if(!response.ok)throw new Error(data?.error||'Pengelolaan akun Staff gagal.');await loadStaffAccounts();await loadAuditLogs();return data}

  async function signIn(emailRaw, password) {
    loginGate()
    const email = clean(emailRaw, 254).toLowerCase()
    if (!isEmail(email) || !password || password.length > 256) { loginFail(); throw new Error('Email atau kata sandi tidak valid.') }
    let data
    try { data = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }) }
    catch (err) { if (err instanceof TypeError) throw err; loginFail(); throw new Error('Email atau kata sandi salah.', { cause: err }) }
    if (!['admin', 'staff', 'head_of_division', 'operator'].includes(data?.user?.app_metadata?.role)) {
      await fetch(SUPABASE_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + data.access_token } })
      loginFail()
      throw new Error('Akun ini belum memiliki akses Panel Staff.')
    }
    loginOk()
    setSession(data)
    setLoginOpen(false)
    setPage(data?.user?.app_metadata?.role === 'operator' ? 'recruitment-admin' : 'dashboard')
    setNotice('Login berhasil. Selamat bertugas.')
  }

  async function reviewReport(id,decision,note){
    try{const result=await api('/rest/v1/rpc/review_daily_activity',{method:'POST',token:session.access_token,body:{p_report_id:id,p_decision:decision,p_note:note||null}})
      if(result?.code!=='OK')throw new Error(result?.code==='FORBIDDEN'?'Akun ini tidak memiliki izin untuk memproses laporan tersebut.':'Pemeriksaan laporan gagal.')
      setDetail(null);await loadReports();setNotice(decision==='forward'?'Laporan diteruskan ke Admin.':decision==='approve'?'Laporan disetujui Admin.':'Laporan ditolak.')
    }catch(e){setNotice(e.message)}
  }

  async function deleteReport(id) {
    if (role !== 'admin' || !window.confirm('Hapus laporan ini secara permanen?')) return
    try {
      await api('/rest/v1/daily_activities?id=eq.' + id, { method: 'DELETE', token: session.access_token })
      setReports(items => items.filter(item => item.id !== id))
      setDetail(null)
      setNotice('Laporan berhasil dihapus.')
    } catch (error) { setNotice(error.message) }
  }

  function logout() {
    if (session?.access_token) fetch(SUPABASE_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token } }).catch(() => {})
    setSession(null); setReports([]); setPage('home'); setNotice('Anda telah keluar dari Panel Staff.')
  }

  const openStaff = target => {
    if(!session){setLoginOpen(true);return}
    if(role==='operator' && target==='dashboard'){setPage('recruitment-admin');return}
    if(['members','staff','audit'].includes(target)&&role!=='admin'){setNotice('Halaman ini hanya dapat diakses Admin.');return}
    setPage(target)
  }

  return <MotionConfig reducedMotion="user"><motion.main className="portal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, ease: "easeOut" }}>
      <button type="button" className="mode3d-toggle" aria-pressed={mode3d} aria-label="Ganti Mode 3D" onClick={() => setMode3d(v => !v)}><i aria-hidden="true" />MODE 3D<b>{mode3d ? 'ON' : 'OFF'}</b></button>
    <AnimatePresence>{showIntro && <motion.section className="military-loading-screen" aria-label="Indonesian Activities loading screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, filter: 'blur(7px)', scale: 1.015 }} transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}>
      <div className="loading-grid"></div><div className="loading-topline"><span>INDONESIAN ACTIVITIES / DAILY ACTIVITIES</span><span>SYSTEM INITIALIZATION / 01</span></div>
      <div className="loading-center">
        <div className="loading-insignia"><img className="loading-logo" src={logoUrl} alt="Lambang Indonesian Activities" draggable="false" /></div>
        <div className="loading-kicker">INDONESIAN ACTIVITIES MANAGEMENT SYSTEM</div>
        <h1>DAILY<br/><span>ACTIVITIES</span></h1>
        <p>PORTAL PENCATATAN AKTIVITAS HARIAN</p>
        <div className="loading-progress-label"><span>{introReady ? 'INITIALIZATION COMPLETE' : 'MENYIAPKAN SISTEM'}</span><b>{introReady ? '100%' : introPct + '%'}</b></div>
        <div className="loading-progress"><i className={introReady ? 'complete' : ''} style={{ width: (introReady ? 100 : introPct) + '%' }}></i></div>
        <button className="loading-continue" onClick={() => setShowIntro(false)}>{introReady ? 'MASUK' : 'LEWATI'}</button>
        {!introReady && <small className="loading-wait">MOHON TUNGGU, SISTEM SEDANG DISIAPKAN</small>}
      </div>
      <div className="loading-bottomline"><span>ACTIVITY REPORTING SYSTEM</span><span>EST. 2026</span><span>SYS / 001</span></div>
    </motion.section>}</AnimatePresence>
    {!session || !['dashboard','members','activities','attendance-admin','notifications','settings','staff','audit','recruitment-admin','roblox-verification'].includes(page) ? <>
      <div className="top-strip intelligence-strip"><span>INDONESIAN ACTIVITIES</span><span><i className="signal-dot" /> SISTEM PELAPORAN AKTIVITAS <b>SYS.01</b></span></div>
      <header className="public-nav intelligence-nav">
        <button className="brand" onClick={() => { setPage('home'); setMobileMenuOpen(false) }} aria-label="INDONESIAN ACTIVITIES - Beranda"><span className="brand-mark"><img className="nav-mabes-logo" src={logoUrl} alt="Lambang" /></span><span><strong>INDONESIAN</strong><small>ACTIVITIES</small></span></button>
        <button className="mobile-nav-toggle" type="button" aria-label={mobileMenuOpen ? "Tutup navigasi" : "Buka navigasi"} aria-expanded={mobileMenuOpen} aria-controls="public-navigation" onClick={() => setMobileMenuOpen(value => !value)}><span></span><span></span><span></span></button>
        <nav id="public-navigation" className={mobileMenuOpen ? 'is-open' : ''} aria-label="Navigasi utama">
          <button className={page === 'home' ? 'active' : ''} onClick={() => { setPage('home'); setMobileMenuOpen(false) }}>BERANDA</button>
          <button className={page === 'attendance' ? 'active' : ''} onClick={() => { setPage('attendance'); setMobileMenuOpen(false) }}>CEK STATUS</button>
          <button className={page === 'daily' ? 'active' : ''} onClick={() => { setPage('daily'); setMobileMenuOpen(false) }}>DAILY ACTIVITIES</button>
          <button className={page === 'recruitment' ? 'active' : ''} onClick={() => { setPage('recruitment'); setMobileMenuOpen(false) }}>REKRUTMEN</button>
          <button className={page === 'official' ? 'active' : ''} onClick={() => { setPage('official'); setMobileMenuOpen(false) }}>PENDAFTARAN JABATAN</button>
          <button className="nav-login" onClick={() => { setMobileMenuOpen(false); openStaff('dashboard') }}>LOGIN STAFF</button>
        </nav>
      </header>
      <AnimatePresence mode="wait" initial={false}><motion.div key={page} className="route-transition" initial={{ opacity: 0, y: 26, scale: 0.985, filter: 'blur(12px)' }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -14, scale: 1.012, filter: 'blur(9px)' }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
        {page === 'roblox-connect' && <RobloxConnectPage />}
        {page === 'home' && <StrategicHome onStart={() => setPage('daily')} onNavigate={setPage} onStaff={() => openStaff('dashboard')} session={session} />}
        {page === 'attendance' && <StatusCheck api={api} />}
         {page === 'daily' && <DailyForm onSuccess={message => { setNotice(message); setPage('home') }} />}
        {page === 'recruitment' && <Recruitment mode="public" />}
        {page === 'official' && <OfficialRegistration options={fieldOptions} />}
      </motion.div></AnimatePresence>
      <footer className="public-footer"><strong>INDONESIAN ACTIVITIES / DAILY ACTIVITIES</strong><span>2026 / SISTEM PENCATATAN AKTIVITAS HARIAN</span></footer>
    </> : <div className={`staff-shell${sidebarShut ? " sidebar-collapsed" : ""}`}>
      <SidebarCtx.Provider value={sidebarShut}><motion.aside className="sidebar intelligence-sidebar" initial={false} animate={isDesktop ? { width: sidebarShut ? 76 : 250 } : undefined} transition={SIDEBAR_SPRING}><div className="sidebar-classification"><SideText collapsed={sidebarShut} className="classification-full">INDONESIAN ACTIVITIES</SideText><span className="classification-status">{sidebarShut ? "ON" : "ONLINE"}</span></div>
        <button className="sidebar-toggle" type="button" aria-label={sidebarShut ? "Buka sidebar" : "Sembunyikan sidebar"} aria-expanded={!sidebarShut} onClick={() => setSidebarCollapsed(value => !value)}><motion.span className="sidebar-toggle-symbol" aria-hidden="true" initial={false} animate={{ rotate: sidebarShut ? 180 : 0 }} transition={SIDEBAR_SPRING}>‹</motion.span><span className="sidebar-toggle-label">{sidebarShut ? "BUKA MENU" : "SEMBUNYIKAN MENU"}</span></button>
        <button className="side-brand" onClick={() => setPage(role==='operator'?'recruitment-admin':'dashboard')}><span className="brand-mark"><HoloCard image={logoUrl} alt="Lambang Indonesian Activities" width={40} height={40} radius={0} tiltMax={14} idle shadow /></span><SideText collapsed={sidebarShut} className="side-brand-text"><b>INDONESIAN</b><small>ACTIVITY CENTER</small></SideText></button>
        <nav className="sidebar-nav" aria-label="Menu panel"><SideCaption>WORKSPACE</SideCaption>
        {role!=='operator'&&<><SideLink icon="dashboard" label="Dashboard" active={page==='dashboard'} onClick={()=>setPage('dashboard')}/>
        <SideLink icon="activity" label="Daily Activities" active={page==='activities'} onClick={()=>setPage('activities')}/>
         <SideLink icon="audit" label="Absensi Website" active={page==='attendance-admin'} onClick={()=>setPage('attendance-admin')}/>
         <SideLink icon="users" label="Roblox Verification" active={page==='roblox-verification'} onClick={()=>setPage('roblox-verification')}/></>}
        {(role==='admin'||role==='operator')&&<SideLink icon="staff" label="Rekrutmen" active={page==='recruitment-admin'} onClick={()=>setPage('recruitment-admin')}/> }
        {role!=='operator'&&<SideLink icon="bell" label="Notifikasi" active={page==='notifications'} count={reports.filter(x=>role==='head_of_division'?x.status==='pending_division':role==='admin'?['pending_division','pending_admin'].includes(x.status):false).length} onClick={()=>setPage('notifications')}/>}
        {role==='admin'&&<><SideCaption>ADMINISTRASI</SideCaption><SideLink icon="staff" label="Kelola Staff" active={page==='staff'} onClick={()=>setPage('staff')}/><SideLink icon="audit" label="Audit Log" active={page==='audit'} onClick={()=>setPage('audit')}/></>}
        <SideCaption bottom>PREFERENSI</SideCaption><SideLink icon="settings" label="Pengaturan" active={page==='settings'} onClick={()=>setPage('settings')}/>
        </nav><div className="sidebar-bottom"><div className="profile-mini"><span className="avatar">{staffName.slice(0,1).toUpperCase()}</span><SideText collapsed={sidebarShut} display="grid" className="profile-identity"><b title={staffName}>{staffName}</b><small>{role==='admin'?'Administrator':role==='operator'?'Pengelola Rekrutmen':role==='head_of_division'?'Koordinator Area':'Staff'}</small></SideText><motion.span className="online-dot" aria-label="Status online" initial={false} animate={sidebarShut ? { opacity: 0, scale: 0 } : { opacity: 1, scale: 1 }} transition={LABEL_SPRING} /></div><button className="logout-link" onClick={logout}><SideText collapsed={sidebarShut} className="logout-full-label">Keluar dari panel</SideText><span className="logout-short-label">KELUAR</span></button></div>
      </motion.aside></SidebarCtx.Provider>
      <section className="staff-main intelligence-main">
        <header className="staff-topbar intelligence-topbar"><div className="breadcrumb">INDONESIAN ACTIVITIES <span>/</span> {page==='dashboard'?'Dashboard':page==='members'?'Data Pengguna':page==='activities'?'Daily Activities':page==='attendance-admin'?'Absensi Website':page==='notifications'?'Notifikasi':page==='staff'?'Kelola Staff':page==='audit'?'Audit Log':page==='roblox-verification'?'Roblox Verification':page==='recruitment-admin'?'Rekrutmen':'Pengaturan'}</div><div className="topbar-right"><span className="system-status"><i /> SISTEM AKTIF</span><span className="top-avatar">{staffName.slice(0,1).toUpperCase()}</span></div></header>
        <div className="staff-content intelligence-content"><div className="command-context"><span>AKTIVITAS TERKINI</span><span>PELAPORAN AKTIVITAS</span><span>SISTEM AKTIF</span></div>
          {notice && <div className="notice-banner" role="status" aria-live="polite"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Tutup">×</button></div>}
          {loading && <div className="data-skeleton" role="status" aria-label="Memuat data"><div className="skeleton-stat-row"><i/><i/><i/><i/></div><div className="skeleton-table"><i/><i/><i/><i/></div></div>}
          <AnimatePresence mode="wait" initial={false}><motion.div key={page} className="route-transition" initial={{ opacity: 0, y: 26, scale: 0.985, filter: 'blur(12px)' }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -14, scale: 1.012, filter: 'blur(9px)' }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            {page === 'dashboard' && <Dashboard reports={reports} onNavigate={setPage} onOpen={setDetail} onRefresh={loadReports} />}
            {page==='roblox-verification'&&role!=='operator'&&<RobloxDashboard session={session} data={verificationData} loading={verificationLoading} busy={verificationBusy} groupData={groupBindingsData} groupLoading={groupBindingsLoading} onRefresh={loadRobloxVerification} onRefreshGroups={loadRobloxVerification} onSync={syncRobloxAccount}/ >}
            {page==='members'&&role==='admin'&&<Members members={members} fieldOptions={fieldOptions} onSave={saveMember} onDelete={removeMember} onRefresh={loadMembers}/>}
            {page==='staff'&&role==='admin'&&<StaffManagement accounts={staffAccounts} onCreate={payload=>manageStaff({action:'create',...payload})} onRemove={user_id=>manageStaff({action:'remove',user_id})} onRefresh={loadStaffAccounts}/>}
            {page==='audit'&&role==='admin'&&<AuditLogs logs={auditLogs} onRefresh={loadAuditLogs}/>}
            {page==='recruitment-admin'&&(role==='admin'||role==='operator')&&<Recruitment mode="staff" token={session.access_token}/> }
            {page==='activities'&&<Activities reports={reports} onOpen={setDetail} onRefresh={loadReports}/>}
             {page==='attendance-admin'&&role!=='operator'&&<AttendanceRecords records={attendanceRecords} loading={attendanceLoading} onRefresh={loadAttendance}/>}
            {page==='notifications'&&<Notifications reports={reports} onOpen={setDetail} role={role}/>}
            {page==='settings'&&<Settings staffName={staffName} role={role} email={session?.user?.email} fieldOptions={fieldOptions} onSaveFieldOptions={saveFieldOptions} onRefresh={loadReports} onLogout={logout}/>}
          </motion.div></AnimatePresence>
          <div className="staff-footer"><span>INDONESIAN ACTIVITIES MANAGEMENT SYSTEM</span><span>2026 / INDONESIAN ACTIVITIES</span></div>
        </div>
      </section>
      <AnimatePresence>{detail&&<ReportDetail report={detail} role={role} onClose={()=>setDetail(null)} onReview={reviewReport} onDelete={deleteReport}/>}</AnimatePresence>
    </div>}
    {notice && !session && <div className="global-notice" role="status" aria-live="polite">{notice}<button onClick={() => setNotice('')} aria-label="Tutup">×</button></div>}
    <AnimatePresence>{loginOpen && <LoginModal onClose={() => setLoginOpen(false)} onLogin={signIn} />}</AnimatePresence>
  </motion.main></MotionConfig>
}

const SIDEBAR_SPRING = { type: 'spring', stiffness: 260, damping: 30, mass: 0.9 }
const LABEL_SPRING = { type: 'spring', stiffness: 320, damping: 34 }
const SidebarCtx = createContext(false)

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = event => setMatches(event.matches)
    setMatches(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches
}

// Teks sidebar: menyempit + memudar dengan spring saat sidebar ditutup
function SideText({ collapsed, className, display = 'block', children }) {
  return <motion.span className={className} initial={false} animate={collapsed ? { opacity: 0, maxWidth: 0, x: -10 } : { opacity: 1, maxWidth: 220, x: 0 }} transition={LABEL_SPRING} style={{ display, overflow: 'hidden', whiteSpace: 'nowrap' }}>{children}</motion.span>
}

function SideCaption({ bottom, children }) {
  const collapsed = useContext(SidebarCtx)
  return <motion.div className="side-caption-wrap" initial={false} animate={collapsed ? { height: 0, opacity: 0 } : { height: 'auto', opacity: 1 }} transition={LABEL_SPRING} style={{ overflow: 'hidden' }}><div className={'side-caption' + (bottom ? ' side-caption-bottom' : '')}>{children}</div></motion.div>
}



// Aset hasil bundling Vite sudah memuat base (mis. /tni-activities/assets/..); jangan ditambah dua kali.
function assetUrl(image) {
  const base = import.meta.env.BASE_URL
  return image.startsWith('/') && !image.startsWith(base) ? `${base}${image.slice(1)}` : image
}

function HoloCard({ image, alt, width = 148, height = width }) {
  return <span className="holo-card mabes-logo" style={{ '--holo-width': `${width}px`, '--holo-height': `${height}px` }}>
    <img className="mabes-logo-spin" src={assetUrl(image)} alt={alt} draggable="false" onError={event => { event.currentTarget.style.display = "none" }} />
  </span>
}

function DailyForm({ onSuccess }) {
  const [form,setForm]=useState({discord_name:'',roblox_name:'',roblox_profile_url:'',activity_date:today(),category:'',description:''})
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const set=(key,value)=>setForm(old=>({...old,[key]:value}))
  async function submit(event){
    event.preventDefault()
    setBusy(true);setError('')
    try{
      const result=await api('/rest/v1/rpc/submit_daily_activity',{method:'POST',body:{
        p_discord_name:form.discord_name.trim(),p_roblox_name:form.roblox_name.trim(),
        p_roblox_profile_url:form.roblox_profile_url.trim(),p_activity_date:form.activity_date,
        p_category:form.category,p_description:form.description.trim()
      }})
            if(result?.code==='RATE_LIMITED')throw new Error('Laporan dengan identitas Discord dan Roblox ini sudah diterima. Pengiriman dibuka kembali setiap pukul 06.00 WIB.')
      if(result?.code==='INVALID_INPUT')throw new Error('Periksa kembali data. Link profil harus berupa URL profil Roblox yang valid.')
      if(result?.code!=='OK')throw new Error('Laporan belum dapat dikirim. Periksa kembali data yang diisi.')
      setForm({discord_name:'',roblox_name:'',roblox_profile_url:'',activity_date:today(),category:'',description:''})
      onSuccess('Laporan berhasil dikirim dan tercatat di Panel Staff.')
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <main className="report-workspace"><div className="report-breadcrumb"><span>INDONESIAN ACTIVITIES</span><b>/</b><span>DAILY ACTIVITIES</span><b>/</b><strong>FORMULIR LAPORAN</strong></div><div className="report-layout">
    <aside className="report-rail"><div className="report-rail-tag"><span>PUBLIC PORTAL</span><span>01-A</span></div><div className="report-rail-title">DAILY<br/>ACTIVITY<br/><em>REPORT.</em></div><p>Formulir terbuka untuk siapa saja yang ingin mengirim laporan aktivitas.</p><div className="report-steps"><div className="report-step active"><span>01</span><div><b>IDENTITAS PELAPOR</b><small>Isi identitas akun yang digunakan</small></div></div><div className="report-step active"><span>02</span><div><b>DETAIL AKTIVITAS</b><small>Tanggal dan uraian kegiatan</small></div></div><div className="report-step"><span>03</span><div><b>PENGIRIMAN</b><small>Laporan masuk ke Panel Staff</small></div></div></div><div className="report-rail-foot"><span>DOCUMENT TYPE</span><b>ACTIVITY REPORT</b><span>ACCESS LEVEL</span><b>PUBLIC SUBMISSION</b></div></aside>
    <section className="report-main"><header className="report-main-header"><div><span>INDONESIAN ACTIVITIES / REPORTING</span><h1>Formulir aktivitas</h1><p>Siapa saja dapat mengirim laporan tanpa harus terdaftar sebagai pengguna terlebih dahulu.</p></div><div className="report-form-number"><small>FORM</small><b>01</b><span>DAILY</span></div></header>
      <form className="report-form-new" onSubmit={submit} noValidate>
        <div className="report-section-head"><span>01</span><div><b>IDENTITAS PELAPOR</b><small>Masukkan identitas akun yang digunakan</small></div><i>REQUIRED</i></div>
        <div className="report-fields report-identity-fields">
          <label>NAMA DISCORD<input required maxLength={64} autoComplete="nickname" value={form.discord_name} onChange={e=>set('discord_name',e.target.value)} placeholder="Masukkan nama Discord"/></label>
          <label>NAMA ROBLOX<input required maxLength={32} value={form.roblox_name} onChange={e=>set('roblox_name',e.target.value)} placeholder="Masukkan username Roblox"/></label>
          <label className="report-description">LINK PROFILE ROBLOX<input required type="url" maxLength={300} value={form.roblox_profile_url} onChange={e=>set('roblox_profile_url',e.target.value)} placeholder="https://www.roblox.com/users/123456789/profile"/><small>Gunakan tautan profil Roblox milik akun yang dilaporkan.</small></label>
        </div>
        <div className="report-section-head report-section-second"><span>02</span><div><b>DETAIL AKTIVITAS</b><small>Isi tanggal, kegiatan, dan uraian pelaksanaan</small></div><i>REQUIRED</i></div>
        <div className="report-fields report-fields-detail">
          <label className="identity-date-field">TANGGAL PELAKSANAAN AKTIVITAS<input required type="date" max={today()} value={form.activity_date} onChange={e=>set('activity_date',e.target.value)} /><small>Tanggal kegiatan benar-benar dilaksanakan.</small></label>
          <label>KEGIATAN / KATEGORI<select required value={form.category} onChange={e=>set('category',e.target.value)}><option value="">Pilih kategori kegiatan</option><option>Latihan</option><option>Operasional</option><option>Administrasi</option><option>Apel / Upacara</option><option>Aktivitas Lainnya</option><option>Lainnya</option></select></label>
          <label className="report-description">DESKRIPSI KEGIATAN<textarea required rows="6" maxLength={2000} value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Tuliskan rincian aktivitas, lokasi kegiatan, dan hasil yang dicapai..."/><small className="field-counter" aria-live="polite">{form.description.length}/2000 KARAKTER</small></label>
        </div>
        {error&&<p className="report-error" role="alert">{error}</p>}
        <div className="report-submit-row"><div className="report-submit-info"><div className="report-submit-copy"><strong>BATAS PENGIRIMAN</strong><span>Satu laporan untuk kombinasi nama Discord dan Roblox setiap periode 06.00–05.59 WIB. Reset otomatis pukul 06.00 WIB.</span></div></div><button disabled={busy||!form.discord_name.trim()||!form.roblox_name.trim()||!form.roblox_profile_url.trim()||!form.category||!form.description.trim()}>{busy?'MENGIRIM LAPORAN...':'KIRIM LAPORAN'}</button></div>
      </form>
    </section></div></main>
}


function SideLink({ icon, label, active, count, onClick }) {
  const collapsed = useContext(SidebarCtx)
  const paths = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.4" /><rect x="14" y="3" width="7" height="7" rx="1.4" /><rect x="3" y="14" width="7" height="7" rx="1.4" /><rect x="14" y="14" width="7" height="7" rx="1.4" /></>,
    users: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 11a3.5 3.5 0 0 0 0-7M21 20v-1.5a4 4 0 0 0-3-3.87" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    staff: <><circle cx="12" cy="8" r="3.2"/><path d="M5 21v-1.5a7 7 0 0 1 14 0V21"/></>,
    audit: <><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="8" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="10" cy="19" r="1"/></>,
    settings: <><circle cx="13" cy="13" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.09-.03a1.7 1.7 0 0 0-1.83.34 1.7 1.7 0 0 0-.58 1.3V22h-3.4v-.1a1.7 1.7 0 0 0-1.13-1.6 1.7 1.7 0 0 0-1.83.34l-.08.06-2.95-1.7.04-.1a1.7 1.7 0 0 0-.34-1.82 1.7 1.7 0 0 0-1.3-.58H4.5v-3.4h.1a1.7 1.7 0 0 0 1.6-1.13 1.7 1.7 0 0 0-.34-1.83l-.06-.08 1.7-2.95.1.04a1.7 1.7 0 0 0 1.82-.34 1.7 1.7 0 0 0 .58-1.3V5.5h3.4v.1a1.7 1.7 0 0 0 1.13 1.6 1.7 1.7 0 0 0 1.83-.34l.08-.06 2.95 1.7-.04.1a1.7 1.7 0 0 0 .34 1.82 1.7 1.7 0 0 0 1.3.58h.1v3.4h-.1a1.7 1.7 0 0 0-1.6 1.13Z" /></>
  }
  return <motion.button title={label} whileTap={{ scale: 0.985 }} transition={{ type: "spring", stiffness: 360, damping: 26 }} className={'side-link ' + (active ? 'active selected' : '')} onClick={onClick} aria-current={active ? 'page' : undefined}>{active && <motion.i layoutId="side-active" className="side-active-bg" aria-hidden="true" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}<span className={"side-icon " + (icon === "settings" ? "settings-side-icon" : "")} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[icon]}</svg></span><SideText collapsed={collapsed} className="side-label">{label}</SideText>{count > 0 && <small>{count > 99 ? '99+' : count}</small>}</motion.button>
}

function PageTitle({ eyebrow, title, description, action }) {
  return <motion.div className="page-title" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</motion.div>
}


function RobloxVerificationDashboard({data,loading,busy,role,onRefresh,onSync}) {
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('all')
  const accounts=data?.accounts||[]
  const summary=data?.summary||{}
  const statusLabel={
    synced:'Sesuai',
    role_mismatch:'Role berbeda',
    not_in_bound_group:'Tidak di group terikat',
    discord_member_missing:'Tidak di server Discord',
    roblox_profile_unavailable:'Profil Roblox tidak tersedia',
    roblox_membership_unavailable:'Data keanggotaan Roblox tidak tersedia'
  }
  const filtered=accounts.filter(account=>{
    const haystack=[account.discord_username,account.discord_display_name,account.discord_user_id,account.roblox_username,account.roblox_display_name,account.roblox_user_id,...(account.groups||[]).map(group=>group.rank_name+' '+group.group_name)].join(' ').toLowerCase()
    const matchQuery=haystack.includes(query.trim().toLowerCase())
    const matchFilter=filter==='all'||(filter==='synced'&&account.status==='synced')||(filter==='issues'&&account.status!=='synced')
    return matchQuery&&matchFilter
  })
  return <div className="roblox-verification-page">
    <PageTitle eyebrow="IDENTITAS / GROUP SYNCHRONIZATION" title="Roblox Verification" description="Pantau akun Discord yang tertaut, identitas Roblox, pangkat grup, serta kecocokan role Discord." action={<button className="outline-button" onClick={onRefresh} disabled={loading}>{loading?'MEMERIKSA...':'PERBARUI DATA'}</button>}/>
    <div className="roblox-verification-stats">
      <div className="roblox-v-stat"><span>AKUN TERTAUT</span><b>{summary.total??accounts.length}</b><small>Terdaftar melalui /verify</small></div>
      <div className="roblox-v-stat"><span>ROLE SESUAI</span><b>{summary.synced??0}</b><small>Role Discord cocok dengan rank grup</small></div>
      <div className="roblox-v-stat"><span>PERLU DIPERIKSA</span><b>{(summary.mismatch??0)+(summary.unavailable??0)+(summary.not_in_group??0)}</b><small>Perbedaan atau data tidak tersedia</small></div>
      <div className="roblox-v-stat"><span>ROLE BERBEDA</span><b>{summary.mismatch??0}</b><small>Perlu sinkronisasi</small></div>
    </div>
    <section className="roblox-v-panel">
      <div className="roblox-v-toolbar">
        <div><span className="roblox-v-kicker">DATABASE AKUN</span><h3>Daftar akun terhubung</h3><p>Identitas diambil dari ID akun yang tersimpan saat /verify, bukan pencocokan nama saja.</p></div>
        <div className="roblox-v-controls"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari Discord, Roblox, ID, atau pangkat..."/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Semua akun</option><option value="synced">Role sesuai</option><option value="issues">Perlu diperiksa</option></select></div>
      </div>
      {loading&&!accounts.length?<div className="roblox-v-empty">Mengambil data akun Discord dan Roblox...</div>:filtered.length===0?<div className="roblox-v-empty">{accounts.length?'Tidak ada akun yang cocok dengan pencarian.':'Belum ada akun Roblox yang tertaut melalui /verify.'}</div>:
      <div className="roblox-v-table-wrap"><table className="roblox-v-table"><thead><tr><th>AKUN DISCORD</th><th>AKUN ROBLOX</th><th>PANGKAT GRUP</th><th>ROLE DISCORD</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>
        {filtered.map(account=><tr key={account.discord_user_id}>
          <td><div className="roblox-v-identity">{account.discord_avatar_url?<img src={account.discord_avatar_url} alt="" loading="lazy"/>:<span className="roblox-v-avatar">{(account.discord_display_name||'D').slice(0,1).toUpperCase()}</span>}<span><b>{account.discord_display_name}</b><small>{account.discord_username} · {account.discord_user_id}</small></span></div></td>
          <td><a className="roblox-v-identity roblox-v-link" href={account.roblox_profile_url} target="_blank" rel="noreferrer">{account.roblox_avatar_url?<img src={account.roblox_avatar_url} alt="" loading="lazy"/>:<span className="roblox-v-avatar">R</span>}<span><b>{account.roblox_display_name}</b><small>@{account.roblox_username} · {account.roblox_user_id}</small></span></a></td>
          <td><div className="roblox-v-role-list">{(account.groups||[]).length?(account.groups||[]).map(group=><span key={group.group_id}><b>{group.rank_name}</b><small>{group.group_name} · Rank {group.rank}</small></span>):<small>Belum terdeteksi</small>}</div></td>
          <td><div className="roblox-v-role-list">{(account.actual_roles||[]).length?(account.actual_roles||[]).map(item=><span key={item.id}>{item.name}</span>):<small>Tidak ada role terikat</small>}<small className="roblox-v-expected">Target: {(account.expected_roles||[]).map(item=>item.name).join(', ')||'Belum tersedia'}</small></div></td>
          <td><span className={'roblox-v-status '+(account.status==='synced'?'is-good':'is-alert')}>{statusLabel[account.status]||'Perlu diperiksa'}</span><small className="roblox-v-date">Sinkron: {account.last_synced_at?new Date(account.last_synced_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'Belum pernah'}</small></td>
          <td>{role==='admin'?<button className="roblox-v-sync" disabled={!!busy} onClick={()=>onSync(account.discord_user_id)}>{busy===account.discord_user_id?'MENYINKRONKAN...':'SYNC ROLE'}</button>:<span className="roblox-v-readonly">READ ONLY</span>}</td>
        </tr>)}
      </tbody></table></div>}
      <div className="roblox-v-footer"><span>MENAMPILKAN {filtered.length} DARI {accounts.length} AKUN</span><span>DATA DARI DISCORD API · ROBLOX GROUPS API</span></div>
    </section>
    <p className="roblox-v-note">Dashboard membaca akun yang sudah ditautkan oleh /verify. Pemeriksaan ini membandingkan keanggotaan grup dan role server saat ini; bukan bukti kepemilikan akun di luar proses /verify yang tersedia.</p>
  </div>
}

function Dashboard({ reports, onNavigate, onOpen, onRefresh }) {
  const pending = reports.filter(x => ['pending_division','pending_admin'].includes(x.status)).length
  const reviewed = reports.filter(x => x.status === 'approved').length
  const rejected = reports.filter(x => x.status === 'rejected').length
  const todayCount = reports.filter(x => x.activity_date === today()).length
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const key = d.toLocaleDateString('en-CA'); return { key, label: d.toLocaleDateString('id-ID', { weekday: 'short' }), value: reports.filter(r => r.activity_date === key).length } })
  const max = Math.max(1, ...days.map(x => x.value))
  const latest = reports.slice(0, 5)
  return <><div className="intel-dashboard-heading"><div><div className="eyebrow">RINGKASAN AKTIVITAS</div><h1>Ringkasan aktivitas</h1><p>Monitoring aktivitas pengguna dan status pelaporan seluruh wilayah.</p></div><div className="intel-clock"><span>TANGGAL LAPORAN</span><b>{today()}</b><small>DATA AKTIF</small></div><button className="outline-button" onClick={onRefresh}>SINKRONKAN DATA</button></div>
    <div className="welcome-line"><div><b>Selamat bertugas.</b><span>Berikut ringkasan pelaporan aktivitas pengguna.</span></div><span className="date-chip">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
    <motion.div className="stats-grid" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.075, delayChildren: 0.06 } } }}><StatCard label="TOTAL LAPORAN" value={reports.length} note="Seluruh laporan masuk" icon="DL" /><StatCard label="MENUNGGU REVIEW" value={pending} note="Perlu ditindaklanjuti" icon="WAIT" accent /><StatCard label="TELAH DITINJAU" value={reviewed} note="Laporan selesai diperiksa" icon="OK" /><StatCard label="LAPORAN HARI INI" value={todayCount} note="Aktivitas tanggal ini" icon="HARI" /></motion.div>
    <div className="dashboard-grid"><motion.section className="panel-card chart-panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.48, ease: [0.22, 1, 0.36, 1] }}><div className="panel-heading"><div><h3>Aktivitas Laporan</h3><p>Jumlah laporan dalam 7 hari terakhir</p></div><span className="chart-legend"><i /> Laporan</span></div><CurveChart days={days} max={max} /></motion.section><motion.section className="panel-card status-panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.48, ease: [0.22, 1, 0.36, 1] }}><div className="panel-heading"><div><h3>Status Laporan</h3><p>Distribusi seluruh laporan</p></div></div><div className="status-total"><b className="status-total-value">{reports.length}</b><span className="status-total-label">Total laporan</span></div><StatusRow label="Menunggu" value={pending} total={reports.length} color="amber" /><StatusRow label="Disetujui" value={reviewed} total={reports.length} color="green" /><StatusRow label="Ditolak" value={rejected} total={reports.length} color="red" /></motion.section></div>
    <motion.section className="panel-card recent-panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.26, duration: 0.48, ease: [0.22, 1, 0.36, 1] }}><div className="panel-heading"><div><h3>Laporan Terbaru</h3><p>Aktivitas terbaru yang dikirim pengguna</p></div><button className="text-link" onClick={() => onNavigate('activities')}>LIHAT SEMUA</button></div><ReportTable reports={latest} onOpen={onOpen} compact /></motion.section>
  </>
}

function CurveChart({ days, max }) {
  const W = 720, H = 290, padL = 46, padR = 30, padT = 40, padB = 46
  const base = H - padB
  const top = Math.max(4, Math.ceil(max / 4) * 4)
  const n = days.length
  const inset = 26
  const step = n > 1 ? (W - padL - padR - inset * 2) / (n - 1) : 0
  const pts = days.map((d, i) => [padL + inset + i * step, padT + (1 - d.value / top) * (base - padT)])
  const clamp = y => Math.min(base, Math.max(padT - 10, y))
  const line = pts.reduce((acc, p, i, a) => {
    if (i === 0) return 'M' + p[0] + ',' + p[1]
    const p0 = a[i - 2] || a[i - 1], p1 = a[i - 1], p3 = a[i + 1] || p
    const c1 = [p1[0] + (p[0] - p0[0]) / 6, clamp(p1[1] + (p[1] - p0[1]) / 6)]
    const c2 = [p[0] - (p3[0] - p1[0]) / 6, clamp(p[1] - (p3[1] - p1[1]) / 6)]
    return acc + ' C' + c1[0] + ',' + c1[1] + ' ' + c2[0] + ',' + c2[1] + ' ' + p[0] + ',' + p[1]
  }, '')
  const area = line + ' L' + pts[n - 1][0] + ',' + base + ' L' + pts[0][0] + ',' + base + ' Z'
  const peakIndex = max > 0 ? days.findIndex(d => d.value === max) : -1
  const ticks = [0, 1, 2, 3, 4].map(i => ({ v: (top / 4) * i, y: base - (i / 4) * (base - padT) }))
  return <div className="curve-chart">
    <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label="Grafik jumlah laporan dalam 7 hari terakhir">
      <defs>
        <linearGradient id="cvFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff2d3f" stopOpacity=".42" /><stop offset="1" stopColor="#ff2d3f" stopOpacity="0" /></linearGradient>
        <linearGradient id="cvStroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ff9aa3" /><stop offset="1" stopColor="#ff2d3f" /></linearGradient>
      </defs>
      {ticks.map(t => <g key={t.v}><line className="cv-grid" x1={padL} x2={W - padR} y1={t.y} y2={t.y} /><text className="cv-y" x={padL - 12} y={t.y + 4} textAnchor="end">{t.v}</text></g>)}
      <path className="cv-area" d={area} fill="url(#cvFill)" />
      <path className="cv-line" d={line} pathLength="1" fill="none" stroke="url(#cvStroke)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      {days.map((d, i) => <g className={'cv-pt' + (i === peakIndex ? ' peak' : '')} key={d.key}>
        <line className="cv-guide" x1={pts[i][0]} x2={pts[i][0]} y1={padT - 6} y2={base} />
        {i === peakIndex && <circle className="cv-ring" cx={pts[i][0]} cy={pts[i][1]} r="9" />}
        <circle className="cv-dot" cx={pts[i][0]} cy={pts[i][1]} r={i === peakIndex ? 6.5 : 5} />
        {d.value > 0 && <g className="cv-chip"><rect x={pts[i][0] - 17} y={pts[i][1] - 34} width="34" height="22" rx="11" /><text x={pts[i][0]} y={pts[i][1] - 19} textAnchor="middle">{d.value}</text></g>}
        <text className="cv-x" x={pts[i][0]} y={H - 16} textAnchor="middle">{d.label}</text>
      </g>)}
    </svg>
  </div>
}

function StatCard({ label, value, note, icon, accent }) {
  const iconPaths = {
    DL: <><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></>,
    WAIT: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    OK: <><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></>,
    HARI: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  }
  return <motion.div className={'stat-card glass-card ' + (accent ? 'stat-accent' : '')} variants={{ hidden: { opacity: 0, y: 18, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 220, damping: 22 } } }} whileHover={{ y: -5, scale: 1.012, transition: { duration: 0.2 } }} whileTap={{ scale: 0.99 }}>
    <div className="stat-top"><span>{label}</span><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{iconPaths[icon] || iconPaths.DL}</svg></i></div>
    <strong>{value}</strong>
    <small>{note}</small>
    <span className="stat-card-accent-line" aria-hidden="true" />
  </motion.div>
}

function StatusRow({ label, value, total, color }) {
  return <div className="status-row"><div><span>{label}</span><b>{value}</b></div><div className="status-track"><i className={color} style={{ width: (total ? value / total * 100 : 0) + '%' }} /></div></div>
}

function Members({ members, fieldOptions, onSave, onDelete, onRefresh }) {
  const empty={discord_name:'',roblox_name:'',rank:'',position:'',branch:'',division:'',active:true}
  const [form,setForm]=useState(empty),[editing,setEditing]=useState(null),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const filtered=members.filter(m=>[m.discord_name,m.roblox_name,m.rank,m.position,m.branch,m.division].join(' ').toLowerCase().includes(query.toLowerCase()))
  async function submit(e){e.preventDefault();setBusy(true);setError('');try{await onSave(form,editing);setForm(empty);setEditing(null)}catch(e){setError(e.message)}finally{setBusy(false)}}
  function edit(m){setEditing(m.id);setForm({discord_name:m.discord_name,roblox_name:m.roblox_name,rank:m.rank,position:m.position,branch:displayRegion(m.branch),division:m.division||'',active:m.active})}
  return <><PageTitle eyebrow="DATABASE / PENGGUNA" title="Data Pengguna" description="Kelola data pengguna yang tercatat. Halaman ini hanya tersedia untuk Admin." action={<button className="outline-button" onClick={onRefresh}>MUAT ULANG</button>}/>
    <section className="panel-card admin-form-panel"><div className="panel-heading"><div><h3>{editing?'Ubah data pengguna':'Tambah pengguna'}</h3><p>Nama Discord dan Roblox digunakan untuk pencocokan laporan.</p></div></div><form className="admin-form-grid" onSubmit={submit}>
      <label>Nama Discord<input required maxLength={64} value={form.discord_name} onChange={e=>setForm(v=>({...v,discord_name:e.target.value}))}/></label><label>Nama Roblox<input required maxLength={32} value={form.roblox_name} onChange={e=>setForm(v=>({...v,roblox_name:e.target.value}))}/></label><label>Peran<select required value={form.rank} onChange={e=>setForm(v=>({...v,rank:e.target.value}))}><option value="">Pilih peran</option>{[...new Set([...(fieldOptions?.rank||[]),form.rank].filter(Boolean))].map(v=><option key={v} value={v}>{displayRole(v)}</option>)}</select></label><label>Jabatan<select required value={form.position} onChange={e=>setForm(v=>({...v,position:e.target.value}))}><option value="">Pilih jabatan</option>{[...new Set([...(fieldOptions?.position||[]),form.position].filter(Boolean))].map(v=><option key={v}>{v}</option>)}</select></label><label>Divisi<select required value={form.division} onChange={e=>setForm(v=>({...v,division:e.target.value}))}><option value="">Pilih divisi</option>{[...new Set([...(fieldOptions?.division||[]),form.division].filter(Boolean))].map(v=><option key={v}>{v}</option>)}</select></label><label>Wilayah<select required value={form.branch} onChange={e=>setForm(v=>({...v,branch:e.target.value}))}><option value="">Pilih wilayah atau cakupan</option>{[...new Set(["Seluruh Indonesia",...(fieldOptions?.branch||INDONESIAN_PROVINCES)])].map(v=><option key={v}>{v}</option>)}</select></label><label className="admin-check"><input type="checkbox" checked={form.active} onChange={e=>setForm(v=>({...v,active:e.target.checked}))}/> Status aktif</label>
      <div className="admin-form-actions"><button className="primary-button" disabled={busy}>{busy?'MENYIMPAN...':editing?'SIMPAN PERUBAHAN':'TAMBAH PENGGUNA'}</button>{editing&&<button type="button" className="outline-button" onClick={()=>{setEditing(null);setForm(empty)}}>BATAL</button>}</div></form>{error&&<p className="admin-error">{error}</p>}</section>
    <div className="list-toolbar"><div className="search-box"><span className="search-label">CARI</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama, peran, jabatan..."/></div><span className="result-count">{filtered.length} pengguna terdaftar</span></div>
    <section className="panel-card table-panel"><div className="table-wrap"><table><thead><tr><th>PENGGUNA</th><th>PERAN / JABATAN</th><th>WILAYAH / CAKUPAN</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>{filtered.map(m=><tr key={m.id}><td><div className="person-cell"><span className="table-avatar">{m.discord_name.slice(0,1).toUpperCase()}</span><span><b>{m.discord_name}</b><small>@{m.roblox_name}</small></span></div></td><td><b>{displayRole(m.rank)}</b><small className="cell-sub">{m.position}</small></td><td><span className="branch-tag">{displayRegion(m.branch)}</span><small className="cell-sub">{m.division||'Divisi belum diisi'}</small></td><td>{m.active?'AKTIF':'NONAKTIF'}</td><td><button className="row-open" onClick={()=>edit(m)}>UBAH</button> <button className="row-open" onClick={()=>onDelete(m.id)}>HAPUS</button></td></tr>)}</tbody></table>{!filtered.length&&<EmptyState title="Belum ada data pengguna" text="Tambahkan data pengguna melalui formulir di atas."/>}</div></section>
  </>
}


function AttendanceRecords({ records, loading, onRefresh }) {
  const [query,setQuery]=useState('')
  const [period,setPeriod]=useState('today')
  const activeDate=currentAttendanceDate()
  const todayRecords=records.filter(row=>row.attendance_date===activeDate)
  const filtered=records.filter(row=>{
    const q=query.trim().toLowerCase()
    const matches=!q||[row.discord_name,row.roblox_name].some(value=>String(value||'').toLowerCase().includes(q))
    return matches&&(period==='all'||row.attendance_date===activeDate)
  })
  function exportCsv(){
    const rows=[['Tanggal','Waktu WIB','Discord','Roblox','Link Profil','Status'],...filtered.map(row=>[row.attendance_date,new Date(row.submitted_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}),row.discord_name,row.roblox_name,row.roblox_profile_url,'Hadir'])]
    const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\n')
    const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='rekap-absensi-indonesia.csv';a.click();URL.revokeObjectURL(url)
  }
  return <>
    <PageTitle eyebrow="KEHADIRAN / DATABASE" title="Absensi Website" description="Rekap kehadiran yang masuk langsung dari formulir website." action={<><button className="outline-button" onClick={onRefresh}>{loading?'MEMUAT...':'MUAT ULANG'}</button><button className="outline-button" onClick={exportCsv}>EKSPOR CSV</button></>}/>
    <div className="attendance-summary-grid"><section className="attendance-summary-card"><span>HADIR HARI INI</span><strong>{todayRecords.length}</strong><small>{fmtDate(activeDate)} · periode 06.00–05.59 WIB</small></section><section className="attendance-summary-card"><span>TOTAL DATA TERSIMPAN</span><strong>{records.length}</strong><small>Seluruh catatan absensi website</small></section><section className="attendance-summary-card"><span>NOTIFIKASI DISCORD</span><strong>{records.filter(row=>row.discord_notified_at).length}</strong><small>Notifikasi berhasil dikirim</small></section></div>
    <div className="filter-panel attendance-filter-panel"><div className="search-box"><span className="search-label">CARI</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama Discord atau Roblox..."/></div><select value={period} onChange={e=>setPeriod(e.target.value)}><option value="today">Periode hari ini</option><option value="all">Semua periode</option></select><button className="filter-reset" onClick={()=>{setQuery('');setPeriod('today')}}>RESET</button></div>
    <div className="table-summary"><span>Menampilkan <b>{filtered.length}</b> dari <b>{records.length}</b> absensi</span><span className="attendance-live-indicator">PEMBARUAN OTOMATIS 15 DETIK</span></div>
    <section className="panel-card table-panel"><div className="table-wrap"><table><thead><tr><th>TANGGAL</th><th>WAKTU</th><th>NAMA DISCORD</th><th>AKUN ROBLOX</th><th>STATUS</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}><td>{fmtDate(row.attendance_date)}</td><td>{new Date(row.submitted_at).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})} WIB</td><td><b>{row.discord_name}</b></td><td><a href={row.roblox_profile_url} target="_blank" rel="noreferrer">{row.roblox_name}</a></td><td><span className="attendance-present-badge">HADIR</span></td></tr>)}</tbody></table>{!filtered.length&&<EmptyState title="Belum ada data absensi" text="Catatan absensi dari website akan muncul otomatis di sini."/>}</div></section>
  </>
}

function Activities({ reports, onOpen, onRefresh }) {
  const [query, setQuery] = useState(''); const [status, setStatus] = useState('all'); const [branch, setBranch] = useState('all'); const [month, setMonth] = useState('all'); const [page, setPage] = useState(1)
  const filtered = useMemo(() => reports.filter(r => {
    const q = [r.discord_name,r.roblox_name,r.rank,r.position,r.division,r.description,r.category].join(' ').toLowerCase()
    return q.includes(query.toLowerCase()) && (status === 'all' || r.status === status) && (branch === 'all' || (branch === 'Seluruh Indonesia' ? /^TNI\s+(AD|AL|AU)$/i.test(r.branch || '') || r.branch === 'Seluruh Indonesia' || r.branch === 'Indonesia' : r.branch === branch)) && (month === 'all' || (r.activity_date || '').slice(0,7) === month)
  }), [reports,query,status,branch,month])
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const visible = filtered.slice((page - 1) * 10, page * 10)
  function exportCsv() {
    const rows = [['Tanggal','Discord','Roblox','Peran','Jabatan','Wilayah','Divisi','Kategori','Deskripsi','Status'], ...filtered.map(r => [r.activity_date,r.discord_name,r.roblox_name,r.rank,r.position,r.branch,r.division,r.category,r.description,r.status])]
    const csv = rows.map(row => row.map(v => '"' + String(v ?? '').replace(/"/g,'""') + '"').join(';')).join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'laporan-daily-activities.csv'; a.click(); URL.revokeObjectURL(url)
  }
  return <><PageTitle eyebrow="PELAPORAN / DATABASE" title="Daily Activities" description="Kelola, tinjau, dan evaluasi seluruh laporan aktivitas." action={<button className="outline-button" onClick={exportCsv}>EKSPOR CSV</button>} /><div className="filter-panel"><div className="search-box"><span className="search-label">CARI</span><input value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder="Cari nama atau deskripsi aktivitas..." /></div><select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="all">Semua status</option><option value="pending_division">Menunggu Koordinator Area</option><option value="pending_admin">Menunggu Admin</option><option value="approved">Disetujui</option><option value="rejected">Ditolak</option></select><select value={branch} onChange={e=>{setBranch(e.target.value);setPage(1)}}><option value="all">Semua wilayah</option>{REGION_OPTIONS.map(region=><option key={region}>{region}</option>)}</select><input aria-label="Filter bulan" type="month" value={month === 'all' ? '' : month} onChange={e=>{setMonth(e.target.value || 'all');setPage(1)}} /><button className="filter-reset" onClick={()=>{setQuery('');setStatus('all');setBranch('all');setMonth('all');setPage(1)}}>RESET</button></div><div className="table-summary"><span>Menampilkan <b>{visible.length}</b> dari <b>{filtered.length}</b> laporan</span><button className="text-link" onClick={onRefresh}>MUAT ULANG</button></div><section className="panel-card table-panel"><ReportTable reports={visible} onOpen={onOpen} /><div className="pagination"><span>Halaman {page} dari {pages}</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>SEBELUMNYA</button><button disabled={page===pages} onClick={()=>setPage(p=>p+1)}>BERIKUTNYA</button></div></div></section></>
}

function ReportTable({ reports, onOpen, compact }) {
  if (!reports.length) return <EmptyState title="Belum ada laporan" text="Laporan aktivitas akan muncul di sini setelah dikirim." />
  return <div className="table-wrap"><table><thead><tr><th>PENGGUNA</th><th>AKTIVITAS</th><th>TANGGAL</th><th>WILAYAH</th><th>STATUS</th><th /></tr></thead><tbody>{reports.map(r=><tr key={r.id} onClick={()=>onOpen(r)} className="click-row"><td><div className="person-cell"><span className="table-avatar">{r.discord_name?.slice(0,1).toUpperCase() || 'A'}</span><span><b>{r.discord_name}</b><small>@{r.roblox_name}</small></span></div></td><td><b>{r.category}</b><small className="cell-sub">{r.position}</small><small className="cell-sub">{r.division||"Divisi belum diisi"}</small></td><td>{fmtDate(r.activity_date)}</td><td><span className="branch-tag">{displayRegion(r.branch)}</span></td><td><StatusBadge status={r.status} /></td><td><button className="row-open" onClick={e=>{e.stopPropagation();onOpen(r)}}>BUKA</button></td></tr>)}</tbody></table></div>
}

function StatusBadge({ status }) {
  const labels={pending_division:'Menunggu Koordinator Area',pending_admin:'Menunggu Admin',approved:'Disetujui',rejected:'Ditolak'}
  return <span className={'status-badge '+(status||'pending_division')}><i/>{labels[status]||'Menunggu'}</span>
}

function Notifications({ reports, onOpen, role }) {
  const pending=reports.filter(r=>role==='head_of_division'?r.status==='pending_division':role==='admin'?['pending_division','pending_admin'].includes(r.status):false)
  const completed=reports.filter(r=>!pending.includes(r)).slice(0,8)
  const heading=role==='head_of_division'?'Laporan menunggu Koordinator Area':'Laporan menunggu keputusan Admin'
  return <><PageTitle eyebrow="PEMBERITAHUAN / AKTIVITAS" title="Notifikasi" description="Pantau laporan sesuai tahapan pemeriksaan dan hak akses akun."/><section className="panel-card notification-panel"><div className="panel-heading"><div><h3>{heading}</h3><p>{pending.length} laporan menunggu pemeriksaan</p></div></div>{pending.length?pending.map(r=><NotificationItem key={r.id} report={r} onClick={()=>onOpen(r)}/>):<EmptyState title="Tidak ada laporan tertunda" text="Tidak ada laporan yang menunggu tindakan pada tahap ini."/>}</section><section className="panel-card notification-panel"><div className="panel-heading"><div><h3>Pembaruan terakhir</h3><p>Laporan lainnya</p></div></div>{completed.length?completed.map(r=><NotificationItem key={r.id} report={r} onClick={()=>onOpen(r)}/>):<p className="empty-inline">Belum ada pembaruan.</p>}</section></>
}

function NotificationItem({ report, onClick }) {
  return <motion.button className="notification-item" onClick={onClick} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} whileHover={{ x: 4, backgroundColor: "rgba(255,255,255,0.045)" }} whileTap={{ scale: 0.995 }} transition={{ duration: 0.24, ease: "easeOut" }}><span className="notification-icon">{['pending_division','pending_admin'].includes(report.status)?'...':'OK'}</span><span><b>{report.discord_name}</b><small>Mengirim laporan {report.category} / {fmtDate(report.activity_date)}</small></span><StatusBadge status={report.status} /></motion.button>
}

function AuditLogs({ logs, onRefresh }) {
  return <><PageTitle eyebrow="KEAMANAN / AUDIT TRAIL" title="Audit Log" description="Riwayat perubahan data, laporan, dan aktivitas pengelolaan akun." action={<button className="outline-button" onClick={onRefresh}>MUAT ULANG</button>}/><section className="panel-card table-panel"><div className="table-wrap"><table><thead><tr><th>WAKTU</th><th>AKSI</th><th>OBJEK</th><th>ID TARGET</th><th>DETAIL</th></tr></thead><tbody>{logs.map(log=><tr key={log.id}><td>{new Date(log.created_at).toLocaleString('id-ID')}</td><td><b>{String(log.action).toUpperCase()}</b></td><td>{log.target_type}</td><td><small>{log.target_id||'-'}</small></td><td><small>{log.details?.new?.discord_name||log.details?.old?.discord_name||log.details?.new?.staff_name||log.details?.old?.staff_name||log.details?.new?.status||log.details?.old?.status||'-'}</small></td></tr>)}</tbody></table>{!logs.length&&<EmptyState title="Belum ada aktivitas" text="Aktivitas administrasi akan tercatat di sini."/>}</div></section></>
}
function StaffManagement({ accounts, onCreate, onRemove, onRefresh }) {
  const [form,setForm]=useState({email:'',full_name:'',role:'staff',branch:'Seluruh Indonesia'}),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  async function submit(e){e.preventDefault();setBusy(true);setMessage('');setError('');try{await onCreate(form);setMessage('Undangan akun berhasil dikirim. Minta penerima memeriksa emailnya.');setForm({email:'',full_name:'',role:'staff',branch:'Seluruh Indonesia'})}catch(e){setError(e.message)}finally{setBusy(false)}}
  return <><PageTitle eyebrow="ADMINISTRASI / AKUN" title="Kelola Staff" description="Admin dapat mengundang Staff, Pengelola Rekrutmen, dan Koordinator Area. Hak akses ditetapkan melalui server." action={<button className="outline-button" onClick={onRefresh}>MUAT ULANG</button>}/>
    <section className="panel-card admin-form-panel"><div className="panel-heading"><div><h3>Tambah akun Staff</h3><p>Undangan masuk akan dikirim ke alamat email yang didaftarkan.</p></div></div><form className="admin-form-grid" onSubmit={submit}>
      <label>Nama lengkap<input required maxLength={100} value={form.full_name} onChange={e=>setForm(v=>({...v,full_name:e.target.value}))}/></label><label>Email<input required type="email" value={form.email} onChange={e=>setForm(v=>({...v,email:e.target.value}))}/></label><label>Role<select value={form.role} onChange={e=>setForm(v=>({...v,role:e.target.value}))}><option value="staff">Staff</option><option value="operator">Pengelola Rekrutmen</option><option value="head_of_division">Koordinator Area</option></select></label>{form.role==='head_of_division'&&<label>Divisi / Wilayah<select value={form.branch} onChange={e=>setForm(v=>({...v,branch:e.target.value}))}><option>Seluruh Indonesia</option></select></label>}
      <div className="admin-form-actions"><button className="primary-button" disabled={busy}>{busy?'MENGIRIM UNDANGAN...':'KIRIM UNDANGAN'}</button></div></form>{message&&<p className="admin-success">{message}</p>}{error&&<p className="admin-error">{error}</p>}</section>
    <section className="panel-card table-panel"><div className="table-wrap"><table><thead><tr><th>NAMA</th><th>ROLE</th><th>DIVISI</th><th>USER ID</th><th>AKSI</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td><b>{a.staff_name}</b></td><td>{a.role==='head_of_division'?'Koordinator Area':a.role==='operator'?'Pengelola Rekrutmen':'Staff'}</td><td>{displayRegion(a.branch)}</td><td><small>{a.user_id}</small></td><td><button className="row-open" onClick={()=>onRemove(a.user_id)}>CABUT AKSES</button></td></tr>)}</tbody></table>{!accounts.length&&<EmptyState title="Belum ada akun Staff" text="Akun yang diundang Admin akan muncul di sini."/>}</div></section>
  </>
}
function Settings({ staffName, role, email, fieldOptions, onSaveFieldOptions, onRefresh, onLogout }) {
  return <><PageTitle eyebrow="PREFERENSI / AKUN" title="Pengaturan" description="Informasi akun dan sesi Panel Staff." /><div className="settings-grid"><motion.section className="panel-card settings-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }} transition={{ duration: 0.38, ease: "easeOut" }}><div className="settings-avatar"><HoloCard image={logoUrl} alt="Lambang Indonesian Activities" width={52} height={52} radius={0} tiltMax={14} idle shadow /></div><div className="eyebrow">AKUN AKTIF</div><h2>{staffName}</h2><p>{email}</p><span className="role-tag">{role==='admin'?'ADMINISTRATOR':role==='operator'?'PENGELOLA REKRUTMEN':role==='head_of_division'?'KOORDINATOR AREA':'STAFF'}</span><div className="settings-divider" /><div className="settings-info"><span>Hak akses</span><b>{role==='admin'?'Administrator':role==='operator'?'Pengelola Rekrutmen':role==='head_of_division'?'Koordinator Area':'Staff'}</b></div><div className="settings-info"><span>Status sesi</span><b className="active-text">Aktif</b></div></motion.section><motion.section className="panel-card settings-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }} transition={{ delay: 0.1, duration: 0.38, ease: "easeOut" }}><div className="eyebrow">PREFERENSI SISTEM</div><h3>Pengelolaan panel</h3><p>Gunakan tindakan berikut untuk memperbarui data dan mengakhiri sesi dengan aman.</p><button className="settings-action" onClick={onRefresh}><span className="settings-action-icon">SYNC</span><span><b>Sinkronkan data laporan</b><small>Ambil data terbaru dari database</small></span></button><button className="settings-action" onClick={onLogout}><span className="settings-action-icon">OUT</span><span><b>Keluar dari akun</b><small>Akhiri sesi Panel Staff saat ini</small></span></button></motion.section></div></>
}


function PersonnelOptionsEditor({fieldOptions,onSave}) {
  const fields=[{key:'branch',label:'Wilayah'},{key:'division',label:'Divisi'},{key:'rank',label:'Peran'},{key:'position',label:'Jabatan'}]
  const [draft,setDraft]=useState(fieldOptions||{})
  const [newValues,setNewValues]=useState({})
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  useEffect(()=>setDraft(fieldOptions||{}),[fieldOptions])
  async function save(key){setBusy(key);setError('');try{const clean=[...new Set((draft[key]||[]).map(v=>v.trim()).filter(Boolean))];await onSave(key,clean);setDraft(v=>({...v,[key]:clean}))}catch(e){setError(e.message)}finally{setBusy('')}}
  function add(key){const value=(newValues[key]||'').trim();if(!value)return;setDraft(v=>({...v,[key]:[...new Set([...(v[key]||[]),value])]}));setNewValues(v=>({...v,[key]:''}))}
  return <section className="panel-card personnel-options-card"><div className="panel-heading"><div><div className="eyebrow">ADMINISTRATOR / MASTER DATA</div><h3>Pengaturan pilihan formulir</h3><p>Kelola pilihan Wilayah, Divisi, Peran, dan Jabatan yang tersedia saat Admin mengisi Data Pengguna.</p></div></div><div className="personnel-options-grid">{fields.map(field=><div className="personnel-option-group" key={field.key}><div className="personnel-option-title"><b>{field.label}</b><small>{(draft[field.key]||[]).length} pilihan</small></div><div className="personnel-option-list">{(draft[field.key]||[]).map(value=><span className="personnel-option-chip" key={value} >{displayRole(value)}<button type="button" aria-label={'Hapus '+displayRole(value)} onClick={()=>setDraft(v=>({...v,[field.key]:v[field.key].filter(item=>item!==value)}))}>×</button></span>)}</div><div className="personnel-option-add"><input value={newValues[field.key]||''} onChange={e=>setNewValues(v=>({...v,[field.key]:e.target.value}))} placeholder={'Tambah '+field.label.toLowerCase()+'...'} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add(field.key)}}}/><button type="button" className="outline-button" onClick={()=>add(field.key)}>TAMBAH</button></div><button type="button" className="primary-button personnel-option-save" disabled={busy===field.key} onClick={()=>save(field.key)}>{busy===field.key?'MENYIMPAN...':'SIMPAN '+field.label.toUpperCase()}</button></div>)}</div>{error&&<p className="admin-error">{error}</p>}<p className="personnel-options-note">Pengaturan ini hanya ditampilkan untuk akun Administrator. Perubahan daftar tidak menghapus data pengguna yang sudah tersimpan.</p></section>
}

function ReportDetail({ report, role, onClose, onReview, onDelete }) {
  const [note,setNote]=useState('')
  const canHeadReview=role==='head_of_division'&&report.status==='pending_division'
  const canAdminReview=role==='admin'&&['pending_division','pending_admin'].includes(report.status)
  return <motion.div className="detail-backdrop" onMouseDown={onClose} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:.24}}><section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="report-detail-title" onMouseDown={e=>e.stopPropagation()}><div className="detail-top"><div><div className="eyebrow">DETAIL LAPORAN / {report.branch}</div><h2 id="report-detail-title">Laporan Aktivitas</h2></div><button onClick={onClose} aria-label="Tutup">×</button></div><div className="detail-status"><StatusBadge status={report.status}/><span>{fmtDate(report.activity_date)}</span></div><div className="detail-grid"><DetailField label="Nama Discord" value={report.discord_name}/><DetailField label="Nama Roblox" value={'@'+report.roblox_name}/><DetailField label="Link Profile Roblox" value={report.roblox_profile_url}/><DetailField label="Peran" value={report.rank}/><DetailField label="Jabatan" value={report.position}/><DetailField label="Wilayah" value={displayRegion(report.branch)}/><DetailField label="Divisi" value={report.division}/><DetailField label="Kategori" value={report.category}/></div><div className="detail-description"><span>DESKRIPSI AKTIVITAS</span><p>{report.description}</p></div>
    {(canHeadReview||canAdminReview)&&<label className="review-note-label">CATATAN PEMERIKSAAN<textarea rows="3" maxLength="500" value={note} onChange={e=>setNote(e.target.value)} placeholder="Tambahkan catatan (opsional)"/></label>}
    <div className="detail-actions"><button className="outline-button" onClick={onClose} aria-label="Tutup">×</button>{canHeadReview&&<><button className="primary-button" onClick={()=>onReview(report.id,'forward',note)}>TERUSKAN KE ADMIN</button><button className="reject-button" onClick={()=>onReview(report.id,'reject',note)}>TOLAK LAPORAN</button></>}{canAdminReview&&<><button className="primary-button" onClick={()=>onReview(report.id,'approve',note)}>TERIMA LAPORAN</button><button className="reject-button" onClick={()=>onReview(report.id,'reject',note)}>TOLAK LAPORAN</button></>}{role==='admin'&&<button className="delete-button" onClick={()=>onDelete(report.id)}>HAPUS</button>}</div>
  </section></motion.div>
}

function DetailField({label,value}) { return <div className="detail-field"><span>{label}</span><b>{value || '-'}</b></div> }
function EmptyState({title,text}) { return <div className="empty-state"><b>{title}</b><p>{text}</p></div> }

function LoginModal({ onClose, onLogin }) {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [showPassword,setShowPassword]=useState(false)
  async function submit(e) { e.preventDefault(); setBusy(true); setError(''); try { await onLogin(email,password) } catch(err) { setError(err.message) } finally { setBusy(false) } }
  useEffect(() => { const onKey = e => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [onClose])
  const icon = { stroke: 'currentColor', fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return <motion.div className="modal-backdrop" onMouseDown={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
    <motion.form className="auth-card" role="dialog" aria-modal="true" aria-labelledby="login-title" onSubmit={submit} onMouseDown={e=>e.stopPropagation()} initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.32, ease: 'easeOut' }}>
      <aside className="auth-brand">
        <span className="auth-brand-tag">INDONESIAN ACTIVITIES</span>
        <div className="auth-brand-body">
          <span className="auth-logo"><img src={assetUrl(logoUrl)} alt="Lambang Indonesian Activities" draggable="false" /></span>
          <h3>Pusat Pengelolaan<br/>Aktivitas</h3>
          <p>Tinjau laporan, kelola rekrutmen, dan pantau aktivitas dari satu panel.</p>
        </div>
        <ul className="auth-points">
          <li><i aria-hidden="true"/>Khusus Staff dan Administrator</li>
          <li><i aria-hidden="true"/>Setiap tindakan tercatat di Audit Log</li>
          <li><i aria-hidden="true"/>Sesi berakhir saat Anda keluar</li>
        </ul>
        <small>AUTHORIZED STAFF ACCESS / SYS.01</small>
      </aside>
      <section className="auth-form">
        <button type="button" className="auth-close" onClick={onClose} aria-label="Tutup"><svg viewBox="0 0 24 24" width="16" height="16" {...icon}><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <span className="auth-eyebrow">STAFF ACCESS</span>
        <h2 id="login-title">Selamat datang kembali</h2>
        <p className="auth-lead">Masuk dengan akun resmi Staff atau Administrator.</p>
        <label className="auth-field"><span>Email</span>
          <div className="auth-input"><svg viewBox="0 0 24 24" width="18" height="18" {...icon} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3.5 7.5l8.5 6 8.5-6"/></svg>
            <input type="email" required autoFocus autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@email.com" /></div></label>
        <label className="auth-field"><span>Kata sandi</span>
          <div className="auth-input"><svg viewBox="0 0 24 24" width="18" height="18" {...icon} aria-hidden="true"><rect x="4" y="10.5" width="16" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></svg>
            <input type={showPassword?'text':'password'} required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Masukkan kata sandi" />
            <button type="button" className="auth-toggle" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Sembunyikan kata sandi':'Tampilkan kata sandi'}>{showPassword?'SEMBUNYIKAN':'LIHAT'}</button></div></label>
        {error&&<p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy}>{busy?'MEMERIKSA...':'MASUK KE PANEL'}</button>
        <p className="auth-note">Lupa kata sandi? Hubungi Administrator.</p>
      </section>
    </motion.form>
  </motion.div>
}

function RobloxConnectPage() {
  const state = new URLSearchParams(window.location.search).get('state') || ''
  const valid = /^[0-9a-f-]{36}$/i.test(state)
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const value = username.trim()
    if (!/^[A-Za-z0-9_]{3,20}$/.test(value)) {
      setError('Username Roblox harus terdiri dari 3–20 karakter dan hanya memakai huruf, angka, atau garis bawah.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch(SUPABASE_URL + '/functions/v1/discord-interactions/roblox/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
        body: JSON.stringify({ state, username: value }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.success) throw new Error(data.error || 'Username Roblox belum dapat disimpan.')
      setSuccess('Akun Roblox @' + data.username + ' berhasil disimpan. Kembali ke Discord dan jalankan /verify untuk memperbarui rank, role, dan nickname.')
      setUsername(data.username || value)
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan. Silakan coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="roblox-connect-page">
    <section className="roblox-connect-card">
      <div className="roblox-connect-kicker">INDONESIAN ACTIVITIES / ACCOUNT LINKING</div>
      <div className="roblox-connect-mark">IA</div>
      <h1>Hubungkan akun Roblox</h1>
      {valid
        ? success
          ? <div className="roblox-connect-success" role="status"><p>{success}</p></div>
          : <form onSubmit={submit}>
              <p>Masukkan username Roblox kamu. Sistem akan mencari akun tersebut dan menyimpan kaitannya dengan akun Discord yang menjalankan /verify.</p>
              <label className="roblox-connect-field">
                <span>USERNAME ROBLOX</span>
                <input
                  type="text"
                  value={username}
                  onChange={event => setUsername(event.target.value)}
                  placeholder="Contoh: RobloxUsername"
                  minLength={3}
                  maxLength={20}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck="false"
                  required
                  disabled={busy}
                />
              </label>
              {error && <p className="roblox-connect-error" role="alert">{error}</p>}
              <button className="roblox-connect-action" type="submit" disabled={busy}>{busy ? 'MENYIMPAN...' : 'SIMPAN AKUN ROBLOX'}</button>
            </form>
        : <p className="roblox-connect-error" role="alert">Tautan tidak valid atau sudah kedaluwarsa. Kembali ke Discord dan jalankan /verify untuk membuat tautan baru.</p>}
      <div className="roblox-connect-note">Tautan pribadi berlaku 15 menit dan hanya dapat digunakan satu kali. Akun langsung tersimpan tanpa OAuth dan tanpa persetujuan Staff. Setelah tersimpan, jalankan /verify lagi di Discord.</div>
      <div className="roblox-connect-footer">INDONESIAN ACTIVITIES · AUTOMATED ACCOUNT LINKING</div>
    </section>
  </main>
}

export default App

// Final visual layer: light white-and-crimson theme; presentation-only overrides.
