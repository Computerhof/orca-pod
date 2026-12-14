import { assert, test } from 'orca/testing'
import { daylight, daylightStep, hourOf } from './daylight'

test('noon is bright, midnight dark, and the edges of the day are warm', () => {
  const noon = daylight(12)
  assert.equal(noon.dark, 0)
  assert.equal(noon.warm, 0)
  assert.equal(noon.body.moon, false)
  const midnight = daylight(0)
  assert.equal(midnight.dark, 1)
  assert.equal(midnight.warm, 0)
  assert.equal(midnight.body.moon, true)
  assert.equal(daylight(6.5).warm, 1)
  assert.equal(daylight(19.5).warm, 1)
  // Dusk: no longer day, not yet night.
  const dusk = daylight(20)
  assert.ok(dusk.dark > 0 && dusk.dark < 1)
  assert.ok(dusk.warm > 0)
  assert.equal(daylight(24).dark, daylight(0).dark)
})

test('the sun crosses the sky by day and the moon by night, highest halfway', () => {
  assert.ok(daylight(8).body.across < daylight(16).body.across)
  assert.ok(daylight(13).body.lift > daylight(8).body.lift)
  assert.ok(daylight(22).body.across < daylight(3).body.across)
  for (let hour = 0; hour < 24; hour += 0.5) {
    const { dark, warm, body } = daylight(hour)
    assert.ok(dark >= 0 && dark <= 1 && warm >= 0 && warm <= 1)
    assert.ok(body.across >= 0 && body.across <= 1 && body.lift >= 0 && body.lift <= 1.0001)
  }
})

test('the sky is repainted every quarter of an hour, no more', () => {
  const at = (hours: number, minutes: number) => new Date(2026, 0, 1, hours, minutes)
  assert.equal(daylightStep(at(14, 31)), daylightStep(at(14, 44)))
  assert.notEqual(daylightStep(at(14, 44)), daylightStep(at(14, 45)))
  assert.equal(hourOf(at(14, 30)), 14.5)
})
