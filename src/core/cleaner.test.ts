import { assert, test } from 'orca/testing'
import { FORGOTTEN_AFTER, inspect, STALE_AFTER, STUCK_AFTER } from './cleaner'
import type { Agent } from './types'

function agent(key: string, patch: Partial<Agent>): Agent {
  return {
    key,
    workspaceId: 'w',
    workspaceName: 'shop',
    title: key,
    kind: 'claude',
    state: 'working',
    outcome: null,
    stateStartedAt: 0,
    sessionId: null,
    ...patch
  }
}

test('a pod where nothing lasted long has nothing to tidy', () => {
  const pod = [
    agent('a', { state: 'waiting' }),
    agent('b', {}),
    agent('c', { state: 'done', outcome: 'success' })
  ]
  assert.deepEqual(inspect(pod, FORGOTTEN_AFTER - 1), [])
})

test('a long question, a long hunt and an old finish are found, the question first', () => {
  const now = STALE_AFTER + 10
  const pod = [
    agent('old', { state: 'done', outcome: 'success', stateStartedAt: 5 }),
    agent('hunter', { stateStartedAt: now - STUCK_AFTER }),
    agent('asker', { state: 'blocked', stateStartedAt: now - FORGOTTEN_AFTER }),
    agent('fresh', { state: 'waiting', stateStartedAt: now - 1000 })
  ]
  const found = inspect(pod, now)
  assert.deepEqual(
    found.map((f) => [f.kind, f.key]),
    [
      ['forgotten', 'asker'],
      ['stuck', 'hunter'],
      ['stale', 'old']
    ]
  )
  assert.equal(found[2]?.since, 5)
})

test('a helper that finished is not something to tidy', () => {
  const pod = [agent('h', { state: 'done', helper: true })]
  assert.deepEqual(inspect(pod, STALE_AFTER * 2), [])
})

test('what was waved away stays away until the agent changes state', () => {
  const pod = [agent('a', { state: 'waiting' })]
  const [finding] = inspect(pod, FORGOTTEN_AFTER)
  assert.ok(finding)
  assert.deepEqual(inspect(pod, FORGOTTEN_AFTER, new Set([finding.id])), [])
  // It asks again later: a new question, a new finding.
  const again = [agent('a', { state: 'waiting', stateStartedAt: 50 })]
  assert.equal(inspect(again, FORGOTTEN_AFTER + 50, new Set([finding.id])).length, 1)
})
