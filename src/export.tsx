import { useEffect } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import type { Admin, Mine } from './api.ts'
import { net, teamNet } from './logic.ts'
import type { Paid } from './report.ts'
import { save } from './save.ts'
import { Err, useBusy } from './ui.tsx'
import { writeXlsx } from './xlsx.ts'

export const paidIn = (lines: Admin['lines'], period: string): Paid[] => {
  const cur = lines.filter((l) => l.period === period)
  return [...new Set(cur.map((l) => l.id))].map((id) => { const own = cur.filter((l) => l.id === id); return { id, name: own[0].name, lines: own, total: net(own) } }).sort((a, b) => a.name.localeCompare(b.name))
}

/** The report code is large, so it loads on its own once a page that needs it is open. */
const report = () => import('./report.ts')
export const useReport = () => useEffect(() => { report().then((r) => r.prepare()).catch(() => { /* the button tries again and shows the reason */ }) }, [])

/** Excel holds only the name and the final salary. The PDF holds every line behind it. */
export function Exports({ data, period, prev }: { data: Admin; period: string; prev: string | null }) {
  const { busy, error, run } = useBusy()
  useReport()
  const list = paidIn(data.lines, period), title = `Salaries ${period}`
  const excel = () => run(() => save(new Blob([writeXlsx(period, [['Name', 'Final salary (EGP)'], ...list.map((p) => [p.name, p.total])])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${title}.xlsx`))
  const pdf = () => run(async () => save(await (await report()).salariesPdf(period, list, prev ? { period: prev, total: teamNet(data.lines.filter((l) => l.period === prev)) } : null), `${title}.pdf`))
  return <><p className="acts exports">
    <button className="round" disabled={!list.length || busy} onClick={excel} title="Names and final salaries"><FileSpreadsheet /> Excel</button>
    <button className="round" disabled={!list.length || busy} onClick={pdf} title="A report with every line of every salary"><FileText /> PDF</button>
  </p><Err text={error} /></>
}

export function SlipButton({ data, period }: { data: Mine; period: string }) {
  const { busy, error, run } = useBusy()
  useReport()
  const make = () => run(async () => save(await (await report()).slipPdf(data.name, period, data.lines.filter((l) => l.period === period), data.receipts.find((r) => r.period === period)?.date ?? ''), `Salary ${period}.pdf`))
  return <><button className="btn dark" disabled={busy} onClick={make}><Download /> Save as PDF</button><Err text={error} /></>
}
