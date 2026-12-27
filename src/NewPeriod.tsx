import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, FileSpreadsheet, MessageSquareText, Plus, X } from 'lucide-react'
import { call, type Act, type Admin } from './api.ts'
import { amountOf, GROUND, groundNet, isDeduction, isGround, money, net, nextPeriod, num, periodIn, periodProblem, signed, sortPeriods, teamNet, type Draft, type DraftRow, type Line } from './logic.ts'
import { findBlocks, matchDept, matchPerson, plainName, readFile, readText, type Block, type Grid } from './sheet.ts'
import { Tell } from './Notify.tsx'
import { Dialog, Err, Face, Field, Sure, useBusy } from './ui.tsx'

/** Suggests the month after the last one that has salaries. */
const newDraft = (data: Admin): Draft => ({ period: nextPeriod(sortPeriods(data.lines.map((l) => l.period))[0] ?? data.current), rows: [], names: {} })

/** Keeps the period that is being prepared, and saves it a moment after every change. Assistants cannot see it. */
export function useDraft(data: Admin, act: Act) {
  const [draft, setDraft] = useState<Draft>(() => data.draft ?? newDraft(data))
  const [state, setState] = useState<'saved' | 'saving' | 'failed'>('saved')
  const saved = useRef(JSON.stringify(draft)), queue = useRef<Promise<unknown>>(Promise.resolve())
  useEffect(() => {
    const now = JSON.stringify(draft)
    if (now === saved.current) return
    setState('saving')
    const t = setTimeout(() => {
      queue.current = queue.current.then(() => call('draft_save', { ...draft })).then(() => { saved.current = now; setState('saved') }, (e: Error) => { setState('failed'); if (e.message === 'SESSION_EXPIRED') act('open').catch(() => {}) })
    }, 700)
    return () => clearTimeout(t)
  }, [draft, act])
  useEffect(() => {
    if (state === 'saved') return
    const f = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', f)
    return () => removeEventListener('beforeunload', f)
  }, [state])
  /** Waits for a save that is on its way, creates the period and starts a clean one. */
  const create = async (show: boolean) => {
    await queue.current
    const v = await act('period_create', { period: draft.period, show, names: draft.names, rows: draft.rows.map((r) => ({ ...r, dept: r.dept.trim(), amount: amountOf(r), chats: num(r.chats), rate: num(r.rate) })) }) as Admin
    const next = newDraft(v)
    saved.current = JSON.stringify(next); setDraft(next); setState('saved')
  }
  return { draft, setDraft, state, create }
}
type Prep = ReturnType<typeof useDraft>

/** The people listed as paid by HR on the Payroll page. */
export const groundIds = (data: Admin) => { const names = data.rules.filter((r) => r.grp === 'hr').flatMap((r) => r.items.map((i) => i.name.trim().toLowerCase())); return data.roster.filter((r) => r.active && names.includes(r.name.trim().toLowerCase())).map((r) => r.id) }
const usesChats = (dept: string) => /chat agent/i.test(dept)
const waits = (dept: string) => /to be added|carry/i.test(dept)
const lineOf = (r: DraftRow): Line => ({ id: r.id, period: '', dept: r.dept, amount: amountOf(r) ?? 0, note: r.note, chats: num(r.chats), rate: num(r.rate) })
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

export function NewPeriod({ data, act, prep, onDone }: { data: Admin; act: Act; prep: Prep; onDone: () => void }) {
  const { draft, setDraft, state, create } = prep
  const [dept, setDept] = useState('')
  const [other, setOther] = useState('')
  const [show, setShow] = useState(false)
  const [found, setFound] = useState<{ grids: Grid[]; name: string } | null>(null)
  const { busy, error, run } = useBusy()
  const nameOf = (id: string) => data.roster.find((r) => r.id === id)?.name ?? 'Unknown'
  const last = useMemo(() => sortPeriods(data.lines.map((l) => l.period))[0] ?? '', [data.lines]), before = data.lines.filter((l) => l.period === last)
  const lines = draft.rows.map(lineOf), total = teamNet(lines), extra = groundNet(lines), who = [...new Set(draft.rows.map((r) => r.id))]
  const open = draft.rows.filter((r) => amountOf(r) === null)
  const depts = [...new Set([...before.map((l) => l.dept).filter((d) => d && !waits(d)), 'Bonus', 'Deduction', GROUND, ...draft.rows.map((r) => r.dept)])], hr = groundIds(data)
  const older = [...new Set(data.lines.map((l) => l.dept))].filter((d) => d && !depts.includes(d) && !waits(d)).sort()
  const exists = data.lines.some((l) => l.period.toUpperCase() === draft.period.trim().toUpperCase()), problem = exists ? `${draft.period} already has salaries. Write a new period.` : periodProblem(draft.period)
  const same = draft.rows.filter((r, i) => draft.rows.some((o, k) => k < i && o.id === r.id && o.dept === r.dept && o.amount === r.amount && o.note === r.note))
  const missing = data.roster.filter((r) => r.active && !who.includes(r.id)).map((r) => r.name)
  const checks = [
    ...same.map((r) => `${nameOf(r.id)} has the same line in ${r.dept} twice.`),
    ...draft.rows.filter((r) => num(r.chats) !== null && num(r.rate) !== null && Math.abs(num(r.chats)! * num(r.rate)! - Math.abs(amountOf(r) ?? 0)) >= 1).map((r) => `${nameOf(r.id)}: ${r.chats} chats × ${r.rate} is ${money(num(r.chats)! * num(r.rate)!)}, but the amount is ${r.amount || 'empty'}.`),
    ...hr.filter((id) => draft.rows.some((r) => r.id === id && isGround(r)) && draft.rows.some((r) => r.id === id && /constant/i.test(r.dept))).map((id) => `${nameOf(id)} is in ${GROUND} and in Constant Salaries, so the salary counts twice.`),
    ...who.filter((id) => !data.roster.find((r) => r.id === id)?.active).map((id) => `${nameOf(id)} is marked as no longer on the team.`),
    ...(who.length && missing.length ? [`No salary for ${people(missing.length)}: ${missing.join(', ')}.`] : []),
  ]
  const pick = (d: string) => { setDept(d); setOther('') }
  return <div className="full">
    <section className="tile sky plan">
      <div><Field label="Period">{(id) => <input id={id} value={draft.period} placeholder="DEC 2026-JAN 2027" onChange={(e) => setDraft({ ...draft, period: e.target.value })} />}</Field><Err text={draft.period || draft.rows.length ? problem : ''} />
        <p className="quiet" role="status">{!draft.rows.length ? 'Assistants cannot see it while you prepare it.' : state === 'saved' ? 'Saved. Only you can see it.' : state === 'saving' ? 'Saving' : 'Not saved. Check your internet, then change anything to try again.'}</p></div>
      <div><p className="count">{money(total)}<small>EGP for {people(who.length)}</small></p>{last && total !== 0 && <p className="chip">{signed(total - teamNet(before))} from {last}</p>}{extra !== 0 && <p className="quiet">And {money(extra)} EGP for the on-ground team, by HR.</p>}</div>
    </section>

    <Tell data={data} act={act} period={draft.period.trim()} />
    <ImportBox small={draft.rows.length > 0} onGrids={(grids, name) => setFound({ grids, name })} />

    <section className="full"><h2>Choose a department</h2>
      <div className="chips">{depts.map((d) => { const mine = lines.filter((l) => l.dept === d); return <button key={d} aria-pressed={d === dept} onClick={() => pick(d === dept ? '' : d)}><span>{d}</span>{mine.length > 0 && <b>{money(mine.reduce((s, l) => s + l.amount, 0))}</b>}</button> })}</div>
      <form className="other" onSubmit={(e) => { e.preventDefault(); if (other.trim()) pick(matchDept(other, [...depts, ...older])) }}><input list="older" aria-label="Another department or task" placeholder="Another department or task" value={other} onChange={(e) => setOther(e.target.value)} /><datalist id="older">{older.map((d) => <option key={d} value={d} />)}</datalist><button className="btn small" disabled={!other.trim()}><Plus /> Add</button></form>
    </section>
    {dept && <DeptPay key={dept} {...{ dept, draft, setDraft, data, before, last, nameOf }} />}

    {draft.rows.length > 0 && <section className="tile ink finish"><h2>Check and create</h2>
      <div className="halves"><ul className="plain ruled">{who.map((id) => ({ id, n: net(lines.filter((l) => l.id === id)), old: before.filter((l) => l.id === id) })).sort((a, b) => b.n - a.n).map((x) => <li key={x.id}><span>{nameOf(x.id)}<small>{x.old.length ? x.n === net(x.old) ? `Same as ${last}` : `${signed(x.n - net(x.old))} from ${last}` : `Not in ${last}`}</small></span><b>{money(x.n)}</b></li>)}</ul>
        <form onSubmit={(e) => { e.preventDefault(); run(async () => { await create(show); onDone() }) }}>
          {open.length > 0 && <div className="err">Write an amount for: {[...new Set(open.map((r) => `${nameOf(r.id)} (${r.dept})`))].join(', ')}.</div>}
          {checks.length > 0 && <ul className="checks">{checks.map((c) => <li key={c}>{c}</li>)}</ul>}
          <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show it to assistants straight away</label>
          <p>{show ? 'Everyone sees their salary and gets "Your salary is ready" as soon as you press the button.' : 'It stays hidden until you press "Show it" in Overview.'}</p>
          <Err text={error} /><button className="btn" disabled={busy || !!problem || open.length > 0}><Check /> {show ? 'Create and show' : 'Create'} {draft.period}</button>
          <Sure busy={busy} label="Clear everything" ask={`Remove all ${draft.rows.length} lines and start again?`} onYes={() => { setDraft(newDraft(data)); setDept('') }} />
        </form></div></section>}
    {found && <ImportDialog {...{ found, data, act, draft, setDraft }} onClose={() => setFound(null)} />}
  </div>
}

function DeptPay({ dept, draft, setDraft, data, before, last, nameOf }: { dept: string; draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>; data: Admin; before: Admin['lines']; last: string; nameOf: (id: string) => string }) {
  const [q, setQ] = useState('')
  const [noted, setNoted] = useState<number[]>([])
  const mine = draft.rows.map((r, i) => ({ r, i })).filter((x) => x.r.dept === dept), chats = usesChats(dept)
  const hr = groundIds(data), ground = isGround({ dept })
  const old = before.filter((l) => l.dept === dept && (ground || !hr.includes(l.id))), wasHere = (id: string) => old.some((l) => l.id === id) || (ground && hr.includes(id))
  const blank = (id: string): DraftRow => ({ id, dept, amount: '', note: '', chats: '', rate: chats ? mine.find((x) => x.r.rate)?.r.rate ?? '' : '' })
  const add = (rows: DraftRow[]) => setDraft((d) => ({ ...d, rows: [...d.rows, ...rows] }))
  const edit = (i: number, x: Partial<DraftRow>) => setDraft((d) => ({ ...d, rows: d.rows.map((r, k) => {
    if (k !== i) return r
    const n = { ...r, ...x }, c = num(n.chats), t = num(n.rate)
    return ('chats' in x || 'rate' in x) && c !== null && t !== null ? { ...n, amount: String(num(c * t)) } : n
  }) }))
  const drop = (i: number) => { setNoted([]); setDraft((d) => ({ ...d, rows: d.rows.filter((_, k) => k !== i) })) }
  const free = data.roster.filter((r) => r.active && !mine.some((x) => x.r.id === r.id))
  const back = free.filter((r) => wasHere(r.id)), list = [...back, ...free.filter((r) => !wasHere(r.id)).sort((a, b) => a.name.localeCompare(b.name))].filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
  const again = back.flatMap((r) => old.filter((l) => l.id === r.id).map((l): DraftRow => ({ id: r.id, dept, amount: String(Math.abs(l.amount)), note: '', chats: '', rate: '' })))
  return <section className="full pay"><div className="head"><h2>{dept}</h2><b className="sum">{money(mine.reduce((s, x) => s + (amountOf(x.r) ?? 0), 0))} EGP</b></div>
    {isDeduction(dept) && <p className="quiet">Write the amount as a normal number. It is taken off the salary.</p>}
    {ground && <p className="quiet">Write what HR told you for each person. They see it like any salary, and it stays out of your total.</p>}
    {mine.length > 0 && <ul className="pays">{mine.map(({ r, i }) => { const l = old.filter((x) => x.id === r.id), name = nameOf(r.id); return <li key={i} className={chats ? 'with-chats' : ''}>
      <Face name={name} /><span className="name">{name}{l.length > 0 && <small>{last}: {l.map((x) => money(x.amount)).join(' + ')}</small>}</span>
      {chats && <><input inputMode="numeric" aria-label={`Chats for ${name}`} placeholder="Chats" value={r.chats} onChange={(e) => edit(i, { chats: e.target.value })} /><input inputMode="decimal" aria-label={`EGP per chat for ${name}`} placeholder="Per chat" value={r.rate} onChange={(e) => edit(i, { rate: e.target.value })} /></>}
      <input className="amount" inputMode="decimal" aria-label={`Amount for ${name}`} placeholder="Amount" aria-invalid={r.amount !== '' && amountOf(r) === null} value={r.amount} onChange={(e) => edit(i, { amount: e.target.value })} />
      <span className="tools"><button className="icon" aria-label={`Note for ${name}`} title="Note, the assistant sees it" onClick={() => setNoted(noted.includes(i) ? noted.filter((n) => n !== i) : [...noted, i])}><MessageSquareText /></button><button className="icon" aria-label={`Another line for ${name}`} title="Another line, such as chats at a different rate" onClick={() => add([{ ...blank(r.id), rate: '' }])}><Plus /></button><button className="icon" aria-label={`Remove ${name}`} title="Remove" onClick={() => drop(i)}><X /></button></span>
      {(r.note || noted.includes(i)) && <input className="note" dir="auto" aria-label={`Note text for ${name}`} placeholder="Note, the assistant sees it" value={r.note} onChange={(e) => edit(i, { note: e.target.value })} />}</li> })}</ul>}
    <div className="head"><h3>{mine.length ? 'Add more people' : 'Choose the assistants'}</h3><span className="acts">{back.length > 1 && <button className="link" onClick={() => add(back.map((r) => blank(r.id)))}>{ground ? 'The whole team' : `Everyone from ${last}`}</button>}{again.length > 0 && !chats && !isDeduction(dept) && !/bonus/i.test(dept) && <button className="link" onClick={() => add(again)}>{last} people and amounts</button>}</span></div>
    <input className="search" type="search" aria-label="Search assistants" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="picks">{list.map((r) => <button key={r.id} className={wasHere(r.id) ? 'was' : ''} onClick={() => { add([blank(r.id)]); setQ('') }}><Face name={r.name} /><span>{r.name}{wasHere(r.id) && <small>{ground ? 'Paid by HR' : `In ${last}`}</small>}</span><Plus /></button>)}</div>
    {!list.length && <p className="quiet">{q ? `No one else matches "${q}".` : 'Everyone is already added.'}</p>}
  </section>
}

function ImportBox({ small, onGrids }: { small: boolean; onGrids: (g: Grid[], name: string) => void }) {
  const [over, setOver] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const { busy, error, run } = useBusy()
  const input = useRef<HTMLInputElement>(null)
  const read = (f?: File) => { if (f) run(async () => { onGrids(await readFile(f), f.name) }) }
  return <section className={`drop${over ? ' over' : ''}${small ? ' small' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files[0]) }}>
    <FileSpreadsheet className="huge" /><div><h2>Import a sheet or PDF</h2><p>Your usual salary sheet works as it is, and so does its PDF. The departments, names and amounts are read for you.</p></div>
    <div className="acts"><button className="btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Reading' : 'Choose a file'}</button><button className="link" onClick={() => setText('')}>Paste rows instead</button></div>
    <input ref={input} type="file" hidden accept=".xlsx,.csv,.tsv,.pdf,application/pdf" onChange={(e) => { read(e.target.files?.[0]); e.target.value = '' }} /><Err text={error} />
    {text !== null && <Dialog title="Paste rows" onClose={() => setText(null)}><form onSubmit={(e) => { e.preventDefault(); onGrids([{ name: 'Pasted rows', rows: readText(text) }], ''); setText(null) }}><Field label="Rows from your sheet" hint="Copy the department titles too, or a table with its headings.">{(id) => <textarea id={id} className="mono" rows={9} value={text} onChange={(e) => setText(e.target.value)} />}</Field><button className="btn" disabled={!text.trim()}>Read the rows</button></form></Dialog>}
  </section>
}

const OUT = 'out', NEW = 'new'
/** Shows what was read, asks only about names with no clear answer, and fills the new period. */
function ImportDialog({ found, data, act, draft, setDraft, onClose }: { found: { grids: Grid[]; name: string }; data: Admin; act: Act; draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>; onClose: () => void }) {
  const depts = useMemo(() => [...new Set([...data.lines.map((l) => l.dept), 'Bonus', 'Deduction', GROUND])].filter(Boolean), [data.lines])
  const known = { ...data.sheetNames, ...draft.names }
  const all = useMemo(() => findBlocks(found.grids, depts, (s) => matchPerson(s, data.roster, known).id !== ''), [found])
  const periods = sortPeriods(all.flatMap((b) => b.rows.map((r) => r.period)))
  const [only, setOnly] = useState(periods.includes(draft.period) ? draft.period : periods[0] ?? '')
  const list = all.map((b, i) => ({ ...b, i, rows: b.rows.filter((r) => !only || r.period === only) })).filter((b) => b.rows.length)
  const [skip, setSkip] = useState<number[]>([])
  const [as, setAs] = useState<Record<number, string>>({})
  const [picked, setPicked] = useState<Record<string, string>>({})
  const { busy, error, run } = useBusy()
  const names = useMemo(() => new Map([...new Set(all.flatMap((b) => b.rows.map((r) => r.name)))].map((n) => [n, matchPerson(n, data.roster, known)])), [all, data.roster])
  const used = list.filter((b) => !skip.includes(b.i)), deptOf = (b: Block & { i: number }) => as[b.i] ?? matchDept(b.title, depts)
  const ask = [...new Map(used.flatMap((b) => b.rows.map((r) => [plainName(r.name), r.name] as const))).values()].filter((n) => !names.get(n)!.id)
  const idOf = (n: string) => names.get(n)!.id || picked[plainName(n)] || ''
  const says = periodIn(only || found.name) || periodIn(found.grids.map((g) => g.name).join(' ')), old = !!says && data.lines.some((l) => l.period === says)
  const kept = used.flatMap((b) => b.rows.filter((r) => idOf(r.name) !== OUT).map((r) => ({ ...r, dept: deptOf(b) })))
  const sum = net(kept.map((r) => ({ ...r, amount: isDeduction(r.dept) ? -Math.abs(r.amount) : r.amount })))
  const waiting = ask.filter((n) => !idOf(n)), likely = (n: string) => names.get(n)!.likely
  const save = (replace: boolean) => run(async () => {
    const ids: Record<string, string> = {}
    let next = Math.max(0, ...data.roster.map((r) => Number(r.id.slice(1)) || 0))
    for (const n of ask) {
      const p = picked[plainName(n)]
      if (p !== NEW) { ids[plainName(n)] = p; continue }
      const id = 'A' + String(++next).padStart(2, '0')
      await act('assistant_save', { id, name: n, active: true })
      ids[plainName(n)] = id; setPicked((x) => ({ ...x, [plainName(n)]: id }))
    }
    const rows = kept.map((r): DraftRow => ({ id: names.get(r.name)!.id || ids[plainName(r.name)], dept: r.dept, amount: String(isDeduction(r.dept) ? Math.abs(r.amount) : r.amount), note: r.note, chats: String(r.chats ?? ''), rate: String(r.rate ?? '') }))
    const learned = Object.fromEntries(Object.entries(ids).filter(([, id]) => id !== OUT))
    setDraft((d) => ({ period: says && !old ? says : d.period, names: { ...d.names, ...learned }, rows: replace ? rows : [...d.rows, ...rows] }))
    onClose()
  })
  const warn = found.grids.flatMap((g) => g.notes ?? []).map((x) => <p className="info" key={x}>{x}</p>)
  if (!all.length) return <Dialog title="Nothing was found" onClose={onClose}>{warn}<p>The file needs a department title with names and amounts under it, or a table with the headings Name, Department and Amount.</p><p className="quiet">If the amounts are formulas, open the file, save it once and try again.</p></Dialog>
  return <Dialog title={found.name || 'Pasted rows'} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); save(draft.rows.length > 0) }}>
      <p className="tile soft read"><b className="num">{money(sum)} EGP</b><span>{kept.length} lines for {people(new Set(kept.map((r) => idOf(r.name) || r.name)).size)} in {used.length} {used.length === 1 ? 'department' : 'departments'}</span></p>
      {found.grids.some((g) => g.pdf) && <p className="info">This was read from a PDF. Compare the total and each department with the file before you go on.</p>}{warn}
      {old && <p className="info">This sheet is for {says}, which is already in the app. Go on only if you want its numbers in {draft.period || 'the new period'}.</p>}
      {periods.length > 1 && <Field label="Which period in the sheet?">{(id) => <select id={id} value={only} onChange={(e) => setOnly(e.target.value)}>{periods.map((x) => <option key={x}>{x}</option>)}</select>}</Field>}
      {ask.length > 0 && <fieldset><legend>Who are these?</legend>{ask.map((n, i) => <div className="who-is" key={n}><label htmlFor={`who-${i}`}><b>{n}</b><small>{used.filter((b) => b.rows.some((r) => plainName(r.name) === plainName(n))).map((b) => `${deptOf(b)} ${money(b.rows.filter((r) => plainName(r.name) === plainName(n)).reduce((s, r) => s + r.amount, 0))}`).join(', ')}</small></label>
        <select id={`who-${i}`} value={picked[plainName(n)] ?? ''} onChange={(e) => setPicked({ ...picked, [plainName(n)]: e.target.value })}><option value="">Choose</option>
          {likely(n).length > 0 && <optgroup label="Maybe">{likely(n).map((id) => { const r = data.roster.find((x) => x.id === id)!; return <option key={id} value={id}>{r.name}{r.active ? '' : ' (left)'}</option> })}</optgroup>}
          <optgroup label="Or"><option value={OUT}>Leave out, not paid here</option><option value={NEW}>New person, add to the team</option></optgroup>
          <optgroup label="Everyone">{data.roster.filter((r) => r.active && !likely(n).includes(r.id)).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup></select></div>)}</fieldset>}
      <fieldset><legend>Departments</legend><ul className="reads">{list.map((b) => <li key={b.i} className={skip.includes(b.i) ? 'off' : ''}><input type="checkbox" aria-label={`Use ${b.title}`} checked={!skip.includes(b.i)} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== b.i) : [...skip, b.i])} />
        <select aria-label={`Department for ${b.title}`} value={deptOf(b)} onChange={(e) => setAs({ ...as, [b.i]: e.target.value })}>{[...new Set([matchDept(b.title, depts), ...depts])].map((d) => <option key={d}>{d}</option>)}</select>
        <span>{people(b.rows.length)}</span><b>{money(b.rows.reduce((s, r) => s + r.amount, 0))}</b>{b.notes.length > 0 && <ul className="checks">{b.notes.map((x) => <li key={x}>{x}</li>)}</ul>}</li>)}</ul></fieldset>
      <Err text={error} />{waiting.length > 0 && <p className="quiet">Choose who {waiting.length === 1 ? 'this name is' : `these ${waiting.length} names are`} first.</p>}
      <p className="acts"><button className="btn" disabled={busy || !kept.length || waiting.length > 0}>{draft.rows.length ? 'Replace what I have' : `Add ${kept.length} lines`}</button>{draft.rows.length > 0 && <button type="button" className="link" disabled={busy || !kept.length || waiting.length > 0} onClick={() => save(false)}>Add to what I have</button>}</p>
    </form>
  </Dialog>
}
