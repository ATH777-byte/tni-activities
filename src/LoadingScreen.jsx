import { useEffect } from 'react'
import { motion } from 'motion/react'
import './loading-screen.css'
import logo from './assets/logo-mabes.png'

export default function LoadingScreen({ pct, ready, onEnter }) {
  const value = ready ? 100 : pct
  useEffect(() => {
    if (!ready) return
    const onKey = e => { if (e.key === 'Enter') onEnter() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, onEnter])
  return <motion.section className="ia-load" role="status" aria-live="polite" aria-label="Memuat Indonesian Activities"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.03, filter: 'blur(8px)' }}
    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
    <div className="ia-load-bg" aria-hidden="true"><i /><i /></div>
    <div className="ia-load-core">
      <div className="ia-load-mark"><span className="ia-load-pulse" aria-hidden="true" /><img src={logo} alt="" draggable="false" /></div>
      <p className="ia-load-brand"><span>INDONESIAN</span><b>ACTIVITIES</b></p>
      <div className="ia-load-meter">
        <div className="ia-load-row"><span>{ready ? 'SIAP' : 'MEMUAT'}</span><b>{String(value).padStart(2, '0')}%</b></div>
        <div className="ia-load-bar"><i style={{ width: value + '%' }} /></div>
      </div>
      <div className="ia-load-action">
        {ready ? <button type="button" className="ia-load-go" onClick={onEnter} autoFocus>LANJUT</button> : <small>Mohon tunggu, sistem sedang disiapkan</small>}
      </div>
    </div>
    <p className="ia-load-foot">PORTAL RESMI / EST. 2026</p>
  </motion.section>
}
