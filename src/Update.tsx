import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'

/** The build's file names carry a hash of their content, so the page itself says which version it is. */
export const versionOf = (html: string) => [...new Set(html.match(/assets\/index-[\w-]+\.(?:js|css)/g))].sort().join()
const mine = versionOf(document.head.innerHTML)

/** Asks the site, not the database, whether a newer version is out: on coming back to the app, and every five minutes while it is open. */
export function Update() {
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (ready || !mine) return
    let asked = Date.now()
    const ask = async (gap: number) => {
      if (document.hidden || Date.now() - asked < gap) return
      asked = Date.now()
      try {
        const r = await fetch('./index.html', { cache: 'no-store' }), now = r.ok ? versionOf(await r.text()) : ''
        if (now && now !== mine) setReady(true)
      } catch { /* offline: ask again later */ }
    }
    const back = () => { ask(15_000) }, old = () => setReady(true) // a part of the old version is no longer on the site
    const t = setInterval(() => ask(0), 300_000)
    document.addEventListener('visibilitychange', back); addEventListener('vite:preloadError', old)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); removeEventListener('vite:preloadError', old) }
  }, [ready])
  return <div role="status" className="no-print">{ready && <div className="update"><p>A new version is ready.</p>
    <button className="btn small" disabled={busy} onClick={() => { setBusy(true); location.reload(); setTimeout(() => setBusy(false), 3000) }}><RefreshCw /> Refresh now</button></div>}</div>
}
