import { jsPDF } from 'jspdf'
import regular from './fonts/alexandria-regular.ttf?url'
import bold from './fonts/alexandria-bold.ttf?url'
import { byDept, chatText, day, groundNet, inNet, isGround, kindOf, money, net, signed, sum, teamNet, today, type Line } from './logic.ts'

// Real PDF pages, drawn line by line in millimetres on A4. Nothing here is printed from the screen.
export type Paid = { id: string; name: string; lines: Line[]; total: number }
export type Style = { size?: number; bold?: boolean; color?: string; align?: 'left' | 'right' | 'center' }
export const INK = '#1d2f3a', PETROL = '#125471', SOFT = '#5d6974'
const L = 16, R = 194, BOTTOM = 278, HAIR = '#d3dae0', BAND = '#f2f6f8', RED = '#a62f47'
const PLAIN = /^[\u0020-\u007e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u2212]*$/

const base64 = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error('The PDF could not be made. Check your internet and try again.')
  let s = ''
  for (const b of new Uint8Array(await r.arrayBuffer())) s += String.fromCharCode(b)
  return btoa(s)
}
let kit: Promise<[string, string, string]> | null = null
/** Fetches the fonts and the logo once. */
export const prepare = () => (kit ??= Promise.all([base64(regular), base64(bold), fetch('./logo.svg').then((r) => r.text())]).catch((e) => { kit = null; throw e }))

export class Page {
  doc: jsPDF; y = 0
  private ctx = document.createElement('canvas').getContext('2d')!
  private constructor(private logo: string, title: string) {
    this.doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
    this.doc.setProperties({ title, author: 'Daif Academy' })
  }
  static async start(title: string) {
    const [r, b, logo] = await prepare(), p = new Page(logo, title)
    for (const [f, s] of [[r, 'normal'], [b, 'bold']]) { p.doc.addFileToVFS(`${s}.ttf`, f); p.doc.addFont(`${s}.ttf`, 'Alexandria', s) }
    return p
  }
  private font({ size = 9, bold: b, color = INK }: Style) { this.doc.setFont('Alexandria', b ? 'bold' : 'normal').setFontSize(size).setTextColor(color) }
  /** Arabic letters need joining, so the browser draws those words and they are placed as a sharp picture. */
  private shape({ size = 9, bold: b }: Style, k: number) { this.ctx.font = `${b ? 650 : 400} ${size * k}px 'Alexandria Variable', Tahoma, sans-serif` }
  width(s: string, st: Style) { if (PLAIN.test(s)) { this.font(st); return this.doc.getTextWidth(s) } this.shape(st, 1); return this.ctx.measureText(s).width * 25.4 / 72 }
  text(s: string, x: number, y: number, st: Style = {}) {
    if (PLAIN.test(s)) { this.font(st); this.doc.text(s, x, y, { align: st.align }); return }
    const k = 5, h = (st.size ?? 9) * 1.7, w = this.width(s, st) * 72 / 25.4 + 2, c = this.ctx.canvas
    c.width = Math.ceil(w * k); c.height = Math.ceil(h * k)
    this.shape(st, k); this.ctx.fillStyle = st.color ?? INK; this.ctx.textBaseline = 'alphabetic'; this.ctx.textAlign = 'left'
    this.ctx.fillText(s, k, h * k * .7)
    const mm = 25.4 / 72, wide = w * mm
    this.doc.addImage(c.toDataURL('image/png'), 'PNG', st.align === 'right' ? x - wide : st.align === 'center' ? x - wide / 2 : x, y - h * mm * .7, wide, h * mm)
  }
  wrap(s: string, max: number, st: Style): string[] {
    const out: string[] = []
    for (const word of s.split(/\s+/).filter(Boolean)) {
      const last = out[out.length - 1]
      if (last !== undefined && this.width(`${last} ${word}`, st) <= max) { out[out.length - 1] = `${last} ${word}`; continue }
      let rest = word
      while (this.width(rest, st) > max && rest.length > 1) { let n = rest.length - 1; while (n > 1 && this.width(rest.slice(0, n), st) > max) n--; out.push(rest.slice(0, n)); rest = rest.slice(n) }
      out.push(rest)
    }
    return out
  }
  line(y: number, color = HAIR, w = .2, from = L, to = R) { this.doc.setDrawColor(color).setLineWidth(w).line(from, y, to, y) }
  box(x: number, y: number, w: number, h: number, color: string) { this.doc.setFillColor(color).rect(x, y, w, h, 'F') }
  /** The academy logo as shapes, so it stays sharp at any zoom. */
  mark(x: number, y: number, h: number, color = PETROL) {
    const [, , W, H] = this.logo.match(/viewBox="([^"]+)"/)![1].split(' ').map(Number), k = h / H, ops: { op: string; c: number[] }[] = []
    for (const [, op, nums] of this.logo.match(/ d="([^"]+)"/)![1].matchAll(/([MLCz])([^MLCz]*)/g)) {
      const n = (nums.match(/-?[\d.]+/g) ?? []).map(Number).map((v, i) => (i % 2 ? y : x) + v * k)
      if (op === 'z') { ops.push({ op: 'h', c: [] }); continue }
      const step = op === 'C' ? 6 : 2
      for (let i = 0; i < n.length; i += step) ops.push({ op: op === 'C' ? 'c' : op === 'M' && i === 0 ? 'm' : 'l', c: n.slice(i, i + step) })
    }
    this.doc.setFillColor(color).path(ops).fillEvenOdd()
    return W * k
  }
  /** First page heading. */
  cover(title: string, sub: string) {
    this.mark(L, 15, 17)
    this.text(title, R, 23, { size: 19, bold: true, color: PETROL, align: 'right' })
    this.text(sub, R, 30, { size: 11, color: SOFT, align: 'right' })
    this.line(37, PETROL, .7); this.y = 48
  }
  heading(s: string) { this.text(s, L, this.y, { size: 12, bold: true, color: PETROL }); this.y += 4 }
  /** Page numbers are written at the end, when the count is known. */
  finish(foot: string) {
    const n = this.doc.getNumberOfPages()
    for (let i = 1; i <= n; i++) { this.doc.setPage(i); this.line(284); this.text(foot, L, 289, { size: 7.5, color: SOFT }); this.text(`Page ${i} of ${n}`, R, 289, { size: 7.5, color: SOFT, align: 'right' }) }
    return this.doc.output('blob')
  }
}
type Col = { label: string; x: number; right?: boolean }
const bar = (p: Page, cols: Col[]) => { p.box(L, p.y, R - L, 7.5, PETROL); for (const c of cols) p.text(c.label, c.x, p.y + 5, { size: 8, bold: true, color: '#ffffff', align: c.right ? 'right' : 'left' }); p.y += 7.5 }
const totalRow = (p: Page, label: string, amount: string) => { p.line(p.y, PETROL, .5); p.text(label, L + 2, p.y + 6.4, { size: 10.5, bold: true, color: PETROL }); p.text(amount, R - 2, p.y + 6.4, { size: 10.5, bold: true, color: PETROL, align: 'right' }); p.y += 9.5; p.line(p.y, PETROL, .5) }
const details = (l: Line) => [chatText(l), kindOf(l) === 'carry' ? 'Paid in another period, not in this salary' : '', l.note].filter(Boolean).join('. ')
const stamp = () => `Daif Academy, confidential. All amounts in EGP. Made on ${day(today())}.`

export async function salariesPdf(period: string, list: Paid[], older: { period: string; total: number } | null): Promise<Blob> {
  const p = await Page.start(`Salaries ${period}`), all = list.flatMap((x) => x.lines), total = teamNet(all), counted = inNet(all).filter((l) => !isGround(l)), extra = groundNet(all), paid = new Set(counted.map((l) => l.id)).size
  p.cover('Payroll report', period)
  const facts = [['Net payroll', `${money(total)} EGP`], ['People paid', String(paid)], ['Average salary', `${money(Math.round(total / Math.max(1, paid)))} EGP`], ...(older ? [[`Change from ${older.period}`, `${signed(total - older.total)} EGP`]] : [])], w = (R - L) / facts.length
  facts.forEach(([k, v], i) => { const x = L + i * w + (i ? 5 : 0); if (i) p.doc.setDrawColor(HAIR).setLineWidth(.3).line(L + i * w, p.y - 3, L + i * w, p.y + 9); p.text(k, x, p.y, { size: 7.5, color: SOFT }); p.text(v, x, p.y + 7.5, { size: 13.5, bold: true }) })
  p.y += 22

  p.heading('By department')
  bar(p, [{ label: 'Department', x: L + 2 }, { label: 'People', x: 96, right: true }, { label: 'Share of the total', x: 106 }, { label: 'Amount (EGP)', x: R - 2, right: true }])
  const depts = byDept(counted), top = Math.max(1, ...depts.map((d) => d.total))
  for (const d of depts) {
    const name = p.wrap(d.dept, 64, { size: 9 }), h = 7.2 + (name.length - 1) * 4.2
    if (p.y + h > BOTTOM) { p.doc.addPage(); p.y = 20 }
    name.forEach((s, i) => p.text(s, L + 2, p.y + 4.9 + i * 4.2)); p.text(String(d.ids.size), 96, p.y + 4.9, { align: 'right' })
    if (d.total > 0 && total > 0) { p.box(106, p.y + 2.5, 38, 2.4, '#e6ecf0'); p.box(106, p.y + 2.5, 38 * d.total / top, 2.4, '#3d8c97'); p.text(`${(d.total / total * 100).toFixed(1)}%`, 159, p.y + 4.9, { size: 8, color: SOFT, align: 'right' }) }
    p.text(money(d.total), R - 2, p.y + 4.9, { bold: true, color: d.total < 0 ? RED : INK, align: 'right' }); p.y += h; p.line(p.y)
  }
  totalRow(p, 'Net payroll', money(total))

  if (extra) { p.y += 7; p.text(`The on-ground team gets ${money(extra)} EGP more. HR decides it, so it is not in this total.`, L + 2, p.y, { size: 8.5, color: SOFT }) }

  const part = (k: string) => sum(counted.filter((l) => kindOf(l) === k)), sums: [string, number][] = [['Salaries and work paid', part('earning')], ['Bonuses', part('bonus')], ['Deductions', part('deduction')]]
  if (p.y + 42 > BOTTOM) { p.doc.addPage(); p.y = 10 }
  p.y += 13; p.heading('How the total is made')
  p.line(p.y)
  for (const [k, v] of sums) { p.text(k, L + 2, p.y + 4.9); p.text(money(v), R - 2, p.y + 4.9, { bold: true, color: v < 0 ? RED : INK, align: 'right' }); p.y += 7.2; p.line(p.y) }
  totalRow(p, 'Net payroll', money(total))

  const cols: Col[] = [{ label: '#', x: L + 7, right: true }, { label: 'Name', x: L + 10 }, { label: 'Department', x: 72 }, ...(all.some((l) => details(l)) ? [{ label: 'Details', x: 119 }] : []), { label: 'Amount', x: 170, right: true }, { label: 'Net salary', x: R - 2, right: true }]
  const next = () => { p.doc.addPage(); p.text('Every salary in detail', L, 20, { size: 12, bold: true, color: PETROL }); p.text(period, R, 20, { size: 9, color: SOFT, align: 'right' }); p.y = 24; bar(p, cols) }
  next()
  list.forEach((x, i) => { // one person always stays on one page
    const name = p.wrap(x.name, 42, { size: 9, bold: true }), rows = x.lines.map((l) => { const d = p.wrap(l.dept || 'No department', 44, { size: 8.5 }), t = p.wrap(details(l), 33, { size: 7.5 }); return { l, d, t, h: Math.max(d.length * 4, t.length * 3.6, 4) + 2.2 } })
    const h = Math.max(rows.reduce((s, r) => s + r.h, 0), name.length * 4.2 + 2) + 2
    if (p.y + h > BOTTOM && p.y > 40) next()
    if (i % 2) p.box(L, p.y, R - L, Math.min(h, BOTTOM - p.y), BAND)
    p.text(String(i + 1), L + 7, p.y + 5.2, { size: 8, color: SOFT, align: 'right' }); name.forEach((s, k) => p.text(s, L + 10, p.y + 5.2 + k * 4.2, { bold: true }))
    p.text(money(x.total), R - 2, p.y + 5.2, { size: 9.5, bold: true, color: PETROL, align: 'right' })
    let y = p.y + 1
    for (const r of rows) {
      if (y + r.h > BOTTOM) { next(); y = p.y + 1 } // only for someone with more lines than a whole page holds
      const c = kindOf(r.l) === 'carry' ? SOFT : INK
      r.d.forEach((s, k) => p.text(s, 72, y + 4.2 + k * 4, { size: 8.5, color: c })); r.t.forEach((s, k) => p.text(s, 119, y + 4.2 + k * 3.6, { size: 7.5, color: SOFT }))
      p.text(money(r.l.amount), 170, y + 4.2, { size: 8.5, color: r.l.amount < 0 ? RED : c, align: 'right' }); y += r.h
    }
    p.y = Math.max(y + 1, p.y + h); p.line(p.y)
  })
  if (p.y + 10 > BOTTOM) next()
  totalRow(p, `Net payroll, ${list.length} ${list.length === 1 ? 'person' : 'people'}`, money(total))
  return p.finish(stamp())
}

/** What one assistant saves: their own salary for one period. */
export async function slipPdf(name: string, period: string, lines: Line[], received: string): Promise<Blob> {
  const p = await Page.start(`Salary ${period}`), mine = inNet(lines), later = lines.filter((l) => kindOf(l) === 'carry')
  p.cover('Salary statement', period)
  p.text('Name', L, p.y, { size: 7.5, color: SOFT }); p.text(name, L, p.y + 7.5, { size: 14, bold: true })
  p.text('Net salary', R, p.y, { size: 7.5, color: SOFT, align: 'right' }); p.text(`${money(net(lines))} EGP`, R, p.y + 7.5, { size: 14, bold: true, color: PETROL, align: 'right' }); p.y += 20
  const table = (ls: Line[]) => { for (const l of ls) {
    const d = p.wrap(l.dept || 'No department', 72, { size: 9 }), t = p.wrap([chatText(l), l.note].filter(Boolean).join('. '), 58, { size: 8 }), h = Math.max(d.length * 4.2, t.length * 3.9, 4.2) + 3.4
    if (p.y + h > BOTTOM) { p.doc.addPage(); p.y = 20 }
    d.forEach((s, k) => p.text(s, L + 2, p.y + 5 + k * 4.2)); t.forEach((s, k) => p.text(s, 94, p.y + 5 + k * 3.9, { size: 8, color: SOFT }))
    p.text(money(l.amount), R - 2, p.y + 5, { bold: true, color: l.amount < 0 ? RED : INK, align: 'right' }); p.y += h; p.line(p.y)
  } }
  const cols: Col[] = [{ label: 'Department', x: L + 2 }, ...(mine.some((l) => details(l)) ? [{ label: 'Details', x: 94 }] : []), { label: 'Amount (EGP)', x: R - 2, right: true }]
  bar(p, cols); table(mine); totalRow(p, 'Net salary', money(net(lines)))
  if (later.length) { p.y += 13; if (p.y + 25 > BOTTOM) { p.doc.addPage(); p.y = 20 } p.heading('Coming in the next salary, not counted above'); p.line(p.y); table(later) }
  if (received) { p.y += 9; p.text(`Received on ${day(received)}.`, L, p.y, { color: SOFT }) }
  return p.finish(stamp())
}
