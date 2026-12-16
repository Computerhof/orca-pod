import { assert, test } from 'orca/testing'
import {
  appetite,
  asksForUpdate,
  girthOf,
  LEAN,
  STUFFED,
  glimpseOf,
  LOST_FOR,
  lostBetween,
  MAX_GIRTH,
  MAX_LOST,
  rememberLost,
  stillLost
} from './extras'
import type { Agent } from './types'

const agent = (key: string, patch: Partial<Agent> = {}): Agent => ({
  key,
  workspaceId: 'w1',
  workspaceName: 'shop',
  title: key,
  kind: 'claude',
  state: 'working',
  outcome: null,
  stateStartedAt: 0,
  sessionId: `s-${key}`,
  ...patch
})
const row = (sessionId: string, totalTokens: number, updatedAt = 0, running = false) => ({
  sessionId,
  agent: 'claude',
  workspaceId: 'w1',
  updatedAt,
  totalTokens,
  running
})

test('an orca grows round with its tokens, within limits', () => {
  assert.equal(girthOf(undefined), 1)
  assert.equal(girthOf(50_000), 1)
  assert.equal(girthOf(LEAN), 1)
  const middling = girthOf(Math.sqrt(LEAN * STUFFED))
  assert.ok(middling > 1.1 && middling < 1.2, String(middling))
  assert.equal(girthOf(STUFFED), MAX_GIRTH)
  assert.equal(girthOf(STUFFED * 50), MAX_GIRTH)
  assert.equal(girthOf(Number.NaN), 1)
})

test('tokens are matched to agents by session, and the day sums what was touched today', () => {
  const eaten = appetite(
    [agent('a'), agent('b'), agent('c', { sessionId: null })],
    [row('s-a', 1000, 500), row('s-x', 300, 600), row('s-old', 9000, 10)],
    100
  )
  assert.deepEqual(eaten.tokens, { a: 1000 })
  assert.equal(eaten.today, 1300)
})

test('an agent that vanishes at work is remembered; one at rest, a helper or a moved session is not', () => {
  const before = {
    agents: {
      a: agent('a'),
      b: agent('b', { state: 'done' }),
      c: agent('c', { helper: true }),
      d: agent('d'),
      e: agent('e', { sessionId: null })
    }
  }
  // d's session lives on under another key (a restart): not lost.
  const after = { agents: { z: agent('z', { sessionId: 's-d' }) } }
  const lost = lostBetween(before, after, 1000)
  assert.deepEqual(lost.map((each) => each.sessionId), ['s-a'])
  assert.equal(lost[0]?.name, 'a')
  const many = Array.from({ length: 12 }, (_, i) => ({ ...lost[0]!, sessionId: `s${i}`, at: i }))
  const kept = rememberLost(many, [{ ...lost[0]!, sessionId: 's3', at: 99 }])
  assert.equal(kept.length, MAX_LOST)
  assert.equal(kept[0]?.sessionId, 's3')
})

test('a lost session is offered only while the history says it is not running', () => {
  const lost = [
    { sessionId: 's1', kind: 'claude', workspaceId: 'w1', name: 'one', at: 1000 },
    { sessionId: 's2', kind: 'claude', workspaceId: 'w1', name: 'two', at: 1000 },
    { sessionId: 's3', kind: 'claude', workspaceId: 'w1', name: 'three', at: 1000 },
    { sessionId: 's4', kind: 'claude', workspaceId: 'w1', name: 'four', at: 1000 }
  ]
  const sessions = [row('s1', 1), row('s2', 1, 0, true), row('s4', 1)]
  const offered = stillLost(lost, [agent('x', { sessionId: 's4' })], sessions, 2000)
  // s2 runs somewhere, s3 is unknown to the history, s4 is back in the pod.
  assert.deepEqual(offered.map((each) => each.sessionId), ['s1'])
  assert.deepEqual(stillLost(lost, [], sessions, 1000 + LOST_FOR), [])
})

test('a glimpse of the terminal names what the agent is at, the newest telling line first', () => {
  assert.equal(glimpseOf(['Running tests', 'Tests: 3 failed, 12 passed']), 'testsRed')
  assert.equal(glimpseOf(['Tests: 0 failed, 12 passed']), 'testsGreen')
  assert.equal(glimpseOf(['ℹ pass 97', '15 passing (2s)']), 'testsGreen')
  assert.equal(glimpseOf(['12 passed', 'npm install left-pad']), 'installing')
  assert.equal(glimpseOf(['[main 1a2b3c4] fix: typo']), 'committing')
  assert.equal(glimpseOf(['   Compiling serde v1.0']), 'building')
  assert.equal(glimpseOf(['TypeError: x is not a function']), 'erroring')
  assert.equal(glimpseOf(['rg "needle" src']), 'searching')
  assert.equal(glimpseOf(['thinking about lunch', '']), null)
  assert.equal(glimpseOf([]), null)
})

test('a program that asks for an update is recognised', () => {
  assert.equal(asksForUpdate(['', 'Update available! Run `claude update`']), true)
  assert.equal(asksForUpdate(['✗ Auto-update failed · Try claude doctor']), true)
  assert.equal(asksForUpdate(['A new version is available: 0.50.1']), true)
  assert.equal(asksForUpdate(['Updated 3 files', 'all up to date']), false)
})
