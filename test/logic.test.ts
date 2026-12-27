import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kindOf, money, net, pack, parsePaste, periodProblem, short, signed, sortPeriods } from '../src/logic.ts'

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

test('pasted rows are checked', () => {
  const roster = [{ id: 'A01', name: 'One' }]
  const ok = parsePaste('ID\tName\tPeriod\tDepartment / Task\tAmount\tNote\tChats\tChat Rate\nA01\tOne\tP 1\tSupport Chat Agent\t1,300\t\t100\t13\n', roster)
  assert.deepEqual(ok.rows, [{ id: 'A01', dept: 'Support Chat Agent', amount: 1300, note: '', chats: '100', rate: '13' }])
  assert.deepEqual([ok.errors, ok.warnings, ok.periods], [[], [], ['P 1']])
  assert.match(parsePaste('A01\tOne\tP\tDeduction\t500', roster).errors[0], /negative/)
  assert.match(parsePaste('A02\tTwo\tP\tHeads\t500', roster).errors[0], /Two is not in Logins/)
  assert.equal(parsePaste('\tone\tP\tHeads\t500', roster).rows[0].id, 'A01')
  assert.equal(parsePaste('\tOne\tP\tHeads\t500', [...roster, { id: 'A02', name: 'One' }]).errors.length, 1)
  assert.match(parsePaste('A01\tOne\tP\tHeads\tx', roster).errors[0], /not a number/)
  assert.match(parsePaste('A01\tOne\tP\tHeads\t5\nA01\tOne\tP\tHeads\t5', roster).warnings[0], /twice/)
  assert.match(parsePaste('A01\tOne\tP\tHeads\t5\nA01\tOne\tQ\tHeads\t5', roster).errors[0], /one period/)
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
