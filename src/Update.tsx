import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'

/** The build's file names carry a hash of their content, so the page itself says which version it is. */
export const versionOf = (html: string) => [...new Set(html.match(/assets\/index-[\w-]+\.(?:js|css)/g))].sort().join()
const mine = versionOf(document.head.innerHTML)

const typing = () => document.activeElement instanceof HTMLInputElement && document.activeElement.value !== ''
/** Once for each version, so a page that stays old does not reload again and again. */
const tried = (v: string) => { try { const k = 'daif-salary-version', old = sessionStorage.getItem(k) === v; sessionStorage.setItem(k, v); return old } catch { return true } }

/** Asks the site, not the database, whether a newer version is out: when the app opens, on coming back to it, and every two minutes while it is open.
 *  A page that has only just opened from the browser's copy moves to the new version by itself; later, the person chooses when. */
export function Update() {
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (ready || !mine) return
    let asked = 0
    const ask = async (gap: number, opening = false) => {
      if (document.hidden || Date.now() - asked < gap) return
      asked = Date.now()
      try {
        const r = await fetch('./index.html', { cache: 'no-store' }), now = r.ok ? versionOf(await r.text()) : ''
        if (!now || now === mine) return
        if (opening && !typing() && !tried(now)) location.reload(); else setReady(true)
      } catch { /* offline: ask again later */ }
    }
    const back = () => { ask(15_000) }, old = () => setReady(true) // a part of the old version is no longer on the site
    ask(0, true)
    const t = setInterval(() => ask(0), 120_000)
    document.addEventListener('visibilitychange', back); addEventListener('ask-version', back); addEventListener('vite:preloadError', old)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); removeEventListener('ask-version', back); removeEventListener('vite:preloadError', old) }
  }, [ready])
  return <div role="status" className="no-print">{ready && <div className="update"><p>A new version is ready.</p>
    <button className="btn small" disabled={busy} onClick={() => { setBusy(true); location.reload(); setTimeout(() => setBusy(false), 3000) }}><RefreshCw /> Refresh now</button></div>}</div>
}
