import { assert, test } from 'orca/testing'
import type { Day } from './day'
import { afterPod, afterTurn, earnedOf, featsOf, NO_FEATS, WAVE } from './feats'

const day = (date: string, finished = 0, failed = 0): Day => ({ date, finished, failed, asked: 0 })
const week = (today: Day): Day[] => [
  day('2026-12-10'), day('2026-12-11'), day('2026-12-12'), day('2026-12-13'), day('2026-12-14'), day('2026-12-15'), today
]

test('a turn that ends at night, or early, earns its feat once', () => {
  let feats = afterTurn(NO_FEATS, { failed: false, hour: 23, week: week(day('2026-12-16', 1)) })
  assert.equal(feats.earned.nightShift, '2026-12-16')
  feats = afterTurn(feats, { failed: false, hour: 2, week: week(day('2026-12-17', 1)) })
  assert.equal(feats.earned.nightShift, '2026-12-16')
  feats = afterTurn(feats, { failed: false, hour: 5, week: week(day('2026-12-17', 2)) })
  assert.equal(feats.earned.earlyBird, '2026-12-17')
  // A failure at night earns nothing.
  assert.deepEqual(afterTurn(NO_FEATS, { failed: true, hour: 1, week: week(day('2026-12-16', 0, 1)) }).earned, {})
})

test('ten turns in a row without a failure are a green wave; a failure starts over', () => {
  let feats = NO_FEATS
  for (let i = 1; i < WAVE; i += 1) {
    feats = afterTurn(feats, { failed: false, hour: 12, week: week(day('2026-12-16', i)) })
  }
  assert.equal(feats.earned.greenWave, undefined)
  const broken = afterTurn(feats, { failed: true, hour: 12, week: week(day('2026-12-16', 9, 1)) })
  assert.equal(broken.streak, 0)
  feats = afterTurn(feats, { failed: false, hour: 12, week: week(day('2026-12-16', WAVE)) })
  assert.equal(feats.earned.greenWave, '2026-12-16')
})

test('a busy day, a steady week and a full house', () => {
  assert.equal(
    afterTurn(NO_FEATS, { failed: true, hour: 12, week: week(day('2026-12-16', 20, 5)) }).earned.busyDay,
    '2026-12-16'
  )
  const steady = week(day('2026-12-16', 1)).map((each) => ({ ...each, finished: 1 }))
  assert.equal(afterTurn(NO_FEATS, { failed: false, hour: 12, week: steady }).earned.steadyWeek, '2026-12-16')
  assert.equal(afterPod(NO_FEATS, 4, '2026-12-16'), NO_FEATS)
  const house = afterPod(NO_FEATS, 5, '2026-12-16')
  assert.equal(house.earned.fullHouse, '2026-12-16')
  assert.equal(afterPod(house, 6, '2026-12-17'), house)
})

test('stored feats are read as far as they make sense, the first earned first', () => {
  const feats = featsOf({ earned: { greenWave: '2026-12-16', nightShift: '2026-12-01', nonsense: 'x', busyDay: 5 }, streak: 3.7 })
  assert.deepEqual(earnedOf(feats), [
    { feat: 'nightShift', date: '2026-12-01' },
    { feat: 'greenWave', date: '2026-12-16' }
  ])
  assert.equal(feats.streak, 3)
  assert.equal(featsOf(null), NO_FEATS)
  assert.equal(featsOf('x'), NO_FEATS)
})
