import { useCallback, useEffect, useState } from 'react'
import { call } from './api.ts'

/** Notifications on this phone or browser. On an iPhone they only work in the app that was added to the Home Screen. */
export type PushState = 'no' | 'home' | 'blocked' | 'off' | 'on'
const KEY = 'daif-salary-notify' // whose notifications this device gets
const kept = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const keep = (id: string | null) => { try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY) } catch { /* private mode */ } }
const iphone = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isApp = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const device = () => (/iPhone/.exec(navigator.userAgent) ?? /iPad/.exec(navigator.userAgent) ?? /Android/.exec(navigator.userAgent) ?? /Windows/.exec(navigator.userAgent) ?? /Mac/.exec(navigator.userAgent) ?? ['Other'])[0]
const worker = async () => { await navigator.serviceWorker.register('./sw.js'); return navigator.serviceWorker.ready }
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0))

async function subscribe() {
  const reg = await worker()
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const key = await call<string | null>('phone_key')
    if (!key) throw new Error('Notifications are not ready yet. Try again later.')
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })
  }
  const { keys } = sub.toJSON()
  await call('phone_on', { endpoint: sub.endpoint, p256dh: keys?.p256dh, auth: keys?.auth, device: device() })
}
const current = async () => (await navigator.serviceWorker.getRegistration('./'))?.pushManager.getSubscription()

async function look(id: string): Promise<PushState> {
  if (iphone() && !isApp()) return 'home'
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return 'no'
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted' || kept() !== id) return 'off'
  if (!(await current())) await subscribe() // the browser dropped it: ask for a new one
  return 'on'
}

/** Someone who signs out gets no more notifications here. Call it while still signed in. */
export async function forgetPhone() {
  if (!kept()) return
  keep(null)
  const sub = await current().catch(() => null)
  if (sub) { await call('phone_off', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe().catch(() => {}) }
}

export function usePush(id: string) {
  const [state, setState] = useState<PushState | null>(null)
  useEffect(() => { let on = true; look(id).catch(() => 'off' as const).then((s) => { if (on) setState(s) }); return () => { on = false } }, [id])
  const turnOn = useCallback(async () => { // straight from a tap: an iPhone asks only then
    const p = await Notification.requestPermission()
    if (p !== 'granted') { setState(p === 'denied' ? 'blocked' : 'off'); return }
    await subscribe(); keep(id); setState('on')
  }, [id])
  const turnOff = useCallback(async () => { await forgetPhone(); setState('off') }, [])
  const test = useCallback(async () => { const s = await current(); await call('phone_test', { endpoint: s?.endpoint }) }, [])
  return { state, turnOn, turnOff, test }
}
