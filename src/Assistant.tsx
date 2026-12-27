import { useMemo, useState } from 'react'
import { ChartNoAxesColumn, CircleCheckBig, CircleUserRound, MessageCircleWarning, Microscope, Star } from 'lucide-react'
import type { Act, Mine, View } from './api.ts'
import { BlurredLens, Lens, STAINS } from './Lens.tsx'
import { chatText, day, inNet, kindOf, money, net, PROBLEMS, signed, sortPeriods, sum, today, type Line } from './logic.ts'
import { MyAccount } from './Account.tsx'
import { AskNotify } from './Notify.tsx'
import { usePush } from './push.ts'
import { Columns } from './Columns.tsx'
import { SlipButton } from './export.tsx'
import { Shell, useSection, type Section } from './Shell.tsx'
import { Dialog, Err, Face, Field, Periods, Stars, Sure, useBusy } from './ui.tsx'

const SECTIONS: Section[] = [
  { id: 'salary', label: 'My salary', icon: Microscope, hue: 'azure' }, { id: 'months', label: 'Months', icon: ChartNoAxesColumn, hue: 'ice' },
  { id: 'rate', label: 'Rate us', icon: Star, hue: 'mist' }, { id: 'report', label: 'Report', icon: MessageCircleWarning, hue: 'blush' },
  { id: 'account', label: 'My account', icon: CircleUserRound, hue: 'mint' }]

export function AssistantPage({ data, act, setView, signOut }: { data: Mine; act: Act; setView: (v: View) => void; signOut: () => void }) {
  const periods = useMemo(() => sortPeriods([...data.lines.map((l) => l.period), data.current]), [data])
  const [period, setPeriod] = useState(data.current || periods[0] || '')
  const [at, go] = useSection(SECTIONS)
  const push = usePush(data.id), step = data.step
  return (
    <Shell list={SECTIONS} at={at} go={go} name={data.name} role={`@${data.username}`} signOut={signOut}>
      <header className="top"><h1>{at === 'salary' ? `Hello, ${data.name.split(' ')[0]}` : at === 'months' ? 'Month by month' : at === 'rate' ? 'How was this month?' : at === 'account' ? 'My account' : 'Something wrong?'}</h1>
        {at !== 'months' && at !== 'account' && <Periods list={periods} value={period} onPick={setPeriod} />}</header>
      {at === 'salary' && step && step.period !== data.current && <p className="info step"><b>{step.period}</b> {step.title}.</p>}
      {at === 'salary' && <AskNotify push={push} />}
      {at === 'salary' && <Salary key={period} data={data} period={period} periods={periods} act={act} />}
      {at === 'months' && <Months data={data} periods={periods} period={period} onPick={(p) => { setPeriod(p); go('salary') }} />}
      {at === 'rate' && <Rate key={period} data={data} period={period} act={act} />}
      {at === 'report' && <Problems key={period} data={data} period={period} act={act} />}
      {at === 'account' && <MyAccount name={data.name} role="Assistant" username={data.username} link={data.key} push={push} setView={setView} />}
      <p className="wish" lang="ar" dir="rtl">كل شهر و انتم طيبين ♥️</p>
    </Shell>
  )
}

function Salary({ data, period, periods, act }: { data: Mine; period: string; periods: string[]; act: Act }) {
  const [picked, setPicked] = useState<string | null>(null)
  const waiting = period === data.current && !data.ready
  const mine = data.lines.filter((l) => l.period === period)
  const main = inNet(mine), carry = mine.filter((l) => kindOf(l) === 'carry'), total = net(mine)
  const older = periods[periods.indexOf(period) + 1]
  const before = older && data.lines.some((l) => l.period === older) ? net(data.lines.filter((l) => l.period === older)) : null
  const receipt = data.receipts.find((r) => r.period === period), message = data.messages.find((m) => m.period === period)
  const cells = useMemo(() => main.map((l, i) => ({ key: `${l.dept} ${i}`, label: l.dept, value: Number(l.amount) })), [data, period])
  const show = picked === null ? null : main[cells.findIndex((c) => c.key === picked)]
  return (
    <div className="bento">
      <section className="tile azure hero mine">
        <div>
          {waiting ? <><h2 className="mid">{data.step?.period === period ? data.step.title : 'Not in focus yet'}</h2><p>{data.step?.period === period && data.step.kind === 'accountant' ? data.step.body : 'Your salary is still being prepared.'} You will see your salary here as soon as it is ready.</p></>
            : !mine.length ? <><h2 className="mid">No salary here</h2><p>There is nothing for you in {period}. If that looks wrong, send a report.</p></>
            : <><p className="big">{money(total)}<small>EGP</small></p>
              {before !== null && <p className="chip">{total === before ? `Same as ${older}` : `${signed(total - before)} from ${older}`}</p>}
              {receipt && <p className="stamp">Received {day(receipt.date)}</p>}
              <SlipButton data={data} period={period} /></>}
        </div>
        <div className="lens-box">{main.length ? <Lens cells={cells} picked={picked} onPick={setPicked} label="Your salary, one cell for each part" /> : <BlurredLens />}
          {main.length > 1 && <p className="no-print" aria-live="polite">{show ? <><b>{show.dept}</b>, {money(show.amount)} EGP</> : 'Tap a cell to look closer'}</p>}</div>
      </section>
      {mine.length > 0 && <Received data={data} period={period} act={act} />}
      {mine.length > 0 && <section className="wide parts"><h2>What it is made of</h2>
        <Rows lines={main} total={total} picked={picked} onPick={setPicked} />
        <p className="total"><span>Net salary</span><b>{money(total)} EGP</b></p></section>}
      {(carry.length > 0 || message || data.top.length > 0) && <div className="aside">
        {message && <section className="tile ink"><h2>Message for you</h2><p className="body" dir="auto">{message.text}</p></section>}
        {carry.length > 0 && <section className="tile sky"><h2>Coming in your next salary</h2><ul className="plain">{carry.map((l, i) => <li key={i}><span>{l.dept}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b></li>)}</ul>{carry.length > 1 && <p className="total"><span>Total</span><b>{money(sum(carry))} EGP</b></p>}</section>}
        {data.top.length > 0 && <section className="tile ice no-print"><h2>Top achievers</h2><ol className="tops">{data.top.map((t) => <li key={t}><Face name={t} />{t}</li>)}</ol></section>}
      </div>}
    </div>
  )
}

function Rows({ lines, total, picked, onPick }: { lines: Line[]; total: number; picked: string | null; onPick: (k: string | null) => void }) {
  const gross = lines.reduce((s, l) => s + Math.max(0, Number(l.amount)), 0) || total || 1
  return <ul className="bars">{lines.map((l, i) => {
    const key = `${l.dept} ${i}`, [fill] = STAINS[i % STAINS.length]
    return <li key={key}><button aria-pressed={picked === key} onClick={() => onPick(picked === key ? null : key)}>
      <span>{l.dept}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b>
      <i><em style={{ width: `${Math.min(100, (Math.abs(l.amount) / gross) * 100)}%`, background: l.amount < 0 ? 'var(--red)' : fill }} /></i>
    </button></li>
  })}</ul>
}

function Received({ data, period, act }: { data: Mine; period: string; act: Act }) {
  const r = data.receipts.find((x) => x.period === period)
  const [date, setDate] = useState(today())
  const [comment, setComment] = useState('')
  const { busy, error, run } = useBusy()
  if (r) return (
    <section className="tile aqua side-tile no-print"><CircleCheckBig className="huge" /><h2>Money received</h2>
      <p>You confirmed it on {day(r.date)}.</p>
      {r.comment && <p className="said" dir="auto">{r.comment}</p>}
      <p className="acts">{r.comment && <Sure busy={busy} label="Delete my comment" ask="Delete it?" onYes={() => run(() => act('receipt_comment_delete', { period }))} />}
        <Sure busy={busy} label="I pressed it by mistake" ask="Mark as not received?" onYes={() => run(() => act('receipt_undo', { period }))} /></p><Err text={error} />
    </section>
  )
  return (
    <section className="tile aqua side-tile no-print"><h2>Did the money reach you?</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(() => act('receipt_save', { period, date, comment })) }}>
        <Field label="Date you received it">{(id) => <input id={id} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Field label="Comment (optional)">{(id) => <textarea id={id} dir="auto" rows={1} maxLength={1500} value={comment} onChange={(e) => setComment(e.target.value)} />}</Field>
        <Err text={error} /><button className="btn dark" disabled={busy}>I received it</button>
      </form>
    </section>
  )
}

function Months({ data, periods, period, onPick }: { data: Mine; periods: string[]; period: string; onPick: (p: string) => void }) {
  const rows = periods.filter((p) => data.lines.some((l) => l.period === p)).map((p) => ({ p, n: net(data.lines.filter((l) => l.period === p)), got: data.receipts.some((r) => r.period === p) }))
  if (!rows.length) return <p>Your salaries will show here, month by month.</p>
  return <section className="tile ice full"><Columns rows={rows.slice(0, 8).reverse().map((r, i, a) => ({ key: r.p, n: r.n, sub: r.got ? 'Received' : i && a[i - 1] ? signed(r.n - a[i - 1].n) : '', on: r.p === period }))} onPick={onPick} /><p>Tap a month to open it.</p></section>
}

function Rate({ data, period, act }: { data: Mine; period: string; act: Act }) {
  const old = data.ratings.find((r) => r.period === period)
  const [edit, setEdit] = useState(!old)
  const [stars, setStars] = useState(old?.stars ?? 0)
  const [recs, setRecs] = useState(old?.recs ?? '')
  const [feedback, setFeedback] = useState(old?.feedback ?? '')
  const { busy, error, run } = useBusy()
  if (old && !edit) return (
    <section className="tile mist full"><h2>Your rating for {period}</h2><Stars value={old.stars} />
      {old.recs && <p className="said" dir="auto">{old.recs}</p>}{old.feedback && <p className="said" dir="auto">{old.feedback}</p>}
      <p className="acts"><button className="link" onClick={() => setEdit(true)}>Change it</button><Sure busy={busy} label="Remove it" ask="Remove your rating?" onYes={() => run(async () => { await act('rating_undo', { period }); setStars(0); setRecs(''); setFeedback(''); setEdit(true) })} /></p><Err text={error} />
    </section>
  )
  return (
    <section className="tile mist full"><h2>{period}</h2>
      <form className="narrow" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('rating_save', { period, stars, recs, feedback }); setEdit(false) }) }}>
        <Stars value={stars} onChange={setStars} />
        <Field label="What should we improve?">{(id) => <textarea id={id} dir="auto" rows={2} maxLength={1500} value={recs} onChange={(e) => setRecs(e.target.value)} />}</Field>
        <Field label="Anything else?">{(id) => <textarea id={id} dir="auto" rows={2} maxLength={1500} value={feedback} onChange={(e) => setFeedback(e.target.value)} />}</Field>
        <Err text={error} /><button className="btn dark" disabled={busy || !stars}>Send rating</button>
      </form>
    </section>
  )
}

function Problems({ data, period, act }: { data: Mine; period: string; act: Act }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState('')
  const { busy, error, run } = useBusy()
  return (
    <><section className="tile blush full">
      <form className="narrow" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('complaint_add', { period, kind, text }); setText(''); setKind('') }) }}>
        <fieldset><legend>What is wrong with your {period} salary?</legend><div className="kinds">{Object.entries(PROBLEMS).map(([k, label]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />{label}</label>)}</div></fieldset>
        <Field label={kind === 'other' ? 'Tell us about it' : 'Details (optional)'}>{(id) => <textarea id={id} dir="auto" rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say which task or amount is wrong, and what you expected." />}</Field>
        <Err text={error} /><button className="btn dark" disabled={busy || !kind || (kind === 'other' && !text.trim())}>Send report</button>
      </form></section>
      {data.complaints.length > 0 && <section className="full"><h2>Your reports</h2><ul className="cards">{data.complaints.map((c) => <li key={c.no}>
        <p className="meta"><b className={c.status === 'Resolved' ? 'tag ok' : 'tag'}>{c.status}</b> {c.period}, {day(c.at)}</p>
        {c.kind && <h3>{PROBLEMS[c.kind]}</h3>}{c.text && <p dir="auto">{c.text}</p>}
        {c.reply && <p className="said" dir="auto"><b>Reply:</b> {c.reply}</p>}
        <Sure busy={busy} label="Delete" ask="Delete this report?" onYes={() => run(() => act('complaint_delete', { no: c.no, period }))} /></li>)}</ul></section>}
    </>
  )
}
