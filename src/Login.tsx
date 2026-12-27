import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { call, setToken, type MustChange, type View } from './api.ts'
import { Lens } from './Lens.tsx'
import { Err, Field, useBusy } from './ui.tsx'

const DEMO = [['Chats', 9], ['Tasks', 5], ['Bonus', 2.4], ['Supervision', 4], ['Uber', 0.8], ['Extra', 1.6]].map(([k, v]) => ({ key: String(k), label: String(k), value: Number(v) }))

export function Password({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return <div className="pw"><input id={id} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    <button type="button" className="icon" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</button></div>
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="gate"><div className="gate-art"><Lens cells={DEMO} label="Parts of a salary" /></div><section className="gate-form"><img src="./logo.png" alt="Daif Academy" className="logo" />{children}</section></main>
}

export function Login({ linkKey, notice, onDone }: { linkKey: string | null; notice: string; onDone: (v: View, password: string) => void }) {
  const [who, setWho] = useState<{ username: string; name: string; first: boolean } | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [linkError, setLinkError] = useState('')
  const { busy, error, run } = useBusy()
  useEffect(() => {
    if (!linkKey) return
    call<{ username: string; name: string; first: boolean }>('link', { key: linkKey }).then((w) => { setWho(w); setUsername(w.username) }, (e) => setLinkError(e.message))
  }, [linkKey])
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => {
      const r = await call<{ ok: boolean; msg?: string; token?: string }>('login', { username, password })
      if (!r.ok) throw new Error(r.msg)
      setToken(r.token!)
      onDone(await call<View>('open'), password)
    })
  }
  return (
    <Shell>
      <h1>{who ? `Hello, ${who.name.split(' ')[0]}` : 'Your salary, up close'}</h1>
      <p>{who?.first ? 'Use the username and password from your Slack message. You choose your own right after.' : 'Sign in to see every part of your salary.'}</p>
      {notice && <p className="info" role="status">{notice}</p>}
      <Err text={linkError} />
      <form onSubmit={submit}>
        <Field label="Username">{(id) => <input id={id} value={username} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(e.target.value)} />}</Field>
        <Field label="Password">{(id) => <Password id={id} value={password} onChange={setPassword} autoComplete="current-password" />}</Field>
        <Err text={error} />
        <button className="btn" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="quiet">Forgot them? Ask Dr Khaled on Slack for new ones.</p>
    </Shell>
  )
}

/** Used on the first sign-in, and later from the account menu. */
export function AccountForm({ username: old, current: known, onSaved, button }: { username: string; current?: string; onSaved: (v: View) => void; button: string }) {
  const [username, setUsername] = useState(old)
  const [current, setCurrent] = useState(known ?? '')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const { busy, error, run } = useBusy()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => {
      if (password !== again) throw new Error('The two new passwords are not the same.')
      onSaved(await call<View>('account_save', { current, username, password }))
    })
  }
  return (
    <form onSubmit={submit}>
      <Field label="Username" hint="English letters or numbers, no spaces.">{(id) => <input id={id} value={username} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(e.target.value)} />}</Field>
      {!known && <Field label="Current password">{(id) => <Password id={id} value={current} onChange={setCurrent} autoComplete="current-password" />}</Field>}
      <Field label="New password" hint="At least 8 characters.">{(id) => <Password id={id} value={password} onChange={setPassword} autoComplete="new-password" />}</Field>
      <Field label="New password again">{(id) => <Password id={id} value={again} onChange={setAgain} autoComplete="new-password" />}</Field>
      <Err text={error} />
      <button className="btn" disabled={busy || !current || !password || !again}>{busy ? 'Saving…' : button}</button>
    </form>
  )
}

export function FirstTime({ who, password, onSaved, onLeave }: { who: MustChange; password: string; onSaved: (v: View) => void; onLeave: () => void }) {
  return (
    <Shell>
      <h1>Make it yours, {who.name.split(' ')[0]}</h1>
      <p>Choose a username and a password that only you know. The ones from Slack stop working after this.</p>
      <AccountForm username={who.username} current={password || undefined} onSaved={onSaved} button="Save and see my salary" />
      <p className="quiet"><button className="link" onClick={onLeave}>Sign out</button></p>
    </Shell>
  )
}
