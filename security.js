// =====================================================================
//  TNI — SECURITY LAYER (sisi klien)
//  L2 Autentikasi & sesi  : loginGate/loginFail/loginOk, useSessionGuard
//  L3 Integritas input    : clean, cleanDeep
//  Catatan: kontrol klien adalah penghalang & deteksi dini. Penegakan
//  sebenarnya tetap di server (RLS, RPC, Edge Function — lapis 4).
// =====================================================================
import { useEffect, useRef } from 'react'

// ---------- L3: pembersihan input ----------
// Buang karakter kontrol, zero-width, dan override arah teks (bidi spoofing).
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g
export const clean = (v, max = 5000) => String(v ?? '').replace(UNSAFE, '').normalize('NFC').trim().slice(0, max)
export function cleanDeep(x, depth = 0) {
  if (depth > 6) return null
  if (typeof x === 'string') return clean(x)
  if (Array.isArray(x)) return x.slice(0, 500).map(i => cleanDeep(i, depth + 1))
  if (x && typeof x === 'object') {
    const out = {}
    for (const k of Object.keys(x).slice(0, 100)) out[clean(k, 100)] = cleanDeep(x[k], depth + 1)
    return out
  }
  return x
}
export const isEmail = v => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v)

// ---------- L2: pembatas percobaan login (backoff eksponensial) ----------
const GUARD = 'tni_login_guard'
const readGuard = () => { try { return JSON.parse(localStorage.getItem(GUARD) || '{}') } catch { return {} } }
export function loginGate() {
  const { until = 0 } = readGuard()
  if (until > Date.now()) throw new Error(`Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((until - Date.now()) / 1000)} detik.`)
}
export function loginFail() {
  const n = (readGuard().n || 0) + 1
  const wait = n >= 5 ? Math.min(15 * 60_000, 30_000 * 2 ** (n - 5)) : 0
  localStorage.setItem(GUARD, JSON.stringify({ n, until: wait ? Date.now() + wait : 0 }))
}
export const loginOk = () => localStorage.removeItem(GUARD)

// ---------- L2: penjaga sesi ----------
const IDLE_MS = 15 * 60_000      // tanpa aktivitas -> keluar otomatis
const MAX_MS = 8 * 60 * 60_000   // batas mutlak umur sesi
const START = 'tni_session_started'
const jwtExp = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 } catch { return 0 } }

export function useSessionGuard(session, onExpire) {
  const expire = useRef(onExpire)
  useEffect(() => { expire.current = onExpire })
  const token = session?.access_token
  useEffect(() => {
    if (!token) { localStorage.removeItem(START); return }
    if (!localStorage.getItem(START)) localStorage.setItem(START, String(Date.now()))
    let last = Date.now(), done = false
    const fire = msg => { if (!done) { done = true; expire.current(msg) } }
    const bump = () => { last = Date.now() }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart']
    events.forEach(e => window.addEventListener(e, bump, { passive: true }))
    const onStorage = e => { if (e.key === 'tni_staff_session' && !e.newValue) fire('Anda telah keluar dari tab lain.') }
    window.addEventListener('storage', onStorage)
    const timer = setInterval(() => {
      const exp = jwtExp(token)
      if (Date.now() - last > IDLE_MS) fire('Sesi berakhir karena tidak ada aktivitas selama 15 menit.')
      else if (Date.now() - (Number(localStorage.getItem(START)) || Date.now()) > MAX_MS) fire('Sesi mencapai batas 8 jam. Silakan masuk kembali.')
      else if (exp && Date.now() > exp) fire('Sesi login habis. Silakan masuk kembali.')
    }, 15_000)
    return () => { events.forEach(e => window.removeEventListener(e, bump)); window.removeEventListener('storage', onStorage); clearInterval(timer) }
  }, [token])
}
