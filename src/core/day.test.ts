import { assert, test } from 'orca/testing'
import { dateBefore, dateOf, dayOf, emptyDay, tally, weekOf } from './day'

test('the day counts turns that end and agents that begin to ask', () => {
  let day = emptyDay('2026-12-16')
  day = tally(day, '2026-12-16', 'working', 'done', 'success')
  day = tally(day, '2026-12-16', 'working', 'done', null)
  day = tally(day, '2026-12-16', 'working', 'done', 'failure')
  day = tally(day, '2026-12-16', 'working', 'waiting', null)
  // Still needing a person is the same question; a repeat is nothing new.
  day = tally(day, '2026-12-16', 'waiting', 'blocked', null)
  day = tally(day, '2026-12-16', 'working', 'working', null)
  day = tally(day, '2026-12-16', 'done', 'working', null)
  assert.deepEqual(day, { date: '2026-12-16', finished: 2, failed: 1, asked: 1 })
})

test('a new calendar day starts from zero', () => {
  const old = { date: '2026-12-15', finished: 9, failed: 2, asked: 4 }
  assert.deepEqual(tally(old, '2026-12-16', 'working', 'done', 'success'), {
    date: '2026-12-16',
    finished: 1,
    failed: 0,
    asked: 0
  })
  assert.deepEqual(tally(old, '2026-12-16', 'working', 'working', null), emptyDay('2026-12-16'))
})

test('a stored count is taken only when it is today\'s and makes sense', () => {
  assert.deepEqual(dayOf({ date: '2026-12-16', finished: 3, failed: 1, asked: 2 }, '2026-12-16'), {
    date: '2026-12-16',
    finished: 3,
    failed: 1,
    asked: 2
  })
  assert.deepEqual(dayOf({ date: '2026-12-15', finished: 3 }, '2026-12-16'), emptyDay('2026-12-16'))
  assert.deepEqual(dayOf({ date: '2026-12-16', finished: 'x', failed: -2 }, '2026-12-16'), emptyDay('2026-12-16'))
  assert.deepEqual(dayOf(null, '2026-12-16'), emptyDay('2026-12-16'))
  assert.deepEqual(dayOf('nonsense', '2026-12-16'), emptyDay('2026-12-16'))
})

test('the day is the local calendar day', () => {
  assert.equal(dateOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05')
  assert.equal(dateOf(new Date(2026, 11, 16, 0, 0)), '2026-12-16')
})

test('the week is the last seven days, today last, whatever was stored', () => {
  const week = weekOf(
    [
      { date: '2026-12-01', finished: 9, failed: 0, asked: 0 },
      { date: '2026-12-14', finished: 2, failed: 1, asked: 0 },
      { date: '2026-12-16', finished: 5, failed: 0, asked: 3 }
    ],
    '2026-12-16'
  )
  assert.equal(week.length, 7)
  assert.deepEqual(week.map((day) => day.date), [
    '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'
  ])
  assert.deepEqual(week.map((day) => day.finished), [0, 0, 0, 0, 2, 0, 5])
  // One day alone, as it was stored before, and nonsense.
  assert.equal(weekOf({ date: '2026-12-16', finished: 4, failed: 0, asked: 0 }, '2026-12-16')[6]?.finished, 4)
  assert.deepEqual(weekOf('nonsense', '2026-12-16').map((day) => day.finished), [0, 0, 0, 0, 0, 0, 0])
  // Across a month and a year.
  assert.equal(dateBefore('2027-01-02', 3), '2026-12-30')
})
