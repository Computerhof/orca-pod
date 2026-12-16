import { assert, test } from 'orca/testing'
import { MAX_SAYING, sayingFor, sayingsOf, timedOf, type Mood } from './sayings'
import { daypartOf } from './daylight'
import { LANGS } from '../i18n'

const MOODS: Mood[] = [
  'working', 'eager', 'asking', 'impatient', 'finished', 'dozing', 'failed', 'cheer', 'ouch', 'boat', 'seal', 'jelly', 'turtle', 'helping',
  'testsRed', 'testsGreen', 'erroring', 'committing', 'installing', 'building', 'searching'
]

test('every mood has lines in every language, short enough for a thought bubble', () => {
  for (const lang of LANGS) {
    const sayings = sayingsOf(lang)
    assert.deepEqual(Object.keys(sayings).sort(), [...MOODS].sort())
    for (const mood of MOODS) {
      assert.ok(sayings[mood].length >= 3, `${lang} ${mood}`)
      for (const line of sayings[mood]) {
        assert.ok(line.length > 0 && line.length <= MAX_SAYING, `${lang} ${mood}: ${line}`)
      }
      assert.equal(new Set(sayings[mood]).size, sayings[mood].length)
    }
  }
})

test('a pick from 0 to 1 reaches every line and never falls outside', () => {
  const sayings = sayingsOf('de')
  const lines = sayings.cheer
  assert.equal(sayingFor(sayings, 'cheer', 0), lines[0])
  assert.equal(sayingFor(sayings, 'cheer', 0.9999), lines[lines.length - 1])
  assert.equal(sayingFor(sayings, 'cheer', 1), lines[lines.length - 1])
  assert.equal(sayingFor(sayings, 'cheer', -1), lines[0])
  const seen = new Set<string | null>()
  for (let pick = 0; pick < 1; pick += 0.01) {
    seen.add(sayingFor(sayings, 'cheer', pick))
  }
  assert.equal(seen.size, lines.length)
})

test('lines for the morning, the evening and the night join the mood they belong to', () => {
  for (const lang of LANGS) {
    const sayings = sayingsOf(lang)
    const timed = timedOf(lang)
    for (const part of ['morning', 'evening', 'night'] as const) {
      for (const [mood, lines] of Object.entries(timed[part])) {
        assert.ok(MOODS.includes(mood as Mood), `${lang} ${part} ${mood}`)
        for (const line of lines) {
          assert.ok(line.length > 0 && line.length <= MAX_SAYING, `${lang} ${part}: ${line}`)
          assert.ok(!sayings[mood as Mood].includes(line), `${lang} ${part}: ${line} twice`)
        }
      }
    }
    const night = timed.night.working!
    assert.equal(sayingFor(sayings, 'working', 0, night), sayings.working[0])
    assert.equal(sayingFor(sayings, 'working', 0.9999, night), night[night.length - 1])
    // Without them the mood's own lines are all there is.
    assert.ok(sayings.working.includes(sayingFor(sayings, 'working', 0.9999)!))
  }
})

test('the part of the day follows sunrise and sunset', () => {
  const sun = { rise: 6, set: 20 }
  assert.equal(daypartOf(3, sun), 'night')
  assert.equal(daypartOf(5.75, sun), 'morning')
  assert.equal(daypartOf(8, sun), 'morning')
  assert.equal(daypartOf(12, sun), null)
  assert.equal(daypartOf(19, sun), 'evening')
  assert.equal(daypartOf(20.5, sun), 'evening')
  assert.equal(daypartOf(22, sun), 'night')
  // A short winter day: evening comes in the afternoon.
  assert.equal(daypartOf(15.5, { rise: 8, set: 16 }), 'evening')
})
