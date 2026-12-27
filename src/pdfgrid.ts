import { num } from './logic.ts'
import { HEAD, type Cell, type Grid } from './sheet.ts'

// A PDF has no rows or columns, only words at a place on the page. This puts them back into a grid.

export type Piece = { text: string; x: number; y: number; w: number; h: number; rtl?: boolean }
type Box = { text: string; x0: number; x1: number; y: number; h: number; rtl: boolean; n: boolean }
type Col = { x0: number; x1: number; n: boolean }

const overlap = (a: { x0: number; x1: number }, b: { x0: number; x1: number }) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
const touches = (a: { x0: number; x1: number }, b: { x0: number; x1: number }) => overlap(a, b) > 0.3 * Math.min(a.x1 - a.x0, b.x1 - b.x0)
const HIDDEN = /^\s*#{2,}\s*$/ // what a sheet prints when a column is too narrow for its number
const isNum = (s: string) => num(s) !== null

/** Words on one line become cells. A gap wider than a space starts a new cell. */
function lines(pieces: Piece[]): Box[][] {
  const out: Box[][] = []
  for (const p of pieces.filter((x) => !HIDDEN.test(x.text)).sort((a, b) => a.y - b.y)) {
    const b: Box = { text: p.text.trim(), x0: p.x, x1: p.x + p.w, y: p.y, h: p.h, rtl: !!p.rtl, n: false }, line = out.at(-1)
    if (line && Math.abs(line[0].y - p.y) < 0.45 * Math.min(p.h, line[0].h)) line.push(b); else out.push([b])
  }
  return out.map((l) => {
    const cells: Box[] = []
    for (const b of l.sort((a, c) => a.x0 - c.x0)) {
      const last = cells.at(-1), gap = last ? b.x0 - last.x1 : Infinity, small = (last && isNum(last.text) !== isNum(b.text) && !/^EGP$/i.test(b.text) && !/^EGP$/i.test(last.text) ? 0.32 : 0.6) * b.h
      if (last && gap < small) { last.text = last.rtl && b.rtl ? `${b.text} ${last.text}` : `${last.text}${gap > 0.08 * b.h ? ' ' : ''}${b.text}`; last.x1 = Math.max(last.x1, b.x1) }
      else cells.push({ ...b })
    }
    return cells.map((c) => ({ ...c, n: isNum(c.text) }))
  })
}

function cluster(boxes: Box[], n: boolean): Col[] {
  const out: Col[] = []
  for (const b of [...boxes].sort((a, c) => a.x0 - c.x0)) {
    const hit = out.find((c) => touches(c, b))
    if (hit) { hit.x0 = Math.min(hit.x0, b.x0); hit.x1 = Math.max(hit.x1, b.x1) } else out.push({ x0: b.x0, x1: b.x1, n })
  }
  return out
}

const isHead = (l: Box[]) => l.length > 1 && !l.some((b) => b.n) && l.some((b) => HEAD.name.test(b.text))

function columns(page: Box[][]): Col[] {
  const nums = cluster(page.flat().filter((b) => b.n), true), head = page.find(isHead)
  const body = page.filter((l) => l.some((b) => b.n))
  if (!head) {
    const names = cluster(body.flatMap((l) => l.filter((b, i) => !b.n && l[i + 1]?.n)), false)
    // When a wide sheet is cut at the edge of the page, the last names are here and their amounts are on another page.
    // Those names need a column of their own, or they would join the names on their left.
    const after = body.flatMap((l) => l.filter((b, i) => !b.n && l.slice(0, i).some((a) => a.n)))
    const rest = cluster(after, false).filter((c) => after.filter((b) => touches(c, b)).length > 1 && !names.some((d) => touches(c, d)) && !nums.some((d) => d.x1 > c.x1 || touches(c, d)))
    // Some names are at the left of their cell and some in the middle. With no amounts between them it is one column.
    const texts: Col[] = []
    for (const c of [...names, ...rest].sort((a, b) => a.x0 - b.x0)) {
      const last = texts.at(-1)
      if (last && !nums.some((d) => d.x0 > last.x0 && d.x0 < c.x0)) last.x1 = Math.max(last.x1, c.x1); else texts.push(c)
    }
    return [...texts, ...nums]
  }
  const cols = [...nums]
  for (const b of cluster([...body.flat().filter((x) => !x.n), ...head], false)) if (!cols.some((c) => c.n && touches(c, b))) cols.push(b)
  return cols
}

/** The next page goes on with the same columns when every text column sits over one of the last page's. */
const goesOn = (a: Col[], b: Col[]) => { const x = a.filter((c) => !c.n), y = b.filter((c) => !c.n); return y.length > 0 && y.every((c) => x.filter((d) => touches(c, d)).length === 1) }

export function gridsFromText(pages: Piece[][], name: string): Grid[] {
  const groups: { rows: Box[][]; cols: Col[]; table: boolean }[] = []
  for (const p of pages) {
    const rows = lines(p), cols = columns(rows), last = groups.at(-1), table = rows.some(isHead)
    if (!rows.length) continue
    if (last && (last.table && !table ? true : last.table === table && goesOn(last.cols, cols))) {
      last.rows.push(...rows.map((l) => l.map((b) => ({ ...b, y: b.y + 1e5 * groups.length + (last.rows.at(-1)?.[0].y ?? 0) }))))
      last.cols = columns(last.rows)
    } else groups.push({ rows, cols, table })
  }
  const hidden = pages.flat().filter((x) => HIDDEN.test(x.text)).length
  const note = hidden ? [`${hidden} ${hidden === 1 ? 'amount is' : 'amounts are'} printed as ### in this PDF, so ${hidden === 1 ? 'it' : 'they'} can't be read. Make the columns wider in the sheet and export it again.`] : []
  return groups.map((g, i) => { const { rows, notes } = place(g.rows, g.cols, g.table); return { name: groups.length > 1 ? `${name}, part ${i + 1}` : name, rows, notes: i ? notes : [...note, ...notes], pdf: true } })
}

function place(rows: Box[][], cols: Col[], table: boolean): { rows: Cell[][]; notes: string[] } {
  cols.sort((a, b) => a.x0 - b.x0)
  const texts = cols.filter((c) => !c.n), alone: string[] = []
  const colOf = (b: Box): Col | undefined => {
    const best = (list: Col[]) => list.filter((c) => overlap(c, b) > 0).sort((p, q) => overlap(q, b) - overlap(p, b))[0]
    if (b.n) return best(cols.filter((c) => c.n))
    if (table) return best(cols) ?? [...cols].sort((p, q) => Math.abs(p.x0 - b.x0) - Math.abs(q.x0 - b.x0))[0]
    // A department title is often centred over the names and the amounts. It belongs with the names.
    const mid = (b.x0 + b.x1) / 2
    return best(texts) ?? texts.filter((c) => c.x0 <= mid).at(-1) ?? texts[0]
  }
  const grid = rows.map((l) => {
    const row: Cell[] = cols.map(() => null), ends: number[] = []
    for (const b of l) {
      const c = colOf(b), i = c ? cols.indexOf(c) : -1
      if (i < 0) { if (b.n) alone.push(b.text); continue }
      if (row[i] === null) row[i] = b.text
      else if (b.n) alone.push(b.text)
      else if (b.x0 - ends[i] < 2 * b.h) row[i] = `${row[i]} ${b.text}` // further apart it is another cell
      if (!b.n) ends[i] = b.x1
    }
    return row
  })
  if (!table) grid.forEach((row, r) => cols.forEach((c, i) => {
    if (!c.n || row[i] === null) return
    const owner = cols.findLastIndex((d, k) => k < i && !d.n)
    if (owner >= 0 && row[owner] === null) {
      // A long name can be printed on two lines, one above and one below its amount.
      const h = rows[r][0].h, part = (k: number) => { const v = grid[k]?.[owner]; return typeof v === 'string' && Math.abs(rows[k][0].y - rows[r][0].y) < 0.95 * h && grid[k][i] === null ? v : null }
      const up = part(r - 1), down = part(r + 1)
      if (up && down) { row[owner] = `${up} ${down}`; grid[r - 1][owner] = grid[r + 1][owner] = null }
    }
    if (owner < 0 || row[owner] === null) alone.push(String(row[i]))
  }))
  const notes = alone.length ? [`${alone.length === 1 ? 'This amount has' : 'These amounts have'} no name beside ${alone.length === 1 ? 'it, so it was' : 'them, so they were'} left out: ${alone.slice(0, 12).join(', ')}${alone.length > 12 ? ` and ${alone.length - 12} more` : ''}. If names and amounts are on different pages, export the PDF again with "Fit to width".`] : []
  return { rows: grid, notes }
}
