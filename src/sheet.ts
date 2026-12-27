import { strFromU8, unzipSync } from 'fflate'
import { num } from './logic.ts'

// Reads a salary sheet without being told its layout. Two layouts are understood:
// 1. A table with headings such as Name, Department, Amount (or one column for each department).
// 2. Blocks: a department title, then a name and an amount on each row, then TOTAL. Blocks can sit side by side.

export type Cell = string | number | null
export type Grid = { name: string; rows: Cell[][]; notes?: string[]; pdf?: boolean }
export type FoundRow = { name: string; amount: number; note: string; chats: number | null; rate: number | null; period: string }
export type Block = { sheet: string; title: string; total: number | null; rows: FoundRow[]; notes: string[] }

/* files */

export async function readFile(f: File): Promise<Grid[]> {
  const b = new Uint8Array(await f.arrayBuffer())
  if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(b)
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('This is an old or locked Excel file. Save it as .xlsx with no password, then try again.')
  if (b[0] === 0x25 && b[1] === 0x50) return (await import('./pdf.ts')).readPdf(b, f.name.replace(/\.\w+$/, ''))
  if (!/\.(csv|tsv|txt)$/i.test(f.name)) throw new Error('Choose an Excel file (.xlsx), a PDF or a CSV file. From Google Sheets: File, Download, Microsoft Excel.')
  return [{ name: f.name.replace(/\.\w+$/, ''), rows: readText(new TextDecoder().decode(b)) }]
}

/** CSV, or rows pasted from a sheet (tabs). */
export function readText(s: string): Cell[][] {
  const first = s.split('\n', 1)[0], sep = s.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ','
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  const push = () => { rows[rows.length - 1].push(cell); cell = '' }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
    else if (c === '"' && !cell) quoted = true
    else if (c === sep) push()
    else if (c === '\n') { push(); rows.push([]) }
    else if (c !== '\r' && c !== '\ufeff') cell += c
  }
  push()
  return rows
}

function readXlsx(b: Uint8Array): Grid[] {
  const files = unzipSync(b, { filter: (f) => /\.(xml|rels)$/.test(f.name) })
  const xml = (p: string) => (files[p] ? new DOMParser().parseFromString(strFromU8(files[p]), 'application/xml') : null)
  const all = (n: Document | Element | null, tag: string) => (n ? [...n.getElementsByTagNameNS('*', tag)] : [])
  const words = (n: Element) => all(n, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('')
  const book = xml('xl/workbook.xml')
  if (!book) throw new Error('This file is not an Excel sheet.')
  const shared = all(xml('xl/sharedStrings.xml'), 'si').map(words)
  const target = new Map(all(xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']))
  return all(book, 'sheet').filter((s) => !/hidden/i.test(s.getAttribute('state') ?? '')).map((s) => {
    const id = [...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value ?? '', to = target.get(id) ?? ''
    const rows: Cell[][] = []
    for (const c of all(xml(to.startsWith('/') ? to.slice(1) : `xl/${to}`), 'c')) {
      const ref = (c.getAttribute('r') ?? '').match(/^([A-Z]+)(\d+)$/), type = c.getAttribute('t'), v = all(c, 'v')[0]?.textContent ?? ''
      if (!ref) continue
      const col = [...ref[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
      const value: Cell = type === 's' ? shared[Number(v)] ?? null : type === 'inlineStr' ? words(c) : type === 'str' ? v : type === 'e' || type === 'b' || v === '' ? null : Number(v)
      ;(rows[Number(ref[2]) - 1] ??= [])[col] = value
    }
    return { name: s.getAttribute('name') ?? '', rows: Array.from(rows, (r) => Array.from(r ?? [], (x) => x ?? null)) }
  })
}

/* names */

export const plainName = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\bel /g, 'el').trim()

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
/** Two spellings of one word. The first letter has to match, so Hana and Jana stay two people. */
function near(a: string, b: string): boolean {
  if (a === b) return true
  const n = Math.min(a.length, b.length)
  return a[0] === b[0] && n >= 4 && distance(a, b) <= (n >= 7 ? 2 : 1)
}

export type Who = { id: string; name: string; active: boolean }
/** id is set only when there is one clear answer. Otherwise likely holds the people to offer first. */
export function matchPerson(raw: string, roster: Who[], known: Record<string, string> = {}): { id: string; likely: string[] } {
  const name = plainName(raw), words = (s: string) => s.split(' ').filter((w) => w.length > 1)
  if (known[name] && roster.some((r) => r.active && r.id === known[name])) return { id: known[name], likely: [known[name]] }
  const mine = words(name)
  if (!mine.length) return { id: '', likely: [] }
  const same = roster.filter((r) => plainName(r.name) === name)
  const inside = same.length ? same : roster.filter((r) => {
    const w = words(plainName(r.name)), covers = (x: string[], y: string[]) => x.every((a) => y.some((b) => near(a, b)))
    return covers(mine, w) || (w.length > 0 && near(w[0], mine[0]) && covers(w, mine))
  })
  const active = inside.filter((r) => r.active)
  const one = inside.length === 1 ? inside[0] : same.length && active.length === 1 ? active[0] : undefined
  if (one?.active) return { id: one.id, likely: [one.id] }
  const wider = active.length || !inside.length
  const likely = inside.length && wider ? inside : roster.filter((r) => near(words(plainName(r.name))[0] ?? '', mine[0]))
  return { id: '', likely: likely.map((r) => r.id) }
}

export function matchDept(title: string, known: string[]): string {
  const key = (s: string) => plainName(s).replace(/ /g, '').replace(/s$/, ''), t = key(title)
  return known.find((d) => key(d) === t) ?? known.find((d) => near(key(d), t) && t.length > 5) ?? title.replace(/\s+/g, ' ').trim()
}

/* layouts */

export const HEAD = {
  name: /^(assistant|employee|person|full)?\s*name$|^(assistant|employee|person)$/i, period: /^period/i, dept: /^(department|dept|task|category|item|type)/i,
  note: /^(note|comment|reason|details)/i, chats: /^(resolved |number of |no\.? of )?chats/i, rate: /rate|per chat/i, total: /^(grand |sub ?)?total\b|^net\b|^sum\b/i,
}
const AMOUNT = [/^amount/i, /^net/i, /salary|^pay|^total|egp/i]
const words = (v: Cell | undefined) => (typeof v === 'string' && num(v) === null ? v.replace(/\s+/g, ' ').trim() : '')
const empty = (v: Cell | undefined) => v === null || v === undefined || v === ''

function table(g: Grid, depts: string[]): { list: Block[]; named: boolean } | null {
  for (let h = 0; h < Math.min(g.rows.length, 30); h++) {
    const head = g.rows[h].map(words), col = (re: RegExp) => head.findIndex((x) => re.test(x)), name = col(HEAD.name)
    if (name < 0) continue
    const wide = head.map((x, i) => ({ i, dept: matchDept(x, depts) })).filter((x) => depts.includes(x.dept))
    const amount = AMOUNT.map(col).find((i) => i >= 0) ?? -1, dept = col(HEAD.dept)
    if (wide.length < 2 && amount < 0) continue
    const blocks = new Map<string, Block>()
    const add = (title: string, r: FoundRow) => { if (!blocks.has(title)) blocks.set(title, { sheet: g.name, title, total: null, rows: [], notes: [] }); blocks.get(title)!.rows.push(r) }
    const opt = (row: Cell[], re: RegExp) => { const i = col(re); return i < 0 ? null : num(row[i]) }
    let last = '', left = 0
    for (const row of g.rows.slice(h + 1)) {
      const who = words(row[name])
      if (!who || HEAD.total.test(who)) continue
      const base = { name: who, note: col(HEAD.note) < 0 ? '' : words(row[col(HEAD.note)]), period: col(HEAD.period) < 0 ? '' : words(row[col(HEAD.period)]) }
      if (dept < 0 && wide.length > 1) { for (const w of wide) { const n = num(row[w.i]); if (n) add(w.dept, { ...base, amount: n, chats: null, rate: null }) } continue }
      const n = num(row[amount])
      if (dept >= 0 && words(row[dept])) last = words(row[dept])
      if (n === null) { left++; continue }
      add(dept < 0 ? g.name : last || g.name, { ...base, amount: n, chats: opt(row, HEAD.chats), rate: opt(row, HEAD.rate) })
    }
    const out = [...blocks.values()]
    if (left && out[0]) out[0].notes.push(`${left} ${left === 1 ? 'row has' : 'rows have'} a name but no amount, so ${left === 1 ? 'it was' : 'they were'} left out.`)
    return { list: out, named: dept >= 0 || wide.length > 1 }
  }
  return null
}

function blocks(g: Grid, isPerson: (s: string) => boolean): Block[] {
  const out: Block[] = [], used = new Set<string>()
  /** The numbers that belong to the name in column c. A name can be merged over the next column or two. */
  const numbers = (r: number, c: number) => {
    const row = g.rows[r] ?? [], n: number[] = []
    let k = c + 1
    while (k <= c + 3 && empty(row[k])) k++
    if (k > c + 3) return n
    for (; !empty(row[k]) && num(row[k]) !== null; k++) n.push(num(row[k])!)
    return n
  }
  g.rows.forEach((row, r) => row.forEach((v, c) => {
    const title = words(v)
    if (!title || used.has(`${r},${c}`) || HEAD.total.test(title) || HEAD.name.test(title) || HEAD.period.test(title) || numbers(r, c).length || isPerson(title)) return
    const b: Block = { sheet: g.name, title, total: null, rows: [], notes: [] }, all: number[][] = [], seen: string[] = []
    for (let i = r + 1, gap = 0; i < g.rows.length && gap < 3; i++) {
      const cell = g.rows[i][c]
      if (empty(cell)) { gap++; continue }
      const who = words(cell), n = numbers(i, c)
      if (!who) break
      if (HEAD.total.test(who)) { b.total = n[0] ?? null; seen.push(`${i},${c}`); break }
      if (!n.length) {
        if (HEAD.name.test(who) && !b.rows.length) { seen.push(`${i},${c}`); continue }
        if (!isPerson(who)) break
        b.notes.push(`${who} has no amount, so this row was left out.`); seen.push(`${i},${c}`); gap = 0; continue
      }
      gap = 0; seen.push(`${i},${c}`); all.push(n)
      b.rows.push({ name: who, amount: n[0], note: '', chats: null, rate: null, period: '' })
    }
    if (!b.rows.length) return
    seen.forEach((s) => used.add(s))
    if (all.every((n) => n.length === 3 && Math.abs(n[0] * n[1] - n[2]) < 1)) b.rows.forEach((x, i) => { [x.chats, x.rate, x.amount] = all[i] })
    else if (all.some((n) => n.length > 1)) b.notes.push('There is more than one number beside the names. The first one was used.')
    out.push(b)
  }))
  // Rows at the top of a PDF page can lose their title. They are kept, so that no amount goes missing.
  const lost: Block = { sheet: g.name, title: 'No department title', total: null, rows: [], notes: ['No department title was found above these names. Choose the right department, or untick the row.'] }
  if (g.pdf) g.rows.forEach((row, r) => row.forEach((v, c) => {
    const who = words(v), n = who && !used.has(`${r},${c}`) && isPerson(who) ? numbers(r, c) : []
    if (n.length) lost.rows.push({ name: who, amount: n.length === 3 && Math.abs(n[0] * n[1] - n[2]) < 1 ? n[2] : n[0], note: '', chats: null, rate: null, period: '' })
  }))
  return lost.rows.length ? [...out, lost] : out
}

export function findBlocks(grids: Grid[], depts: string[], isPerson: (s: string) => boolean): Block[] {
  // A table that names departments holds every line. Other tabs in that file are lists or sums of the same money.
  const tables = grids.map((g) => table(g, depts)), full = tables.filter((t) => t?.named)
  return (full.length ? full.flatMap((t) => t!.list) : grids.flatMap((g, i) => tables[i]?.list ?? blocks(g, isPerson))).map((b) => {
    const zero = b.rows.filter((r) => r.amount === 0), rows = b.rows.filter((r) => r.amount !== 0), sum = Math.round(b.rows.reduce((s, r) => s + r.amount, 0) * 100) / 100
    const notes = [...b.notes]
    if (zero.length) notes.push(`Left out because the amount is 0: ${zero.map((r) => r.name).join(', ')}.`)
    if (b.total !== null && Math.abs(b.total - sum) >= 1) notes.push(`The sheet's total says ${b.total.toLocaleString('en-US')}, but the rows add up to ${sum.toLocaleString('en-US')}.`)
    return { ...b, rows, notes }
  }).filter((b) => b.rows.length)
}
