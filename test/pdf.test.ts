import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gridsFromText, type Piece } from '../src/pdfgrid.ts'
import { findBlocks, matchPerson } from '../src/sheet.ts'

const roster = ['Sam Adel', 'Nora Fathy', 'Lina Emad'].map((name, i) => ({ id: String(i + 1), name, active: true }))
const isPerson = (s: string) => matchPerson(s, roster).id !== ''
/** A line of text on the page: [left, text] pairs, 5 points a letter. */
const at = (y: number, ...cells: [number, string][]): Piece[] => cells.map(([x, text]) => ({ text, x, y, w: text.length * 5, h: 10 }))
const read = (pages: Piece[][]) => { const g = gridsFromText(pages, 'F'); return { notes: g.flatMap((x) => x.notes ?? []), blocks: findBlocks(g, ['Heads', 'Bonus'], isPerson).map((b) => [b.title, b.rows.map((r) => [r.name, r.amount])]) } }

test('departments side by side, with titles centred over names and amounts', () => {
  const r = read([[...at(10, [70, 'Heads']), ...at(24, [10, 'Sam Adel'], [120, '1,000']), ...at(38, [10, 'Nora Fathy'], [130, '500'], [270, 'Bonus']), ...at(52, [10, 'TOTAL'], [120, '1,500'], [200, 'Lina Emad'], [330, '70 EGP'])]])
  assert.deepEqual(r, { notes: [], blocks: [['Heads', [['Sam Adel', 1000], ['Nora Fathy', 500]]], ['Bonus', [['Lina Emad', 70]]]] })
})

test('names at the left in one department and centred in the next', () => {
  const r = read([[...at(10, [60, 'Heads']), ...at(24, [10, 'Sam'], [150, '1000']), ...at(38, [10, 'Total'], [150, '1000']), ...at(60, [60, 'Bonus']), ...at(74, [70, 'Lina Emad'], [150, '70'])]])
  assert.deepEqual(r, { notes: [], blocks: [['Heads', [['Sam', 1000]]], ['Bonus', [['Lina Emad', 70]]]] })
})

test('a department that goes on over the page, and a name printed on two lines', () => {
  const r = read([[...at(10, [60, 'Heads']), ...at(24, [10, 'Sam Adel'], [120, '1000'])], [...at(10, [10, 'Nora Fathy'], [120, '500']), ...at(30, [10, 'Lina']), ...at(36, [120, '70']), ...at(42, [10, 'Emad'])]])
  assert.deepEqual(r.blocks, [['Heads', [['Sam Adel', 1000], ['Nora Fathy', 500], ['Lina Emad', 70]]]])
})

test('a table with headings only on the first page', () => {
  const r = read([[...at(10, [10, 'Name'], [100, 'Department'], [200, 'Amount']), ...at(24, [10, 'Sam Adel'], [100, 'Heads'], [205, '1000'])], at(10, [10, 'Lina Emad'], [100, 'Bonus'], [210, '70'])])
  assert.deepEqual(r.blocks, [['Heads', [['Sam Adel', 1000]]], ['Bonus', [['Lina Emad', 70]]]])
})

test('amounts that cannot be tied to a name are reported, never guessed', () => {
  const r = read([[...at(10, [60, 'Heads'], [200, 'Bonus']), ...at(24, [10, 'Sam Adel'], [120, '1000'], [200, 'Nora Fathy']), ...at(38, [10, 'Lina Emad'], [130, '##'], [200, 'Sam Adel'])], [...at(24, [10, '900']), ...at(38, [10, '800'])]])
  assert.deepEqual(r.blocks, [['Heads', [['Sam Adel', 1000]]]])
  assert.equal(r.notes.length, 2)
  assert.match(r.notes[0], /###/)
  assert.match(r.notes[1], /900, 800/)
})
