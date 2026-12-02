// The Pod's worker: the one place that asks Orca who is out there. It keeps the pod for every
// workspace, tells open views when it changes, and writes the status bar. Its in-memory pod is
// rebuilt from Orca on every start, so a restart loses nothing.
//
// It is a toy, so it must cost next to nothing: no polling and no standing timers (it only
// reacts to Orca's events), it lists one workspace instead of all where that is enough, it
// spaces listings out, and it stays silent unless something a view can see has changed.
import type { OrcaWorkerApi, PluginEvents } from 'orca/worker'
import { demoAgents } from './core/demo'
import { needsYou } from './core/behavior'
import { inspect, inspectSystem, type Finding } from './core/cleaner'
import { modelFor, placeFor, withModel, type Place } from './core/launch'
import { agentKey, emptyPod, reduce, snapshot } from './core/pod'
import type { Agent, AgentState, PodSnapshot, PodState } from './core/types'
import { langOf, nameOf, statusBarText, statusBarTone, text, tidyPrompt, type Lang } from './i18n'
import { nodeProbe, type Probe } from './system'
import type { ViewHealth } from './protocol'
import './protocol'

const STATUS_BAR_ITEM = 'pod'
const LANG_KEY = 'lang'
const LISTINGS_AT_ONCE = 4
/** How Orca names the pane of a session it runs by itself (seen with Orca 1.4.284). */
const HELPER_PANE = 'structured-agent-session-'

/** Tests shorten these; nothing else writes them. */
export const TIMING = {
  /** Orca reports a burst of changes when a workspace opens; one listing answers them all. */
  delayMs: 150,
  /** At least this long between two rounds of listings, however many events ask for one. */
  minGapMs: 5000,
  /** At most one sign of life per agent in this time reaches the views. */
  pulseGapMs: 3000,
  /** How long a view's word that it is watching holds. */
  watchMs: 90_000,
  /** A listing Orca refused is asked again after this long, then ever more rarely. */
  retryMs: 30_000,
  retryMaxMs: 600_000,
  /** The machine is measured at most this often, and only when a view asks. */
  systemMs: 300_000
}

/** Where the worker reads how the machine is doing; tests put their own here. */
export const PROBE: { read: Probe } = { read: nodeProbe }

type ListedAgent = {
  terminalId: string | null
  title: string | null
  agent: string | null
  state: AgentState
  stateStartedAt: number
  sessionId?: string | null
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  let pod: PodState = emptyPod
  let lang: Lang = langOf((await orca.storage.get(LANG_KEY)) as string | null)
  let demo = (await orca.settings.get('demo')) === true
  let notify = (await orca.settings.get('notify')) === true
  const workspaceNames = new Map<string, string>()
  /** Every workspace of the last full listing: where a tidy-up agent could run. */
  let places: Place[] = []
  /** Terminal ids of each workspace as last reported while it had focus. */
  const terminalsSeen = new Map<string, string>()
  /** When each agent was last heard from; the cleaner fish reads it. */
  const startedAt = Date.now()
  const heardAt = new Map<string, number>()

  // --- telling the views and the status bar, only when there is something new to tell

  let lastPosted = ''
  let lastBar = ''

  function current(): PodSnapshot {
    return demo
      ? snapshot(reduce(emptyPod, { type: 'synced', agents: demoAgents(Date.now()) }))
      : snapshot(pod)
  }

  function publish(): void {
    const now = current()
    const posted = JSON.stringify(now)
    if (posted !== lastPosted) {
      lastPosted = posted
      orca.panels.post('pod.changed', now)
    }
    const text = statusBarText(now.summary, lang)
    const tone = statusBarTone(now.summary)
    if (`${tone}|${text}` !== lastBar) {
      lastBar = `${tone}|${text}`
      void orca.host
        .call('statusBar.update', { id: STATUS_BAR_ITEM, text, tone })
        // The status bar exists only in the desktop app; a headless Orca has none to update.
        .catch((error: unknown) => orca.log(`status bar: ${String(error)}`))
    }
  }

  // --- signs of life, passed on only while someone watches

  let watchedUntil = 0
  const lastPulse = new Map<string, number>()

  function watched(): number {
    watchedUntil = Date.now() + TIMING.watchMs
    return watchedUntil
  }

  function pulse(key: string): void {
    const now = Date.now()
    if (now >= watchedUntil || now - (lastPulse.get(key) ?? 0) < TIMING.pulseGapMs) {
      return
    }
    if (lastPulse.size > 200) {
      lastPulse.clear()
    }
    lastPulse.set(key, now)
    orca.panels.post('pod.pulse', { key })
  }

  // --- asking Orca

  async function listWorkspace(workspaceId: string): Promise<Agent[]> {
    const { agents } = (await orca.host.call('agents.list', { workspaceId })) as {
      agents: ListedAgent[]
    }
    // A helper that has finished leaves the pod: it was only ever there to do its job.
    const present = agents.filter((listed) => listed.terminalId || listed.state !== 'done')
    return present.map((listed, index) => {
      // An agent without a terminal still needs a key that is stable from listing to listing.
      const key =
        agentKey({ terminalId: listed.terminalId }) ??
        `h:${workspaceId}:${listed.sessionId ?? index}`
      const before = pod.agents[key]
      return {
        ...(listed.terminalId ? {} : { helper: true }),
        key,
        workspaceId,
        workspaceName: workspaceNames.get(workspaceId) ?? null,
        title: listed.title,
        kind: listed.agent,
        state: listed.state,
        // A listing does not say how a finished agent ended; an event that came earlier did.
        outcome: before?.state === 'done' && listed.state === 'done' ? before.outcome : null,
        stateStartedAt: listed.stateStartedAt,
        sessionId: listed.sessionId ?? null
      }
    })
  }

  async function syncAll(): Promise<void> {
    // `includeStatus` arrived with host API 1.7; an older Orca refuses the unknown field.
    const withStatus = orca.api.minor >= 7
    const { workspaces } = await orca.host.call(
      'workspace.list',
      withStatus ? { includeStatus: true } : {}
    )
    workspaceNames.clear()
    for (const workspace of workspaces) {
      workspaceNames.set(workspace.id, workspace.name)
    }
    places = workspaces.map(({ id, kind, name }) => ({ id, kind, name }))
    // A workspace without terminals has no agents: skip its listing when Orca tells us.
    // A helper (a session without a terminal) only shows while it works, and then its
    // workspace says so.
    const candidates = workspaces.filter(
      (w) =>
        !w.status ||
        w.status.terminalCount > 0 ||
        w.status.state === 'working' ||
        w.status.state === 'permission'
    )
    const agents: Agent[] = []
    for (let i = 0; i < candidates.length; i += LISTINGS_AT_ONCE) {
      const batch = candidates.slice(i, i + LISTINGS_AT_ONCE)
      const listed = await Promise.all(
        batch.map((workspace) =>
          listWorkspace(workspace.id).catch((error: unknown) => {
            // One workspace that cannot be listed (gone, a host offline) must not empty the pod.
            orca.log(`agents.list ${workspace.id}: ${String(error)}`)
            return Object.values(pod.agents).filter((a) => a.workspaceId === workspace.id)
          })
        )
      )
      agents.push(...listed.flat())
    }
    pod = reduce(pod, { type: 'synced', agents })
  }

  async function syncWorkspace(workspaceId: string): Promise<void> {
    const agents = await listWorkspace(workspaceId)
    pod = reduce(pod, { type: 'workspaceSynced', workspaceId, agents })
  }

  // --- one round of listings at a time, spaced out, merging every request made meanwhile

  let wanted: Set<string> | 'all' | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let lastRoundAt = 0
  let failures = 0
  let again: ReturnType<typeof setTimeout> | undefined

  /** Orca can refuse for a while (restarting, updating, consent in flux). Without another try
   *  the pod would stay as it was for good: no event repeats what a failed listing missed. */
  function retry(): void {
    failures += 1
    clearTimeout(again)
    const wait = Math.min(TIMING.retryMaxMs, TIMING.retryMs * 2 ** (failures - 1))
    again = setTimeout(() => {
      again = undefined
      want('all')
    }, wait)
  }

  function want(target: string | 'all'): void {
    // A workspace this worker has never listed needs the full listing to learn its name.
    if (target === 'all' || wanted === 'all' || !workspaceNames.has(target)) {
      wanted = 'all'
    } else {
      wanted = (wanted ?? new Set<string>()).add(target)
    }
    arm()
  }

  function arm(): void {
    if (timer || running || !wanted) {
      return
    }
    const wait = Math.max(TIMING.delayMs, lastRoundAt + TIMING.minGapMs - Date.now())
    timer = setTimeout(() => void round(), wait)
  }

  async function round(): Promise<void> {
    timer = undefined
    const target = wanted
    wanted = null
    if (!target) {
      return
    }
    running = true
    try {
      if (target === 'all') {
        await syncAll()
      } else {
        for (const workspaceId of target) {
          await syncWorkspace(workspaceId)
        }
      }
      failures = 0
      publish()
    } catch (error) {
      orca.log(`sync: ${String(error)}`)
      retry()
    } finally {
      running = false
      lastRoundAt = Date.now()
      arm()
    }
  }

  // --- Orca's events

  /** The last state heard per helper pane, so that only a change costs a listing. */
  const helperStates = new Map<string, string>()

  function onStatus(payload: PluginEvents['agent.status.changed']): void {
    const workspaceId = payload.workspaceListId ?? payload.workspaceId
    // A session Orca runs by itself has no terminal, and its event cannot be matched to what a
    // listing calls it: a change of state asks for a listing instead.
    if (!payload.terminalId && payload.paneKey?.startsWith(HELPER_PANE)) {
      if (helperStates.get(payload.paneKey) !== payload.state) {
        helperStates.set(payload.paneKey, payload.state)
        if (payload.state === 'done') {
          helperStates.delete(payload.paneKey)
        }
        want(workspaceId ?? 'all')
      }
      return
    }
    const key = agentKey(payload)
    if (!key) {
      return
    }
    heardAt.set(key, Date.now())
    const known = pod.agents[key]
    // `state` covers the pane with its subagents; `mainAgent` may already be further (done
    // while a subagent still works). Its clock and outcome only count when the two agree.
    const main = payload.mainAgent?.state === payload.state ? payload.mainAgent : undefined
    const stateStartedAt =
      main?.stateStartedAt ??
      (known?.state === payload.state ? known.stateStartedAt : payload.receivedAt)
    const outcome = main?.outcome ?? null
    // Orca repeats an agent's status many times while it works: nothing new, nothing to do.
    if (
      known?.kind &&
      known.state === payload.state &&
      known.stateStartedAt === stateStartedAt &&
      known.outcome === (payload.state === 'done' ? outcome : null) &&
      (!payload.title || payload.title === known.title)
    ) {
      // Nothing new for the pod, but the repeat itself says the agent is at it.
      if (payload.state === 'working') {
        pulse(key)
      }
      return
    }
    pod = reduce(pod, {
      type: 'agentChanged',
      agent: {
        key,
        state: payload.state,
        stateStartedAt,
        outcome,
        ...(workspaceId ? { workspaceId, workspaceName: workspaceNames.get(workspaceId) ?? null } : {}),
        ...(payload.title ? { title: payload.title } : {}),
        ...(payload.sessionId ? { sessionId: payload.sessionId } : {})
      }
    })
    publish()
    // Only a change seen as it happens calls you, and only if you asked for it.
    const now = pod.agents[key]
    if (notify && !demo && now && needsYou(now) && !(known && needsYou(known))) {
      void orca.host
        .call('notifications.show', {
          title: text(lang).notify(nameOf(now)),
          ...(now.workspaceName ? { body: now.workspaceName } : {})
        })
        .catch((error: unknown) => orca.log(`notification: ${String(error)}`))
    }
    // An event does not name the agent's kind: a listing of its workspace completes a newcomer.
    if (!known?.kind && workspaceId) {
      want(workspaceId)
    }
  }

  /** Fires on every focus move too, so it only costs a listing when the focused workspace's
   *  terminals really changed: the one hint that an agent left, since no event says so. */
  function onWorkspaceChanged(payload: PluginEvents['workspace.changed']): void {
    const context = payload.context
    if (!context?.workspaceId) {
      return
    }
    const terminals = context.terminals
      .map((terminal) => terminal.id)
      .sort()
      .join(',')
    const before = terminalsSeen.get(context.workspaceId)
    terminalsSeen.set(context.workspaceId, terminals)
    if (before !== undefined && before !== terminals) {
      want(context.workspaceId)
    }
  }

  orca.events.on('agent.status.changed', onStatus)
  orca.events.on('workspace.changed', onWorkspaceChanged)
  orca.events.on('workspace.created', () => want('all'))
  orca.events.on('workspace.removed', (payload) => {
    const workspaceId = payload.workspaceListId ?? payload.workspaceId
    workspaceNames.delete(workspaceId)
    terminalsSeen.delete(payload.workspaceId)
    pod = reduce(pod, { type: 'workspaceRemoved', workspaceId })
    publish()
  })

  orca.settings.onDidChange(({ key }) => {
    if (key === 'notify') {
      void orca.settings.get('notify').then((value) => {
        notify = value === true
      })
    }
    if (key !== 'demo') {
      return
    }
    void orca.settings.get('demo').then((value) => {
      demo = value === true
      publish()
    })
  })

  orca.panels.handle('pod.get', async (input) => {
    const next = langOf(input?.locale)
    if (input?.locale && next !== lang) {
      lang = next
      await orca.storage.set(LANG_KEY, lang)
      publish()
    }
    // A view that opens is the moment to notice agents that left unannounced elsewhere.
    want('all')
    watched()
    return current()
  })

  // A view that stands still although it has orcas to move, or whose drawing failed, is a
  // defect nobody can see from outside: it goes to the log, once per distinct finding.
  const reported = new Set<string>()
  let lastHealth: { at: number; health: ViewHealth } | null = null
  orca.panels.handle('pod.health', async () => lastHealth)
  orca.panels.handle('pod.watch', async (input) => {
    const health = input?.health
    if (health) {
      lastHealth = { at: Date.now(), health }
      const finding = health.error
        ? `view: frame failed: ${health.error}`
        : health.frames === 0 && health.rate > 0 && health.orcas > 0
          ? `view: stands still (wants ${health.rate}/s, ${health.orcas} orcas)`
          : null
      if (finding && !reported.has(finding) && reported.size < 20) {
        reported.add(finding)
        orca.log(finding)
      }
    }
    return { until: watched() }
  })

  // --- the cleaner fish: no timer of its own, the machine is only measured when a view asks

  let system: Finding[] = []
  let systemAt = 0

  async function care(): Promise<Finding[]> {
    const now = Date.now()
    if (demo) {
      return inspect(current().agents, now)
    }
    if (now - systemAt >= TIMING.systemMs) {
      systemAt = now
      try {
        system = inspectSystem(await PROBE.read(), now)
      } catch (error) {
        system = []
        orca.log(`system: ${String(error)}`)
      }
    }
    for (const key of heardAt.keys()) {
      if (!pod.agents[key]) {
        heardAt.delete(key)
      }
    }
    return [...system, ...inspect(Object.values(pod.agents), now, { from: startedAt, at: heardAt })]
  }

  const canLaunch = orca.grantedCapabilities.includes('agent:launch')
  orca.panels.handle('pod.care', async () => ({
    findings: await care(),
    canTidy: canLaunch && !demo
  }))

  // The one thing the Pod does with `agent:launch`, and only when someone clicks for it.
  // `agent.launch` takes no model, so the launch the fish is about to make is marked here and
  // the hook below adds the model to that one command line. No other launch is touched.
  let own: { workspaceId: string; agent: string; model: string | null; until: number } | null = null

  orca.hooks.on('agent.launch.before', (event, next) => {
    const mine = own
    // The window is the fish's own `agent.launch` call, a moment long; the agent's name is
    // enough to tell its launch, and ids differ between a listing and an event.
    if (!mine || Date.now() > mine.until || event.agent !== mine.agent) {
      return undefined
    }
    own = null
    const command = withModel(event.command, mine.model)
    orca.log(`tidy: launch ${command === event.command ? 'unchanged' : `with --model ${mine.model}`}`)
    return next({ ...event, command })
  })

  orca.panels.handle('pod.tidy', async (input) => {
    if (demo || !canLaunch) {
      return { started: false }
    }
    try {
      const context = await orca.host.call('workspace.readContext', {}).catch(() => null)
      const workspaceId = placeFor(
        places,
        await orca.settings.get('cleanerWorkspace'),
        context?.workspaceId ?? null
      )
      if (!workspaceId) {
        return { started: false }
      }
      const agent = String((await orca.settings.get('cleanerAgent')) || 'claude').trim()
      const model = modelFor(agent, await orca.settings.get('cleanerModel'))
      const finding = system.find((candidate) => candidate.kind === input.kind)
      own = { workspaceId, agent, model, until: Date.now() + 15_000 }
      try {
        // In the background: the new orca shows up in the pod, a click goes to it.
        await orca.host.call('agent.launch', {
          workspaceId,
          agent,
          prompt: tidyPrompt(input.kind, finding, lang)
        })
      } finally {
        own = null
      }
      orca.log(`tidy ${input.kind}: ${agent}${model ? ` (${model})` : ''} in ${workspaceNames.get(workspaceId) ?? workspaceId}`)
      return { started: true }
    } catch (error) {
      orca.log(`tidy ${input.kind}: ${String(error)}`)
      return { started: false }
    }
  })

  // The one thing the Pod does with `workspace:write`: go to the terminal of a clicked orca.
  orca.panels.handle('pod.focus', async (input) => {
    const terminalId = input.key.startsWith('t:') ? input.key.slice(2) : ''
    // `terminal.focus` arrived with host API 1.7; the made-up pod has no terminals.
    if (demo || orca.api.minor < 7) {
      return { focused: false }
    }
    if (!terminalId) {
      // A helper has no terminal to focus: show its workspace.
      const workspaceId = pod.agents[input.key]?.workspaceId
      if (!workspaceId) {
        return { focused: false }
      }
      try {
        await orca.host.call('workspace.open', { workspaceId })
        return { focused: true }
      } catch (error) {
        orca.log(`open ${workspaceId}: ${String(error)}`)
        return { focused: false }
      }
    }
    try {
      return await orca.host.call('terminal.focus', { terminalId })
    } catch (error) {
      orca.log(`focus ${terminalId}: ${String(error)}`)
      return { focused: false }
    }
  })

  // Turns the made-up pod on or off: the same switch as the `demo` setting, for a button in a
  // view or `orca plugin dev request . pod.setDemo --data '{"on":true}'` while developing.
  orca.panels.handle('pod.setDemo', async (input) => {
    await orca.settings.set('demo', input.on)
    demo = input.on
    publish()
    return current()
  })

  try {
    await syncAll()
  } catch (error) {
    orca.log(`first sync: ${String(error)}`)
    retry()
  }
  lastRoundAt = Date.now()
  publish()
}
