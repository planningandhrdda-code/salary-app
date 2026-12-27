import assert from 'node:assert/strict'
import { test } from 'node:test'
import { amountOf, fixedTotal, groundNet, kindOf, money, net, nextPeriod, num, pack, periodIn, periodProblem, short, signed, sortPeriods, teamNet } from '../src/logic.ts'

const line = (dept: string, amount: number) => ({ dept, amount, period: 'P', note: '', chats: null, rate: null })

test('net leaves out money waiting for the next salary', () => {
  const ls = [line('Heads', 4000), line('Bonus', 500), line('Deduction', -100), line('To be added to salary OCT-NOV 2026', 900)]
  assert.equal(net(ls), 4400)
  assert.deepEqual(ls.map(kindOf), ['earning', 'bonus', 'deduction', 'carry'])
})

test('periods sort newest first, across the year end', () => {
  assert.deepEqual(sortPeriods(['SEP-OCT 2026', 'DEC 2026-JAN 2027', 'NOV-DEC 2026', 'JAN-FEB 2027', 'NOV-DEC 2026']),
    ['JAN-FEB 2027', 'DEC 2026-JAN 2027', 'NOV-DEC 2026', 'SEP-OCT 2026'])
  assert.ok(periodProblem('DEC-JAN 2027'))
  assert.ok(periodProblem('January'))
  assert.equal(periodProblem('DEC 2026-JAN 2027'), '')
})

test('numbers are written the same way everywhere', () => {
  assert.deepEqual([money(-500), signed(-500), signed(20), signed(0), short(18450), short(700)], ['−500', '−500', '+20', '0', '18.5k', '700'])
})

test('packed cells never overlap and stay inside the lens', () => {
  for (const v of [[1], [5, 5], [12000, 500, 3000, 80, 700], Array.from({ length: 16 }, (_, i) => (i + 1) ** 2)]) {
    const c = pack(v)
    c.forEach((a, i) => {
      assert.ok(Math.hypot(a.x, a.y) + a.r <= 1.0001)
      c.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r))
    })
  }
})

test('the next period, also across the year end', () => {
  assert.deepEqual(['OCT-NOV 2026', 'NOV-DEC 2026', 'DEC 2026-JAN 2027', ''].map(nextPeriod), ['NOV-DEC 2026', 'DEC 2026-JAN 2027', 'JAN-FEB 2027', ''])
  assert.deepEqual(['Salaries NOV-DEC 2026', 'Dec-Jan 2027.xlsx', 'DEC 2026-JAN 2027', 'My sheet'].map(periodIn), ['NOV-DEC 2026', 'DEC 2026-JAN 2027', 'DEC 2026-JAN 2027', ''])
})

test('amounts as they are typed', () => {
  assert.deepEqual(['1,500', '1,500.00 EGP', '−20', 12.345, 'x', '', null].map(num), [1500, 1500, -20, 12.35, null, null, null])
  const row = { id: 'A01', dept: 'Deduction', note: '', chats: '', rate: '' }
  assert.deepEqual([amountOf({ ...row, amount: '500' }), amountOf({ ...row, amount: '-500' }), amountOf({ ...row, dept: 'Heads', amount: '0' })], [-500, -500, null])
})

test('fixed pay adds up amounts and ranges, and skips words', () => {
  assert.deepEqual(fixedTotal([{ amount: '12,000' }, { amount: '8,000 to 10,000' }, { amount: 'By HR' }, { amount: '250 / 400 / 600' }, { amount: '1000 EGP' }]), [21000, 23000])
})

test('the on-ground team is paid by HR and stays out of the total', () => {
  const ls = [line('Heads', 4000), line('Constant Salaries', 10000), line('On-ground team', 7000), line('Deduction', -100)]
  assert.equal(teamNet(ls), 13900)
  assert.equal(groundNet(ls), 7000)
  assert.equal(net(ls), 20900)
})
