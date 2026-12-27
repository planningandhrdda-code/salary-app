import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/alexandria'
import './style.css'
import { call, hasSession, setToken, type Act, type View } from './api.ts'
import { AdminPage } from './Admin.tsx'
import { AssistantPage } from './Assistant.tsx'
import { FirstTime, Login } from './Login.tsx'
import { forgetPhone } from './push.ts'
import { Update } from './Update.tsx'

const keyFromUrl = () => location.hash.match(/^#\/me\/([0-9a-f]{32})$/)?.[1] ?? null

function App() {
  const [view, setView] = useState<View | null>(null)
  const [linkKey, setLinkKey] = useState(keyFromUrl())
  const [loading, setLoading] = useState(hasSession())
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const turns = useRef(0)

  const leave = useCallback((why = '') => { setToken(''); setPassword(''); setView(null); setNotice(why) }, [])
  const act: Act = useCallback(async (action, data) => {
    if (action === 'open') dispatchEvent(new Event('ask-version')) // Refresh also asks for a newer app
    try { const v = await call<View>(action, data); setView(v); return v } catch (e) {
      if ((e as Error).message === 'SESSION_EXPIRED') leave('You were signed out. Sign in again.')
      throw e
    }
  }, [leave])

  useEffect(() => {
    // A personal link opens its owner's page straight away if they are signed in here, and its own sign-in if someone else is.
    const start = async () => {
      const k = keyFromUrl(), turn = ++turns.current
      if (!hasSession()) { setLinkKey(k); setView(null); setLoading(false); return }
      setLoading(true)
      const v = await call<View>('open').catch((e: Error) => { if (e.message === 'SESSION_EXPIRED') leave('You were signed out. Sign in again.'); else if (turn === turns.current) setNotice(e.message); return null })
      if (turn !== turns.current) return
      const own = v && (!k || v.key === k)
      if (own && k) history.replaceState(null, '', location.pathname)
      setLinkKey(own ? null : k); setView(own ? v : null); setLoading(false)
    }
    start()
    let last = keyFromUrl()
    const f = () => { const k = keyFromUrl(); if (k !== last && (k || hasSession())) start(); last = k }
    addEventListener('hashchange', f)
    return () => { turns.current++; removeEventListener('hashchange', f) }
  }, [leave])

  // A tap on a notification brings the open app forward: show what is new.
  useEffect(() => {
    const f = (e: MessageEvent) => { if (e.data === 'news' && hasSession()) act('open').catch(() => {}) }
    navigator.serviceWorker?.addEventListener('message', f)
    return () => navigator.serviceWorker?.removeEventListener('message', f)
  }, [act])

  // Once signed in, the link leaves the address bar, so Refresh opens the app again.
  const enter = (v: View) => { if (keyFromUrl()) { history.replaceState(null, '', location.pathname); setLinkKey(null) } setNotice(''); setView(v) }
  const signOut = async () => { await Promise.race([forgetPhone(), new Promise((r) => setTimeout(r, 2000))]); call('logout').catch(() => {}); history.replaceState(null, '', location.pathname); leave() }
  if (loading) return <p className="loading" role="status">Opening your salary…</p>
  if (!view) return <Login key={linkKey ?? ''} linkKey={linkKey} notice={notice} onDone={(v, p) => { setPassword(p); enter(v) }} />
  if (view.mustChange) return <FirstTime who={view} password={password} onSaved={(v) => { setPassword(''); setView(v) }} onLeave={signOut} />
  return view.role === 'admin' ? <AdminPage data={view} act={act} setView={setView} signOut={signOut} /> : <AssistantPage data={view} act={act} setView={setView} signOut={signOut} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><Update /><App /></StrictMode>)
