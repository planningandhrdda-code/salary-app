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
export const inNet = (ls: Line[]) => ls.filter((l) => kindOf(l) !== 'carry')
export const net = (ls: Line[]) => sum(inNet(ls))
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

export type ImportResult = { rows: { id: string; dept: string; amount: number; note: string; chats: string; rate: string }[]; periods: string[]; errors: string[]; warnings: string[] }

const num = (s: string) => {
  const t = s.replace(/[,\s]|EGP/gi, '').replace('−', '-')
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

/** Rows copied from a sheet: ID, Name, Period, Department / Task, Amount, Note, Chats, Chat Rate.
 * The ID may be blank: then the name has to be exactly one active person. */
export function parsePaste(text: string, roster: { id: string; name: string; active?: boolean }[]): ImportResult {
  const out: ImportResult = { rows: [], periods: [], errors: [], warnings: [] }
  const names = new Map(roster.map((r) => [r.id, r.name]))
  const seen = new Set<string>()
  text.replace(/\r/g, '').split('\n').forEach((raw, i) => {
    if (!raw.trim()) return
    const c = raw.split('\t').map((x) => x.trim())
    if (c[0].toLowerCase() === 'id') return
    const at = `Row ${i + 1}`
    const [idRaw, name = '', period = '', dept = '', amountRaw = '', note = '', chats = '', rate = ''] = c
    const same = idRaw ? [] : roster.filter((r) => r.active !== false && r.name.trim().toLowerCase() === name.toLowerCase())
    const id = same.length === 1 ? same[0].id : idRaw.toUpperCase()
    const amount = num(amountRaw)
    if (c.length < 5) return out.errors.push(`${at}: needs at least ID, Name, Period, Department and Amount.`)
    if (!names.has(id)) return out.errors.push(`${at}: ${name || id || 'a row with no name'} is not in Logins. Add the person there first.`)
    if (amount === null) return out.errors.push(`${at}: the amount "${amountRaw}" is not a number.`)
    if (!dept) return out.errors.push(`${at}: the department is blank.`)
    if ((chats && num(chats) === null) || (rate && num(rate) === null)) return out.errors.push(`${at}: chats and chat rate must be numbers.`)
    if (/deduct/i.test(dept) && amount > 0) return out.errors.push(`${at}: a deduction must be negative, like -${amountRaw}.`)
    if (names.get(id) !== name) out.warnings.push(`${at}: the code belongs to ${names.get(id)}, but the row says ${name || 'nothing'}.`)
    if (chats && rate && Math.abs(num(chats)! * num(rate)! - amount) >= 1) out.warnings.push(`${at}: ${chats} × ${rate} is not ${amountRaw}.`)
    const key = [id, period, dept, amount, note].join('|')
    if (seen.has(key)) out.warnings.push(`${at}: the same line for ${names.get(id)} is there twice.`)
    seen.add(key)
    if (period && !out.periods.includes(period)) out.periods.push(period)
    out.rows.push({ id, dept, amount, note, chats: chats && String(num(chats)), rate: rate && String(num(rate)) })
  })
  if (out.periods.length > 1) out.errors.push(`The rows have ${out.periods.length} periods: ${out.periods.join(', ')}. Paste one period at a time.`)
  return out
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

const TZ = 'Africa/Cairo'
export const day = (iso: string | null) => iso ? new Date(iso.length === 10 ? iso + 'T12:00:00Z' : iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }) : ''
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })
