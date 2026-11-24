import { assert, test } from 'orca/testing'
import { DISTANT_AFTER, DOZING_AFTER, EAGER_AFTER, IMPATIENT_AFTER, behave, needsYou } from './behavior'
import { demoAgents } from './demo'
import { hash, identityKey, identityOf } from './identity'
import { UNKNOWN_VENDOR, vendorOf, vendorsOf } from './vendor'

// identity

test('the same agent always looks the same', () => {
  assert.deepEqual(identityOf('session-1'), identityOf('session-1'))
  assert.notDeepEqual(identityOf('session-1'), identityOf('session-2'))
})

test('a look stays inside what the sprite can draw', () => {
  for (let i = 0; i < 200; i += 1) {
    const look = identityOf(`agent-${i}`)
    assert.ok(look.size >= 0.85 && look.size <= 1.15)
    assert.ok(look.finHeight >= 0.8 && look.finHeight <= 1.3)
    assert.ok(look.finLean >= 0 && look.finLean < 1)
    assert.ok([0, 1, 2].includes(look.saddle))
    assert.ok([0, 1, 2].includes(look.eyePatch))
  }
})

test('the session names the animal when Orca reports one', () => {
  assert.equal(identityKey({ key: 't:1', sessionId: 's' }), 's')
  assert.equal(identityKey({ key: 't:1', sessionId: null }), 't:1')
  assert.equal(hash('orca'), hash('orca'))
})

// vendor

test('an agent kind maps to its vendor', () => {
  assert.equal(vendorOf('claude').label, 'Claude')
  assert.equal(vendorOf('Claude-Code').id, 'anthropic')
  assert.equal(vendorOf('codex').id, 'openai')
  assert.equal(vendorOf('gemini').id, 'google')
  assert.equal(vendorOf('deepseek').id, 'deepseek')
})

test('an unknown or missing kind gets the neutral vendor', () => {
  assert.deepEqual(vendorOf('opencode'), UNKNOWN_VENDOR)
  assert.deepEqual(vendorOf(null), UNKNOWN_VENDOR)
})

test('the legend lists each vendor once, in table order', () => {
  assert.deepEqual(
    vendorsOf(['codex', 'claude', null, 'claude', 'gemini']).map((v) => v.id),
    ['anthropic', 'openai', 'google', 'other']
  )
})

// behavior

const at = (state: 'working' | 'blocked' | 'waiting', ago: number) =>
  behave({ state, outcome: null, stateStartedAt: 0 }, ago)

test('working orcas hunt in the middle and grow eager', () => {
  assert.deepEqual(at('working', 0), {
    zone: 'mid',
    pose: 'hunt',
    entrance: null,
    bubble: null,
    intensity: 0.6
  })
  assert.equal(at('working', EAGER_AFTER).intensity, 1)
})

test('an agent with a question comes to the glass, calls and grows impatient', () => {
  // Orca reports an open question as `waiting`: that must never look like resting.
  assert.equal(at('waiting', 0).zone, 'glass')
  assert.equal(at('waiting', 0).pose, 'nudge')
  assert.equal(at('waiting', 0).entrance, 'call')
  assert.equal(at('waiting', 0).bubble, '?')
  assert.equal(at('waiting', IMPATIENT_AFTER).bubble, '?!')
  assert.equal(at('waiting', IMPATIENT_AFTER).intensity, 1)
})

test('a blocked agent needs you just the same', () => {
  assert.equal(at('blocked', 0).zone, 'glass')
  assert.equal(at('blocked', 0).entrance, 'call')
  assert.equal(at('blocked', 0).bubble, '!')
  assert.ok(needsYou({ state: 'blocked' }) && needsYou({ state: 'waiting' }))
  assert.ok(!needsYou({ state: 'working' }) && !needsYou({ state: 'done' }))
})

test('how an agent ended decides where the orca goes', () => {
  const done = (outcome: Parameters<typeof behave>[0]['outcome']) =>
    behave({ state: 'done', outcome, stateStartedAt: 0 }, 0)
  assert.equal(done('success').entrance, 'breach')
  assert.equal(done('failure').zone, 'floor')
  assert.equal(done('failure').entrance, 'sink')
  assert.equal(done('cancellation').entrance, 'shake')
  assert.equal(done('interruption').entrance, 'shake')
  // A turn that ended without a named outcome is a job done: it earns the jump too.
  assert.equal(done(null).entrance, 'breach')
  assert.equal(done('superseded').zone, 'surface')
})

test('a finished orca dozes off, then moves into the distance', () => {
  const after = (ago: number, outcome: 'success' | 'failure' | null = null) =>
    behave({ state: 'done', outcome, stateStartedAt: 0 }, ago)
  assert.equal(after(0).bubble, null)
  assert.equal(after(DOZING_AFTER).bubble, 'z')
  assert.equal(after(DISTANT_AFTER).zone, 'back')
  assert.equal(after(DISTANT_AFTER).entrance, null)
  assert.equal(after(DISTANT_AFTER, 'failure').zone, 'back')
})

test('a clock that runs behind never makes time negative', () => {
  assert.equal(behave({ state: 'working', outcome: null, stateStartedAt: 100 }, 0).intensity, 0.6)
})

// demo

test('the demo pod shows every state and several vendors', () => {
  const agents = demoAgents(1_000_000)
  assert.deepEqual([...new Set(agents.map((a) => a.state))].sort(), ['blocked', 'done', 'waiting', 'working'])
  assert.ok(vendorsOf(agents.map((a) => a.kind)).length >= 4)
  assert.equal(new Set(agents.map((a) => a.key)).size, agents.length)
})
