// Runs src/worker.ts's activate(orca) with the orca object Orca passes, over a mock host.
import { assert, hostError, mockHost, mountWorker, test } from 'orca/testing'
import type { PodSnapshot } from './core/types'
import * as main from './worker'

const EVENTS = ['agent.status.changed', 'workspace.changed', 'workspace.created', 'workspace.removed']
main.TIMING.delayMs = 20
main.TIMING.minGapMs = 0
// No test asks a real program for its version.
main.PROBE.version = async () => null
const settle = () => new Promise((resolve) => setTimeout(resolve, main.TIMING.delayMs + 80))

function host(over: { settings?: Record<string, boolean>; agents?: unknown[] } = {}) {
  return mockHost({
    settings: over.settings ?? {},
    results: {
      'workspace.list': {
        workspaces: [
          {
            id: 'w1',
            kind: 'worktree',
            name: 'shop',
            path: '/shop',
            branch: 'main',
            hostId: 'local',
            status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: null }
          },
          {
            id: 'w2',
            kind: 'worktree',
            name: 'empty',
            path: '/empty',
            branch: 'main',
            hostId: 'local',
            status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: null }
          }
        ],
        truncated: false
      },
      'agents.list': {
        agents: over.agents ?? [
          { terminalId: 't1', title: 'api-tests', agent: 'claude', state: 'working', stateStartedAt: 10 }
        ]
      },
      'statusBar.update': { ok: true }
    }
  })
}

test('lists every workspace with terminals and answers a view', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const pod = (await worker.request('pod.get', { locale: 'de-DE' })) as PodSnapshot
  assert.equal(pod.agents.length, 1)
  assert.equal(pod.agents[0]?.key, 't:t1')
  assert.equal(pod.agents[0]?.workspaceName, 'shop')
  assert.equal(pod.agents[0]?.kind, 'claude')
  // The workspace without terminals is never listed.
  assert.deepEqual(
    mock.callsOf('agents.list'),
    [{ workspaceId: 'w1' }]
  )
  assert.deepEqual(worker.refusals, [])
  await settle()
  await worker.deactivate()
})

test('a status change reaches open views and the status bar, in the view language', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  await worker.request('pod.get', { locale: 'de' })
  await worker.emit('agent.status.changed', {
    workspaceId: 'x',
    workspaceListId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'blocked',
    receivedAt: 50
  })
  const last = worker.posts.at(-1)
  assert.equal(last?.event, 'pod.changed')
  const pod = last?.payload as PodSnapshot
  assert.equal(pod.agents[0]?.state, 'blocked')
  assert.equal(pod.agents[0]?.kind, 'claude')
  assert.equal(pod.summary.blocked, 1)
  const bar = mock.callsOf('statusBar.update').at(-1) as { text: string; tone: string }
  assert.equal(bar.text, '1 wartet auf dich')
  assert.equal(bar.tone, 'warning')
  assert.deepEqual(worker.refusals, [])
  await settle()
  await worker.deactivate()
})

test('a stranger appears at once and a listing completes it', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const listingsBefore = mock.callsOf('agents.list').length
  await worker.emit('agent.status.changed', {
    workspaceId: 'x',
    workspaceListId: 'w1',
    paneKey: 'p9',
    state: 'working',
    receivedAt: 70
  })
  const pod = worker.posts.at(-1)?.payload as PodSnapshot
  assert.ok(pod.agents.some((agent) => agent.key === 'p:p9' && agent.kind === null))
  await settle()
  // One listing of that workspace, not of every workspace.
  assert.equal(mock.callsOf('agents.list').length, listingsBefore + 1)
  assert.equal(mock.callsOf('workspace.list').length, 1)
  await worker.deactivate()
})

test('says nothing when nothing a view can see has changed', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const same = {
    workspaceId: 'x',
    workspaceListId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'working' as const,
    receivedAt: 10,
    mainAgent: { state: 'working' as const, stateStartedAt: 10 }
  }
  await worker.emit('agent.status.changed', same)
  const posts = worker.posts.length
  const bars = mock.callsOf('statusBar.update').length
  await worker.emit('agent.status.changed', same)
  await worker.emit('agent.status.changed', same)
  assert.equal(worker.posts.length, posts)
  assert.equal(mock.callsOf('statusBar.update').length, bars)
  await settle()
  await worker.deactivate()
})

test('a focus move costs no listing; a closed terminal costs one', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const context = (terminals: string[]) => ({
    context: {
      workspaceId: 'w1',
      branch: 'main',
      displayName: 'shop',
      terminals: terminals.map((id) => ({ id }))
    }
  })
  const before = mock.callsOf('agents.list').length
  await worker.emit('workspace.changed', context(['t1', 't2']))
  await worker.emit('workspace.changed', context(['t2', 't1']))
  await settle()
  assert.equal(mock.callsOf('agents.list').length, before)
  await worker.emit('workspace.changed', context(['t1']))
  await settle()
  assert.equal(mock.callsOf('agents.list').length, before + 1)
  await worker.deactivate()
})

test('a removed workspace takes its orcas out of the pod', async () => {
  const worker = await mountWorker(main, { host: host(), events: EVENTS })
  await worker.emit('workspace.removed', {
    workspaceId: 'x',
    workspaceListId: 'w1',
    kind: 'worktree',
    path: '/shop'
  })
  assert.equal((worker.posts.at(-1)?.payload as PodSnapshot).agents.length, 0)
  await worker.deactivate()
})

test('the demo setting swaps in the made-up pod', async () => {
  const worker = await mountWorker(main, { host: host({ settings: { demo: true } }), events: EVENTS })
  const pod = (await worker.request('pod.get', {})) as PodSnapshot
  assert.equal(pod.agents.length, 11)
  assert.ok(pod.agents.every((agent) => agent.key.startsWith('demo:')))
  await settle()
  await worker.deactivate()
})

test('an agent with an open question turns the status bar amber', async () => {
  // Measured in Orca 1.4.272: Claude Code asking the user something is reported as `waiting`.
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  await worker.request('pod.get', { locale: 'en' })
  await worker.emit('agent.status.changed', {
    workspaceId: 'x',
    workspaceListId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'waiting',
    receivedAt: 50
  })
  const bar = mock.callsOf('statusBar.update').at(-1) as { text: string; tone: string }
  assert.equal(bar.text, '1 waiting for you')
  assert.equal(bar.tone, 'warning')
  await settle()
  await worker.deactivate()
})

test('a repeated status costs nothing, and a subagent keeps the pane working', async () => {
  const worker = await mountWorker(main, { host: host(), events: EVENTS })
  const event = {
    workspaceId: 'x',
    workspaceListId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'working' as const,
    receivedAt: 50,
    // The main agent is done, a subagent is not: the pane still works, with no outcome yet.
    mainAgent: { state: 'done' as const, outcome: 'success' as const, stateStartedAt: 40 }
  }
  await worker.emit('agent.status.changed', event)
  const posts = worker.posts.length
  const pod = worker.posts.at(-1)?.payload as PodSnapshot
  assert.equal(pod.agents[0]?.state, 'working')
  assert.equal(pod.agents[0]?.outcome, null)
  await worker.emit('agent.status.changed', { ...event, receivedAt: 60 })
  await worker.emit('agent.status.changed', { ...event, receivedAt: 70 })
  assert.equal(worker.posts.length, posts)
  await settle()
  await worker.deactivate()
})

test('a notification goes out once per call for help, and only when switched on', async () => {
  const ask = { workspaceId: 'x', workspaceListId: 'w1', paneKey: 'p1', terminalId: 't1', receivedAt: 50 }
  const quiet = host()
  const silent = await mountWorker(main, { host: quiet, events: EVENTS })
  await silent.emit('agent.status.changed', { ...ask, state: 'waiting' })
  assert.equal(quiet.callsOf('notifications.show').length, 0)
  await settle()
  await silent.deactivate()

  const mock = host({ settings: { notify: true } })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  await worker.emit('agent.status.changed', { ...ask, state: 'waiting' })
  await worker.emit('agent.status.changed', { ...ask, state: 'waiting', receivedAt: 60 })
  await worker.emit('agent.status.changed', { ...ask, state: 'blocked', receivedAt: 70 })
  assert.equal(mock.callsOf('notifications.show').length, 1)
  await settle()
  await worker.deactivate()
})

test('signs of life reach a watching view, sparingly, and nobody else', async () => {
  main.TIMING.pulseGapMs = 60
  const working = {
    workspaceId: 'x',
    workspaceListId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'working' as const,
    receivedAt: 50,
    mainAgent: { state: 'working' as const, stateStartedAt: 10 }
  }
  const pulses = (worker: { posts: readonly { event: string }[] }) =>
    worker.posts.filter((post) => post.event === 'pod.pulse').length

  // Nobody watches: the repeats are dropped.
  const alone = await mountWorker(main, { host: host(), events: EVENTS })
  await alone.emit('agent.status.changed', working)
  await alone.emit('agent.status.changed', working)
  assert.equal(pulses(alone), 0)
  await settle()
  await alone.deactivate()

  const worker = await mountWorker(main, { host: host(), events: EVENTS })
  await worker.request('pod.watch', {})
  await worker.emit('agent.status.changed', working)
  await worker.emit('agent.status.changed', working)
  await worker.emit('agent.status.changed', working)
  assert.equal(pulses(worker), 1)
  await new Promise((resolve) => setTimeout(resolve, 80))
  await worker.emit('agent.status.changed', working)
  assert.equal(pulses(worker), 2)
  await settle()
  await worker.deactivate()
})

test('a refused listing is asked again until Orca answers', async () => {
  main.TIMING.retryMs = 40
  const mock = host()
  const listing = { workspaces: [], truncated: false }
  mock.respond('workspace.list', hostError('unavailable', 'not now'))
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  assert.equal(mock.callsOf('agents.list').length, 0)
  mock.respond('workspace.list', {
    ...listing,
    workspaces: [
      {
        id: 'w1',
        kind: 'worktree',
        name: 'shop',
        path: '/shop',
        branch: 'main',
        hostId: 'local',
        status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: null }
      }
    ]
  })
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.deepEqual(mock.callsOf('agents.list'), [{ workspaceId: 'w1' }])
  assert.equal(((await worker.request('pod.get', {})) as PodSnapshot).agents.length, 1)
  main.TIMING.retryMs = 30_000
  await worker.deactivate()
})

test('a clicked orca takes you to its terminal, a made-up one nowhere', async () => {
  const mock = host()
  mock.respond('terminal.focus', { focused: true })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  assert.deepEqual(await worker.request('pod.focus', { key: 't:t1' }), { focused: true })
  assert.deepEqual(mock.callsOf('terminal.focus'), [{ terminalId: 't1' }])
  assert.deepEqual(await worker.request('pod.focus', { key: 'demo:1' }), { focused: false })
  assert.equal(mock.callsOf('terminal.focus').length, 1)
  assert.deepEqual(worker.refusals, [])
  await settle()
  await worker.deactivate()
})

test('a helper without a terminal is in the pod while it works, and gone when it is done', async () => {
  const workspace = (terminalCount: number, state: string) => ({
    workspaces: [
      {
        id: 'bot',
        kind: 'folder',
        name: 'triage',
        path: '/triage',
        branch: null,
        hostId: 'local',
        status: { state, unread: false, terminalCount, lastActivityAt: null }
      }
    ],
    truncated: false
  })
  const mock = host({
    agents: [{ terminalId: null, title: null, agent: 'claude', state: 'working', stateStartedAt: 10 }]
  })
  mock.respond('workspace.list', workspace(0, 'working'))
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  let pod = (await worker.request('pod.get', {})) as PodSnapshot
  assert.equal(pod.agents.length, 1)
  assert.equal(pod.agents[0]?.helper, true)
  assert.equal(pod.agents[0]?.workspaceName, 'triage')
  await settle()

  // It finishes: Orca says so with an event that names no terminal, and the listing drops it.
  mock.respond('agents.list', {
    agents: [{ terminalId: null, title: null, agent: 'claude', state: 'done', stateStartedAt: 20 }]
  })
  const listings = mock.callsOf('agents.list').length
  const event = {
    workspaceId: 'bot',
    workspaceListId: 'bot',
    paneKey: 'structured-agent-session-1',
    state: 'done' as const,
    receivedAt: 30
  }
  await worker.emit('agent.status.changed', event)
  await settle()
  pod = (await worker.request('pod.get', {})) as PodSnapshot
  assert.equal(pod.agents.length, 0)
  assert.equal(mock.callsOf('agents.list').length > listings, true)
  assert.deepEqual(worker.refusals, [])
  await settle()
  await worker.deactivate()
})

test('the cleaner fish reports a machine short of disk and starts a tidy-up chat on request', async () => {
  const GB = 1024 ** 3
  main.PROBE.read = async () => ({
    memFree: 16 * GB,
    memTotal: 32 * GB,
    diskFree: 4 * GB,
    diskTotal: 500 * GB
  })
  const launched: Parameters<typeof main.LAUNCH.run>[0][] = []
  main.LAUNCH.run = async (request) => {
    launched.push(request)
  }
  const mock = host()
  mock.respond('workspace.readContext', { workspaceId: 'w1', branch: 'main', displayName: 'shop', terminals: [] })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const care = (await worker.request('pod.care', {})) as {
    findings: { kind: string; key: string | null; free?: number }[]
    canTidy: boolean
  }
  // The hunter was listed a moment ago: the worker has not listened long enough to doubt it.
  assert.deepEqual(
    care.findings.map((finding) => [finding.kind, finding.key, finding.free]),
    [['disk', null, 4 * GB]]
  )
  assert.equal(care.canTidy, true)
  const tidy = (await worker.request('pod.tidy', { kind: 'disk' })) as { started: boolean }
  assert.equal(tidy.started, true)
  assert.equal(launched.length, 1)
  // No home of its own and none named: the focused workspace, with the mid-size model.
  assert.equal(launched[0]?.place.id, 'w1')
  assert.equal(launched[0]?.place.path, '/shop')
  assert.equal(launched[0]?.agent, 'claude')
  assert.equal(launched[0]?.model, 'sonnet')
  assert.ok(launched[0]?.prompt.includes('4.0 GB'))
  assert.ok(/nothing without my explicit consent/.test(launched[0]?.prompt ?? ''))
  // The plugin interface itself starts nothing.
  assert.deepEqual(mock.callsOf('agent.launch'), [])
  // A second click right after starts no second bot.
  const again = (await worker.request('pod.tidy', { kind: 'disk' })) as { started: boolean }
  assert.equal(again.started, true)
  assert.equal(launched.length, 1)
  main.TIMING.tidyGapMs = 0

  // A launch that fails is said, not hidden.
  main.LAUNCH.run = async () => {
    throw new Error('no cli')
  }
  const failed = (await worker.request('pod.tidy', { kind: 'disk' })) as { started: boolean }
  assert.equal(failed.started, false)
  main.TIMING.tidyGapMs = 60_000
  assert.deepEqual(worker.refusals, [])
  await settle()
  await worker.deactivate()
})

test('subagents that work on after their agent finished show as its crew', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const event = {
    workspaceId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'working' as const,
    receivedAt: 50,
    mainAgent: { state: 'done' as const, stateStartedAt: 40 }
  }
  await worker.emit('agent.status.changed', event)
  let pod = (await worker.request('pod.get', {})) as PodSnapshot
  assert.equal(pod.agents[0]?.state, 'working')
  assert.equal(pod.agents[0]?.crew, true)
  // The agent itself works again: no word on subagents any more.
  await worker.emit('agent.status.changed', {
    ...event,
    receivedAt: 60,
    mainAgent: { state: 'working' as const, stateStartedAt: 60 }
  })
  pod = (await worker.request('pod.get', {})) as PodSnapshot
  assert.equal(pod.agents[0]?.crew, undefined)
  await settle()
  await worker.deactivate()
})

test('an agent at rest whose program was updated since its session began is named', async () => {
  let version = '2.1.300'
  main.PROBE.version = async (kind) => (kind === 'claude' ? version : null)
  main.TIMING.versionsMs = 0
  const mock = host({
    agents: [{ terminalId: 't1', title: 'api-tests', agent: 'claude', state: 'done', stateStartedAt: 10, sessionId: 's1' }]
  })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  type Care = { findings: { kind: string; key: string | null; runs?: string; installed?: string }[] }
  const outdated = async () =>
    ((await worker.request('pod.care', {})) as Care).findings.filter((f) => f.kind === 'outdated')
  // First sight: the session began under what is installed now.
  assert.deepEqual(await outdated(), [])
  version = '2.1.346'
  assert.deepEqual(
    (await outdated()).map((f) => [f.key, f.runs, f.installed]),
    [['t:t1', '2.1.300', '2.1.346']]
  )
  // A click restarts it: ask the program to end, wait until it is gone, take the session up.
  const care = (await worker.request('pod.care', {})) as { findings: { kind: string; restart?: boolean }[] }
  assert.equal(care.findings.find((f) => f.kind === 'outdated')?.restart, true)
  main.TIMING.quitPollMs = 5
  mock.respond('terminal.focus', { focused: true })
  mock.respond('terminal.sendText', { accepted: true })
  mock.respond('agents.list', { agents: [] })
  mock.respond('agent.resume', { terminalId: 't2', started: true })
  const done = (await worker.request('pod.restart', { key: 't:t1' })) as { restarted: boolean }
  assert.equal(done.restarted, true)
  assert.deepEqual(mock.callsOf('terminal.sendText'), [{ terminalId: 't1', text: '/exit', enter: true }])
  assert.deepEqual(mock.callsOf('agent.resume'), [{ workspaceId: 'w1', agent: 'claude', sessionId: 's1' }])
  assert.deepEqual(worker.refusals, [])
  main.PROBE.version = async () => null
  main.TIMING.versionsMs = 1_800_000
  await settle()
  await worker.deactivate()
})

test('an agent that does not end is not started a second time', async () => {
  main.TIMING.quitPollMs = 1
  main.TIMING.quitPolls = 3
  const mock = host({
    agents: [{ terminalId: 't1', title: 'api-tests', agent: 'claude', state: 'done', stateStartedAt: 10, sessionId: 's1' }]
  })
  mock.respond('terminal.focus', { focused: true })
  mock.respond('terminal.sendText', { accepted: true })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const done = (await worker.request('pod.restart', { key: 't:t1' })) as { restarted: boolean }
  assert.equal(done.restarted, false)
  assert.deepEqual(mock.callsOf('agent.resume'), [])
  // A working agent is never touched.
  await worker.emit('agent.status.changed', {
    workspaceId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state: 'working' as const,
    receivedAt: 50
  })
  const sends = mock.callsOf('terminal.sendText').length
  await worker.request('pod.restart', { key: 't:t1' })
  assert.equal(mock.callsOf('terminal.sendText').length, sends)
  main.TIMING.quitPollMs = 1000
  main.TIMING.quitPolls = 20
  await settle()
  await worker.deactivate()
})

test('a project folder left alone is not called a dormant workspace', async () => {
  main.PROBE.read = async () => ({ memFree: 8, memTotal: 16, diskFree: 500e9, diskTotal: 1000e9 })
  const long = Date.now() - 90 * 86_400_000
  const workspace = (id: string, path: string) => ({
    id,
    kind: 'worktree',
    name: id,
    projectId: 'p1',
    path,
    branch: 'main',
    hostId: 'local',
    status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: long }
  })
  const mock = host()
  mock.respond('workspace.list', {
    workspaces: [workspace('home', 'C:/code/shop'), workspace('fix', 'C:/code/worktrees/shop/fix')],
    truncated: false
  })
  mock.respond('project.list', {
    projects: [{ id: 'p1', name: 'shop', kind: 'git', hostId: 'local', path: 'C:\\code\\shop' }],
    truncated: false
  })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  type Care = { findings: { kind: string; count?: number; names?: string[] }[] }
  const care = (await worker.request('pod.care', {})) as Care
  const dormant = care.findings.find((f) => f.kind === 'dormant')
  assert.equal(dormant?.count, 1)
  assert.deepEqual(dormant?.names, ['fix'])
  // The projects are asked for once, not with every listing.
  await worker.emit('workspace.created', {
    workspaceId: 'x',
    workspaceListId: 'x',
    kind: 'worktree',
    path: 'C:/code/worktrees/shop/x',
    branch: 'x'
  })
  await settle()
  assert.equal(mock.callsOf('project.list').length, 1)
  await worker.deactivate()
})

test('the cleaner fish keeps count of the day: what ended, what failed, who asked', async () => {
  const mock = host()
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const event = (state: 'working' | 'waiting' | 'done', at: number, outcome?: 'success' | 'failure') => ({
    workspaceId: 'w1',
    workspaceListId: 'w1',
    paneKey: 'p1',
    terminalId: 't1',
    state,
    receivedAt: at,
    mainAgent: { state, stateStartedAt: at, ...(outcome ? { outcome } : {}) }
  })
  await worker.emit('agent.status.changed', event('waiting', 20))
  await worker.emit('agent.status.changed', event('working', 30))
  // A repeat of the same status is nothing new.
  await worker.emit('agent.status.changed', event('working', 30))
  await worker.emit('agent.status.changed', event('done', 40, 'success'))
  await worker.emit('agent.status.changed', event('working', 50))
  await worker.emit('agent.status.changed', event('done', 60, 'failure'))
  const care = (await worker.request('pod.care', {})) as { today: Record<string, unknown> }
  assert.equal(care.today.finished, 1)
  assert.equal(care.today.failed, 1)
  assert.equal(care.today.asked, 1)
  await settle()
  await worker.deactivate()
})

// --- the optional senses: off until their setting is on

const resting = [
  { terminalId: 't1', title: 'api-tests', agent: 'claude', state: 'done', stateStartedAt: 10, sessionId: 's1' }
]
const SENSE_CALLS = ['agent.listSessions', 'automation.list', 'terminal.read', 'automation.create']
type Sensed = {
  findings: { kind: string; key: string | null; session?: string; restart?: boolean }[]
  tokens?: Record<string, number>
  tokensToday?: number
  automations?: { name: string; nextRunAt: number }[]
  glimpse: boolean
}

test('with every extra off the Pod reads no history, no automations and no terminal', async () => {
  const mock = host({ agents: resting })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const care = (await worker.request('pod.care', {})) as Sensed
  assert.equal(care.glimpse, false)
  assert.equal(care.tokens, undefined)
  assert.equal(care.automations, undefined)
  assert.deepEqual(await worker.request('pod.glimpse', { key: 't:t1' }), { mood: null })
  for (const method of SENSE_CALLS) {
    assert.equal(mock.callsOf(method as 'terminal.read').length, 0, method)
  }
  await settle()
  await worker.deactivate()
})

test('token appetite: tokens per agent, the day\'s sum, and a session cut short can be resumed', async () => {
  const working = [
    { terminalId: 't1', title: 'api-tests', agent: 'claude', state: 'working', stateStartedAt: 10, sessionId: 's1' },
    { terminalId: 't2', title: 'docs', agent: 'claude', state: 'working', stateStartedAt: 10, sessionId: 's2' }
  ]
  const mock = host({ settings: { appetite: true }, agents: working })
  const session = (sessionId: string, totalTokens: number, running: boolean) => ({
    sessionId,
    agent: 'claude',
    title: 'x',
    workspaceId: 'w1',
    hostId: 'local',
    branch: null,
    createdAt: null,
    updatedAt: Date.now(),
    messageCount: 3,
    totalTokens,
    running
  })
  mock.respond('agent.listSessions', {
    sessions: [session('s1', 1_500_000, true), session('s2', 40_000, false)],
    truncated: false
  })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  let care = (await worker.request('pod.care', {})) as Sensed
  assert.deepEqual(care.tokens, { 't:t1': 1_500_000, 't:t2': 40_000 })
  assert.equal(care.tokensToday, 1_540_000)
  assert.deepEqual(care.findings.filter((f) => f.kind === 'interrupted'), [])
  // The second agent vanishes in the middle of its work.
  mock.respond('agents.list', { agents: [working[0]] })
  await worker.emit('workspace.created', {
    workspaceId: 'x',
    workspaceListId: 'x',
    kind: 'worktree',
    path: '/x',
    branch: 'x'
  })
  await settle()
  care = (await worker.request('pod.care', {})) as Sensed
  const cut = care.findings.filter((f) => f.kind === 'interrupted')
  assert.deepEqual(cut.map((f) => f.session), ['s2'])
  // The history is asked once in a while, not with every look.
  assert.equal(mock.callsOf('agent.listSessions').length, 1)
  mock.respond('agent.resume', { terminalId: 't9', started: true })
  assert.deepEqual(await worker.request('pod.resume', { sessionId: 's2' }), { started: true })
  assert.deepEqual(mock.callsOf('agent.resume'), [{ workspaceId: 'w1', agent: 'claude', sessionId: 's2' }])
  // A session the fish never lost is not resumed on anyone's word.
  assert.deepEqual(await worker.request('pod.resume', { sessionId: 'other' }), { started: false })
  await settle()
  await worker.deactivate()
})

test('automations in the tank: the next runs, the soonest first', async () => {
  const mock = host({ settings: { automations: true } })
  const automation = (name: string, nextRunAt: number | null, enabled = true) => ({
    id: name,
    name,
    agent: 'claude',
    prompt: '',
    promptTruncated: false,
    projectId: null,
    hostId: null,
    workspaceId: null,
    workspaceMode: 'existing',
    schedule: '0 9 * * 1',
    timezone: 'UTC',
    enabled,
    nextRunAt,
    lastRunAt: null,
    createdByThisPlugin: false
  })
  const soon = Date.now() + 600_000
  mock.respond('automation.list', {
    automations: [automation('late', soon + 9_000_000), automation('soon', soon), automation('off', soon, false), automation('none', null)],
    truncated: false
  })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const care = (await worker.request('pod.care', {})) as Sensed
  assert.deepEqual(care.automations?.map((each) => each.name), ['soon', 'late'])
  await settle()
  await worker.deactivate()
})

test('read terminals: a glimpse is one word, and a resting agent whose program asks for an update is named', async () => {
  const both = [
    ...resting,
    { terminalId: 't2', title: 'docs', agent: 'claude', state: 'working', stateStartedAt: 10, sessionId: 's2' }
  ]
  const mock = host({ settings: { terminalText: true }, agents: both })
  mock.respond('terminal.read', { lines: ['Tests: 2 failed, 9 passed', 'Update available! Run `claude update`'], truncated: false })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  const care = (await worker.request('pod.care', {})) as Sensed
  assert.equal(care.glimpse, true)
  const notes = care.findings.filter((f) => f.kind === 'outdated')
  assert.deepEqual(notes.map((f) => f.key), ['t:t1'])
  assert.equal(notes[0]?.restart, true)
  // Only the resting agent's terminal was read for that, and only its newest lines.
  assert.deepEqual(mock.callsOf('terminal.read'), [{ terminalId: 't1', maxLines: 30 }])
  assert.deepEqual(await worker.request('pod.glimpse', { key: 't:t2' }), { mood: 'testsRed' })
  // A second glimpse right away reads nothing; nor does one at an agent at rest.
  assert.deepEqual(await worker.request('pod.glimpse', { key: 't:t2' }), { mood: null })
  assert.deepEqual(await worker.request('pod.glimpse', { key: 't:t1' }), { mood: null })
  assert.equal(mock.callsOf('terminal.read').length, 2)
  await settle()
  await worker.deactivate()
})

test('weekly tidy-up: the setting creates one automation and switching it off deletes it', async () => {
  const mock = host({ settings: { weeklyTidy: true } })
  mock.respond('automation.create', { automationId: 'a1' })
  mock.respond('automation.delete', { deleted: true })
  const worker = await mountWorker(main, { host: mock, events: EVENTS })
  await settle()
  const created = mock.callsOf('automation.create') as { agent: string; schedule: string; prompt: string }[]
  assert.equal(created.length, 1)
  assert.equal(created[0]?.agent, 'claude')
  assert.equal(created[0]?.schedule, '0 9 * * 1')
  assert.ok(created[0]?.prompt.includes('Remove and end nothing'))
  assert.equal(mock.callsOf('automation.delete').length, 0)
  await settle()
  await worker.deactivate()
})
