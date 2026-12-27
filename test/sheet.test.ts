import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBlocks, matchDept, matchPerson, readText } from '../src/sheet.ts'

const who = (id: string, name: string, active = true) => ({ id, name, active })
const roster = [who('1', 'Hana Mohamed Omar'), who('2', 'Jana Mohamed Omar'), who('3', 'Sam'), who('4', 'Adam Sam'), who('5', 'Nora Fathy'), who('6', 'Lina Adel'), who('7', 'Lina Emad'), who('8', 'Omar ElBadrawy'), who('9', 'Left', false)]
const depts = ['Heads', 'Support Chat Agent', 'Law Sa2lak', 'Extra Task', 'Bonus', 'Deduction']
const id = (s: string) => matchPerson(s, roster).id

test('names are matched only when one person fits', () => {
  assert.deepEqual(['hana omar', 'Jana  Omar ', 'Sam', 'Sam Ali', 'Noraa Fathi', 'Omar el badrawi'].map(id), ['1', '2', '3', '3', '5', '8'])
  assert.deepEqual(['Lina', 'Nada Sam', 'Left', 'Someone', ''].map(id), ['', '', '', '', ''])
  assert.deepEqual(matchPerson('Lina', roster).likely, ['6', '7'])
  assert.equal(matchPerson('Lina', roster, { lina: '7' }).id, '7')
})

test('department titles are matched to the names already used', () => {
  assert.deepEqual(['heads ', 'Lw sa2lak', 'Extra tasks', 'Deductions', 'Mind maps'].map((t) => matchDept(t, depts)), ['Heads', 'Law Sa2lak', 'Extra Task', 'Deduction', 'Mind maps'])
})

test('blocks side by side, with a gap, merged names and a wrong total', () => {
  const rows = readText(['\t\t\t\t900', 'Heads\t\t\tBonus', 'Sam\t1,000\t\tNora Fathy\t\t50', '\t\t\tLina Adel', 'Adam Sam\t0\t\tTotal\t\t70', 'TOTAL\t1000'].join('\n'))
  const b = findBlocks([{ name: 'S', rows }], depts, (s) => id(s) !== '')
  assert.deepEqual(b.map((x) => [x.title, x.rows.map((r) => [r.name, r.amount]), x.notes.length]), [['Heads', [['Sam', 1000]], 1], ['Bonus', [['Nora Fathy', 50]], 2]])
})

test('a table with headings, and one with a column for each department', () => {
  const t = findBlocks([{ name: 'S', rows: readText('ID,Name,Period,Department / Task,Amount,Note,Chats,Chat Rate\nA,Sam,P,Support Chat Agent,"1,300",hi,100,13\nA,Total,,,1300') }], depts, () => false)
  assert.deepEqual(t[0].rows, [{ name: 'Sam', amount: 1300, note: 'hi', chats: 100, rate: 13, period: 'P' }])
  const w = findBlocks([{ name: 'S', rows: readText('Name\tHeads\tBonus\tNet\nSam\t100\t\t100\nNora\t200\t20\t220') }], depts, () => false)
  assert.deepEqual(w.map((x) => [x.title, x.rows.length]), [['Heads', 2], ['Bonus', 1]])
})
