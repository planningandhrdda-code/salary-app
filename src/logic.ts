export type Kind = 'earning' | 'bonus' | 'deduction' | 'carry'
export type Line = { no?: number; id?: string; name?: string; period: string; dept: string; amount: number; note: string; chats: number | null; rate: number | null }

const MONTHS: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 }

/** Same rules as the old app: "to be added" and "carry" lines wait for the next salary and are not in the net. */
export function kindOf(l: Pick<Line, 'dept' | 'amount'>): Kind {
  if (/to be added|carry/i.test(l.dept)) return 'carry'
  if (l.amount < 0 || /deduct/i.test(l.dept)) return 'deduction'
  if (/bonus/i.test(l.dept)) return 'bonus'
  return 'earning'
}

/** Sort key from the first month and the first year in a period name. */
export function periodKey(p: string): number | null {
  const m = p.toUpperCase().match(/JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC/)
  const y = p.match(/\d{4}/)
  return m && y ? Number(y[0]) * 100 + MONTHS[m[0]] : null
}

/** Newest first. */
export function sortPeriods(list: string[]): string[] {
  return [...new Set(list.filter(Boolean))].sort((a, b) => (periodKey(b) ?? 0) - (periodKey(a) ?? 0))
}

/** DEC-JAN 2027 would sort as December 2027, so the year has to follow the first month as well. */
export function periodProblem(p: string): string {
  if (periodKey(p) === null) return 'Write the period like DEC 2026-JAN 2027.'
  if (/DEC\s*-\s*JAN/i.test(p)) return 'Write both years, like DEC 2026-JAN 2027, or the period will be sorted a year late.'
  return ''
}

export const sum = (ls: { amount: number }[]) => Math.round(ls.reduce((s, l) => s + Number(l.amount), 0) * 100) / 100
/** Adds up amounts like "12,000" and "8,000 to 10,000" as [lowest, highest]. Words such as "By HR" add nothing. */
export function fixedTotal(items: { amount: string }[]): [number, number] {
  let lo = 0, hi = 0
  for (const { amount } of items) {
    const m = amount.replace(/,/g, '').match(/^\s*(\d+(?:\.\d+)?)\s*(?:(?:to|-|–)\s*(\d+(?:\.\d+)?))?\s*(?:EGP)?\s*$/i)
    if (m) { lo += Number(m[1]); hi += Number(m[2] ?? m[1]) }
  }
  return [lo, hi]
}
export const inNet = (ls: Line[]) => ls.filter((l) => kindOf(l) !== 'carry')
export const net = (ls: Line[]) => sum(inNet(ls))
/** HR decides and pays the on-ground team. They see their salary here like everyone else, but it stays out of the academic team's totals. */
export const GROUND = 'On-ground team'
export const isGround = (l: { dept: string }) => /on.?ground/i.test(l.dept)
export const teamNet = (ls: Line[]) => net(ls.filter((l) => !isGround(l)))
export const groundNet = (ls: Line[]) => net(ls.filter(isGround))
export const money = (n: number) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }).replace('-', '−')
/** 18,450 becomes 18.5k, for places where the full number does not fit. */
export const short = (n: number) => (Math.abs(n) < 1000 ? money(n) : money(Math.round(n / 100) / 10) + 'k')
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n))

export function chatText(l: Line): string {
  if (l.chats !== null && l.rate !== null) return `${money(l.chats)} chats × ${money(l.rate)} EGP`
  if (l.chats !== null) return `${money(l.chats)} chats`
  if (l.rate !== null) return `${money(l.rate)} EGP per chat`
  return ''
}

export function byDept(ls: Line[]) {
  const o = new Map<string, { dept: string; total: number; ids: Set<string> }>()
  for (const l of inNet(ls)) {
    const k = l.dept || '(blank)'
    const d = o.get(k) ?? { dept: k, total: 0, ids: new Set<string>() }
    d.total += Number(l.amount)
    if (l.id) d.ids.add(l.id)
    o.set(k, d)
  }
  return [...o.values()].sort((a, b) => b.total - a.total)
}

/** Reads "1,500", "1,500.00 EGP" and −500. Anything else is null. */
export function num(v: string | number | null | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : null
  const t = (v ?? '').replace(/[,\s]|EGP/gi, '').replace('−', '-')
  return /^-?\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 100) / 100 : null
}

const NAMES = Object.keys(MONTHS)
const spell = (m: number, y: number) => { const to = (m + 1) % 12; return to ? `${NAMES[m]}-${NAMES[to]} ${y}` : `${NAMES[m]} ${y}-${NAMES[to]} ${y + 1}` }
/** NOV-DEC 2026 is followed by DEC 2026-JAN 2027. */
export function nextPeriod(p: string): string {
  const k = periodKey(p)
  return k === null ? '' : k % 100 === 12 ? spell(0, Math.floor(k / 100) + 1) : spell(k % 100, Math.floor(k / 100))
}
/** Finds a period in a file name, such as "Salaries NOV-DEC 2026" or "Dec-Jan 2027". */
export function periodIn(s: string): string {
  const m = s.toUpperCase().match(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s*(\d{4})?\s*[-–_ ]\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s*(\d{4})/)
  return m ? spell(MONTHS[m[1]] - 1, Number(m[2] ?? Number(m[4]) - (m[1] === 'DEC' ? 1 : 0))) : ''
}

/** One line of a period that is still being prepared. Numbers stay as typed until the period is created. */
export type DraftRow = { id: string; dept: string; amount: string; note: string; chats: string; rate: string }
/** names remembers which person each name in an imported sheet is. */
export type Draft = { period: string; rows: DraftRow[]; names: Record<string, string> }
export const isDeduction = (dept: string) => /deduct/i.test(dept)
/** A deduction is typed as a plain number and always comes off the salary. */
export function amountOf(r: DraftRow): number | null {
  const n = num(r.amount)
  return n === null || n === 0 ? null : isDeduction(r.dept) ? -Math.abs(n) : n
}

/** Packs circles whose areas follow the values, biggest in the middle. Returned in a circle of radius 1. */
export function pack(values: number[]): { x: number; y: number; r: number }[] {
  const order = values.map((v, i) => ({ i, r: Math.sqrt(Math.max(v, 0.0001)) })).sort((a, b) => b.r - a.r)
  const big = order[0]?.r ?? 1
  const done: { i: number; x: number; y: number; r: number }[] = []
  for (const o of order) {
    const r = Math.max(o.r, big * 0.32) // the smallest cells stay big enough to read and tap
    if (!done.length) { done.push({ i: o.i, x: 0, y: 0, r }); continue }
    let best: { x: number; y: number; d: number } | null = null
    const gap = big * 0.05
    const free = (x: number, y: number) => done.every((c) => Math.hypot(c.x - x, c.y - y) >= c.r + r + gap - 1e-6)
    for (const a of done) {
      for (let k = 0; k < 48; k++) {
        const t = (k / 48) * Math.PI * 2 + o.i
        const x = a.x + Math.cos(t) * (a.r + r + gap), y = a.y + Math.sin(t) * (a.r + r + gap)
        const d = Math.hypot(x, y) + r * 0.2
        if ((!best || d < best.d) && free(x, y)) best = { x, y, d }
      }
    }
    done.push({ i: o.i, x: best!.x, y: best!.y, r })
  }
  // shift the group to the middle of its own bounds, then scale to fit
  let cx = 0, cy = 0
  for (let n = 0; n < 200; n++) {
    const far = done.reduce((m, c) => (Math.hypot(c.x - cx, c.y - cy) + c.r > Math.hypot(m.x - cx, m.y - cy) + m.r ? c : m))
    cx += (far.x - cx) * 0.04; cy += (far.y - cy) * 0.04
  }
  const R = Math.max(...done.map((c) => Math.hypot(c.x - cx, c.y - cy) + c.r))
  return done.sort((a, b) => a.i - b.i).map((c) => ({ x: (c.x - cx) / R, y: (c.y - cy) / R, r: c.r / R }))
}

/** What an assistant can report. The database accepts the same keys. */
export const PROBLEMS: Record<string, string> = { over: 'My salary is more than it should be', under: 'My salary is less than it should be', object: 'I disagree with the salary that was set', other: 'Something else' }

const TZ = 'Africa/Cairo'
export const day = (iso: string | null) => iso ? new Date(iso.length === 10 ? iso + 'T12:00:00Z' : iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }) : ''
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })
