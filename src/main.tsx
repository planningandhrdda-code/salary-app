import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/alexandria'
import './style.css'
import { call, hasSession, setToken, type Act, type View } from './api.ts'
import { AdminPage } from './Admin.tsx'
import { AssistantPage } from './Assistant.tsx'
import { FirstTime, Login } from './Login.tsx'

const keyFromUrl = () => location.hash.match(/^#\/me\/([0-9a-f]{32})$/)?.[1] ?? null

function App() {
  const [view, setView] = useState<View | null>(null)
  const [loading, setLoading] = useState(hasSession())
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [linkKey, setLinkKey] = useState(keyFromUrl())

  const leave = useCallback((why = '') => { setToken(''); setPassword(''); setView(null); setNotice(why) }, [])
  const act: Act = useCallback(async (action, data) => {
    try { const v = await call<View>(action, data); setView(v); return v } catch (e) {
      if ((e as Error).message === 'SESSION_EXPIRED') leave('You were signed out. Sign in again.')
      throw e
    }
  }, [leave])

  useEffect(() => {
    if (hasSession()) act('open').catch(() => {}).finally(() => setLoading(false))
    const f = () => setLinkKey(keyFromUrl())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [act])

  const signOut = () => { call('logout').catch(() => {}); leave() }
  if (loading) return <p className="loading" role="status">Opening your salary…</p>
  if (!view) return <Login key={linkKey ?? ''} linkKey={linkKey} notice={notice} onDone={(v, p) => { setPassword(p); setNotice(''); setView(v) }} />
  if (view.mustChange) return <FirstTime who={view} password={password} onSaved={(v) => { setPassword(''); setView(v) }} onLeave={signOut} />
  return view.role === 'admin' ? <AdminPage data={view} act={act} setView={setView} signOut={signOut} /> : <AssistantPage data={view} act={act} setView={setView} signOut={signOut} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
