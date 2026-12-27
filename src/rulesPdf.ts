import type { Rule, RuleGroup } from './api.ts'
import { day, fixedTotal, money, today } from './logic.ts'
import { INK, Page, PETROL, SOFT, type Style } from './report.ts'

// The pay rules as a colourful A4 leaflet: a cover band, then two columns of cards. A card never breaks across pages.
const X = [14, 107.5], W = 88.5, FOOT = 281, PAD = 5
const HUE: Record<RuleGroup, [soft: string, strong: string]> = { fixed: ['#dcebfa', '#2f6fa8'], task: ['#d6f0eb', '#1f7f78'], monthly: ['#fae4e9', '#a84a66'], hr: ['#e3e9f2', '#4f6688'], stopped: ['#e9ebef', '#6b7280'] }
const FACES = ['#aecdf0', '#f3c9d3', '#a8ddd5', '#c9e0f4', '#cdd7e6', '#b3e2ee', '#f0d6e1', '#c0e6cf']
const people = (g: RuleGroup) => g === 'fixed' || g === 'hr'
const span = ([lo, hi]: [number, number]) => (lo === hi ? money(lo) : `${money(lo)} to ${money(hi)}`)
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')

const round = (p: Page, x: number, y: number, w: number, h: number, r: number, fill: string, edge?: string) => { p.doc.setFillColor(fill); if (edge) p.doc.setDrawColor(edge).setLineWidth(.3); p.doc.roundedRect(x, y, w, h, r, r, edge ? 'FD' : 'F') }
const band = (p: Page, h: number) => { const n = 90; for (let i = 0; i < n; i++) p.box(i * 210 / n, 0, 210 / n + .3, h, mix('#12456e', '#0f7075', i / n)) }
const coin = (p: Page, x: number, y: number, r: number) => { const c = '#3a8794'; p.doc.setDrawColor(c).setLineWidth(r * .1).circle(x, y, r, 'S').setLineWidth(r * .04).circle(x, y, r * .76, 'S'); p.text('£', x, y + r * .34, { size: r * 2.7, bold: true, color: c, align: 'center' }) }

type Card = { h: number; draw: (x: number, y: number) => void }

function card(p: Page, r: Rule, top: number): Card {
  const [soft, strong] = HUE[r.grp], small: Style = { size: 7.8, color: SOFT }, inner = W - PAD * 2
  const total = r.grp === 'fixed' && r.items.length > 1 ? `${span(fixedTotal(r.items))} EGP` : ''
  const title = p.wrap(r.title, inner - (total ? p.width(total, { size: 9, bold: true }) + 4 : 0), { size: 11.5, bold: true }), head = 6.5 + title.length * 5
  const rows = r.items.map((i) => {
    const num = /\d/.test(i.amount), amount = num && !/egp|each/i.test(i.amount) ? `${i.amount} EGP` : i.amount
    if (people(r.grp)) { const range = fixedTotal([i]); return { h: range[1] ? 12.5 : 10, i, amount, range, name: p.wrap(i.name, inner - 11 - p.width(amount, { size: 9.5, bold: true }) - 3, { size: 9.5, bold: true }).slice(0, 1), note: [] as string[], tag: 0 } }
    const tag = p.width(amount, { size: 9, bold: true }) + 6, room = inner - tag - 4, name = p.wrap(i.name, room, { size: 9.5, bold: true }), note = p.wrap(i.note, room, small)
    return { h: Math.max(name.length * 4.4 + note.length * 3.7 + 4.4, 11), i, amount, range: [0, 0], name, note, tag }
  })
  const notes = r.notes.split('\n').filter((s) => s.trim()).map((s) => p.wrap(s, inner - 5, { size: 8.2 })), notesH = notes.reduce((s, n) => s + n.length * 3.9 + 1.6, 0)
  const h = head + (rows.length ? 2 + rows.reduce((s, x) => s + x.h, 0) : 0) + (notes.length ? notesH + 5 : 0) + 2
  return { h, draw: (x, y0) => {
    round(p, x, y0, W, h, 4, '#ffffff', '#d6dee5'); round(p, x, y0, W, head, 4, soft); p.box(x, y0 + head - 4, W, 4, soft)
    title.forEach((s, k) => p.text(s, x + PAD, y0 + 7.4 + k * 5, { size: 11.5, bold: true, color: strong })); if (total) p.text(total, x + W - PAD, y0 + 7.3, { size: 9, bold: true, color: strong, align: 'right' })
    let y = y0 + head + (rows.length ? 2 : 0)
    rows.forEach((v, k) => {
      if (k) { p.doc.setDrawColor('#e6ebef').setLineWidth(.2).line(x + PAD, y, x + W - PAD, y) }
      if (people(r.grp)) {
        const w = v.i.name.trim().split(/\s+/), who = [...v.i.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % FACES.length, mid = y + v.h / 2
        p.doc.setFillColor(FACES[who]).circle(x + PAD + 3.8, mid, 3.8, 'F'); p.text(((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(), x + PAD + 3.8, mid + 1, { size: 7.2, bold: true, align: 'center' })
        const base = v.range[1] ? y + 5.6 : mid + 1.2, from = x + PAD + 11, wide = inner - 11
        p.text(v.name[0] ?? '', from, base, { size: 9.5, bold: true }); p.text(v.amount, x + W - PAD, base, { size: 9.5, bold: true, color: strong, align: 'right' })
        if (v.range[1]) { const at = (n: number) => n / top * wide; round(p, from, y + 8.3, wide, 1.8, .9, '#edf1f4'); round(p, from, y + 8.3, Math.max(1.8, at(v.range[1])), 1.8, .9, soft === '#dcebfa' ? '#a9cbea' : soft); round(p, from, y + 8.3, Math.max(1.8, at(v.range[0])), 1.8, .9, strong) }
      } else {
        v.name.forEach((s, n) => p.text(s, x + PAD, y + 5.6 + n * 4.4, { size: 9.5, bold: true })); v.note.forEach((s, n) => p.text(s, x + PAD, y + 5.6 + v.name.length * 4.4 - .3 + n * 3.7, small))
        round(p, x + W - PAD - v.tag, y + 2, v.tag, 6.6, 3.3, strong); p.text(v.amount, x + W - PAD - v.tag / 2, y + 6.4, { size: 9, bold: true, color: '#ffffff', align: 'center' })
      }
      y += v.h
    })
    if (notes.length) { y += 4; for (const n of notes) { p.doc.setFillColor(strong).circle(x + PAD + 1, y + 1.1, .8, 'F'); n.forEach((s, k) => p.text(s, x + PAD + 5, y + 2.1 + k * 3.9, { size: 8.2, color: INK })); y += n.length * 3.9 + 1.6 } }
  } }
}

export async function rulesPdf(rules: Rule[], groups: { id: RuleGroup; label: string }[]): Promise<Blob> {
  const p = await Page.start('Payroll rules'), fixed = rules.filter((r) => r.grp === 'fixed').flatMap((r) => r.items), working = rules.filter((r) => r.grp !== 'stopped')
  const top = Math.max(1, ...fixed.map((i) => fixedTotal([i])[1]))
  band(p, 75); for (const [x, y, r] of [[186, 20, 13], [152, 12, 7], [163, 39, 9], [195, 49, 7], [128, 28, 5]]) coin(p, x, y, r)
  p.mark(14, 12, 17, '#ffffff'); p.text('Payroll rules', 14, 45, { size: 30, bold: true, color: '#ffffff' }); p.text(`How every department is paid. ${day(today())}`, 14, 53, { size: 11, color: '#d3ebee' })
  const facts = [[span(fixedTotal(fixed)), 'EGP fixed every month'], [String(new Set(fixed.map((i) => i.name.trim().toLowerCase())).size), 'people on a fixed salary'], [String(working.length), 'departments']], wide = [88, 48, 38]
  let fx = 14; facts.forEach(([v, k], i) => { round(p, fx, 61, wide[i], 25, 5, '#ffffff', '#d6dee5'); p.text(v, fx + 6, 73, { size: 17, bold: true, color: PETROL }); p.text(k, fx + 6, 80, { size: 8.5, color: SOFT }); fx += wide[i] + 4 })

  let y = [93, 93]
  const page = () => { p.doc.addPage(); band(p, 9); p.text('Payroll rules', 14, 6.1, { size: 8.5, bold: true, color: '#ffffff' }); y = [17, 17] }
  for (const g of groups) {
    const cards = rules.filter((r) => r.grp === g.id).map((r) => card(p, r, top)).sort((a, b) => b.h - a.h) // tall ones first, so the two columns end close together
    if (!cards.length) continue
    const start = Math.max(...y); y = [start, start]
    if (start + 12 + cards[0].h > FOOT) page()
    const [soft, strong] = HUE[g.id], w = p.width(g.label, { size: 11.5, bold: true }) + 12
    round(p, 14, y[0], w, 8.6, 4.3, soft); p.text(g.label, 14 + w / 2, y[0] + 5.9, { size: 11.5, bold: true, color: strong, align: 'center' }); y = [y[0] + 12, y[1] + 12]
    for (const c of cards) {
      const order = y[0] <= y[1] ? [0, 1] : [1, 0]
      let col = order.find((k) => y[k] + c.h <= FOOT)
      if (col === undefined) { page(); col = 0 }
      c.draw(X[col], y[col]); y[col] += c.h + 5
    }
    y = [y[0] + 3, y[1] + 3]
  }
  return p.finish('Daif Academy, confidential. All amounts in EGP.')
}
