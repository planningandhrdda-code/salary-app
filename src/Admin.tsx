import { useMemo, useState } from 'react'
import { ChartPie, Check, Copy, HandCoins, KeyRound, MessageCircleWarning, NotebookPen, Pencil, Plus, ReceiptText, RefreshCw, Settings as Gear, Star, Users } from 'lucide-react'
import { personalLink, type Act, type Admin, type NewAccount, type Person, type View } from './api.ts'
import { Columns } from './Columns.tsx'
import { Lens, STAINS } from './Lens.tsx'
import { AccountForm } from './Login.tsx'
import { byDept, chatText, day, kindOf, money, net, parsePaste, periodProblem, signed, sortPeriods, sum } from './logic.ts'
import { Shell, useSection, type Section } from './Shell.tsx'
import { Dialog, Err, Face, Field, Periods, Stars, Sure, useBusy } from './ui.tsx'

const SECTIONS: Section[] = [
  { id: 'overview', label: 'Overview', icon: ChartPie, hue: 'orange' }, { id: 'received', label: 'Received', icon: HandCoins, hue: 'teal' },
  { id: 'people', label: 'People', icon: Users, hue: 'blue' }, { id: 'salaries', label: 'Salaries', icon: ReceiptText, hue: 'violet' },
  { id: 'reports', label: 'Reports', icon: MessageCircleWarning, hue: 'pink' }, { id: 'ratings', label: 'Ratings', icon: Star, hue: 'yellow' },
  { id: 'notes', label: 'Notes', icon: NotebookPen, hue: 'green' }, { id: 'logins', label: 'Logins', icon: KeyRound, hue: 'coral' },
  { id: 'settings', label: 'Settings', icon: Gear, hue: 'grey' }]
const BY_PERIOD = ['overview', 'received', 'people', 'salaries', 'ratings']
type P = { data: Admin; period: string; periods: string[]; prev: string | null; act: Act; nameOf: (id: string) => string }

export function AdminPage({ data, act, setView, signOut }: { data: Admin; act: Act; setView: (v: View) => void; signOut: () => void }) {
  const open = data.complaints.filter((c) => c.status !== 'Resolved').length
  const list = SECTIONS.map((s) => (s.id === 'reports' ? { ...s, badge: open } : s))
  const [at, go] = useSection(SECTIONS)
  const [account, setAccount] = useState(false)
  const [fresh, setFresh] = useState(false)
  const periods = useMemo(() => sortPeriods([...data.lines.map((l) => l.period), data.current]), [data])
  const [chosen, setPeriod] = useState('')
  const period = periods.includes(chosen) ? chosen : data.current || periods[0] || ''
  const prev = periods[periods.indexOf(period) + 1] ?? null
  const { busy, error, run } = useBusy()
  const nameOf = (id: string) => data.roster.find((r) => r.id === id)?.name ?? (id ? 'Unknown' : 'General')
  const p: P = { data, period, periods, prev, act, nameOf }
  const refresh = () => run(async () => { await act('open'); setFresh(true); setTimeout(() => setFresh(false), 1800) })
  return (
    <Shell list={list} at={at} go={go} name="Dr Khaled" role="Admin" onAccount={() => setAccount(true)} signOut={signOut}>
      <header className="top"><h1>{SECTIONS.find((s) => s.id === at)!.label}</h1>
        {BY_PERIOD.includes(at) && <Periods list={periods} value={period} onPick={setPeriod} />}
        <button className="round" aria-label="Refresh" disabled={busy} onClick={refresh}>{fresh ? <Check /> : <RefreshCw className={busy ? 'spin' : ''} />}<span aria-live="polite">{busy ? 'Loading' : fresh ? 'Up to date' : 'Refresh'}</span></button></header>
      <Err text={error} />
      {at === 'overview' && <Overview {...p} go={go} />}
      {at === 'received' && <Received {...p} />}
      {at === 'people' && <People {...p} />}
      {at === 'salaries' && <Salaries key={period} {...p} />}
      {at === 'reports' && <Reports {...p} />}
      {at === 'ratings' && <Ratings {...p} />}
      {at === 'notes' && <Notes {...p} />}
      {at === 'logins' && <Logins {...p} />}
      {at === 'settings' && <Settings key={data.current + data.ready} {...p} />}
      {account && <Dialog title="Username and password" onClose={() => setAccount(false)}><AccountForm username={data.username} onSaved={(v) => { setView(v); setAccount(false) }} button="Save" /></Dialog>}
    </Shell>
  )
}

/** Everyone with a salary in the period, split by whether they confirmed the money. */
function useReceived({ data, period }: P) {
  return useMemo(() => {
    const cur = data.lines.filter((l) => l.period === period)
    const all = data.roster.filter((r) => cur.some((l) => l.id === r.id)).map((r) => ({ ...r, n: net(cur.filter((l) => l.id === r.id)), rc: data.receipts.find((x) => x.id === r.id && x.period === period) }))
    return { all, got: all.filter((r) => r.rc).sort((a, b) => b.rc!.date.localeCompare(a.rc!.date)), wait: all.filter((r) => !r.rc).sort((a, b) => a.name.localeCompare(b.name)) }
  }, [data, period])
}

function Overview(p: P & { go: (id: string) => void }) {
  const { data, period, periods, prev, act, nameOf, go } = p
  const [dept, setDept] = useState<string | null>(null)
  const { busy, error, run } = useBusy()
  const { all, got, wait } = useReceived(p)
  const cur = data.lines.filter((l) => l.period === period), pre = data.lines.filter((l) => l.period === prev)
  const depts = useMemo(() => byDept(data.lines.filter((l) => l.period === period)), [data, period]), before = byDept(pre)
  const cells = useMemo(() => depts.map((d) => ({ key: d.dept, label: d.dept, value: d.total })), [depts])
  const gone = before.filter((b) => !depts.some((d) => d.dept === b.dept))
  const total = net(cur), last = net(pre), kinds = (k: string) => sum(cur.filter((l) => kindOf(l) === k))
  const max = Math.max(1, ...depts.map((d) => d.total)), isNow = period === data.current
  const ratings = data.ratings.filter((r) => r.period === period), open = data.complaints.filter((c) => c.status !== 'Resolved').length
  const missing = isNow && cur.length ? data.roster.filter((r) => r.active && !cur.some((l) => l.id === r.id)).map((r) => r.name) : []
  const checks = [
    ...cur.filter((l) => !l.dept).map((l) => `${l.name} has a line with no department.`),
    ...cur.filter((l) => l.chats !== null && l.rate !== null && Math.abs(l.chats * l.rate - l.amount) >= 1).map((l) => `${l.name}, ${l.dept}: ${l.chats} × ${l.rate} is ${money(l.chats! * l.rate!)}, but the amount is ${money(l.amount)}.`),
    ...cur.filter((l) => /deduct/i.test(l.dept) && l.amount > 0).map((l) => `${l.name} has a deduction that adds money. It should be negative.`),
    ...(missing.length ? [`${missing.length} people on the team have no salary this period: ${missing.join(', ')}.`] : []),
  ]
  const setReady = (ready: boolean) => run(() => act('settings_save', { period: data.current, ready, top: data.top }))
  return <div className="bento">
    <section className="tile orange hero">
      <div>
        <p className="tag-line">Total for {all.length} people</p>
        {cur.length ? <><p className="big">{money(total)}<small>EGP</small></p>
          {prev && pre.length > 0 && <p className="chip">{signed(total - last)} ({signed(Math.round(((total - last) / last) * 1000) / 10)}%) from {prev}</p>}</>
          : <><h2 className="mid">No salaries yet</h2><p>Add them in Salaries.</p></>}
        {isNow && <p className="state"><i className={data.ready ? 'on' : ''} />{data.ready ? 'Assistants can see it' : 'Hidden from assistants'} {data.ready ? <Sure busy={busy} label="Hide" ask="Hide it from everyone?" onYes={() => setReady(false)} /> : cur.length > 0 && <Sure busy={busy} label="Show it" ask="Show it to everyone?" onYes={() => setReady(true)} />}</p>}
        <Err text={error} />
      </div>
      {cells.length > 0 && <div className="lens-box"><Lens cells={cells} onPick={setDept} label="Total salaries, one cell for each department" /><p>Tap a department to see every month</p></div>}
    </section>
    <div className="stack">
      <button className="tile teal got" onClick={() => go('received')}>
        <h2>Money received</h2><p className="num">{got.length} <small>of {all.length}</small></p>
        <i className="track"><em style={{ width: `${all.length ? (got.length / all.length) * 100 : 0}%` }} /></i>
        <span>{!all.length ? 'No salaries in this period' : wait.length ? `${wait.length} not yet, see who` : 'Everyone confirmed'}</span>
      </button>
      <section className="tile yellow"><h2>Bonuses</h2><p className="num">{money(kinds('bonus'))}</p></section>
      <section className="tile coral"><h2>Deductions</h2><p className="num">{money(kinds('deduction'))}</p></section>
      <button className="tile pink" onClick={() => go('reports')}><h2>Open reports</h2><p className="num">{open}</p></button>
      <button className="tile violet" onClick={() => go('ratings')}><h2>Rating</h2><p className="num">{ratings.length ? (ratings.reduce((s, r) => s + r.stars, 0) / ratings.length).toFixed(1) : 'None'}</p></button>
    </div>
    {depts.length > 0 && <section className="wide"><h2>Departments</h2>
      <ul className="bars">{depts.map((d, i) => { const b = before.find((x) => x.dept === d.dept)?.total; return <li key={d.dept}><button aria-haspopup="dialog" onClick={() => setDept(d.dept)}>
        <span>{d.dept}<small>{d.ids.size} {d.ids.size === 1 ? 'person' : 'people'}{prev && pre.length > 0 && (b === undefined ? ', new this period' : d.total === b ? ', same as before' : `, ${signed(d.total - b)}`)}</small></span><b>{money(d.total)}</b>
        <i><em style={{ width: `${(Math.abs(d.total) / max) * 100}%`, background: d.total < 0 ? 'var(--red)' : STAINS[i % STAINS.length][0] }} /></i></button></li> })}</ul>
      {gone.length > 0 && <p className="gone"><span>Only in {prev}:</span>{gone.map((g) => <button key={g.dept} className="link" onClick={() => setDept(g.dept)}>{g.dept}, {money(g.total)}</button>)}</p>}</section>}
    <div className="aside">
      <section className="tile ink"><h2>Month by month</h2><Columns rows={periods.map((x) => ({ key: x, n: net(data.lines.filter((l) => l.period === x)), on: x === period })).filter((x) => x.n).slice(0, 5).reverse()} /></section>
      {checks.length > 0 && <section className="tile soft"><h2>Worth checking</h2><ul className="checks">{checks.map((c) => <li key={c}>{c}</li>)}</ul></section>}
      {ratings.some((r) => r.recs || r.feedback) && <section className="tile soft"><h2>What they said</h2><ul className="checks">{ratings.filter((r) => r.recs || r.feedback).slice(0, 4).map((r) => <li key={r.id}><b>{nameOf(r.id!)}</b><span dir="auto">{r.recs || r.feedback}</span></li>)}</ul></section>}
    </div>
    {dept && <DeptDialog dept={dept} data={data} periods={periods} start={period} onClose={() => setDept(null)} />}
  </div>
}

/** One department across every month, and who got what in the month that is picked. */
function DeptDialog({ dept, data, periods, start, onClose }: { dept: string; data: Admin; periods: string[]; start: string; onClose: () => void }) {
  const [at, setAt] = useState(start)
  const months = periods.map((x) => {
    const d = byDept(data.lines.filter((l) => l.period === x)).find((y) => y.dept === dept)
    return { x, total: d?.total ?? 0, people: d?.ids.size ?? 0 }
  }).filter((m) => data.lines.some((l) => l.period === m.x)).reverse()
  const now = months.find((m) => m.x === at), before = months[months.findIndex((m) => m.x === at) - 1]
  const lines = data.lines.filter((l) => l.period === at && (l.dept || '(blank)') === dept).sort((a, b) => b.amount - a.amount)
  return <Dialog title={dept} onClose={onClose}>
    <div className="tile violet dept"><Columns rows={months.map((m) => ({ key: m.x, n: m.total, on: m.x === at, sub: m.people ? `${m.people} ${m.people === 1 ? 'person' : 'people'}` : 'Nothing' }))} onPick={setAt} /></div>
    <div className="head"><h3>{at}</h3>{now && before && <p className="quiet">{now.total === before.total ? `Same as ${before.x}` : `${signed(now.total - before.total)} from ${before.x}`}</p>}</div>
    {lines.length ? <ul className="plain ruled">{lines.map((l) => <li key={l.no}><span>{l.name}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b></li>)}</ul> : <p>Nothing was paid for this in {at}.</p>}
  </Dialog>
}

function Received(p: P) {
  const { all, got, wait } = useReceived(p)
  const [open, setOpen] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  if (!all.length) return <p>There are no salaries in {p.period} yet.</p>
  const share = Math.round((got.length / all.length) * 100), cash = (l: typeof all) => money(l.reduce((s, r) => s + r.n, 0))
  return <>
    <section className="tile teal full meter"><p className="count">{got.length}<small>of {all.length} received</small></p>
      <div><i className="track"><em style={{ width: `${share}%` }} /></i><p><b>{cash(got)} EGP</b> confirmed, <b>{cash(wait)} EGP</b> not confirmed yet</p></div></section>
    <div className="halves">
      <section><div className="head"><h2>Not yet <b className="tag">{wait.length}</b></h2>{wait.length > 0 && <button className="btn small" onClick={() => navigator.clipboard.writeText(wait.map((r) => r.name).join('\n')).then(() => setCopied(true), () => setCopied(false))}><Copy /> {copied ? 'Copied' : 'Copy names'}</button>}</div>
        {wait.length ? <ul className="folk">{wait.map((r) => <li key={r.id}><button onClick={() => setOpen(r.id)}><Face name={r.name} off /><span>{r.name}</span><b>{money(r.n)}</b></button></li>)}</ul> : <p>Everyone confirmed.</p>}</section>
      <section><div className="head"><h2>Received <b className="tag ok">{got.length}</b></h2></div>
        {got.length ? <ul className="folk">{got.map((r) => <li key={r.id}><button onClick={() => setOpen(r.id)}><Face name={r.name} /><span>{r.name}<small>{day(r.rc!.date)}</small>{r.rc!.comment && <small dir="auto">{r.rc!.comment}</small>}</span><b>{money(r.n)}</b></button></li>)}</ul> : <p>No one has confirmed yet.</p>}</section>
    </div>
    {open && <PersonDialog key={open} id={open} onClose={() => setOpen(null)} {...p} />}
  </>
}

function People(p: P) {
  const { data, period, prev } = p
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const cur = data.lines.filter((l) => l.period === period), pre = data.lines.filter((l) => l.period === prev)
  const rows = data.roster.filter((r) => (r.active || cur.some((l) => l.id === r.id)) && r.name.toLowerCase().includes(q.trim().toLowerCase())).map((r) => {
    const mine = cur.filter((l) => l.id === r.id), old = pre.filter((l) => l.id === r.id)
    return { ...r, n: net(mine), has: mine.length > 0, depts: [...new Set(mine.map((l) => l.dept))], diff: old.length ? net(mine) - net(old) : null, rc: data.receipts.some((x) => x.id === r.id && x.period === period), rt: data.ratings.find((x) => x.id === r.id && x.period === period) }
  }).sort((a, b) => Number(b.has) - Number(a.has) || b.n - a.n)
  return <section className="full">
    <input className="search" type="search" aria-label="Search people" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} />
    <ul className="folk grid">{rows.map((r) => <li key={r.id}><button onClick={() => setOpen(r.id)}><Face name={r.name} off={!r.has} />
      <span>{r.name}<small>{r.has ? r.depts.join(', ') : 'No salary this period'}</small>{r.rt && <Stars value={r.rt.stars} />}</span>
      {r.has && <span className="end"><b>{money(r.n)}</b>{prev && <small className={r.diff === null ? '' : r.diff < 0 ? 'down' : r.diff > 0 ? 'up' : ''}>{r.diff === null ? 'New' : r.diff ? signed(r.diff) : 'Same'}</small>}{r.rc && <small className="up">Received</small>}</span>}</button></li>)}</ul>
    {!rows.length && <p>No one matches "{q}".</p>}
    {open && <PersonDialog key={open} id={open} onClose={() => setOpen(null)} {...p} />}
  </section>
}

function PersonDialog({ id, data, period, act, nameOf, onClose }: P & { id: string; onClose: () => void }) {
  const mine = data.lines.filter((l) => l.id === id && l.period === period), rc = data.receipts.find((r) => r.id === id && r.period === period)
  const msg = data.messages.find((m) => m.id === id && m.period === period)
  const [text, setText] = useState(msg?.text ?? '')
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useBusy()
  return <Dialog title={nameOf(id)} onClose={onClose}>
    <p className="meta">{period}</p>
    {mine.length ? <><ul className="plain">{mine.map((l) => <li key={l.no}><span>{l.dept}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b></li>)}</ul><p className="total"><span>Net salary</span><b>{money(net(mine))} EGP</b></p></> : <p>No salary lines in this period.</p>}
    {rc && <p>Received on {day(rc.date)}. {rc.comment && <><span className="said" dir="auto">{rc.comment}</span><Sure busy={busy} label="Delete comment" ask="Delete it?" onYes={() => run(() => act('receipt_comment_remove', { id, period }))} /></>}</p>}
    <form onSubmit={(e) => { e.preventDefault(); run(async () => { await act('message_save', { id, period, text }); setSaved(true) }) }}>
      <Field label="Message under this salary" hint="The assistant sees it. Leave it empty to remove it.">{(f) => <textarea id={f} dir="auto" rows={3} maxLength={3000} value={text} onChange={(e) => { setText(e.target.value); setSaved(false) }} />}</Field>
      <Err text={error} /><button className="btn" disabled={busy || text === (msg?.text ?? '')}>Save message</button>{saved && <span role="status"> Saved.</span>}
    </form>
  </Dialog>
}

type Edit = { no?: number; id: string; dept: string; amount: string; note: string; chats: string; rate: string }
function Salaries({ data, period, act }: P) {
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Edit | null>(null)
  const [paste, setPaste] = useState(false)
  const { busy, error, run } = useBusy()
  const cur = data.lines.filter((l) => l.period === period), rows = cur.filter((l) => `${l.name} ${l.dept}`.toLowerCase().includes(q.trim().toLowerCase()))
  const people = [...new Set(rows.map((l) => l.id))].map((id) => ({ id, name: rows.find((l) => l.id === id)!.name, lines: rows.filter((l) => l.id === id) })).sort((a, b) => a.name.localeCompare(b.name))
  const blank: Edit = { id: '', dept: '', amount: '', note: '', chats: '', rate: '' }
  return <section className="full">
    <div className="tile violet meter"><p className="count">{money(net(cur))}<small>EGP in {cur.length} lines</small></p>
      <div className="acts"><button className="btn dark" onClick={() => setPaste(true)}><Plus /> Add a whole period</button><button className="btn" onClick={() => setEdit(blank)}><Plus /> Add one line</button></div></div>
    {period === data.current && data.ready && <p className="info">Assistants can see this period now, so every change here shows to them at once.</p>}
    <input className="search" type="search" aria-label="Search lines" placeholder="Search a name or department" value={q} onChange={(e) => setQ(e.target.value)} />
    <Err text={error} />
    <ul className="slips">{people.map((x) => <li key={x.id}><header><Face name={x.name} /><h3>{x.name}</h3><b>{money(net(x.lines))}</b></header>
      <ul>{x.lines.map((l) => <li key={l.no}><span>{l.dept || 'No department'}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b>
        <span className="acts"><button className="icon" aria-label={`Edit ${l.name}, ${l.dept}`} title="Edit" onClick={() => setEdit({ no: l.no, id: l.id, dept: l.dept, amount: String(l.amount), note: l.note, chats: String(l.chats ?? ''), rate: String(l.rate ?? '') })}><Pencil /></button><Sure busy={busy} label="Delete" ask="Delete this line?" onYes={() => run(() => act('line_delete', { no: l.no }))} /></span></li>)}</ul></li>)}</ul>
    {!rows.length && <p>{cur.length ? `Nothing matches "${q}".` : 'No lines yet. Add a whole period, or one line at a time.'}</p>}
    {edit && <LineDialog start={edit} {...{ data, period, act }} onClose={() => setEdit(null)} />}
    {paste && <PasteDialog data={data} act={act} onClose={() => setPaste(false)} />}
  </section>
}

function LineDialog({ start, data, period, act, onClose }: { start: Edit; data: Admin; period: string; act: Act; onClose: () => void }) {
  const [f, setF] = useState(start)
  const { busy, error, run } = useBusy()
  const set = (k: keyof Edit) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const depts = [...new Set(data.lines.map((l) => l.dept))].sort()
  return <Dialog title={start.no ? 'Change this line' : `New line in ${period}`} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); run(async () => {
      const plain = (v: string) => v.replace(/[,\s]/g, '').replace('−', '-')
      const amount = plain(f.amount), chats = plain(f.chats), rate = plain(f.rate)
      if (![amount, chats || '0', rate || '0'].every((v) => /^-?\d+(\.\d+)?$/.test(v))) throw new Error('Write the amount, chats and rate as numbers.')
      if (/deduct/i.test(f.dept) && Number(amount) > 0) throw new Error('A deduction must be negative, like -500.')
      await act('line_save', { ...f, amount, chats, rate, period }); onClose() }) }}>
      <Field label="Person">{(id) => <select id={id} value={f.id} disabled={!!start.no} onChange={set('id')}><option value="">Choose</option>{data.roster.filter((r) => r.active || r.id === f.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}</Field>
      <Field label="Department or task">{(id) => <><input id={id} list="depts" value={f.dept} onChange={set('dept')} /><datalist id="depts">{depts.map((d) => <option key={d} value={d} />)}</datalist></>}</Field>
      <Field label="Amount in EGP" hint="Use a minus for a deduction.">{(id) => <input id={id} inputMode="text" value={f.amount} onChange={set('amount')} />}</Field>
      <div className="pairs"><Field label="Chats">{(id) => <input id={id} inputMode="decimal" value={f.chats} onChange={set('chats')} />}</Field><Field label="EGP per chat">{(id) => <input id={id} inputMode="decimal" value={f.rate} onChange={set('rate')} />}</Field></div>
      <Field label="Note" hint="The assistant sees it.">{(id) => <textarea id={id} dir="auto" rows={2} value={f.note} onChange={set('note')} />}</Field>
      <Err text={error} /><button className="btn" disabled={busy || !f.id || !f.dept || !f.amount}>Save line</button>
    </form>
  </Dialog>
}

function PasteDialog({ data, act, onClose }: { data: Admin; act: Act; onClose: () => void }) {
  const [text, setText] = useState('')
  const [typed, setPeriod] = useState('')
  const { busy, error, run } = useBusy()
  const r = useMemo(() => parsePaste(text, data.roster), [text, data.roster])
  const period = typed || r.periods[0] || '', bad = period ? periodProblem(period) : '', exists = data.lines.some((l) => l.period === period)
  const lines = r.rows.map((x) => ({ ...x, period, chats: null, rate: null }))
  return <Dialog title="Add a whole period" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); run(async () => { await act('lines_import', { period, rows: r.rows }); onClose() }) }}>
      <Field label="Rows from the sheet" hint="Copy these columns in this order: ID, Name, Period, Department / Task, Amount, Note, Chats, Chat Rate. The ID can be blank if the name is written exactly as it is in Logins.">{(id) => <textarea id={id} rows={7} className="mono" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      <Field label="Period">{(id) => <input id={id} value={period} placeholder="DEC 2026-JAN 2027" onChange={(e) => setPeriod(e.target.value)} />}</Field>
      <Err text={bad} />
      {exists && <Err text={`${period} already has salary lines, so nothing can be added twice.`} />}
      {r.errors.length > 0 && <ul className="err">{r.errors.slice(0, 8).map((x) => <li key={x}>{x}</li>)}{r.errors.length > 8 && <li>and {r.errors.length - 8} more</li>}</ul>}
      {r.warnings.length > 0 && <ul className="checks">{r.warnings.slice(0, 8).map((x) => <li key={x}>{x}</li>)}{r.warnings.length > 8 && <li>and {r.warnings.length - 8} more</li>}</ul>}
      {r.rows.length > 0 && <p><b>{r.rows.length} lines for {new Set(r.rows.map((x) => x.id)).size} people, {money(net(lines))} EGP net.</b></p>}
      {period && period === data.current && data.ready && <p className="info">This is the current period and it is visible, so assistants see the lines as soon as you add them.</p>}
      {period && period !== data.current && <p className="info">Only the current period can be hidden. Set {period} as current and hidden in Settings first if you want to check it before assistants see it.</p>}
      <Err text={error} /><button className="btn" disabled={busy || !r.rows.length || r.errors.length > 0 || !period || !!bad || exists}>Add {r.rows.length || ''} lines</button>
    </form>
  </Dialog>
}

function Reports({ data, act, period, nameOf }: P) {
  if (!data.complaints.length) return <p>No one has reported a problem.</p>
  return <section className="full"><ul className="cards">{[...data.complaints].sort((a, b) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved')).map((c) => <Report key={c.no} {...{ c, act, period, nameOf }} />)}</ul></section>
}
function Report({ c, act, nameOf }: { c: Admin['complaints'][number]; act: Act; period: string; nameOf: (id: string) => string }) {
  const [reply, setReply] = useState(c.reply)
  const { busy, error, run } = useBusy()
  const save = (status: string) => run(() => act('complaint_update', { no: c.no, status, reply }))
  return <li><h3><Face name={nameOf(c.id!)} />{nameOf(c.id!)}</h3><p className="meta"><b className={c.status === 'Resolved' ? 'tag ok' : 'tag'}>{c.status}</b> {c.period}, {day(c.at)}</p>
    <p dir="auto" className="body">{c.text}</p>
    <Field label="Your reply">{(id) => <textarea id={id} dir="auto" rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />}</Field><Err text={error} />
    <p className="acts"><button className="btn" disabled={busy} onClick={() => save('Resolved')}>{c.status === 'Resolved' ? 'Save reply' : 'Reply and resolve'}</button><button className="link" disabled={busy} onClick={() => save('Open')}>{c.status === 'Resolved' ? 'Open again' : 'Reply and keep open'}</button><Sure busy={busy} label="Delete" ask="Delete this report?" onYes={() => run(() => act('complaint_remove', { no: c.no }))} /></p></li>
}

function Ratings({ data, period, act, nameOf }: P) {
  const { busy, error, run } = useBusy()
  const list = data.ratings.filter((r) => r.period === period), avg = list.length ? list.reduce((s, r) => s + r.stars, 0) / list.length : 0
  if (!list.length) return <p>No ratings for {period} yet.</p>
  return <section className="full"><div className="tile yellow meter"><p className="count">{avg.toFixed(1)}<small>of 5, from {list.length} {list.length === 1 ? 'person' : 'people'}</small></p>
    <ul className="hist">{[5, 4, 3, 2, 1].map((n) => { const k = list.filter((r) => r.stars === n).length; return <li key={n}><span>{n} {n === 1 ? 'star' : 'stars'}</span><i><em style={{ width: `${(k / list.length) * 100}%` }} /></i><b>{k}</b></li> })}</ul></div><Err text={error} />
    <ul className="cards">{list.map((r) => <li key={r.id}><h3><Face name={nameOf(r.id!)} />{nameOf(r.id!)} <Stars value={r.stars} /></h3>{r.recs && <p dir="auto" className="body"><b>Improve:</b> {r.recs}</p>}{r.feedback && <p dir="auto" className="body">{r.feedback}</p>}<Sure busy={busy} label="Delete" ask="Delete this rating?" onYes={() => run(() => act('rating_remove', { id: r.id, period }))} /></li>)}</ul></section>
}

function Notes({ data, period, act, nameOf }: P) {
  const [f, setF] = useState({ id: '', text: '', fixPeriod: '' })
  const { busy, error, run } = useBusy()
  return <section className="full"><p>Only you can see these. Use them for what to fix in a later salary.</p>
    <form className="tile green inline" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('note_add', { period, ...f }); setF({ id: '', text: '', fixPeriod: '' }) }) }}>
      <Field label="About">{(id) => <select id={id} value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}><option value="">General</option>{data.roster.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}</Field>
      <Field label="Note">{(id) => <input id={id} dir="auto" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />}</Field>
      <Field label="Fix in period">{(id) => <input id={id} value={f.fixPeriod} onChange={(e) => setF({ ...f, fixPeriod: e.target.value })} />}</Field>
      <button className="btn dark" disabled={busy || !f.text.trim()}>Add note</button></form><Err text={error} />
    <ul className="cards">{data.notes.map((n) => <li key={n.no}><p className="meta"><b className={n.status === 'Done' ? 'tag ok' : 'tag'}>{n.status}</b> <b>{nameOf(n.id)}</b> {n.period}, {day(n.at)}{n.fixPeriod && `, fix in ${n.fixPeriod}`}</p><p dir="auto" className="body">{n.note}</p><button className="link" disabled={busy} onClick={() => run(() => act('note_status', { no: n.no, status: n.status === 'Done' ? 'Open' : 'Done' }))}>{n.status === 'Done' ? 'Open again' : 'Mark as done'}</button></li>)}</ul></section>
}

export const slackText = (a: NewAccount) => `Hi ${a.name.split(' ')[0]}, your new Daif Academy salary page is ready.

Your personal link: ${personalLink(a.key)}
Username: ${a.username}
Password: ${a.password}

Open your link and sign in. It will ask you to choose your own username and password. Please don't share the link or the password with anyone.`

function Logins({ data, act }: P) {
  const [made, setMade] = useState<NewAccount | null>(null)
  const [copied, setCopied] = useState(false)
  const [add, setAdd] = useState<{ id: string; name: string; active: boolean; old: boolean } | null>(null)
  const [q, setQ] = useState('')
  const { busy, error, run } = useBusy()
  const issue = (r: Person) => run(async () => { const v = await act('account_issue', { id: r.id }); setCopied(false); setMade((v as Admin).newAccount ?? null) })
  const next = 'A' + String(Math.max(0, ...data.roster.map((r) => Number(r.id.slice(1)) || 0)) + 1).padStart(2, '0')
  const state = (r: Person) => !r.active ? 'Stopped' : !r.username ? 'No login yet' : r.mustChange ? 'Waiting for first sign-in' : 'Working'
  const people = [...data.roster].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)).filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
  const team = data.roster.filter((r) => r.active)
  return <section className="full"><div className="tile coral meter"><p className="count">{team.filter((r) => r.username && !r.mustChange).length}<small>of {team.length} signed in and chose a password</small></p>
      <button className="btn dark" onClick={() => setAdd({ id: next, name: '', active: true, old: false })}><Plus /> New person</button></div>
    <p>Each person has a personal link, a username and a password. A new password stops the old one.</p>
    <input className="search" type="search" aria-label="Search logins" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} /><Err text={error} />
    <ul className="folk logins">{people.map((r) => <li key={r.id}><Face name={r.name} off={!r.active} /><span>{r.name}<small>{r.username ? `@${r.username}` : ''}{r.lastLogin && `, last here ${day(r.lastLogin)}`}</small></span><b className={state(r) === 'Working' ? 'tag ok' : r.active && r.username ? 'tag wait' : 'tag none'}>{state(r)}</b>
      <span className="acts"><button className="icon" aria-label={`Edit ${r.name}`} title="Edit" onClick={() => setAdd({ id: r.id, name: r.name, active: r.active, old: true })}><Pencil /></button>{r.active && (r.username ? <Sure busy={busy} label="New password" ask="Stop the old password?" onYes={() => issue(r)} /> : <button className="link" disabled={busy} onClick={() => issue(r)}>Make login</button>)}</span></li>)}</ul>
    {made && <Dialog title={`Login for ${made.name}`} onClose={() => setMade(null)}><p>Send this to {made.name.split(' ')[0]} in a private message. The password is shown only now. To try the link yourself, open it in a private window, because on this tab it signs you out.</p><pre className="copy">{slackText(made)}</pre><button className="btn" onClick={() => navigator.clipboard.writeText(slackText(made)).then(() => setCopied(true), () => setCopied(false))}><Copy /> {copied ? 'Copied' : 'Copy message'}</button></Dialog>}
    {add && <Dialog title={add.old ? 'Edit person' : 'New person'} onClose={() => setAdd(null)}><form onSubmit={(e) => { e.preventDefault(); run(async () => { if (!add.old && data.roster.some((r) => r.name.trim().toLowerCase() === add.name.trim().toLowerCase())) throw new Error('Someone already has this name. Add the family name.'); await act('assistant_save', { id: add.id, name: add.name, active: add.active }); setAdd(null) }) }}>
      <Field label="Name">{(id) => <input id={id} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />}</Field>
      {add.old && <label className="check"><input type="checkbox" checked={add.active} onChange={(e) => setAdd({ ...add, active: e.target.checked })} /> Still on the team and can sign in</label>}
      <Err text={error} /><button className="btn" disabled={busy || !add.name.trim()}>Save</button></form></Dialog>}
  </section>
}

function Settings({ data, act }: P) {
  const [period, setPeriod] = useState(data.current)
  const [ready, setReady] = useState(data.ready)
  const [top, setTop] = useState([0, 1, 2].map((i) => data.top[i] ?? ''))
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useBusy()
  const problem = periodProblem(period)
  return <section className="full"><form className="tile soft narrow" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('settings_save', { period, ready, top }); setSaved(true) }) }}>
    <Field label="Current period" hint="Assistants see this one first. Older periods are always visible.">{(id) => <input id={id} value={period} onChange={(e) => { setPeriod(e.target.value); setReady(false); setSaved(false) }} />}</Field><Err text={problem} />
    <label className="check"><input type="checkbox" checked={ready} onChange={(e) => { setReady(e.target.checked); setSaved(false) }} /> Assistants can see the current period</label>
    {top.map((t, i) => <Field key={i} label={`Top achiever ${i + 1}`}>{(id) => <input id={id} value={t} onChange={(e) => { setTop(top.map((x, k) => (k === i ? e.target.value : x))); setSaved(false) }} />}</Field>)}
    <Err text={error} /><button className="btn" disabled={busy || !!problem}>Save settings</button>{saved && <span role="status"> Saved.</span>}
  </form></section>
}
