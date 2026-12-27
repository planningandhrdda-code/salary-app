import { useEffect, useState } from 'react'
import { BellRing, Check, Send, SquarePlus } from 'lucide-react'
import type { Act, Admin, Notice } from './api.ts'
import { day, periodProblem } from './logic.ts'
import type { usePush } from './push.ts'
import { Err, Sure, useBusy } from './ui.tsx'

export type Push = ReturnType<typeof usePush>
const HOME = <ol><li>Press Share in Safari, then <b>Add to Home Screen</b>.</li><li>Open Salaries from the new icon and sign in once.</li><li>Press <b>Allow notifications</b> there.</li></ol>

/** Asks an assistant once to allow notifications, on the page that opens first. */
export function AskNotify({ push }: { push: Push }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('daif-salary-ask') === 'no' } catch { return false } })
  const { busy, error, run } = useBusy()
  if (hidden || (push.state !== 'off' && push.state !== 'home')) return null
  const later = () => { try { localStorage.setItem('daif-salary-ask', 'no') } catch { /* private mode */ } setHidden(true) }
  return <section className="tile soft ask no-print"><i className="azure">{push.state === 'home' ? <SquarePlus /> : <BellRing />}</i>
    <div><h2>Get a message when your salary is ready</h2>{push.state === 'home' ? <><p>On an iPhone this works from the Home Screen:</p>{HOME}</> : <p>A notification on this device, even when the app is closed.</p>}<Err text={error} /></div>
    <p className="acts">{push.state === 'off' && <button className="btn dark" disabled={busy} onClick={() => run(push.turnOn)}>Allow notifications</button>}<button className="link" onClick={later}>Not now</button></p>
  </section>
}

/** The same choice in My account, where it can also be turned off and tried. */
export function NotifyChoice({ push }: { push: Push }) {
  const { busy, error, run } = useBusy()
  const [tried, setTried] = useState(false)
  const s = push.state
  return <><p>{s === null ? 'Checking' : s === 'on' ? 'On, on this device' : s === 'off' ? 'Off' : s === 'home' ? 'Needs the Home Screen app' : s === 'blocked' ? 'Blocked by this browser' : 'Not possible in this browser'}</p>
    {s === 'home' && HOME}{s === 'blocked' && <small>Allow notifications for this site in the browser's settings, then open the app again.</small>}
    {s === 'on' && <p className="acts"><button className="link" disabled={busy} onClick={() => run(async () => { await push.test(); setTried(true) })}>Send a test</button><button className="link" disabled={busy} onClick={() => run(push.turnOff)}>Turn off</button></p>}
    {s === 'off' && <p className="acts"><button className="btn small" disabled={busy} onClick={() => run(push.turnOn)}>Allow notifications</button></p>}
    {tried && s === 'on' && <small role="status">Sent. It appears within a minute.</small>}<Err text={error} /></>
}

/** The three messages of a period: what was sent, and the one that can go now. */
export function Tell({ data, act, period }: { data: Admin; act: Act; period: string }) {
  const { busy, error, run } = useBusy()
  const made = data.lines.some((l) => l.period === period), now = made && period === data.current && !data.ready
  const steps: { kind: Notice['kind']; can: boolean; wait: string; label: string; ask: string; go: () => Promise<unknown> }[] = [
    { kind: 'preparing', can: !made && !periodProblem(period), wait: made ? 'Not sent' : 'Write the period first', label: 'Tell the team', ask: 'Send it to the team now?', go: () => act('notice_send', { kind: 'preparing', period }) },
    { kind: 'accountant', can: now, wait: made ? 'Not sent' : 'After you create the period', label: 'They are with the accountant', ask: 'Send it to the team now?', go: () => act('notice_send', { kind: 'accountant', period }) },
    { kind: 'ready', can: now, wait: 'After you create the period', label: 'Show it', ask: 'Show the salaries to everyone and send this?', go: () => act('settings_save', { period: data.current, ready: true, top: data.top }) },
  ]
  const of = (k: string) => data.notices.find((n) => n.kind === k && n.period === period), sending = data.notices.some((n) => !n.old && n.sent === null && Date.now() - Date.parse(n.at) < 60_000)
  useEffect(() => { if (!sending) return; const t = setTimeout(() => act('open').catch(() => {}), 4000); return () => clearTimeout(t) }, [sending, data, act])
  return <section className="tile soft tell"><div className="head"><h2>Tell the team, {period || 'new period'}</h2><p className="quiet">{data.phones} {data.phones === 1 ? 'assistant has' : 'assistants have'} notifications on</p></div>
    <ol>{steps.map((s, i) => { const n = of(s.kind), t = data.texts[s.kind], sent = n && !n.old
      return <li key={s.kind} className={sent ? 'done' : s.can ? 'now' : ''}><i>{sent ? <Check /> : i + 1}</i><div><b>{t.title}</b><small>{t.body.split('\n').map((x) => <span key={x}>{x}</span>)}</small></div>
        <div className="do">{sent && <span className="tag ok">{n.sent === null ? sending ? 'Sending' : 'Sent' : `Sent ${day(n.at)}, ${n.sent} of ${n.phones} ${n.phones === 1 ? 'device' : 'devices'}`}</span>}
          {s.can && (!sent || s.kind === 'ready') ? <Sure className="btn dark" busy={busy} label={<><Send /> {s.label}</>} ask={n && s.kind === 'ready' ? 'Show the salaries to everyone? The message was already sent.' : s.ask} onYes={() => run(s.go)} /> : !sent && <span className="quiet">{s.wait}</span>}</div></li> })}</ol>
    <Err text={error} /></section>
}
