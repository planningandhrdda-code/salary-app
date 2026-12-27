import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { call, setToken, type MustChange, type View } from './api.ts'
import { CrowdEnd, CrowdStart, useEyes } from './Crowd.tsx'
import { Err, Field, useBusy } from './ui.tsx'

/** Shown wherever an assistant types a password. The server keeps what was typed only when the page sends "told". */
export const SEEN = "Dr Khaled can see this password, so don't use one from your email or bank."

export function Password({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return <div className="pw"><input id={id} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    <button type="button" className="icon" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</button></div>
}

function Gate({ children }: { children: React.ReactNode }) {
  const page = useRef<HTMLElement>(null)
  useEyes(page)
  return <main className="gate" ref={page}><CrowdStart /><section className="gate-form"><img src="./logo.svg" alt="Daif Academy" className="logo" />{children}</section><CrowdEnd /></main>
}

export function Login({ linkKey, notice, onDone }: { linkKey: string | null; notice: string; onDone: (v: View, password: string) => void }) {
  const [who, setWho] = useState<{ username: string; name: string; first: boolean } | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [keep, setKeep] = useState(true)
  const [linkError, setLinkError] = useState('')
  const { busy, error, run } = useBusy()
  useEffect(() => {
    if (!linkKey) return
    call<{ username: string; name: string; first: boolean }>('link', { key: linkKey }).then((w) => { setWho(w); setUsername(w.username) }, (e) => setLinkError(e.message))
  }, [linkKey])
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => {
      const r = await call<{ ok: boolean; msg?: string; token?: string }>('login', { username, password, keep, told: true })
      if (!r.ok) throw new Error(r.msg)
      setToken(r.token!, keep)
      onDone(await call<View>('open'), password)
    })
  }
  return (
    <Gate>
      <h1>{who ? `Hello, ${who.name.split(' ')[0]}` : 'Your salary, up close'}</h1>
      <p>{who?.first ? 'Use the username and password from your Slack message. You choose your own right after.' : 'Sign in to see every part of your salary.'}</p>
      {notice && <p className="info" role="status">{notice}</p>}
      <Err text={linkError} />
      <form onSubmit={submit}>
        <Field label="Username">{(id) => <input id={id} value={username} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(e.target.value)} />}</Field>
        <Field label="Password">{(id) => <Password id={id} value={password} onChange={setPassword} autoComplete="current-password" />}</Field>
        <label className="check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep me signed in on this device</label>
        <Err text={error} />
        <button className="btn dark" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="quiet">Dr Khaled can see assistants' passwords here. Forgot yours? Ask on Slack.</p>
    </Gate>
  )
}

/** The first sign-in asks for both. Later, My account changes one part at a time. */
export function AccountForm({ part, username: old, current: known, seen, onSaved, button }: { part?: 'username' | 'password'; username: string; current?: string; seen: boolean; onSaved: (v: View) => void; button: string }) {
  const [username, setUsername] = useState(old)
  const [current, setCurrent] = useState(known ?? '')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const { busy, error, run } = useBusy()
  const name = part !== 'password', pass = part !== 'username'
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => {
      if (pass && password !== again) throw new Error('The two new passwords are not the same.')
      onSaved(await call<View>('account_save', { current, username, password, told: seen }))
    })
  }
  return (
    <form onSubmit={submit}>
      {name && <Field label="Username" hint="English letters or numbers, no spaces.">{(id) => <input id={id} value={username} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(e.target.value)} />}</Field>}
      {!known && <Field label="Current password">{(id) => <Password id={id} value={current} onChange={setCurrent} autoComplete="current-password" />}</Field>}
      {pass && <><Field label="New password" hint={`At least 8 characters.${seen ? ` ${SEEN}` : ''}`}>{(id) => <Password id={id} value={password} onChange={setPassword} autoComplete="new-password" />}</Field>
      <Field label="New password again">{(id) => <Password id={id} value={again} onChange={setAgain} autoComplete="new-password" />}</Field></>}
      <Err text={error} />
      <button className="btn" disabled={busy || !current || (pass ? !password || !again : username.trim() === old)}>{busy ? 'Saving…' : button}</button>
    </form>
  )
}

export function FirstTime({ who, password, onSaved, onLeave }: { who: MustChange; password: string; onSaved: (v: View) => void; onLeave: () => void }) {
  return (
    <Gate>
      <h1>Make it yours, {who.name.split(' ')[0]}</h1>
      <p>Choose your own username and password. The ones from Slack stop working after this.</p>
      <AccountForm seen={who.name !== 'Admin'} username={who.username} current={password || undefined} onSaved={onSaved} button="Save and see my salary" />
      <p className="quiet"><button className="link" onClick={onLeave}>Sign out</button></p>
    </Gate>
  )
}
