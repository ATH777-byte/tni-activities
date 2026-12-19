import { useEffect } from 'react'

const P = {
  overview: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  accounts: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6',
  details: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  verify: 'M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6zM8.5 12l2.5 2.5L16 9.5',
  groups: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  sync: 'M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4',
  audit: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  unlink: 'M9 15l6-6M7 17l-1 1a3 3 0 0 1-4-4l3-3M17 7l1-1a3 3 0 0 1 4 4l-3 3', check: 'M5 12l5 5L20 7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', back: 'M19 12H5M11 6l-6 6 6 6',
}
export const Icon = ({ name, size = 18 }) => <svg className="rbx-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>

export const Avatar = ({ name, size = 40, square }) => <span className={'rbx-avatar' + (square ? ' is-square' : '')} style={{ width: size, height: size, fontSize: size * .4 }} aria-hidden="true">{String(name).replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase()}</span>

const BADGE = {
  verified: ['ok', 'VERIFIED'], pending: ['wait', 'PENDING'], failed: ['bad', 'FAILED'], ok: ['ok', 'BERHASIL'], error: ['bad', 'ERROR'],
  bound: ['ok', 'TERHUBUNG'], match: ['ok', 'COCOK'], mismatch: ['bad', 'TIDAK COCOK'],
}
export const Badge = ({ status }) => { const [tone, label] = BADGE[status] || ['wait', String(status).toUpperCase()]; return <span className={'rbx-badge is-' + tone}>{label}</span> }

export const Hero = ({ kicker, title, desc, children }) => <header className="rbx-hero"><div><span className="rbx-kicker">{kicker}</span><h2>{title}</h2>{desc && <p>{desc}</p>}</div>{children && <div className="rbx-hero-actions">{children}</div>}</header>

export const Panel = ({ title, subtitle, actions, children, flush }) => <section className="rbx-panel"><div className="rbx-panel-head"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="rbx-panel-actions">{actions}</div>}</div><div className={flush ? 'rbx-panel-body is-flush' : 'rbx-panel-body'}>{children}</div></section>

export const Stat = ({ label, value, note, icon }) => <article className="rbx-stat"><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div><i><Icon name={icon} size={20} /></i></article>

export const Search = ({ value, onChange, placeholder }) => <label className="rbx-search"><Icon name="search" size={16} /><input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>

export const Select = ({ value, onChange, options, label }) => <select className="rbx-select" value={value} onChange={e => onChange(e.target.value)} aria-label={label}>{options.map(o => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}</select>

export const Toggle = ({ checked, onChange, label, hint, disabled }) => <label className={'rbx-toggle' + (disabled ? ' is-disabled' : '')}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /><i aria-hidden="true" /></label>

export const Empty = ({ title, text }) => <div className="rbx-empty"><b>{title}</b><span>{text}</span></div>

export function Pagination({ page, total, size, onChange }) {
  const pages = Math.max(1, Math.ceil(total / size)), from = total ? (page - 1) * size + 1 : 0, to = Math.min(total, page * size)
  return <div className="rbx-pagination"><span>Menampilkan {from}-{to} dari {total}</span><div><button className="rbx-btn is-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}><Icon name="left" size={14} />SEBELUMNYA</button><b>{page} / {pages}</b><button className="rbx-btn is-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>BERIKUTNYA<Icon name="right" size={14} /></button></div></div>
}

export function Modal({ title, onClose, children, footer }) {
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  return <div className="rbx-overlay" onMouseDown={onClose}><div className="rbx-modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => e.stopPropagation()}><div className="rbx-modal-head"><h3>{title}</h3><button className="rbx-icon-btn" onClick={onClose} aria-label="Tutup"><Icon name="close" size={16} /></button></div><div className="rbx-modal-body">{children}</div>{footer && <div className="rbx-modal-foot">{footer}</div>}</div></div>
}
