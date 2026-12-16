import { assert, test } from 'orca/testing'
import { daylight, daylightStep, hourOf, isWinter, occasionOf, sunAt } from './daylight'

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

test('days are long in summer and short in winter, the other way round down south', () => {
  const june = new Date(2026, 5, 21)
  const december = new Date(2026, 11, 21)
  const length = (date: Date, latitude: number) => {
    const sun = sunAt(date, latitude)
    return sun.set - sun.rise
  }
  // Central Europe: about sixteen hours in June, about eight in December.
  assert.ok(Math.abs(length(june, 48) - 15.9) < 0.4)
  assert.ok(Math.abs(length(december, 48) - 8.1) < 0.4)
  assert.ok(length(june, -34) < length(december, -34))
  // The equator barely notices the seasons; the poles keep a dawn and a dusk.
  assert.ok(Math.abs(length(june, 0) - 12) < 0.1)
  assert.equal(length(june, 80), 22)
  assert.equal(length(december, 80), 2)
  assert.ok(Math.abs(length(june, Number.NaN) - 12) < 0.1)
  // A winter evening at seven is dark there, a summer one bright.
  assert.equal(daylight(19, sunAt(december, 48)).dark, 1)
  assert.equal(daylight(19, sunAt(june, 48)).dark, 0)
  assert.equal(daylight(19, sunAt(december, 48)).body.moon, true)
})

test('winter and the marked days follow the calendar', () => {
  assert.equal(isWinter(new Date(2026, 11, 16), 48), true)
  assert.equal(isWinter(new Date(2026, 6, 16), 48), false)
  assert.equal(isWinter(new Date(2026, 6, 16), -34), true)
  assert.equal(isWinter(new Date(2026, 11, 16), -34), false)
  assert.equal(occasionOf(new Date(2026, 11, 24, 12)), 'christmas')
  assert.equal(occasionOf(new Date(2026, 11, 27, 12)), null)
  assert.equal(occasionOf(new Date(2026, 11, 31, 12)), null)
  assert.equal(occasionOf(new Date(2026, 11, 31, 22)), 'newYear')
  assert.equal(occasionOf(new Date(2027, 0, 1, 1)), 'newYear')
  assert.equal(occasionOf(new Date(2027, 0, 1, 9)), null)
})
