import { assert, test } from 'orca/testing'
import { MAX_SAYING, sayingFor, sayingsOf, type Mood } from './sayings'

const MOODS: Mood[] = [
  'working', 'eager', 'asking', 'impatient', 'finished', 'dozing', 'failed', 'cheer', 'ouch', 'boat', 'seal', 'jelly', 'helping'
]

test('every mood has lines in both languages, short enough for a thought bubble', () => {
  for (const lang of ['de', 'en'] as const) {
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
