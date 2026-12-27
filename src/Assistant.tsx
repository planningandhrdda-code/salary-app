import { useMemo, useState } from 'react'
import { Download, KeyRound, LogOut } from 'lucide-react'
import type { Act, Mine, View } from './api.ts'
import { BlurredLens, Lens, STAINS } from './Lens.tsx'
import { AccountForm } from './Login.tsx'
import { chatText, day, inNet, kindOf, money, net, signed, sortPeriods, sum, today, type Line } from './logic.ts'
import { Dialog, Err, Field, Stars, Sure, useBusy } from './ui.tsx'

export function AssistantPage({ data, act, setView, signOut }: { data: Mine; act: Act; setView: (v: View) => void; signOut: () => void }) {
  const periods = useMemo(() => sortPeriods([...data.lines.map((l) => l.period), data.current]), [data])
  const [period, setPeriod] = useState(data.current || periods[0] || '')
  const [picked, setPicked] = useState<string | null>(null)
  const [account, setAccount] = useState(false)

  const waiting = period === data.current && !data.ready
  const mine = data.lines.filter((l) => l.period === period)
  const main = inNet(mine), carry = mine.filter((l) => kindOf(l) === 'carry')
  const total = net(mine)
  const older = periods[periods.indexOf(period) + 1]
  const before = older && data.lines.some((l) => l.period === older) ? net(data.lines.filter((l) => l.period === older)) : null
  const receipt = data.receipts.find((r) => r.period === period)
  const message = data.messages.find((m) => m.period === period)
  const cells = useMemo(() => main.map((l, i) => ({ key: `${l.dept} ${i}`, label: l.dept, value: Number(l.amount), hollow: l.amount < 0 })), [data, period])
  const show = picked === null ? null : main[cells.findIndex((c) => c.key === picked)]
  const pick = (p: string) => { setPeriod(p); setPicked(null) }

  return (
    <div className="mine">
      <header className="bar">
        <img src="./logo.png" alt="Daif Academy" />
        <nav aria-label="Salary period" className="chips">{periods.map((p) => <button key={p} aria-current={p === period ? 'true' : undefined} onClick={() => pick(p)}>{p}</button>)}</nav>
        <div className="tools"><button className="icon" aria-label="Username and password" title="Username and password" onClick={() => setAccount(true)}><KeyRound /></button><button className="icon" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut /></button></div>
      </header>

      <section className="hero">
        <div className="hero-text">
          <div className="slide"><b>{data.name}</b><span>{data.id}</span><span>{period}</span></div>
          {waiting ? <><h1>Not in focus yet</h1><p>Your {period} salary is still being prepared. It appears here as soon as it is ready.</p></>
            : !mine.length ? <><h1>No salary here</h1><p>There are no salary lines for you in {period}. If that looks wrong, report it below.</p></>
            : <>
              <h1><span className="big">{money(total)}</span> <span className="egp">EGP</span></h1>
              {before !== null && <p>{total === before ? `The same as ${older}` : `${signed(total - before)} EGP compared with ${older}`}</p>}
              {receipt && <p className="stamp">Received {day(receipt.date)}</p>}
              <button className="btn dark no-print" onClick={() => print()}><Download /> Save payslip as PDF</button>
            </>}
        </div>
        <div className="hero-lens">
          {main.length ? <Lens cells={cells} picked={picked} onPick={setPicked} format={money} /> : <BlurredLens />}
          {main.length > 0 && <p className="under-lens no-print" aria-live="polite">{show ? <><b>{show.dept}: {money(show.amount)} EGP</b>{chatText(show) && `, ${chatText(show)}`}</> : main.length > 1 ? 'Each cell is a part of your salary. Tap one to look closer.' : ''}</p>}
        </div>
      </section>

      <main className="wrap">
        {mine.length > 0 && <section className="parts">
          <h2>What it is made of</h2>
          <Rows lines={main} total={total} picked={picked} onPick={setPicked} />
          <p className="total"><span>Net salary</span><b>{money(total)} EGP</b></p>
          {carry.length > 0 && <div className="carry"><h3>Coming in your next salary</h3><ul className="plain">{carry.map((l, i) => <li key={i}><span>{l.dept}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)} EGP</b></li>)}</ul>{carry.length > 1 && <p className="total"><span>Total to be added</span><b>{money(sum(carry))} EGP</b></p>}</div>}
          {message && <blockquote dir="auto"><b>Message from Daif Academy</b>{message.text}</blockquote>}
        </section>}

        <div className="two no-print">
          {mine.length > 0 && <Received key={'r' + period} data={data} period={period} act={act} />}
          <History data={data} periods={periods} period={period} onPick={pick} />
          <Rate key={'s' + period} data={data} period={period} act={act} />
          <Problems key={'p' + period} data={data} period={period} act={act} />
        </div>
        {data.top.length > 0 && <section className="tops no-print"><h2>Top achievers</h2><ol>{data.top.map((t) => <li key={t}>{t}</li>)}</ol></section>}
        <p className="print-only quiet">Daif Academy salary statement, printed {day(today())}</p>
      </main>
      {account && <Dialog title="Username and password" onClose={() => setAccount(false)}><AccountForm username={data.username} onSaved={(v) => { setView(v); setAccount(false) }} button="Save" /></Dialog>}
    </div>
  )
}

function Rows({ lines, total, picked, onPick }: { lines: Line[]; total: number; picked: string | null; onPick: (k: string | null) => void }) {
  const gross = lines.reduce((s, l) => s + Math.max(0, Number(l.amount)), 0) || total || 1
  return <ul className="rows">{lines.map((l, i) => {
    const key = `${l.dept} ${i}`, [fill, dark] = STAINS[i % STAINS.length]
    return <li key={key}><button aria-pressed={picked === key} onClick={() => onPick(picked === key ? null : key)}>
      <i style={{ background: l.amount < 0 ? '#fff' : fill, borderColor: dark, borderStyle: l.amount < 0 ? 'dashed' : 'solid' }} />
      <span>{l.dept}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}<em style={{ width: `${(Math.abs(l.amount) / gross) * 100}%`, background: dark }} /></span>
      <b>{money(l.amount)}</b>
    </button></li>
  })}</ul>
}

function Received({ data, period, act }: { data: Mine; period: string; act: Act }) {
  const r = data.receipts.find((x) => x.period === period)
  const [date, setDate] = useState(today())
  const [comment, setComment] = useState('')
  const { busy, error, run } = useBusy()
  if (r) return (
    <section><h2>Money received</h2>
      <p>You confirmed it on {day(r.date)}.</p>
      {r.comment && <p className="said" dir="auto">{r.comment}</p>}
      <p className="acts">{r.comment && <Sure busy={busy} label="Delete my comment" ask="Delete it?" onYes={() => run(() => act('receipt_comment_delete', { period }))} />}
        <Sure busy={busy} label="I pressed it by mistake" ask="Mark as not received?" onYes={() => run(() => act('receipt_undo', { period }))} /></p><Err text={error} />
    </section>
  )
  return (
    <section><h2>Did the money reach you?</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(() => act('receipt_save', { period, date, comment })) }}>
        <Field label="Date you received it">{(id) => <input id={id} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Field label="Comment (optional)">{(id) => <textarea id={id} dir="auto" rows={2} maxLength={1500} value={comment} onChange={(e) => setComment(e.target.value)} />}</Field>
        <Err text={error} /><button className="btn" disabled={busy}>I received it</button>
      </form>
    </section>
  )
}

function History({ data, periods, period, onPick }: { data: Mine; periods: string[]; period: string; onPick: (p: string) => void }) {
  const rows = periods.filter((p) => data.lines.some((l) => l.period === p)).map((p) => ({ p, n: net(data.lines.filter((l) => l.period === p)) }))
  const max = Math.max(1, ...rows.map((r) => r.n))
  if (!rows.length) return null
  return <section><h2>Month by month</h2><ul className="hist">{rows.map((r) => <li key={r.p}><button aria-current={r.p === period ? 'true' : undefined} onClick={() => onPick(r.p)}><span>{r.p}</span><i><em style={{ width: `${Math.max(2, (r.n / max) * 100)}%` }} /></i><b>{money(r.n)}</b></button></li>)}</ul></section>
}

function Rate({ data, period, act }: { data: Mine; period: string; act: Act }) {
  const old = data.ratings.find((r) => r.period === period)
  const [edit, setEdit] = useState(!old)
  const [stars, setStars] = useState(old?.stars ?? 0)
  const [recs, setRecs] = useState(old?.recs ?? '')
  const [feedback, setFeedback] = useState(old?.feedback ?? '')
  const { busy, error, run } = useBusy()
  if (old && !edit) return (
    <section><h2>Your rating for {period}</h2><Stars value={old.stars} />
      {old.recs && <p className="said" dir="auto">{old.recs}</p>}{old.feedback && <p className="said" dir="auto">{old.feedback}</p>}
      <p className="acts"><button className="link" onClick={() => setEdit(true)}>Change it</button><Sure busy={busy} label="Remove it" ask="Remove your rating?" onYes={() => run(async () => { await act('rating_undo', { period }); setStars(0); setRecs(''); setFeedback(''); setEdit(true) })} /></p><Err text={error} />
    </section>
  )
  return (
    <section><h2>How was this month?</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { await act('rating_save', { period, stars, recs, feedback }); setEdit(false) }) }}>
        <Stars value={stars} onChange={setStars} />
        <Field label="What should we improve?">{(id) => <textarea id={id} dir="auto" rows={2} maxLength={1500} value={recs} onChange={(e) => setRecs(e.target.value)} />}</Field>
        <Field label="Anything else?">{(id) => <textarea id={id} dir="auto" rows={2} maxLength={1500} value={feedback} onChange={(e) => setFeedback(e.target.value)} />}</Field>
        <Err text={error} /><button className="btn" disabled={busy || !stars}>Send rating</button>
      </form>
    </section>
  )
}

function Problems({ data, period, act }: { data: Mine; period: string; act: Act }) {
  const [text, setText] = useState('')
  const { busy, error, run } = useBusy()
  return (
    <section><h2>Something wrong?</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { await act('complaint_add', { period, text }); setText('') }) }}>
        <Field label={`Tell us about your ${period} salary`}>{(id) => <textarea id={id} dir="auto" rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say which task or amount is wrong, and what you expected." />}</Field>
        <Err text={error} /><button className="btn" disabled={busy || !text.trim()}>Send report</button>
      </form>
      {data.complaints.length > 0 && <ul className="cards">{data.complaints.map((c) => <li key={c.no}>
        <p className="meta"><b className={c.status === 'Resolved' ? 'tag ok' : 'tag'}>{c.status}</b> {c.period}, {day(c.at)}</p>
        <p dir="auto">{c.text}</p>
        {c.reply && <p className="said" dir="auto"><b>Reply:</b> {c.reply}</p>}
        <Sure busy={busy} label="Delete" ask="Delete this report?" onYes={() => run(() => act('complaint_delete', { no: c.no, period }))} /></li>)}</ul>}
    </section>
  )
}
