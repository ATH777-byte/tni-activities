import { motion } from 'motion/react'
import './loading-screen.css'
import logo from './assets/logo-mabes.png'

const RADIUS = 70
const CIRC = 2 * Math.PI * RADIUS

export default function LoadingScreen({ pct, ready, onEnter }) {
  const value = ready ? 100 : pct
  return <motion.section className="ia-load" role="status" aria-live="polite" aria-label="Memuat Indonesian Activities"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04, filter: 'blur(10px)' }}
    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
    <div className="ia-load-glow" aria-hidden="true"><i /><i /></div>
    <div className="ia-load-core">
      <div className="ia-load-ring">
        <svg viewBox="0 0 160 160" aria-hidden="true">
          <circle className="ia-load-track" cx="80" cy="80" r={RADIUS} />
          <circle className="ia-load-bar" cx="80" cy="80" r={RADIUS} strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - value / 100)} />
        </svg>
        <span className="ia-load-orbit" aria-hidden="true" />
        <img src={logo} alt="" draggable="false" />
      </div>
      <p className="ia-load-brand">INDONESIAN<b>ACTIVITIES</b></p>
      <div className="ia-load-count" aria-hidden="true"><span>{String(value).padStart(2, '0')}</span><small>%</small></div>
      <p className="ia-load-status">{ready ? 'Siap' : 'Menyiapkan sistem'}{!ready && <i className="ia-load-dots" aria-hidden="true" />}</p>
    </div>
    <button type="button" className={'ia-load-skip' + (ready ? ' is-ready' : '')} onClick={onEnter}>{ready ? 'Masuk' : 'Lewati'}</button>
  </motion.section>
}
