import test from 'node:test'
import assert from 'node:assert/strict'
import { tasks } from './index.mjs'

const expected = {
  'order-revisions': { total: 86, units: 9 },
  'stock-cutoff': { west: 23, east: 20 },
  'critical-path': { critical: ['B', 'D', 'E'], minutes: 9 },
  'room-booking': { gain: 13, jobs: ['B', 'C', 'E'] },
  'approved-notices': { days: ['周三', '周五'], ids: ['B2', 'D9'] },
  'confirmed-handoff': { ticket: '007', handler: '苏言' }
}
const correct = { score: 100, passed: true }
const invalid = { score: 0, passed: false }

test('six distinct IDs and check sets, two tasks per family', () => {
  assert.equal(tasks.length, 6)
  assert.equal(new Set(tasks.map(x => x.id)).size, 6)
  assert.equal(new Set(tasks.map(x => x.checkSetId)).size, 6)
  for (const family of ['data', 'scheduling', 'extraction']) {
    assert.equal(tasks.filter(t => t.family === family).length, 2)
  }
})

for (const t of tasks) {
  test(t.id + ' exact answer, alternate key order, invalid shapes and fixtures', () => {
    const answer = expected[t.id]
    assert.deepEqual(t.grade(answer), correct)
    assert.deepEqual(t.publicCheck(answer), [])
    assert.deepEqual(t.fixture.verify, answer)
    const key = Object.keys(answer)[0]
    const malformed = [null, false, [], '{}', undefined, {}, 3, { ...answer, extra: null },
      ...[NaN, Infinity, -1, 0.5, null, {}, [null], [['A']], ['A', 'A']].map(v => ({ ...answer, [key]: v }))]
    for (const x of malformed) {
      assert.ok(t.publicCheck(x).length > 0)
      assert.deepEqual(t.grade(x), invalid)
    }
    const firstPass = t.grade(t.fixture.first).passed
    assert.equal(firstPass, ['stock-cutoff', 'confirmed-handoff'].includes(t.id))
    assert.equal(t.publicCheck(t.fixture.first).length === 0, firstPass)
    assert.equal(t.grade(t.fixture.review).passed, ['room-booking', 'approved-notices'].includes(t.id))
  })
}

test('public success does not certify final correctness', () => {
  for (const t of tasks) assert.deepEqual(t.publicCheck(t.fixture.review), [])
  const t = tasks.find(t => t.id === 'room-booking')
  const feasible = { jobs: ['A', 'D', 'E'], gain: 12 }
  assert.deepEqual(t.publicCheck(feasible), [])
  assert.deepEqual(t.grade(feasible), invalid)
  assert.equal(t.grade({ ...expected[t.id], gain: 12 }).score, 50)
})

test('ticket format and leading zero matter', () => {
  const t = tasks.find(t => t.id === 'confirmed-handoff')
  for (const ticket of [7, '7', '007 ', '００７']) {
    assert.deepEqual(t.grade({ handler: '苏言', ticket }), invalid)
  }
})
