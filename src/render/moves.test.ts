import { assert, test } from 'orca/testing'
import { MOVE_SECONDS, movePose, tailWave, type MoveKind } from './moves'

const context = { length: 100, depth: 200, reach: 400 }
const near = (a: number, b: number, slack = 1e-6) => Math.abs(a - b) <= slack

test('every move starts from rest', () => {
  for (const kind of Object.keys(MOVE_SECONDS) as MoveKind[]) {
    const pose = movePose(kind, 0, context)
    assert.ok(near(pose.dx, 0) && near(pose.dy, 0) && near(pose.angle, 0), kind)
  }
})

test('a breach winds up, clears the water whole and lands flat on the surface', () => {
  // Down and back before it goes up.
  const windUp = movePose('breach', 0.15, context)
  assert.ok(windUp.dy > 0 && windUp.dx < 0)
  let top = 0
  for (let p = 0; p <= 1; p += 0.01) {
    top = Math.min(top, movePose('breach', p, context).dy)
  }
  // The middle of the body rises well above the waterline, which is `depth` above the start.
  assert.ok(-top > context.depth + 0.5 * context.length)
  // Going up it points up; coming down it does not dive, it falls nearly level.
  assert.ok(movePose('breach', 0.3, context).angle < -0.8)
  assert.ok(Math.abs(movePose('breach', 0.8, context).angle) < 0.5)
  const end = movePose('breach', 1, context)
  assert.ok(near(end.dy, -context.depth + 0.1 * context.length))
  assert.ok(near(end.angle, 0))
  assert.ok(near(end.dx, 130))
})

test('a breach lands inside the tank when there is little room ahead', () => {
  assert.ok(near(movePose('breach', 1, { ...context, reach: 60 }).dx, 60))
  assert.ok(near(movePose('breach', 1, { ...context, reach: -50 }).dx, 30))
})

test('a spyhop stands the orca up with its head out, then lays it back down', () => {
  const hold = movePose('spyhop', 0.5, context)
  assert.ok(Math.abs(hold.angle + Math.PI / 2) < 0.1)
  // Its middle stops just under the surface, so the head is above it.
  assert.ok(Math.abs(hold.dy + context.depth - 0.12 * context.length) < 3)
  assert.equal(hold.beat, 1)
  const end = movePose('spyhop', 1, context)
  assert.ok(near(end.dx, 0) && near(end.dy, 0) && near(end.angle, 0))
})

test('a lobtail whacks the surface three times with the flukes', () => {
  const beats = new Set<number>()
  for (let p = 0; p <= 1; p += 0.01) {
    const pose = movePose('slap', p, context)
    beats.add(pose.beat)
    assert.ok(pose.angle >= 0)
  }
  assert.deepEqual([...beats].sort(), [0, 1, 2, 3])
  assert.equal(movePose('slap', 0.5, context).at, -0.45)
  assert.ok(near(movePose('slap', 1, context).angle, 0))
})

test('the tail beat leaves the shoulders still and swings the flukes', () => {
  assert.equal(tailWave(0, 1, 10), 0)
  let widest = 0
  for (let phase = 0; phase < 7; phase += 0.1) {
    widest = Math.max(widest, Math.abs(tailWave(1, phase, 10)))
  }
  assert.ok(widest > 9.9 && widest <= 10)
})
