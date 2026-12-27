import { useEffect, useState, type ReactNode } from 'react'
import { KeyRound, LogOut, MoreHorizontal, type LucideIcon } from 'lucide-react'
import { Dialog } from './ui.tsx'

export type Section = { id: string; label: string; icon: LucideIcon; hue: string; badge?: number }

/** The open section lives in the address, so Refresh and Back work. */
export function useSection(list: Section[]) {
  const read = () => list.find((s) => location.hash === `#/${s.id}`)?.id ?? list[0].id
  const [id, setId] = useState(read)
  useEffect(() => {
    const f = () => { setId(read()); scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return [id, (to: string) => { location.hash = `/${to}` }] as const
}

export function Shell({ list, at, go, name, role, onAccount, signOut, children }: { list: Section[]; at: string; go: (id: string) => void; name: string; role: string; onAccount: () => void; signOut: () => void; children: ReactNode }) {
  const [more, setMore] = useState(false)
  const fits = list.length <= 5, first = fits ? list : list.slice(0, 4), rest = fits ? [] : list.slice(4)
  const item = (s: Section, after?: () => void) => <button key={s.id} aria-current={s.id === at ? 'page' : undefined} onClick={() => { go(s.id); after?.() }}>
    <i className={s.hue}><s.icon /></i><span>{s.label}</span>{!!s.badge && <b aria-label={`${s.badge} open`}>{s.badge}</b>}</button>
  return (
    <div className="shell">
      <aside className="side no-print">
        <p className="brand"><img src="./logo.png" alt="Daif Academy" /></p>
        <nav aria-label="Sections">{list.map((s) => item(s))}</nav>
        <div className="who"><p><b>{name}</b><span>{role}</span></p>
          <button className="icon" aria-label="Username and password" title="Username and password" onClick={onAccount}><KeyRound /></button>
          <button className="icon" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut /></button></div>
      </aside>
      <main>{children}</main>
      <nav className="dock no-print" aria-label="Sections">{first.map((s) => item(s))}
        {rest.length > 0 && <button aria-current={rest.some((s) => s.id === at) ? 'page' : undefined} onClick={() => setMore(true)}><i className="plain-i"><MoreHorizontal /></i><span>More</span></button>}</nav>
      {more && <Dialog title="More" onClose={() => setMore(false)}><div className="sheet">{rest.map((s) => item(s, () => setMore(false)))}</div></Dialog>}
    </div>
  )
}
