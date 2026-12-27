import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/alexandria'
import './style.css'
import { call, hasSession, setToken, type Act, type View } from './api.ts'
import { AdminPage } from './Admin.tsx'
import { AssistantPage } from './Assistant.tsx'
import { FirstTime, Login } from './Login.tsx'
import { Update } from './Update.tsx'

const keyFromUrl = () => location.hash.match(/^#\/me\/([0-9a-f]{32})$/)?.[1] ?? null

function App() {
  const [view, setView] = useState<View | null>(null)
  const [linkKey, setLinkKey] = useState(keyFromUrl())
  const [loading, setLoading] = useState(hasSession() && !linkKey)
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')

  const leave = useCallback((why = '') => { setToken(''); setPassword(''); setView(null); setNotice(why) }, [])
  const act: Act = useCallback(async (action, data) => {
    try { const v = await call<View>(action, data); setView(v); return v } catch (e) {
      if ((e as Error).message === 'SESSION_EXPIRED') leave('You were signed out. Sign in again.')
      throw e
    }
  }, [leave])

  useEffect(() => {
    // A personal link always opens its own sign-in, even when someone else is signed in on this tab.
    if (hasSession() && !keyFromUrl()) act('open').catch(() => {}).finally(() => setLoading(false))
    const f = () => { const k = keyFromUrl(); setLinkKey(k); if (k) leave() }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [act, leave])

  // Once signed in, the link leaves the address bar, so Refresh opens the app again.
  const enter = (v: View) => { if (keyFromUrl()) { history.replaceState(null, '', location.pathname); setLinkKey(null) } setNotice(''); setView(v) }
  const signOut = () => { call('logout').catch(() => {}); history.replaceState(null, '', location.pathname); leave() }
  if (loading) return <p className="loading" role="status">Opening your salary…</p>
  if (!view) return <Login key={linkKey ?? ''} linkKey={linkKey} notice={notice} onDone={(v, p) => { setPassword(p); enter(v) }} />
  if (view.mustChange) return <FirstTime who={view} password={password} onSaved={(v) => { setPassword(''); setView(v) }} onLeave={signOut} />
  return view.role === 'admin' ? <AdminPage data={view} act={act} setView={setView} signOut={signOut} /> : <AssistantPage data={view} act={act} setView={setView} signOut={signOut} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><Update /><App /></StrictMode>)
