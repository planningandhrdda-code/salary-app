import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, X } from 'lucide-react'

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>
}

/** Runs one action at a time and keeps its error next to the form that started it. */
export function useBusy() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await fn(); return true } catch (e) { setError((e as Error).message); return false } finally { setBusy(false) }
  }, [])
  return { busy, error, run, setError }
}
export const Err = ({ text }: { text: string }) => (text ? <p className="err" role="alert">{text}</p> : null)

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const outside = useRef(false) // a text selection that ends outside must not close the box and lose what was typed
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} onPointerDown={(e) => { outside.current = e.target === ref.current }} onClick={(e) => { if (e.target === ref.current && outside.current) ref.current?.close() }}>
      <div className="dialog">
        <header><h2>{title}</h2><button className="icon" aria-label="Close" onClick={() => ref.current?.close()}><X /></button></header>
        {children}
      </div>
    </dialog>
  )
}

export function CopyButton({ text, label, className = 'btn small' }: { text: string; label: string; className?: string }) {
  const [done, setDone] = useState(false)
  return <button type="button" className={className} onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800) }, () => setDone(false))}>{done ? <Check /> : <Copy />} <span aria-live="polite">{done ? 'Copied' : label}</span></button>
}

/** Asks once, in place, before something is removed. */
export function Sure({ label, ask, onYes, busy, className = 'link' }: { className?: string; label: ReactNode; ask: string; onYes: () => void; busy?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!open) return <button type="button" className={className} disabled={busy} onClick={() => setOpen(true)}>{label}</button>
  return <span className="sure">{ask} <button type="button" className="link" onClick={() => { setOpen(false); onYes() }}>Yes</button> <button type="button" className="link" onClick={() => setOpen(false)}>No</button></span>
}

export function Stars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  return (
    <span className="stars" role={onChange ? 'radiogroup' : 'img'} aria-label={onChange ? 'Rating' : `${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const star = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" className={n <= value ? 'on' : ''} /></svg>
        return onChange ? <button key={n} type="button" role="radio" aria-checked={n === value} aria-label={`${n} of 5`} onClick={() => onChange(n)}>{star}</button> : <span key={n}>{star}</span>
      })}
    </span>
  )
}

const HUES = ['azure', 'blush', 'aqua', 'ice', 'mist', 'sky', 'rose', 'mint']
/** The same name always gets the same colour. */
export function Face({ name, off }: { name: string; off?: boolean }) {
  const w = name.trim().split(/\s+/), hue = HUES[[...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % HUES.length]
  return <span className={`face ${off ? 'off' : hue}`} aria-hidden="true">{(w[0]?.[0] ?? '').toUpperCase()}{(w.length > 1 ? w[w.length - 1][0] : '').toUpperCase()}</span>
}

export function Periods({ list, value, onPick }: { list: string[]; value: string; onPick: (p: string) => void }) {
  if (list.length < 2) return <p className="period">{value}</p>
  return <select className="period" aria-label="Salary period" value={value} onChange={(e) => onPick(e.target.value)}>{list.map((p) => <option key={p}>{p}</option>)}</select>
}
