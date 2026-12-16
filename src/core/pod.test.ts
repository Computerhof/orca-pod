import { assert, test } from 'orca/testing'
import {
  agentKey,
  contentFor,
  emptyPod,
  listAgents,
  only,
  projectIn,
  projectsOf,
  reduce,
  snapshot,
  summarize
} from './pod'
import type { Agent } from './types'

function agent(key: string, over: Partial<Agent> = {}): Agent {
  return {
    key,
    workspaceId: 'w1',
    workspaceName: 'shop',
    title: key,
    kind: 'claude',
    state: 'working',
    outcome: null,
    stateStartedAt: 1000,
    sessionId: null,
    ...over
  }
}

test('a terminal id names the pane before the pane key does', () => {
  assert.equal(agentKey({ terminalId: 't1', paneKey: 'p1' }), 't:t1')
  assert.equal(agentKey({ paneKey: 'p1' }), 'p:p1')
  assert.equal(agentKey({}), null)
})

test('a full listing replaces the pod', () => {
  const before = reduce(emptyPod, { type: 'synced', agents: [agent('a'), agent('b')] })
  const after = reduce(before, { type: 'synced', agents: [agent('b'), agent('c')] })
  assert.deepEqual(Object.keys(after.agents).sort(), ['b', 'c'])
})

test('a workspace listing replaces only that workspace', () => {
  const before = reduce(emptyPod, {
    type: 'synced',
    agents: [agent('a'), agent('b', { workspaceId: 'w2' })]
  })
  const after = reduce(before, { type: 'workspaceSynced', workspaceId: 'w1', agents: [agent('c')] })
  assert.deepEqual(Object.keys(after.agents).sort(), ['b', 'c'])
})

test('a status change keeps what the event does not know', () => {
  const before = reduce(emptyPod, { type: 'synced', agents: [agent('a', { sessionId: 's1' })] })
  const after = reduce(before, {
    type: 'agentChanged',
    agent: { key: 'a', state: 'blocked', stateStartedAt: 2000 }
  })
  assert.deepEqual(after.agents.a, agent('a', { state: 'blocked', stateStartedAt: 2000, sessionId: 's1' }))
})

test('a status change for a stranger adds an orca whose kind is not known yet', () => {
  const after = reduce(emptyPod, {
    type: 'agentChanged',
    agent: { key: 'p:x', state: 'working', stateStartedAt: 5, workspaceId: 'w9' }
  })
  assert.equal(after.agents['p:x']?.kind, null)
  assert.equal(after.agents['p:x']?.workspaceId, 'w9')
})

test('an outcome lasts only as long as its done', () => {
  let pod = reduce(emptyPod, { type: 'synced', agents: [agent('a')] })
  pod = reduce(pod, {
    type: 'agentChanged',
    agent: { key: 'a', state: 'done', stateStartedAt: 2, outcome: 'failure' }
  })
  assert.equal(pod.agents.a?.outcome, 'failure')
  pod = reduce(pod, { type: 'agentChanged', agent: { key: 'a', state: 'working', stateStartedAt: 3 } })
  assert.equal(pod.agents.a?.outcome, null)
})

test('a removed workspace takes its family along', () => {
  const before = reduce(emptyPod, {
    type: 'synced',
    agents: [agent('a'), agent('b', { workspaceId: 'w2' })]
  })
  const after = reduce(before, { type: 'workspaceRemoved', workspaceId: 'w1' })
  assert.deepEqual(Object.keys(after.agents), ['b'])
  assert.equal(reduce(after, { type: 'workspaceRemoved', workspaceId: 'nope' }), after)
})

test('families swim together in the listing', () => {
  const pod = reduce(emptyPod, {
    type: 'synced',
    agents: [agent('c', { workspaceId: 'w2' }), agent('b'), agent('a', { workspaceId: 'w2' })]
  })
  assert.deepEqual(
    listAgents(pod).map((a) => a.key),
    ['b', 'a', 'c']
  )
})

test('the summary counts each orca once', () => {
  const pod = reduce(emptyPod, {
    type: 'synced',
    agents: [
      agent('a'),
      agent('b', { state: 'blocked' }),
      agent('c', { state: 'waiting', workspaceId: 'w2' }),
      agent('d', { state: 'done', outcome: 'success', workspaceId: 'w2' }),
      agent('e', { state: 'done', outcome: 'failure', workspaceId: null }),
      agent('f', { state: 'done', outcome: 'cancellation' }),
      agent('g', { state: 'done' })
    ]
  })
  assert.deepEqual(summarize(pod), {
    total: 7,
    working: 1,
    blocked: 2,
    succeeded: 1,
    failed: 1,
    ended: 2,
    workspaces: 2
  })
  assert.equal(snapshot(pod).agents.length, 7)
})

test('a tab can show one project alone, counted anew', () => {
  const agent = (key: string, workspaceId: string, state: 'working' | 'done') => ({
    key,
    workspaceId,
    workspaceName: workspaceId,
    title: key,
    kind: 'claude',
    state,
    outcome: null,
    stateStartedAt: 0,
    sessionId: null
  })
  const state = { agents: { a: agent('a', 'w1', 'working'), b: agent('b', 'w2', 'working'), c: agent('c', 'w3', 'done') } }
  const pod = snapshot(state, { w1: 'shop', w2: 'api', w3: 'shop' })
  assert.deepEqual(projectsOf(pod), ['api', 'shop'])
  const shop = only(pod, 'shop')
  assert.deepEqual(shop.agents.map((each) => each.key), ['a', 'c'])
  assert.equal(shop.summary.total, 2)
  assert.equal(shop.summary.working, 1)
  assert.equal(shop.summary.workspaces, 2)
  // No project, or one nobody knows: the whole pod.
  assert.equal(only(pod, null), pod)
  assert.equal(only(pod, 'gone'), pod)
})

test('a .pod file names its project, and anything else means all of them', () => {
  assert.equal(projectIn('{"project":"shop"}'), 'shop')
  assert.equal(projectIn(contentFor('shop')), 'shop')
  assert.equal(projectIn(contentFor(null)), null)
  assert.equal(projectIn(''), null)
  assert.equal(projectIn('{}'), null)
  assert.equal(projectIn('not json'), null)
  assert.equal(projectIn('{"project": 5}'), null)
})
