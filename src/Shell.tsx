import { useEffect, useRef, useState, type ReactNode } from 'react'
import { KeyRound, LogOut, Menu, X, type LucideIcon } from 'lucide-react'

export type Section = { id: string; label: string; icon: LucideIcon; hue: string; badge?: number }

const toTop = () => { document.querySelector('.shell > main')?.scrollTo(0, 0) }

/** The open section lives in the address, so Refresh and Back work. */
export function useSection(list: Section[]) {
  const read = () => list.find((s) => location.hash === `#/${s.id}`)?.id ?? list[0].id
  const [id, setId] = useState(read)
  useEffect(() => {
    const f = () => { setId(read()); toTop() }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return [id, (to: string) => { location.hash = `/${to}` }] as const
}

export function Shell({ list, at, go, name, role, onAccount, signOut, children }: { list: Section[]; at: string; go: (id: string) => void; name: string; role: string; onAccount: () => void; signOut: () => void; children: ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null) // the same menu, slid in from the side on a phone
  useEffect(() => { scrollTo(0, 0) }, []) // the sign-in page is longer than a phone and may have been scrolled
  const shut = () => drawer.current?.close()
  const open = list.some((s) => s.badge)
  const menu = <>
    <nav aria-label="Sections">{list.map((s) => <button key={s.id} aria-current={s.id === at ? 'page' : undefined} onClick={() => { shut(); go(s.id) }}>
      <i className={s.hue}><s.icon /></i><span>{s.label}</span>{!!s.badge && <b aria-label={`${s.badge} open`}>{s.badge}</b>}</button>)}</nav>
    <div className="who"><p><b>{name}</b><span>{role}</span></p>
      <button className="icon" aria-label="Username and password" title="Username and password" onClick={() => { shut(); onAccount() }}><KeyRound /></button>
      <button className="icon" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut /></button></div>
  </>
  return (
    <div className="shell">
      <aside className="side no-print"><p className="brand"><img src="./logo.svg" alt="Daif Academy" /></p>{menu}</aside>
      <header className="strip no-print">
        <button className="icon" aria-label={open ? 'Menu, there are open reports' : 'Menu'} aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><Menu />{open && <i />}</button>
        <p className="brand"><img src="./logo.svg" alt="Daif Academy" /></p>
      </header>
      <dialog ref={drawer} className="drawer side" aria-label="Menu" onClick={(e) => { if (e.target === drawer.current) shut() }}>
        <header><p className="brand"><img src="./logo.svg" alt="" /></p><button className="icon" aria-label="Close menu" onClick={shut}><X /></button></header>{menu}
      </dialog>
      <main>{children}</main>
    </div>
  )
}
