import { useState } from 'react'
import { Banknote, Building2, CalendarClock, CircleOff, Download, ListChecks, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react'
import type { Act, Admin, Rule, RuleGroup } from './api.ts'
import { useReport } from './export.tsx'
import { byDept, day, fixedTotal, money } from './logic.ts'
import { save } from './save.ts'
import { Dialog, Err, Face, Field, Sure, useBusy } from './ui.tsx'

const GROUPS: { id: RuleGroup; label: string; icon: LucideIcon; hue: string; first: string }[] = [
  { id: 'fixed', label: 'Fixed every month', icon: Banknote, hue: 'azure', first: 'Name' }, { id: 'task', label: 'Paid by work done', icon: ListChecks, hue: 'aqua', first: 'Work' },
  { id: 'monthly', label: 'Decided each month', icon: CalendarClock, hue: 'blush', first: 'What' }, { id: 'hr', label: 'On-ground, paid by HR', icon: Building2, hue: 'mist', first: 'Name' },
  { id: 'stopped', label: 'Stopped', icon: CircleOff, hue: 'grey', first: 'What' }]
const range = ([lo, hi]: [number, number]) => (lo === hi ? money(lo) : `${money(lo)} to ${money(hi)}`)
const isNumber = (s: string) => /\d/.test(s)

/** How each department is paid. Only the admin gets this from the database. */
export function Payroll({ data, act }: { data: Admin; act: Act }) {
  const [edit, setEdit] = useState<Rule | null>(null)
  const { busy, error, run } = useBusy()
  useReport()
  const pdf = () => run(async () => save(await (await import('./rulesPdf.ts')).rulesPdf(data.rules, GROUPS), 'Payroll rules.pdf'))
  const fixed = data.rules.filter((r) => r.grp === 'fixed'), all = fixedTotal(fixed.flatMap((r) => r.items))
  const people = new Set(fixed.flatMap((r) => r.items.map((i) => i.name.trim().toLowerCase()))).size
  const last = data.current, paid = byDept(data.lines.filter((l) => l.period === last))
  const paidFor = (title: string) => paid.find((d) => d.dept.toLowerCase() === title.toLowerCase())
  return <section className="full payroll">
    <div className="tile azure meter"><p className="count">{range(all)}<small>EGP fixed every month for {people} {people === 1 ? 'person' : 'people'}, before the work paid by count</small></p>
      <p className="acts"><button className="btn light" disabled={busy || !data.rules.length} onClick={pdf}><Download /> {busy ? 'Making the PDF' : 'Save as PDF'}</button><button className="btn dark" onClick={() => setEdit({ no: 0, title: '', grp: 'task', items: [{ name: '', amount: '', note: '' }], notes: '', at: '' })}><Plus /> Add department</button></p></div>
    <Err text={error} />
    <p className="info">Only you can see this page. Changing a rule here does not change any salary that is already saved.</p>
    {GROUPS.map((g) => { const own = data.rules.filter((r) => r.grp === g.id); return own.length > 0 && <section key={g.id} className="rules">
      <h2><i className={g.hue}><g.icon /></i>{g.label}</h2>
      <div className="rule-cards">{own.map((r) => { const p = paidFor(r.title), t = fixedTotal(r.items); return <article key={r.no}>
        <header><h3>{r.title}</h3>{g.id === 'fixed' && r.items.length > 1 && <b>{range(t)}</b>}<button className="icon" aria-label={`Edit ${r.title}`} title="Edit" onClick={() => setEdit(r)}><Pencil /></button></header>
        {r.items.length > 0 && <ul>{r.items.map((i, k) => <li key={k}>{(g.id === 'fixed' || g.id === 'hr') && <Face name={i.name} />}<span>{i.name}{i.note && g.id !== 'fixed' && g.id !== 'hr' && <small dir="auto">{i.note}</small>}</span><b className={isNumber(i.amount) ? '' : 'word'}>{i.amount}{isNumber(i.amount) && !/egp|each/i.test(i.amount) && <small> EGP</small>}</b></li>)}</ul>}
        {r.notes && <ul className="checks">{r.notes.split('\n').filter((x) => x.trim()).map((x, k) => <li key={k} dir="auto">{x}</li>)}</ul>}
        <footer>{p ? `Paid in ${last}: ${money(p.total)} EGP to ${p.ids.size} ${p.ids.size === 1 ? 'person' : 'people'}. ` : ''}Last changed {day(r.at.slice(0, 10))}.</footer>
      </article> })}</div></section> })}
    {edit && <Edit rule={edit} act={act} onClose={() => setEdit(null)} />}
  </section>
}

function Edit({ rule, act, onClose }: { rule: Rule; act: Act; onClose: () => void }) {
  const [r, setR] = useState(rule)
  const { busy, error, run } = useBusy()
  const set = (k: number, x: Partial<Rule['items'][number]>) => setR({ ...r, items: r.items.map((i, n) => (n === k ? { ...i, ...x } : i)) })
  const first = GROUPS.find((g) => g.id === r.grp)!.first
  return <Dialog title={rule.no ? `Edit ${rule.title}` : 'Add department'} onClose={onClose}>
    <form className="rule-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('rule_save', { no: r.no || null, title: r.title, grp: r.grp, items: r.items, notes: r.notes }); onClose() }) }}>
      <Field label="Department">{(id) => <input id={id} value={r.title} maxLength={80} onChange={(e) => setR({ ...r, title: e.target.value })} />}</Field>
      <Field label="How it is paid">{(id) => <select id={id} value={r.grp} onChange={(e) => setR({ ...r, grp: e.target.value as RuleGroup })}>{GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>}</Field>
      <fieldset><legend>Rules</legend><ul>{r.items.map((i, k) => <li key={k}>
        <input aria-label={`${first} ${k + 1}`} placeholder={first} maxLength={120} value={i.name} onChange={(e) => set(k, { name: e.target.value })} />
        <input aria-label={`Amount ${k + 1}`} placeholder="Amount" maxLength={60} value={i.amount} onChange={(e) => set(k, { amount: e.target.value })} />
        <input aria-label={`Remark ${k + 1}`} placeholder="Remark" maxLength={300} value={i.note} onChange={(e) => set(k, { note: e.target.value })} />
        <button type="button" className="icon" aria-label={`Remove row ${k + 1}`} title="Remove" onClick={() => setR({ ...r, items: r.items.filter((_, n) => n !== k) })}><Trash2 /></button></li>)}</ul>
        <button type="button" className="btn small" disabled={r.items.length >= 40} onClick={() => setR({ ...r, items: [...r.items, { name: '', amount: '', note: '' }] })}><Plus /> Add a row</button></fieldset>
      <Field label="Notes" hint="Each line shows as its own point.">{(id) => <textarea id={id} rows={4} maxLength={3000} value={r.notes} onChange={(e) => setR({ ...r, notes: e.target.value })} />}</Field>
      <Err text={error} />
      <p className="acts"><button className="btn" disabled={busy || !r.title.trim()}>{busy ? 'Saving' : 'Save'}</button>
        {rule.no > 0 && <Sure busy={busy} label="Remove department" ask="Remove it from this page?" onYes={() => run(async () => { await act('rule_delete', { no: rule.no }); onClose() })} />}</p>
    </form>
  </Dialog>
}
