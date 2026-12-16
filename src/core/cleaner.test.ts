import { assert, test } from 'orca/testing'
import {
  FORGOTTEN_AFTER,
  inspect,
  inspectSystem,
  inspectVersions,
  inspectWorkspaces,
  mainCheckouts,
  parseVersion,
  pending,
  quitFor,
  restartable,
  sessionOf,
  STALE_AFTER,
  STUCK_AFTER
} from './cleaner'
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

const GB = 1024 ** 3

test('a pod where nothing lasted long has nothing to tidy', () => {
  const pod = [
    agent('a', { state: 'waiting' }),
    agent('b', {}),
    agent('c', { state: 'done', outcome: 'success' })
  ]
  assert.deepEqual(inspect(pod, STUCK_AFTER - 1), [])
})

test('a long question, a silent hunter and an old finish are found, the question first', () => {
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

test('a hunter that was heard from lately is not stuck, however long it has worked', () => {
  const now = 10 * STUCK_AFTER
  const pod = [agent('busy', {}), agent('silent', {}), agent('unknown', {})]
  const seen = {
    from: now - STUCK_AFTER + 1,
    at: new Map([
      ['busy', now - 1000],
      ['silent', now - STUCK_AFTER]
    ])
  }
  const found = inspect(pod, now, seen)
  // `unknown` was never heard, but the worker has not listened long enough to say it hangs.
  assert.deepEqual(
    found.map((f) => f.key),
    ['silent']
  )
  assert.equal(found[0]?.since, now - STUCK_AFTER)
})

test('a helper that finished is not something to tidy', () => {
  const pod = [agent('h', { state: 'done', helper: true })]
  assert.deepEqual(inspect(pod, STALE_AFTER * 2), [])
})

test('the machine is short when little memory or disk is left', () => {
  const fine = { memFree: 8 * GB, memTotal: 32 * GB, diskFree: 200 * GB, diskTotal: 1000 * GB }
  assert.deepEqual(inspectSystem(fine, 0), [])
  const short = inspectSystem({ ...fine, memFree: 1 * GB, diskFree: 9 * GB }, 0)
  assert.deepEqual(
    short.map((f) => [f.kind, f.key, f.free]),
    [
      ['memory', null, 1 * GB],
      ['disk', null, 9 * GB]
    ]
  )
  // The share is the person's to choose.
  assert.equal(inspectSystem({ ...fine, memFree: 3 * GB }, 0).length, 0)
  assert.equal(inspectSystem({ ...fine, memFree: 3 * GB }, 0, 0.1).length, 1)
  // A small disk that is nearly full by share.
  assert.equal(inspectSystem({ ...fine, diskFree: 40 * GB }, 0).length, 1)
  // A probe that could not read a value says nothing about it.
  assert.deepEqual(inspectSystem({ memFree: 0, memTotal: 0, diskFree: 0, diskTotal: 0 }, 0), [])
})

test('what was waved away stays away until the agent changes state', () => {
  const pod = [agent('a', { state: 'waiting' })]
  const found = inspect(pod, FORGOTTEN_AFTER)
  assert.equal(found.length, 1)
  assert.deepEqual(pending(found, new Set([found[0]!.id])), [])
  // It asks again later: a new question, a new finding.
  const again = inspect([agent('a', { state: 'waiting', stateStartedAt: 50 })], FORGOTTEN_AFTER + 50)
  assert.equal(pending(again, new Set([found[0]!.id])).length, 1)
  // The machine comes before the agents.
  const mixed = pending([...found, ...inspectSystem({ memFree: 1, memTotal: 100, diskFree: 0, diskTotal: 0 }, 0)], new Set())
  assert.equal(mixed[0]?.kind, 'memory')
})

test('a session older than its program wants a restart, once it is at rest', () => {
  assert.equal(parseVersion('2.1.346 (Claude Code)'), '2.1.346')
  assert.equal(parseVersion('codex-cli 0.98.0-beta.1\n'), '0.98.0-beta.1')
  assert.equal(parseVersion('no version here'), null)

  const idle = agent('idle', { state: 'done', sessionId: 's1' })
  const busy = agent('busy', { sessionId: 's2' })
  const fresh = agent('fresh', { state: 'done', sessionId: 's3' })
  const other = agent('other', { state: 'done', kind: 'codex', sessionId: 's4' })
  const began = new Map([
    [sessionOf(idle), '2.1.300'],
    [sessionOf(busy), '2.1.300'],
    [sessionOf(fresh), '2.1.346'],
    [sessionOf(other), '0.9.0']
  ])
  const installed = new Map([['claude', '2.1.346']])
  const found = inspectVersions([idle, busy, fresh, other], began, installed, 7)
  assert.deepEqual(
    found.map((f) => [f.kind, f.key, f.runs, f.installed]),
    [['outdated', 'idle', '2.1.300', '2.1.346']]
  )
  // Restarted in the same terminal: a new session, nothing known against it.
  const restarted = { ...idle, sessionId: 's9' }
  assert.deepEqual(inspectVersions([restarted], began, installed, 7), [])
})

test('the fish restarts only what it knows how to end and can take up again', () => {
  assert.equal(quitFor('claude'), '/exit')
  assert.equal(quitFor('codex'), '/quit')
  assert.equal(quitFor('Gemini'), '/quit')
  assert.equal(quitFor('qwen-code'), '/quit')
  assert.equal(quitFor('copilot'), '/exit')
  // A program nobody has checked is left alone.
  assert.equal(quitFor('opencode'), null)
  assert.equal(quitFor(null), null)
  const idle = agent('t:1', { state: 'done', sessionId: 's1' })
  assert.equal(restartable(idle), true)
  assert.equal(restartable({ ...idle, state: 'working' }), false)
  assert.equal(restartable({ ...idle, sessionId: null }), false)
  assert.equal(restartable({ ...idle, kind: 'codex' }), true)
  assert.equal(restartable({ ...idle, kind: 'opencode' }), false)
  assert.equal(restartable({ ...idle, key: 'h:w:1' }), false)
})

test('a project folder is its main checkout, however Orca spells the path', () => {
  const isMain = mainCheckouts([
    { path: 'C:\\Users\\me\\shop', hostId: 'local' },
    { path: '/srv/api/', hostId: 'ssh:box' }
  ])
  assert.equal(isMain({ path: 'c:/users/me/shop', hostId: null }), true)
  assert.equal(isMain({ path: 'C:/Users/me/worktrees/shop/fix', hostId: 'local' }), false)
  assert.equal(isMain({ path: '/srv/api', hostId: 'ssh:box' }), true)
  // The same path on another machine is another folder; case matters off Windows.
  assert.equal(isMain({ path: '/srv/api', hostId: 'local' }), false)
  assert.equal(isMain({ path: '/srv/API', hostId: 'ssh:box' }), false)
})

test('worktrees nobody touched for a month are one finding, the oldest named first', () => {
  const DAY = 86_400_000
  const now = 100 * DAY
  const row = (name: string, days: number | null, patch = {}) => ({
    kind: 'worktree',
    name,
    terminalCount: 0,
    lastActivityAt: days === null ? null : now - days * DAY,
    ...patch
  })
  const rows = [
    row('recent', 3),
    row('old', 40),
    row('older', 90),
    row('unknown', null),
    row('open', 60, { terminalCount: 1 }),
    row('notes', 80, { kind: 'folder' }),
    row('home', 200, { main: true })
  ]
  const found = inspectWorkspaces(rows, now)
  assert.equal(found.length, 1)
  assert.equal(found[0]?.kind, 'dormant')
  assert.equal(found[0]?.count, 2)
  assert.deepEqual(found[0]?.names, ['older', 'old'])
  assert.equal(found[0]?.since, now - 90 * DAY)
  assert.deepEqual(inspectWorkspaces([row('recent', 3)], now), [])
})
