import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FileSpreadsheet, FileText } from 'lucide-react'
import type { Admin } from './api.ts'
import { byDept, chatText, day, kindOf, money, net, today, type Line } from './logic.ts'
import { writeXlsx } from './xlsx.ts'

export type Paid = { id: string; name: string; lines: Line[]; total: number }
export const paidIn = (lines: Line[], period: string): Paid[] => {
  const cur = lines.filter((l) => l.period === period)
  return [...new Set(cur.map((l) => l.id!))].map((id) => { const own = cur.filter((l) => l.id === id); return { id, name: own[0].name!, lines: own, total: net(own) } }).sort((a, b) => a.name.localeCompare(b.name))
}

/** Excel holds only the name and the final salary. The PDF holds every line behind it. */
export function Exports({ data, period }: { data: Admin; period: string }) {
  const [printing, setPrinting] = useState(false)
  const list = paidIn(data.lines, period), title = `Salaries ${period}`
  const excel = () => {
    const url = URL.createObjectURL(new Blob([writeXlsx(period, [['Name', 'Final salary (EGP)'], ...list.map((p) => [p.name, p.total])])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `${title}.xlsx` })
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return <p className="acts exports">
    <button className="round" disabled={!list.length} onClick={excel} title="Names and final salaries"><FileSpreadsheet /> Excel</button>
    <button className="round" disabled={!list.length} onClick={() => setPrinting(true)} title="Every line of every salary"><FileText /> PDF</button>
    {printing && <Paper list={list} title={title} period={period} onDone={() => setPrinting(false)} />}
  </p>
}

function Paper({ list, title, period, onDone }: { list: Paid[]; title: string; period: string; onDone: () => void }) {
  const logo = useRef<HTMLImageElement>(null)
  useEffect(() => { // the browser's print window saves it as a PDF, named after the page title
    const old = document.title
    let live = true
    document.title = title
    document.documentElement.classList.add('on-paper')
    addEventListener('afterprint', onDone)
    logo.current!.decode().catch(() => {}).then(() => { if (live) print() })
    return () => { live = false; document.title = old; document.documentElement.classList.remove('on-paper'); removeEventListener('afterprint', onDone) }
  }, [])
  const lines = list.flatMap((p) => p.lines), depts = byDept(lines), top = Math.max(1, ...depts.map((d) => d.total))
  return createPortal(<article className="paper">
    <header><img ref={logo} src="./logo.svg" alt="Daif Academy" /><div><h1>Salaries</h1><p>{period}</p></div><dl><div><dt>Total</dt><dd>{money(net(lines))} EGP</dd></div><div><dt>People</dt><dd>{list.length}</dd></div></dl></header>
    <section><h2>Departments</h2><ul className="paper-depts">{depts.map((d) => <li key={d.dept}><span>{d.dept}<small>{d.ids.size} {d.ids.size === 1 ? 'person' : 'people'}</small></span><i><em style={{ width: `${Math.max(0, d.total / top) * 100}%` }} /></i><b>{money(d.total)}</b></li>)}</ul></section>
    <section className="next-page"><h2>Every salary in detail</h2><ul className="paper-people">{list.map((p) => <li key={p.id}><h3>{p.name}<b>{money(p.total)}</b></h3>
      <ul>{p.lines.map((l, i) => <li key={l.no ?? i}><span>{l.dept || 'No department'}{chatText(l) && <small>{chatText(l)}</small>}{kindOf(l) === 'carry' && <small>Not in this total, added to another period</small>}{l.note && <small dir="auto">{l.note}</small>}</span><b className={l.amount < 0 ? 'down' : ''}>{money(l.amount)}</b></li>)}</ul></li>)}</ul></section>
    <footer>Daif Academy, confidential. All amounts in EGP. Printed {day(today())}.</footer>
  </article>, document.body)
}
