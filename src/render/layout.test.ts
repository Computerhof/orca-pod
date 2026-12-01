import { assert, test } from 'orca/testing'
import { frameRate, homes, orcaLength, WATERLINE } from './layout'

const box = { width: 450, height: 800 }

test('nothing to see or nothing moving costs no frames', () => {
  assert.equal(frameRate({ motion: 'full', visible: false, count: 5, busy: 2 }), 0)
  assert.equal(frameRate({ motion: 'off', visible: true, count: 5, busy: 2 }), 0)
  assert.equal(frameRate({ motion: 'full', visible: true, count: 0, busy: 0 }), 0)
})

test('only a breach or a move gets the full rate', () => {
  assert.equal(frameRate({ motion: 'full', visible: true, count: 5, busy: 0 }), 12)
  assert.equal(frameRate({ motion: 'full', visible: true, count: 5, busy: 1 }), 30)
  assert.equal(frameRate({ motion: 'calm', visible: true, count: 5, busy: 0 }), 6)
  assert.equal(frameRate({ motion: 'calm', visible: true, count: 5, busy: 1 }), 12)
})

test('a large pod gets smaller orcas, within limits', () => {
  assert.ok(orcaLength(box, 12) < orcaLength(box, 3))
  assert.ok(orcaLength(box, 60) >= 64 * 0.6 - 1)
  assert.ok(orcaLength({ width: 2000, height: 2000 }, 1) <= 170)
})

test('every orca gets a home in its zone, under the waterline', () => {
  const items = [
    { key: 'a', zone: 'surface' as const },
    { key: 'b', zone: 'mid' as const },
    { key: 'c', zone: 'mid' as const },
    { key: 'd', zone: 'glass' as const },
    { key: 'e', zone: 'floor' as const }
  ]
  const spots = homes(items, box, 150)
  assert.equal(spots.size, 5)
  for (const spot of spots.values()) {
    assert.ok(spot.y > box.height * WATERLINE)
    assert.ok(spot.x > 0 && spot.x < box.width)
  }
  assert.ok(spots.get('a')!.y < spots.get('b')!.y)
  assert.ok(spots.get('e')!.y > spots.get('c')!.y)
  // The glass is the left edge, where the orca's nose touches it.
  assert.equal(spots.get('d')!.x, 85)
})

test('resting orcas lie side by side at the surface, the next row below', () => {
  const items = ['a', 'b', 'c', 'd'].map((key) => ({ key, zone: 'surface' as const }))
  const spots = homes(items, box, 150)
  // 450 wide holds two orcas of 150 side by side.
  assert.equal(spots.get('a')!.y, spots.get('b')!.y)
  assert.ok(spots.get('a')!.x < spots.get('b')!.x)
  assert.ok(spots.get('c')!.y > spots.get('a')!.y)
  // The fin is out: the middle of the body lies just under the waterline.
  assert.ok(spots.get('a')!.y - box.height * WATERLINE < 150 * 0.2)
})

test('orcas of one zone never share a depth', () => {
  const items = ['a', 'b', 'c', 'd'].map((key) => ({ key, zone: 'mid' as const }))
  const depths = [...homes(items, box, 150).values()].map((spot) => Math.round(spot.y))
  assert.equal(new Set(depths).size, 4)
})

test('a family keeps together: side by side at rest, on one side when hunting', () => {
  const rest = [
    { key: 'a', zone: 'surface' as const, family: 'shop' },
    { key: 'b', zone: 'surface' as const, family: 'blog' },
    { key: 'c', zone: 'surface' as const, family: 'shop' }
  ]
  const wide = { width: 900, height: 400 }
  const row = homes(rest, wide, 100)
  // The second shop orca lies next to the first, the blog orca after them.
  assert.ok(row.get('a')!.x < row.get('c')!.x)
  assert.ok(row.get('c')!.x < row.get('b')!.x)

  const hunt = ['shop', 'blog', 'shop', 'blog'].map((family, index) => ({
    key: String(index),
    zone: 'mid' as const,
    family
  }))
  const spots = homes(hunt, wide, 100)
  const half = wide.width / 2
  assert.ok(spots.get('0')!.x < half && spots.get('2')!.x < half)
  assert.ok(spots.get('1')!.x > half && spots.get('3')!.x > half)
  // Neighbours in depth too.
  assert.ok(spots.get('2')!.y < spots.get('1')!.y)

  // One family alone, or nobody with a family, still uses both sides.
  const alone = homes(
    hunt.map((item) => ({ ...item, family: 'shop' })),
    wide,
    100
  )
  assert.ok(alone.get('0')!.x < half && alone.get('1')!.x > half)
  const loners = homes(
    hunt.map(({ key, zone }) => ({ key, zone })),
    wide,
    100
  )
  assert.ok(loners.get('0')!.x < half && loners.get('1')!.x > half)
})
