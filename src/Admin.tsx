import { useMemo, useState } from 'react'
import { CalendarPlus, ChartPie, Check, CircleUserRound, Eye, EyeOff, HandCoins, KeyRound, MessageCircleWarning, NotebookPen, Pencil, Plus, ReceiptText, RefreshCw, Settings as Gear, Star, Trash2, Users, Wallet } from 'lucide-react'
import { call, personalLink, type Act, type Admin, type NewAccount, type Person, type View } from './api.ts'
import { Columns } from './Columns.tsx'
import { Lens, STAINS } from './Lens.tsx'
import { Exports } from './export.tsx'
import { MyAccount } from './Account.tsx'
import { Tell } from './Notify.tsx'
import { usePush } from './push.ts'
import { byDept, chatText, day, GROUND, groundNet, isGround, kindOf, money, net, periodProblem, PROBLEMS, signed, sortPeriods, sum, teamNet } from './logic.ts'
import { Payroll } from './Payroll.tsx'
import { groundIds, NewPeriod, useDraft } from './NewPeriod.tsx'
import { Shell, useSection, type Section } from './Shell.tsx'
import { CopyButton, Dialog, Err, Face, Field, Periods, Stars, Sure, useBusy } from './ui.tsx'

const SECTIONS: Section[] = [
  { id: 'overview', label: 'Overview', icon: ChartPie, hue: 'azure' }, { id: 'new-period', label: 'New period', icon: CalendarPlus, hue: 'rainbow' },
  { id: 'received', label: 'Received', icon: HandCoins, hue: 'aqua' },
  { id: 'people', label: 'People', icon: Users, hue: 'sky' }, { id: 'salaries', label: 'Salaries', icon: ReceiptText, hue: 'ice' },
  { id: 'payroll', label: 'Payroll', icon: Wallet, hue: 'aqua' },
  { id: 'reports', label: 'Reports', icon: MessageCircleWarning, hue: 'blush' }, { id: 'ratings', label: 'Ratings', icon: Star, hue: 'mist' },
  { id: 'notes', label: 'Notes', icon: NotebookPen, hue: 'mint' }, { id: 'logins', label: 'Links and logins', icon: KeyRound, hue: 'rose' },
  { id: 'settings', label: 'Settings', icon: Gear, hue: 'grey' },
  { id: 'account', label: 'My account', icon: CircleUserRound, hue: 'azure' }]
const BY_PERIOD = ['overview', 'received', 'people', 'salaries', 'ratings']
type P = { data: Admin; period: string; periods: string[]; prev: string | null; act: Act; nameOf: (id: string) => string }

export function AdminPage({ data, act, setView, signOut }: { data: Admin; act: Act; setView: (v: View) => void; signOut: () => void }) {
  const open = data.complaints.filter((c) => c.status !== 'Resolved').length
  const list = SECTIONS.map((s) => (s.id === 'reports' ? { ...s, badge: open } : s))
  const [at, go] = useSection(SECTIONS)
  const [fresh, setFresh] = useState(false)
  const periods = useMemo(() => sortPeriods([...data.lines.map((l) => l.period), data.current]), [data])
  const [chosen, setPeriod] = useState('')
  const period = periods.includes(chosen) ? chosen : data.current || periods[0] || ''
  const prev = periods[periods.indexOf(period) + 1] ?? null
  const { busy, error, run } = useBusy()
  const prep = useDraft(data, act), push = usePush('ADMIN')
  const nameOf = (id: string) => data.roster.find((r) => r.id === id)?.name ?? (id ? 'Unknown' : 'General')
  const p: P = { data, period, periods, prev, act, nameOf }
  const refresh = () => run(async () => { await act('open'); setFresh(true); setTimeout(() => setFresh(false), 1800) })
  return (
    <Shell list={list} at={at} go={go} name="Dr Khaled" role="Admin" signOut={signOut}>
      <header className="top"><h1>{SECTIONS.find((s) => s.id === at)!.label}</h1>
        {BY_PERIOD.includes(at) && <Periods list={periods} value={period} onPick={setPeriod} />}
        <button className="round" aria-label="Refresh" disabled={busy} onClick={refresh}>{fresh ? <Check /> : <RefreshCw className={busy ? 'spin' : ''} />}<span aria-live="polite">{busy ? 'Loading' : fresh ? 'Up to date' : 'Refresh'}</span></button></header>
      <Err text={error} />
      {at === 'overview' && <Overview {...p} go={go} />}
      {at === 'new-period' && <NewPeriod {...{ data, act, prep }} onDone={() => { setPeriod(''); go('overview') }} />}
      {at === 'received' && <Received {...p} />}
      {at === 'people' && <People {...p} />}
      {at === 'salaries' && <Salaries key={period} {...p} go={go} />}
      {at === 'payroll' && <Payroll data={data} act={act} />}
      {at === 'reports' && <Reports {...p} />}
      {at === 'ratings' && <Ratings {...p} />}
      {at === 'notes' && <Notes {...p} />}
      {at === 'logins' && <Logins {...p} />}
      {at === 'settings' && <Settings key={data.current + data.ready} {...p} />}
      {at === 'account' && <MyAccount name="Dr Khaled" role="Admin" username={data.username} link={data.key} push={push} setView={setView} />}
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
  const cells = useMemo(() => depts.filter((d) => !isGround(d)).map((d) => ({ key: d.dept, label: d.dept, value: d.total })), [depts])
  const gone = before.filter((b) => !depts.some((d) => d.dept === b.dept))
  const total = teamNet(cur), last = teamNet(pre), extra = groundNet(cur), kinds = (k: string) => sum(cur.filter((l) => kindOf(l) === k))
  const max = Math.max(1, ...depts.map((d) => d.total)), isNow = period === data.current
  const ratings = data.ratings.filter((r) => r.period === period), open = data.complaints.filter((c) => c.status !== 'Resolved').length
  const missing = isNow && cur.length ? data.roster.filter((r) => r.active && !cur.some((l) => l.id === r.id)).map((r) => r.name) : []
  const checks = [
    ...cur.filter((l) => !l.dept).map((l) => `${l.name} has a line with no department.`),
    ...cur.filter((l) => l.chats !== null && l.rate !== null && Math.abs(l.chats * l.rate - l.amount) >= 1).map((l) => `${l.name}, ${l.dept}: ${l.chats} × ${l.rate} is ${money(l.chats! * l.rate!)}, but the amount is ${money(l.amount)}.`),
    ...cur.filter((l) => /deduct/i.test(l.dept) && l.amount > 0).map((l) => `${l.name} has a deduction that adds money. It should be negative.`),
    ...(missing.length ? [`${missing.length} people on the team have no salary this period: ${missing.join(', ')}.`] : []),
  ]
  const hide = () => run(() => act('settings_save', { period: data.current, ready: false, top: data.top }))
  return <div className="bento">
    <section className="tile azure hero">
      <div>
        <p className="tag-line">Total for {new Set(cur.filter((l) => !isGround(l)).map((l) => l.id)).size} people</p>
        {cur.length ? <><p className="big">{money(total)}<small>EGP</small></p>
          {prev && pre.length > 0 && <p className="chip">{signed(total - last)} ({signed(Math.round(((total - last) / last) * 1000) / 10)}%) from {prev}</p>}</>
          : <><h2 className="mid">No salaries yet</h2><button className="btn dark" onClick={() => go('new-period')}><Plus /> New period</button></>}
        {extra !== 0 && <p>And {money(extra)} EGP for the on-ground team, paid by HR and not in this total.</p>}
        {isNow && <p className="state"><i className={data.ready ? 'on' : ''} />{data.ready ? 'Assistants can see it' : 'Hidden from assistants'} {data.ready ? <Sure busy={busy} label="Hide" ask="Hide it from everyone?" onYes={hide} /> : null}</p>}
        <Err text={error} />
      </div>
      {cells.length > 0 && <div className="lens-box"><Lens cells={cells} onPick={setDept} label="Total salaries, one cell for each department" /><p>Tap a department to see every month</p></div>}
    </section>
    <div className="stack">
      <button className="tile aqua got" onClick={() => go('received')}>
        <h2>Money received</h2><p className="num">{got.length} <small>of {all.length}</small></p>
        <i className="track"><em style={{ width: `${all.length ? (got.length / all.length) * 100 : 0}%` }} /></i>
        <span>{!all.length ? 'No salaries in this period' : wait.length ? `${wait.length} not yet, see who` : 'Everyone confirmed'}</span>
      </button>
      <section className="tile mist"><h2>Bonuses</h2><p className="num">{money(kinds('bonus'))}</p></section>
      <section className="tile rose"><h2>Deductions</h2><p className="num">{money(kinds('deduction'))}</p></section>
      <button className="tile blush" onClick={() => go('reports')}><h2>Open reports</h2><p className="num">{open}</p></button>
      <button className="tile ice" onClick={() => go('ratings')}><h2>Rating</h2><p className="num">{ratings.length ? (ratings.reduce((s, r) => s + r.stars, 0) / ratings.length).toFixed(1) : 'None'}</p></button>
    </div>
    {isNow && cur.length > 0 && (!data.ready || data.notices.some((n) => n.period === period && !n.old)) && <Tell data={data} act={act} period={period} />}
    {depts.length > 0 && <section className="wide"><h2>Departments</h2>
      <ul className="bars">{depts.map((d, i) => { const b = before.find((x) => x.dept === d.dept)?.total; return <li key={d.dept}><button aria-haspopup="dialog" onClick={() => setDept(d.dept)}>
        <span>{d.dept}<small>{d.ids.size} {d.ids.size === 1 ? 'person' : 'people'}{isGround(d) && ', by HR, not in the total'}{prev && pre.length > 0 && (b === undefined ? ', new this period' : d.total === b ? ', same as before' : `, ${signed(d.total - b)}`)}</small></span><b>{money(d.total)}</b>
        <i><em style={{ width: `${(Math.abs(d.total) / max) * 100}%`, background: d.total < 0 ? 'var(--red)' : STAINS[i % STAINS.length][0] }} /></i></button></li> })}</ul>
      {gone.length > 0 && <p className="gone"><span>Only in {prev}:</span>{gone.map((g) => <button key={g.dept} className="link" onClick={() => setDept(g.dept)}>{g.dept}, {money(g.total)}</button>)}</p>}</section>}
    <div className="aside">
      <section className="tile ink"><h2>Month by month</h2><Columns rows={periods.map((x) => ({ key: x, n: teamNet(data.lines.filter((l) => l.period === x)), on: x === period })).filter((x) => x.n).slice(0, 5).reverse()} /></section>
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
    <div className="tile ice dept"><Columns rows={months.map((m) => ({ key: m.x, n: m.total, on: m.x === at, sub: m.people ? `${m.people} ${m.people === 1 ? 'person' : 'people'}` : 'Nothing' }))} onPick={setAt} /></div>
    <div className="head"><h3>{at}</h3>{now && before && <p className="quiet">{now.total === before.total ? `Same as ${before.x}` : `${signed(now.total - before.total)} from ${before.x}`}</p>}</div>
    {lines.length ? <ul className="plain ruled">{lines.map((l) => <li key={l.no}><span>{l.name}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b></li>)}</ul> : <p>Nothing was paid for this in {at}.</p>}
  </Dialog>
}

function Received(p: P) {
  const { all, got, wait } = useReceived(p)
  const [open, setOpen] = useState<string | null>(null)
  if (!all.length) return <p>There are no salaries in {p.period} yet.</p>
  const share = Math.round((got.length / all.length) * 100), cash = (l: typeof all) => money(l.reduce((s, r) => s + r.n, 0))
  return <>
    <section className="tile aqua full meter"><p className="count">{got.length}<small>of {all.length} received</small></p>
      <div><i className="track"><em style={{ width: `${share}%` }} /></i><p><b>{cash(got)} EGP</b> confirmed, <b>{cash(wait)} EGP</b> not confirmed yet</p></div></section>
    <div className="halves">
      <section><div className="head"><h2>Not yet <b className="tag">{wait.length}</b></h2>{wait.length > 0 && <CopyButton text={wait.map((r) => r.name).join('\n')} label="Copy names" />}</div>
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
  const key = data.roster.find((r) => r.id === id && r.active)?.key
  return <Dialog title={nameOf(id)} onClose={onClose}>
    <p className="meta">{period}</p>
    {mine.length ? <><ul className="plain">{mine.map((l) => <li key={l.no}><span>{l.dept}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b></li>)}</ul><p className="total"><span>Net salary</span><b>{money(net(mine))} EGP</b></p></> : <p>No salary lines in this period.</p>}
    {rc && <p>Received on {day(rc.date)}. {rc.comment && <><span className="said" dir="auto">{rc.comment}</span><Sure busy={busy} label="Delete comment" ask="Delete it?" onYes={() => run(() => act('receipt_comment_remove', { id, period }))} /></>}</p>}
    <form onSubmit={(e) => { e.preventDefault(); run(async () => { await act('message_save', { id, period, text }); setSaved(true) }) }}>
      <Field label="Message under this salary" hint="The assistant sees it. Leave it empty to remove it.">{(f) => <textarea id={f} dir="auto" rows={3} maxLength={3000} value={text} onChange={(e) => { setText(e.target.value); setSaved(false) }} />}</Field>
      <Err text={error} /><button className="btn" disabled={busy || text === (msg?.text ?? '')}>Save message</button>{saved && <span role="status"> Saved.</span>}
    </form>
    {key && <><h3>Personal link</h3><LinkLine url={personalLink(key)} /></>}
  </Dialog>
}

type Edit = { no?: number; id: string; dept: string; amount: string; note: string; chats: string; rate: string }
function Salaries({ data, period, act, go, prev }: P & { go: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Edit | null>(null)
  const { busy, error, run } = useBusy()
  const cur = data.lines.filter((l) => l.period === period), rows = cur.filter((l) => `${l.name} ${l.dept}`.toLowerCase().includes(q.trim().toLowerCase()))
  const people = [...new Set(rows.map((l) => l.id))].map((id) => ({ id, name: rows.find((l) => l.id === id)!.name, lines: rows.filter((l) => l.id === id) })).sort((a, b) => a.name.localeCompare(b.name))
  const hr = groundIds(data), none = data.roster.filter((r) => r.active && !cur.some((l) => l.id === r.id) && r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(hr.includes(b.id)) - Number(hr.includes(a.id)) || a.name.localeCompare(b.name))
  const blank: Edit = { id: '', dept: '', amount: '', note: '', chats: '', rate: '' }
  return <section className="full">
    <div className="tile ice meter"><p className="count">{money(teamNet(cur))}<small>EGP{groundNet(cur) !== 0 && `, and ${money(groundNet(cur))} for the on-ground team by HR`}, in {cur.length} lines</small></p>
      <div className="acts"><button className="btn dark" onClick={() => go('new-period')}><Plus /> New period</button><button className="btn" onClick={() => setEdit(blank)}><Plus /> Add one line</button></div></div>
    {period === data.current && data.ready && <p className="info">Assistants can see this period now, so every change here shows to them at once.</p>}
    <div className="tools-row"><input className="search" type="search" aria-label="Search lines" placeholder="Search a name or department" value={q} onChange={(e) => setQ(e.target.value)} /><Exports data={data} period={period} prev={prev} /></div>
    <Err text={error} />
    <ul className="slips">{people.map((x) => <li key={x.id}><header><Face name={x.name} /><h3>{x.name}</h3><b>{money(net(x.lines))}</b></header>
      <ul>{x.lines.map((l) => <li key={l.no}><span>{l.dept || 'No department'}{chatText(l) && <small>{chatText(l)}</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b>{money(l.amount)}</b>
        <span className="acts"><button className="icon" aria-label={`Edit ${l.name}, ${l.dept}`} title="Edit" onClick={() => setEdit({ no: l.no, id: l.id, dept: l.dept, amount: String(l.amount), note: l.note, chats: String(l.chats ?? ''), rate: String(l.rate ?? '') })}><Pencil /></button><Sure busy={busy} label="Delete" ask="Delete this line?" onYes={() => run(() => act('line_delete', { no: l.no }))} /></span></li>)}</ul></li>)}</ul>
    {none.length > 0 && cur.length > 0 && (q.trim() !== '' || period === data.current) && <section className="full"><h2>No salary in {period}</h2>
      <div className="picks">{none.map((r) => <button key={r.id} aria-label={`Add a salary for ${r.name}`} onClick={() => setEdit({ ...blank, id: r.id, dept: hr.includes(r.id) ? GROUND : '' })}><Face name={r.name} /><span>{r.name}{hr.includes(r.id) && <small>Paid by HR</small>}</span><Plus /></button>)}</div></section>}
    {!rows.length && (!none.length || !cur.length) && <p>{cur.length ? `Nothing matches "${q}".` : 'No lines yet. Start a new period, or add one line at a time.'}</p>}
    {edit && <LineDialog start={edit} {...{ data, period, act }} onClose={() => setEdit(null)} />}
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

function Reports({ data, act, period, nameOf }: P) {
  if (!data.complaints.length) return <p>No one has reported a problem.</p>
  return <section className="full"><ul className="cards">{[...data.complaints].sort((a, b) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved')).map((c) => <Report key={c.no} {...{ c, act, period, nameOf }} />)}</ul></section>
}
function Report({ c, act, nameOf }: { c: Admin['complaints'][number]; act: Act; period: string; nameOf: (id: string) => string }) {
  const [reply, setReply] = useState(c.reply)
  const { busy, error, run } = useBusy()
  const save = (status: string) => run(() => act('complaint_update', { no: c.no, status, reply }))
  return <li><h3><Face name={nameOf(c.id!)} />{nameOf(c.id!)}</h3><p className="meta"><b className={c.status === 'Resolved' ? 'tag ok' : 'tag'}>{c.status}</b> {c.period}, {day(c.at)}</p>
    {c.kind && <p><b>{PROBLEMS[c.kind]}</b></p>}{c.text && <p dir="auto" className="body">{c.text}</p>}
    <Field label="Your reply">{(id) => <textarea id={id} dir="auto" rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />}</Field><Err text={error} />
    <p className="acts"><button className="btn" disabled={busy} onClick={() => save('Resolved')}>{c.status === 'Resolved' ? 'Save reply' : 'Reply and resolve'}</button><button className="link" disabled={busy} onClick={() => save('Open')}>{c.status === 'Resolved' ? 'Open again' : 'Reply and keep open'}</button><Sure busy={busy} label="Delete" ask="Delete this report?" onYes={() => run(() => act('complaint_remove', { no: c.no }))} /></p></li>
}

function Ratings({ data, period, act, nameOf }: P) {
  const { busy, error, run } = useBusy()
  const list = data.ratings.filter((r) => r.period === period), avg = list.length ? list.reduce((s, r) => s + r.stars, 0) / list.length : 0
  if (!list.length) return <p>No ratings for {period} yet.</p>
  return <section className="full"><div className="tile mist meter"><p className="count">{avg.toFixed(1)}<small>of 5, from {list.length} {list.length === 1 ? 'person' : 'people'}</small></p>
    <ul className="hist">{[5, 4, 3, 2, 1].map((n) => { const k = list.filter((r) => r.stars === n).length; return <li key={n}><span>{n} {n === 1 ? 'star' : 'stars'}</span><i><em style={{ width: `${(k / list.length) * 100}%` }} /></i><b>{k}</b></li> })}</ul></div><Err text={error} />
    <ul className="cards">{list.map((r) => <li key={r.id}><h3><Face name={nameOf(r.id!)} />{nameOf(r.id!)} <Stars value={r.stars} /></h3>{r.recs && <p dir="auto" className="body"><b>Improve:</b> {r.recs}</p>}{r.feedback && <p dir="auto" className="body">{r.feedback}</p>}<Sure busy={busy} label="Delete" ask="Delete this rating?" onYes={() => run(() => act('rating_remove', { id: r.id, period }))} /></li>)}</ul></section>
}

function Notes({ data, period, act, nameOf }: P) {
  const [f, setF] = useState({ id: '', text: '', fixPeriod: '' })
  const { busy, error, run } = useBusy()
  return <section className="full"><p>Only you can see these. Use them for what to fix in a later salary.</p>
    <form className="tile mint inline" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('note_add', { period, ...f }); setF({ id: '', text: '', fixPeriod: '' }) }) }}>
      <Field label="About">{(id) => <select id={id} value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}><option value="">General</option>{data.roster.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}</Field>
      <Field label="Note">{(id) => <input id={id} dir="auto" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />}</Field>
      <Field label="Fix in period">{(id) => <input id={id} value={f.fixPeriod} onChange={(e) => setF({ ...f, fixPeriod: e.target.value })} />}</Field>
      <button className="btn dark" disabled={busy || !f.text.trim()}>Add note</button></form><Err text={error} />
    <ul className="cards">{data.notes.map((n) => <li key={n.no}><p className="meta"><b className={n.status === 'Done' ? 'tag ok' : 'tag'}>{n.status}</b> <b>{nameOf(n.id)}</b> {n.period}, {day(n.at)}{n.fixPeriod && `, fix in ${n.fixPeriod}`}</p><p dir="auto" className="body">{n.note}</p><p className="acts"><button className="link" disabled={busy} onClick={() => run(() => act('note_status', { no: n.no, status: n.status === 'Done' ? 'Open' : 'Done' }))}>{n.status === 'Done' ? 'Open again' : 'Mark as done'}</button><Sure busy={busy} label="Delete" ask="Delete this note?" onYes={() => run(() => act('note_delete', { no: n.no }))} /></p></li>)}</ul></section>
}

export const slackText = (a: NewAccount) => `Hi ${a.name.split(' ')[0]}, your new Daif Academy salary page is ready.

Your personal link: ${personalLink(a.key)}
Username: ${a.username}
Password: ${a.password}

Open your link and sign in. It will ask you to choose your own username and password. Please don't share the link or the password with anyone.`

/** The personal link, written out. It opens in a new tab, where nobody is signed in yet. */
const LinkLine = ({ url }: { url: string }) => <p className="url"><a href={url} target="_blank" rel="noreferrer">{url.replace('https://', '')}</a><CopyButton text={url} label="Copy link" /></p>

/** One plain table, laid out like the accounts page of Ask Nova Tracker: everything that changes a person is behind "Edit". */
function Logins({ data, act }: P) {
  const [made, setMade] = useState<NewAccount | null>(null)
  const [add, setAdd] = useState<{ id: string; name: string; active: boolean; old: Person | null } | null>(null)
  const [gone, setGone] = useState<Person | null>(null)
  const [q, setQ] = useState('')
  const [show, setShow] = useState<'active' | 'stopped' | 'all'>('active')
  const [open, setOpen] = useState<Record<string, string> | null>(null) // passwords are asked for only when shown
  const { busy, error, run, setError } = useBusy()
  const issue = (r: Person) => run(async () => { const v = await act('account_issue', { id: r.id }); const n = (v as Admin).newAccount ?? null; setAdd(null); setMade(n); if (n) setOpen((o) => o && { ...o, [n.id]: n.password }) })
  const next = 'A' + String(Math.max(0, ...data.roster.map((r) => Number(r.id.slice(1)) || 0)) + 1).padStart(2, '0')
  const all = data.roster.filter((r) => !r.deleted).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
  const word = q.trim().toLowerCase()
  const people = all.filter((r) => (show === 'all' || r.active === (show === 'active')) && `${r.name} ${r.username ?? ''}`.toLowerCase().includes(word))
  const team = all.filter((r) => r.active), stopped = all.length - team.length, deleted = data.roster.filter((r) => r.deleted)
  const edit = (r: Person) => setAdd({ id: r.id, name: r.name, active: r.active, old: r }), close = () => { setAdd(null); setError('') }
  return <section className="full">
    <p>{team.length} active, {team.filter((r) => r.hasPassword && !r.mustChange).length} of them signed in and chose their own password.{stopped > 0 && ` ${stopped} stopped.`}</p>
    <div className="tools-row"><input className="search" type="search" aria-label="Search logins" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} />
      <select className="period" aria-label="Who to show" value={show} onChange={(e) => setShow(e.target.value as typeof show)}><option value="active">Active only</option><option value="stopped">Stopped only</option><option value="all">Everyone</option></select>
      <button className="round" disabled={busy} onClick={() => open ? setOpen(null) : run(async () => setOpen(await call<Record<string, string>>('passwords')))}>{open ? <EyeOff /> : <Eye />} {open ? 'Hide' : 'Show'} passwords</button>
      <button className="btn" onClick={() => setAdd({ id: next, name: '', active: true, old: null })}><Plus /> New person</button></div>
    {open && people.some((r) => r.hasPassword && !open[r.id]) && <p className="info">"Not saved yet" was chosen before passwords could be shown. It appears after that person's next sign-in, or make a new one from Edit.</p>}
    {people.length ? <table className="accounts"><thead><tr><th>Name</th><th>Username</th><th>Password</th><th>Status</th><th>Last sign-in</th><th><span className="unseen">Actions</span></th></tr></thead>
      <tbody>{people.map((r) => <tr key={r.id} className={r.active ? '' : 'off'}><th scope="row">{r.name}</th><td data-label="Username">{r.username ?? 'None'}</td>
        <td data-label="Password">{!r.hasPassword ? 'None yet' : <>{!open ? '••••••••' : open[r.id] ? <span className="shown"><code>{open[r.id]}</code><CopyButton text={open[r.id]} label="Copy password" className="copy-icon" /></span> : 'Not saved yet'}{r.mustChange && <small>Temporary</small>}</>}</td>
        <td className="is"><b className={r.active ? 'tag ok' : 'tag none'}>{r.active ? 'Active' : 'Stopped'}</b></td>
        <td data-label="Last sign-in">{r.lastLogin ? day(r.lastLogin) : 'Never'}</td>
        <td className="do">{r.active && r.key && <CopyButton text={personalLink(r.key)} label="Copy link" />}<button className="btn small" aria-label={`Edit ${r.name}`} onClick={() => edit(r)}><Pencil /> Edit</button></td></tr>)}</tbody></table>
      : <p>{word ? 'Nobody here has this name.' : 'Nobody is stopped.'}</p>}
    {deleted.length > 0 && <details><summary>Deleted people ({deleted.length})</summary><ul className="plain ruled">{deleted.map((r) => <li key={r.id}><span>{r.name}</span><button className="link" disabled={busy} onClick={() => run(() => act('assistant_restore', { id: r.id }))}>Bring back</button></li>)}</ul></details>}
    {!add && !gone && <Err text={error} />}
    {gone && <Dialog title={`Delete ${gone.name}?`} onClose={() => { setGone(null); setError('') }}><p>{gone.name} can no longer sign in, the personal link stops, and the name leaves your lists.</p><p>{((n) => n ? `The salaries already paid (${n} ${n === 1 ? 'month' : 'months'}) stay in the past months, so the totals do not change.` : 'There are no salaries under this name.')(new Set(data.lines.filter((l) => l.id === gone.id).map((l) => l.period)).size)} You can bring {gone.name.split(' ')[0]} back from "Deleted people".</p>
      <Err text={error} /><p className="acts"><button className="btn danger" disabled={busy} onClick={() => run(async () => { await act('assistant_delete', { id: gone.id }); setGone(null) })}><Trash2 /> Delete</button><button className="link" onClick={() => setGone(null)}>Keep</button></p></Dialog>}
    {made && <Dialog title={`Login for ${made.name}`} onClose={() => setMade(null)}><p>Send this to {made.name.split(' ')[0]} in a private message.</p><pre className="copy">{slackText(made)}</pre><CopyButton className="btn" text={slackText(made)} label="Copy message" /></Dialog>}
    {add && <Dialog title={add.old ? `Edit ${add.old.name}` : 'New person'} onClose={close}><form onSubmit={(e) => { e.preventDefault(); run(async () => { const twin = data.roster.find((r) => r.id !== add.id && r.name.trim().toLowerCase() === add.name.trim().toLowerCase()); if (twin && (!add.old || add.active)) throw new Error(twin.deleted ? `${twin.name} was deleted. Bring them back from the end of the list.` : 'Someone already has this name. Add the family name.'); await act('assistant_save', { id: add.id, name: add.name, active: add.active }); setAdd(null) }) }}>
      <Field label="Name">{(id) => <input id={id} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />}</Field>
      {add.old && <Field label="Status" hint="Stopped: they cannot sign in, and all their past salaries stay.">{(id) => <select id={id} value={add.active ? 'active' : 'stopped'} onChange={(e) => setAdd({ ...add, active: e.target.value === 'active' })}><option value="active">Active</option><option value="stopped">Stopped</option></select>}</Field>}
      <Err text={error} /><button className="btn" disabled={busy || !add.name.trim()}>Save</button></form>
      {add.old && <div className="more">{add.old.active && add.old.key && <div><p><b>Personal link</b></p><LinkLine url={personalLink(add.old.key)} /></div>}{add.old.active && <div><p><b>Password</b><small>{add.old.hasPassword ? 'Makes a new temporary one and stops the old one. The link stays the same.' : 'Makes the first one, with a message ready to send.'}</small></p>
        {add.old.hasPassword ? <Sure busy={busy} label="New password" ask="Stop the old password?" onYes={() => issue(add.old!)} /> : <button className="link" disabled={busy} onClick={() => issue(add.old!)}>Make password</button>}</div>}
        <div><p><b>Delete</b><small>Only for a name added by mistake. For someone who left, choose Stopped.</small></p><button className="link" onClick={() => { const r = add.old!; close(); setGone(r) }}>Delete</button></div></div>}</Dialog>}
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
    <p className="quiet">The first time a period is shown, the team gets "Your salary is ready" on their phones.</p>
    {top.map((t, i) => <Field key={i} label={`Top achiever ${i + 1}`}>{(id) => <input id={id} value={t} onChange={(e) => { setTop(top.map((x, k) => (k === i ? e.target.value : x))); setSaved(false) }} />}</Field>)}
    <Err text={error} /><button className="btn" disabled={busy || !!problem}>Save settings</button>{saved && <span role="status"> Saved.</span>}
  </form></section>
}
