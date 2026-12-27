import { useMemo, useState } from 'react'
import { Copy, KeyRound, LogOut, Pencil, Plus, RefreshCw } from 'lucide-react'
import { personalLink, type Act, type Admin, type NewAccount, type Person, type View } from './api.ts'
import { Lens } from './Lens.tsx'
import { AccountForm } from './Login.tsx'
import { byDept, chatText, day, kindOf, money, net, parsePaste, periodProblem, signed, sortPeriods, sum } from './logic.ts'
import { Dialog, Err, Field, Stars, Sure, useBusy } from './ui.tsx'

const TABS = ['Overview', 'People', 'Salaries', 'Reports', 'Ratings', 'Notes', 'Logins', 'Settings'] as const
type Tab = (typeof TABS)[number]
type P = { data: Admin; period: string; prev: string | null; act: Act; nameOf: (id: string) => string }

export function AdminPage({ data, act, setView, signOut }: { data: Admin; act: Act; setView: (v: View) => void; signOut: () => void }) {
  const [tab, setTab] = useState<Tab>('Overview')
  const [account, setAccount] = useState(false)
  const periods = useMemo(() => sortPeriods([...data.lines.map((l) => l.period), data.current]), [data])
  const [chosen, setPeriod] = useState('')
  const period = periods.includes(chosen) ? chosen : data.current || periods[0] || ''
  const prev = periods[periods.indexOf(period) + 1] ?? null
  const { busy, error, run } = useBusy()
  const nameOf = (id: string) => data.roster.find((r) => r.id === id)?.name ?? (id || 'General')
  const open = data.complaints.filter((c) => c.status !== 'Resolved').length
  const p: P = { data, period, prev, act, nameOf }
  return (
    <div className="admin">
      <header className="bar">
        <img src="./logo.png" alt="Daif Academy" />
        <nav aria-label="Salary period" className="chips">{periods.map((x) => <button key={x} aria-current={x === period ? 'true' : undefined} onClick={() => setPeriod(x)}>{x}</button>)}</nav>
        <div className="tools">
          <button className="icon" aria-label="Refresh" title="Refresh" disabled={busy} onClick={() => run(() => act('open'))}><RefreshCw /></button>
          <button className="icon" aria-label="Username and password" title="Username and password" onClick={() => setAccount(true)}><KeyRound /></button>
          <button className="icon" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut /></button>
        </div>
      </header>
      <nav className="tabs" aria-label="Pages">{TABS.map((t) => <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>{t}{t === 'Reports' && open > 0 && <b>{open}</b>}</button>)}</nav>
      <Err text={error} />
      {tab === 'Overview' && <Overview {...p} go={setTab} />}
      <main className="wrap">
        {tab === 'People' && <People {...p} />}
        {tab === 'Salaries' && <Salaries key={period} {...p} />}
        {tab === 'Reports' && <Reports {...p} />}
        {tab === 'Ratings' && <Ratings {...p} />}
        {tab === 'Notes' && <Notes {...p} />}
        {tab === 'Logins' && <Logins {...p} />}
        {tab === 'Settings' && <Settings key={data.current + data.ready} {...p} />}
      </main>
      {account && <Dialog title="Username and password" onClose={() => setAccount(false)}><AccountForm username={data.username} onSaved={(v) => { setView(v); setAccount(false) }} button="Save" /></Dialog>}
    </div>
  )
}

function Overview({ data, period, prev, act, nameOf, go }: P & { go: (t: Tab) => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const { busy, error, run } = useBusy()
  const cur = data.lines.filter((l) => l.period === period), pre = data.lines.filter((l) => l.period === prev)
  const depts = byDept(cur), before = byDept(pre)
  const all = [...depts, ...before.filter((b) => !depts.some((d) => d.dept === b.dept)).map((b) => ({ ...b, total: 0, ids: new Set<string>() }))]
  const cells = useMemo(() => byDept(data.lines.filter((l) => l.period === period)).map((d) => ({ key: d.dept, label: d.dept, value: d.total, hollow: d.total < 0 })), [data, period])
  const total = net(cur), last = net(pre), kinds = (k: string) => sum(cur.filter((l) => kindOf(l) === k))
  const paid = new Set(cur.map((l) => l.id)), got = data.receipts.filter((r) => r.period === period && paid.has(r.id!)).length
  const max = Math.max(1, ...all.map((d) => Math.max(d.total, before.find((b) => b.dept === d.dept)?.total ?? 0)))
  const checks = [
    ...data.roster.filter((r) => r.active && !paid.has(r.id)).map((r) => `${r.id} ${r.name} has no salary lines in ${period}.`),
    ...cur.filter((l) => !l.dept).map((l) => `${l.id} ${l.name} has a line with no department.`),
    ...cur.filter((l) => l.chats !== null && l.rate !== null && Math.abs(l.chats * l.rate - l.amount) >= 1).map((l) => `${l.id} ${l.name}, ${l.dept}: ${l.chats} × ${l.rate} is ${money(l.chats! * l.rate!)}, but the amount is ${money(l.amount)}.`),
    ...cur.filter((l) => /deduct/i.test(l.dept) && l.amount > 0).map((l) => `${l.id} ${l.name} has a deduction that adds money. It should be negative.`),
  ]
  const show = depts.find((d) => d.dept === picked), isNow = period === data.current
  return <>
    <section className="hero">
      <div className="hero-text">
        <div className="slide"><b>{period}</b><span>{paid.size} people</span><span>{isNow ? (data.ready ? 'Visible to assistants' : 'Hidden from assistants') : 'Closed period'}</span></div>
        {cur.length ? <><h1><span className="big">{money(total)}</span> <span className="egp">EGP</span></h1>
          {prev && pre.length > 0 && <p>{signed(total - last)} EGP ({signed(Math.round(((total - last) / last) * 1000) / 10)}%) compared with {prev}</p>}</>
          : <><h1>No salaries yet</h1><p>Add the {period} rows in Salaries.</p></>}
        {isNow && <button className="btn dark" disabled={busy || (!data.ready && !cur.length)} onClick={() => run(() => act('settings_save', { period: data.current, ready: !data.ready, top: data.top }))}>{data.ready ? 'Hide from assistants' : 'Show to assistants'}</button>}
        <Err text={error} />
      </div>
      {cells.length > 0 && <div className="hero-lens"><Lens cells={cells} picked={picked} onPick={setPicked} format={money} />
        <p className="under-lens" aria-live="polite">{show ? <><b>{show.dept}: {money(show.total)} EGP</b>, {show.ids.size} people, {Math.round((show.total / total) * 1000) / 10}% of the total</> : 'Each cell is a department. Tap one to look closer.'}</p></div>}
    </section>
    <main className="wrap">
      <dl className="figures">
        <div><dt>Money received</dt><dd>{got} of {paid.size}</dd></div>
        <div><dt>Bonuses</dt><dd>{money(kinds('bonus'))}</dd></div>
        <div><dt>Deductions</dt><dd>{money(kinds('deduction'))}</dd></div>
        <div><dt>For next salary</dt><dd>{money(kinds('carry'))}</dd></div>
        <div><dt>Open reports</dt><dd><button className="link" onClick={() => go('Reports')}>{data.complaints.filter((c) => c.status !== 'Resolved').length}</button></dd></div>
      </dl>
      {all.length > 0 && <section><h2>Departments{prev ? `, against ${prev}` : ''}</h2>
        <div className="scroll"><table><thead><tr><th>Department</th><th className="n">People</th><th className="n">Total</th>{prev && <><th className="n">{prev}</th><th className="n">Change</th></>}</tr></thead>
          <tbody>{all.map((d) => { const b = before.find((x) => x.dept === d.dept)?.total ?? 0; return <tr key={d.dept}><td>{d.dept}<i className="pair"><em style={{ width: `${Math.max(0, d.total / max) * 100}%` }} />{prev && <s style={{ width: `${Math.max(0, b / max) * 100}%` }} />}</i></td><td className="n">{d.ids.size}</td><td className="n"><b>{money(d.total)}</b></td>{prev && <><td className="n">{money(b)}</td><td className="n">{signed(d.total - b)}</td></>}</tr> })}</tbody></table></div></section>}
      {checks.length > 0 && <section><h2>Worth checking</h2><ul className="checks">{checks.map((c) => <li key={c}>{c}</li>)}</ul></section>}
      {data.ratings.some((r) => r.period === period && (r.recs || r.feedback)) && <section><h2>Latest feedback</h2><ul className="cards">{data.ratings.filter((r) => r.period === period && (r.recs || r.feedback)).slice(0, 4).map((r) => <li key={r.id}><p className="meta"><b>{nameOf(r.id!)}</b> <Stars value={r.stars} /></p>{r.recs && <p dir="auto">{r.recs}</p>}{r.feedback && <p dir="auto">{r.feedback}</p>}</li>)}</ul></section>}
    </main>
  </>
}

function People({ data, period, prev, act, nameOf }: P) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const cur = data.lines.filter((l) => l.period === period), ids = new Set(cur.map((l) => l.id))
  const rows = data.roster.filter((r) => (r.active || ids.has(r.id)) && `${r.id} ${r.name}`.toLowerCase().includes(q.toLowerCase())).map((r) => {
    const n = net(cur.filter((l) => l.id === r.id)), b = prev ? net(data.lines.filter((l) => l.period === prev && l.id === r.id)) : 0
    return { ...r, n, b, has: ids.has(r.id), rc: data.receipts.find((x) => x.id === r.id && x.period === period), rt: data.ratings.find((x) => x.id === r.id && x.period === period) }
  }).sort((a, b) => b.n - a.n)
  return <section>
    <div className="head"><h2>People in {period}</h2><input aria-label="Search people" placeholder="Search a name or ID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="scroll"><table><thead><tr><th>Name</th><th className="n">Net salary</th>{prev && <th className="n">Change</th>}<th>Received</th><th>Rating</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className={r.has ? '' : 'faint'}><td><button className="link" onClick={() => setOpen(r.id)}>{r.name}</button> <small>{r.id}</small></td><td className="n"><b>{r.has ? money(r.n) : 'None'}</b></td>{prev && <td className="n">{signed(r.n - r.b) || '0'}</td>}<td>{r.rc ? day(r.rc.date) : r.has ? 'Not yet' : ''}</td><td>{r.rt ? <Stars value={r.rt.stars} /> : ''}</td></tr>)}</tbody></table></div>
    {!rows.length && <p>No one matches "{q}".</p>}
    {open && <PersonDialog id={open} onClose={() => setOpen(null)} {...{ data, period, prev, act, nameOf }} />}
  </section>
}

function PersonDialog({ id, data, period, act, nameOf, onClose }: P & { id: string; onClose: () => void }) {
  const mine = data.lines.filter((l) => l.id === id && l.period === period), rc = data.receipts.find((r) => r.id === id && r.period === period)
  const msg = data.messages.find((m) => m.id === id && m.period === period)
  const [text, setText] = useState(msg?.text ?? '')
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useBusy()
  return <Dialog title={`${nameOf(id)}, ${id}`} onClose={onClose}>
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
  const cur = data.lines.filter((l) => l.period === period), rows = cur.filter((l) => `${l.id} ${l.name} ${l.dept}`.toLowerCase().includes(q.toLowerCase()))
  const blank: Edit = { id: '', dept: '', amount: '', note: '', chats: '', rate: '' }
  return <section>
    <div className="head"><h2>{period}: {cur.length} lines, {money(net(cur))} EGP</h2>
      <input aria-label="Search lines" placeholder="Search a name or department" value={q} onChange={(e) => setQ(e.target.value)} />
      <button className="btn" onClick={() => setPaste(true)}><Plus /> Add a whole period</button><button className="btn dark" onClick={() => setEdit(blank)}><Plus /> One line</button></div>
    {period === data.current && data.ready && <p className="info">Assistants can see this period now, so every change here shows to them at once.</p>}
    <Err text={error} />
    <div className="scroll"><table><thead><tr><th>Name</th><th>Department or task</th><th className="n">Amount</th><th>Note</th><th></th></tr></thead>
      <tbody>{rows.map((l) => <tr key={l.no}><td>{l.name} <small>{l.id}</small></td><td>{l.dept}{chatText(l) && <small>{chatText(l)}</small>}</td><td className="n"><b>{money(l.amount)}</b></td><td dir="auto">{l.note}</td>
        <td className="acts"><button className="icon" aria-label={`Edit ${l.name}, ${l.dept}`} onClick={() => setEdit({ no: l.no, id: l.id, dept: l.dept, amount: String(l.amount), note: l.note, chats: String(l.chats ?? ''), rate: String(l.rate ?? '') })}><Pencil /></button><Sure busy={busy} label="Delete" ask="Delete this line?" onYes={() => run(() => act('line_delete', { no: l.no }))} /></td></tr>)}</tbody></table></div>
    {!rows.length && <p>{cur.length ? 'No line matches your search.' : 'No lines yet. Add a whole period, or one line at a time.'}</p>}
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
      if (/deduct/i.test(f.dept) && Number(f.amount) > 0) throw new Error('A deduction must be negative, like -500.')
      await act('line_save', { ...f, period }); onClose() }) }}>
      <Field label="Person">{(id) => <select id={id} value={f.id} disabled={!!start.no} onChange={set('id')}><option value="">Choose</option>{data.roster.filter((r) => r.active || r.id === f.id).map((r) => <option key={r.id} value={r.id}>{r.name} ({r.id})</option>)}</select>}</Field>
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
      <Field label="Rows from the sheet" hint="Copy these columns in this order: ID, Name, Period, Department / Task, Amount, Note, Chats, Chat Rate.">{(id) => <textarea id={id} rows={7} className="mono" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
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
  if (!data.complaints.length) return <section><h2>Reports from assistants</h2><p>No one has reported a problem.</p></section>
  return <section><h2>Reports from assistants</h2><ul className="cards">{[...data.complaints].sort((a, b) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved')).map((c) => <Report key={c.no} {...{ c, act, period, nameOf }} />)}</ul></section>
}
function Report({ c, act, nameOf }: { c: Admin['complaints'][number]; act: Act; period: string; nameOf: (id: string) => string }) {
  const [reply, setReply] = useState(c.reply)
  const { busy, error, run } = useBusy()
  const save = (status: string) => run(() => act('complaint_update', { no: c.no, status, reply }))
  return <li><p className="meta"><b className={c.status === 'Resolved' ? 'tag ok' : 'tag'}>{c.status}</b> <b>{nameOf(c.id!)}</b> {c.period}, {day(c.at)}</p>
    <p dir="auto" className="body">{c.text}</p>
    <Field label="Your reply">{(id) => <textarea id={id} dir="auto" rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />}</Field><Err text={error} />
    <p className="acts"><button className="btn" disabled={busy} onClick={() => save('Resolved')}>{c.status === 'Resolved' ? 'Save reply' : 'Reply and resolve'}</button><button className="link" disabled={busy} onClick={() => save('Open')}>{c.status === 'Resolved' ? 'Open again' : 'Reply and keep open'}</button><Sure busy={busy} label="Delete" ask="Delete this report?" onYes={() => run(() => act('complaint_remove', { no: c.no }))} /></p></li>
}

function Ratings({ data, period, act, nameOf }: P) {
  const { busy, error, run } = useBusy()
  const list = data.ratings.filter((r) => r.period === period), avg = list.length ? list.reduce((s, r) => s + r.stars, 0) / list.length : 0
  if (!list.length) return <section><h2>Ratings for {period}</h2><p>No ratings yet.</p></section>
  return <section><h2>{period}: {avg.toFixed(1)} of 5 from {list.length} {list.length === 1 ? 'person' : 'people'}</h2>
    <ul className="hist flat">{[5, 4, 3, 2, 1].map((n) => { const k = list.filter((r) => r.stars === n).length; return <li key={n}><span>{n} {n === 1 ? 'star' : 'stars'}</span><i><em style={{ width: `${(k / list.length) * 100}%` }} /></i><b>{k}</b></li> })}</ul><Err text={error} />
    <ul className="cards">{list.map((r) => <li key={r.id}><p className="meta"><b>{nameOf(r.id!)}</b> <Stars value={r.stars} /></p>{r.recs && <p dir="auto" className="body"><b>Improve:</b> {r.recs}</p>}{r.feedback && <p dir="auto" className="body">{r.feedback}</p>}<Sure busy={busy} label="Delete" ask="Delete this rating?" onYes={() => run(() => act('rating_remove', { id: r.id, period }))} /></li>)}</ul></section>
}

function Notes({ data, period, act, nameOf }: P) {
  const [f, setF] = useState({ id: '', text: '', fixPeriod: '' })
  const { busy, error, run } = useBusy()
  return <section><h2>Notes for you</h2><p>Only you can see these. Use them for what to fix in a later salary.</p>
    <form className="inline" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('note_add', { period, ...f }); setF({ id: '', text: '', fixPeriod: '' }) }) }}>
      <Field label="About">{(id) => <select id={id} value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}><option value="">General</option>{data.roster.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}</Field>
      <Field label="Note">{(id) => <input id={id} dir="auto" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />}</Field>
      <Field label="Fix in period">{(id) => <input id={id} value={f.fixPeriod} onChange={(e) => setF({ ...f, fixPeriod: e.target.value })} />}</Field>
      <button className="btn" disabled={busy || !f.text.trim()}>Add note</button></form><Err text={error} />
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
  const { busy, error, run } = useBusy()
  const issue = (r: Person) => run(async () => { const v = await act('account_issue', { id: r.id }); setCopied(false); setMade((v as Admin).newAccount ?? null) })
  const next = 'A' + String(Math.max(0, ...data.roster.map((r) => Number(r.id.slice(1)) || 0)) + 1).padStart(2, '0')
  const state = (r: Person) => !r.active ? 'Stopped' : !r.username ? 'No login yet' : r.mustChange ? 'Waiting for first sign-in' : 'Working'
  return <section><div className="head"><h2>Logins</h2><button className="btn" onClick={() => setAdd({ id: next, name: '', active: true, old: false })}><Plus /> New person</button></div>
    <p>Each person has a personal link, a username and a password. A new password stops the old one.</p><Err text={error} />
    <div className="scroll"><table><thead><tr><th>Name</th><th>Username</th><th>State</th><th>Last sign-in</th><th></th></tr></thead><tbody>{data.roster.map((r) => <tr key={r.id} className={r.active ? '' : 'faint'}><td>{r.name} <small>{r.id}</small></td><td>{r.username ?? ''}</td><td>{state(r)}</td><td>{day(r.lastLogin)}</td>
      <td className="acts"><button className="icon" aria-label={`Edit ${r.name}`} onClick={() => setAdd({ id: r.id, name: r.name, active: r.active, old: true })}><Pencil /></button>{r.active && (r.username ? <Sure busy={busy} label="New password" ask="Stop the old password?" onYes={() => issue(r)} /> : <button className="link" disabled={busy} onClick={() => issue(r)}>Make login</button>)}</td></tr>)}</tbody></table></div>
    {made && <Dialog title={`Login for ${made.name}`} onClose={() => setMade(null)}><p>Send this to {made.name.split(' ')[0]} in a private message. The password is shown only now.</p><pre className="copy">{slackText(made)}</pre><button className="btn" onClick={() => navigator.clipboard.writeText(slackText(made)).then(() => setCopied(true), () => setCopied(false))}><Copy /> {copied ? 'Copied' : 'Copy message'}</button></Dialog>}
    {add && <Dialog title={add.old ? `${add.id}` : 'New person'} onClose={() => setAdd(null)}><form onSubmit={(e) => { e.preventDefault(); run(async () => { if (!add.old && data.roster.some((r) => r.id === add.id.trim().toUpperCase())) throw new Error('This ID is already used.'); await act('assistant_save', { id: add.id, name: add.name, active: add.active }); setAdd(null) }) }}>
      <Field label="ID">{(id) => <input id={id} value={add.id} disabled={add.old} onChange={(e) => setAdd({ ...add, id: e.target.value })} />}</Field><Field label="Name">{(id) => <input id={id} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />}</Field>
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
  return <section><h2>Settings</h2><form className="narrow" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('settings_save', { period, ready, top }); setSaved(true) }) }}>
    <Field label="Current period" hint="Assistants see this one first. Older periods are always visible.">{(id) => <input id={id} value={period} onChange={(e) => { setPeriod(e.target.value); setReady(false); setSaved(false) }} />}</Field><Err text={problem} />
    <label className="check"><input type="checkbox" checked={ready} onChange={(e) => { setReady(e.target.checked); setSaved(false) }} /> Assistants can see the current period</label>
    {top.map((t, i) => <Field key={i} label={`Top achiever ${i + 1}`}>{(id) => <input id={id} value={t} onChange={(e) => { setTop(top.map((x, k) => (k === i ? e.target.value : x))); setSaved(false) }} />}</Field>)}
    <Err text={error} /><button className="btn" disabled={busy || !!problem}>Save settings</button>{saved && <span role="status"> Saved.</span>}
  </form></section>
}
