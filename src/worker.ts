// The Pod's worker: the one place that asks Orca who is out there. It keeps the pod for every
// workspace, tells open views when it changes, and writes the status bar. Its in-memory pod is
// rebuilt from Orca on every start, so a restart loses nothing.
//
// It is a toy, so it must cost next to nothing: no polling and no standing timers (it only
// reacts to Orca's events), it lists one workspace instead of all where that is enough, it
// spaces listings out, and it stays silent unless something a view can see has changed.
import type { OrcaWorkerApi, PluginEvents } from 'orca/worker'
import type { HostParams } from 'orca/host'
import { dateOf, tally, weekOf, type Day } from './core/day'
import { demoAgents } from './core/demo'
import { afterPod, afterTurn, earnedOf, featsOf, type Feats } from './core/feats'
import { needsYou } from './core/behavior'
import {
  inspect,
  inspectSystem,
  inspectVersions,
  mainCheckouts,
  inspectWorkspaces,
  quitFor,
  restartable,
  sessionOf,
  type Finding,
  type WorkspaceRow
} from './core/cleaner'
import { agentFor, modelFor, placeFor, type Place } from './core/launch'
import { agentKey, emptyPod, reduce, snapshot } from './core/pod'
import type { Agent, AgentState, PodSnapshot, PodState } from './core/types'
import { langOf, nameOf, statusBarText, statusBarTone, text, tidyPrompt, type Lang } from './i18n'
import { cliLauncher, type Launcher } from './launcher'
import { senses } from './senses'
import { nodeProbe, type Probe } from './system'
import { nodeVersions, type VersionProbe } from './versions'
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
  systemMs: 300_000,
  /** The installed agent programs are asked for their version at most this often. */
  versionsMs: 1_800_000,
  /** After asking an agent to end: how often, and how many times, to look whether it has. */
  quitPollMs: 1000,
  quitPolls: 20,
  /** At most one tidy-up agent of a kind in this time. */
  tidyGapMs: 60_000
}

/** Where the per-session versions are kept, so a restart of the worker forgets none. */
const BEGAN_KEY = 'cleaner.began'
/** Where the day's count is kept, so a restart of the worker does not start it over. */
const DAY_KEY = 'cleaner.day'
const FEATS_KEY = 'cleaner.feats'

/** Where the worker reads how the machine is doing; tests put their own here. */
export const PROBE: { read: Probe; version: VersionProbe } = {
  read: nodeProbe,
  version: nodeVersions
}

/** How the worker starts the tidy-up agent; tests put their own here. */
export const LAUNCH: { run: Launcher } = { run: cliLauncher }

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
  /** The project of each workspace, where Orca names one: a tab can show one project alone. */
  const workspaceProjects = new Map<string, string>()
  /** Every workspace of the last full listing: where a tidy-up agent could run. */
  let places: Place[] = []
  /** The same workspaces as the cleaner fish needs them: who has lain untouched for how long. */
  let rows: WorkspaceRow[] = []
  /** Tells a project's main checkout from its other worktrees; asked again only when a
   *  workspace names a project not seen before. */
  let isMain: ReturnType<typeof mainCheckouts> = () => false
  const projectsSeen = new Set<string>()
  /** Terminal ids of each workspace as last reported while it had focus. */
  const terminalsSeen = new Map<string, string>()
  /** When each agent was last heard from; the cleaner fish reads it. */
  const startedAt = Date.now()
  const heardAt = new Map<string, number>()
  /** The optional senses: session history, automations, terminal text. Off until switched on. */
  const extra = senses(orca)
  /** What happened today, for the fish's daily report. Counted from events only: it costs
   *  nothing while nothing happens. */
  let feats: Feats = featsOf(await orca.storage.get(FEATS_KEY).catch(() => null))
  function keep(next: Feats): void {
    if (next !== feats) {
      feats = next
      void orca.storage.set(FEATS_KEY, feats).catch(() => undefined)
    }
  }
  let week: Day[] = weekOf(await orca.storage.get(DAY_KEY).catch(() => null), dateOf(new Date()))

  // --- telling the views and the status bar, only when there is something new to tell

  let lastPosted = ''
  let lastBar = ''

  function current(): PodSnapshot {
    return demo
      ? snapshot(reduce(emptyPod, { type: 'synced', agents: demoAgents(Date.now()) }))
      : snapshot(pod, Object.fromEntries(workspaceProjects))
  }

  function publish(): void {
    const now = current()
    if (!demo) {
      keep(afterPod(feats, now.summary.working, dateOf(new Date())))
    }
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
        // A listing knows nothing of subagents; what an event said holds while it works on.
        ...(before?.crew && before.state === 'working' && listed.state === 'working'
          ? { crew: true }
          : {}),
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
    workspaceProjects.clear()
    for (const workspace of workspaces) {
      workspaceNames.set(workspace.id, workspace.name)
      if (workspace.project) {
        workspaceProjects.set(workspace.id, workspace.project)
      }
    }
    places = workspaces.map(({ id, kind, name, path }) => ({ id, kind, name, path }))
    if (workspaces.some((w) => w.projectId && !projectsSeen.has(w.projectId))) {
      try {
        const { projects } = await orca.host.call('project.list')
        isMain = mainCheckouts(projects.filter((project) => project.kind === 'git'))
        for (const workspace of workspaces) {
          if (workspace.projectId) {
            projectsSeen.add(workspace.projectId)
          }
        }
      } catch (error) {
        // Without the projects every checkout counts as a worktree, as before.
        orca.log(`projects: ${String(error)}`)
      }
    }
    rows = workspaces
      .filter((workspace) => workspace.status)
      .map(({ kind, name, status, path, hostId }) => ({
        kind,
        name,
        main: isMain({ path, hostId }),
        terminalCount: status!.terminalCount,
        lastActivityAt: status!.lastActivityAt
      }))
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
    const before = pod
    pod = reduce(pod, { type: 'synced', agents })
    extra.compare(before, pod)
  }

  async function syncWorkspace(workspaceId: string): Promise<void> {
    const agents = await listWorkspace(workspaceId)
    const before = pod
    pod = reduce(pod, { type: 'workspaceSynced', workspaceId, agents })
    extra.compare(before, pod)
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
    // The pane still works, its main agent does not: what is left working are its subagents.
    const crew = payload.state === 'working' && !!payload.mainAgent && payload.mainAgent.state !== 'working'
    // Orca repeats an agent's status many times while it works: nothing new, nothing to do.
    if (
      known?.kind &&
      known.state === payload.state &&
      known.stateStartedAt === stateStartedAt &&
      known.outcome === (payload.state === 'done' ? outcome : null) &&
      (known.crew ?? false) === crew &&
      (!payload.title || payload.title === known.title)
    ) {
      // Nothing new for the pod, but the repeat itself says the agent is at it.
      if (payload.state === 'working') {
        pulse(key)
      }
      return
    }
    if (known && !known.helper) {
      // Read through `weekOf`: after midnight the last day is no longer today.
      const date = dateOf(new Date())
      const days = weekOf(week, date)
      const today = days[days.length - 1]!
      const counted = tally(today, date, known.state, payload.state, outcome)
      if (counted !== today) {
        week = [...days.slice(0, -1), counted]
        void orca.storage.set(DAY_KEY, week).catch(() => undefined)
        if (payload.state === 'done') {
          keep(afterTurn(feats, { failed: outcome === 'failure', hour: new Date().getHours(), week }))
        }
      }
    }
    pod = reduce(pod, {
      type: 'agentChanged',
      agent: {
        key,
        state: payload.state,
        stateStartedAt,
        outcome,
        crew,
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
    if (key === 'weeklyTidy') {
      void extra.weekly(weeklyPlan)
    }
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
  let dormant: Finding[] = []
  /** The version installed now, per agent kind, and the one each session began under. */
  const installed = new Map<string, string>()
  let installedAt = 0
  let began: Map<string, string> | null = null

  async function versions(now: number): Promise<Finding[]> {
    const agents = Object.values(pod.agents).filter((agent) => !agent.helper)
    if (began === null) {
      const stored = await orca.storage.get(BEGAN_KEY).catch(() => null)
      began = new Map(
        stored && typeof stored === 'object' && !Array.isArray(stored)
          ? Object.entries(stored).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
          : []
      )
    }
    if (now - installedAt >= TIMING.versionsMs) {
      installedAt = now
      const kinds = new Set(agents.map((agent) => agent.kind).filter((kind): kind is string => !!kind))
      for (const kind of kinds) {
        const version = await PROBE.version(kind).catch(() => null)
        if (version) {
          installed.set(kind, version)
        }
      }
    }
    // A session seen for the first time began under what is installed now; a session that is
    // gone is forgotten. Only a change is written.
    const live = new Set(agents.map(sessionOf))
    let changed = false
    for (const agent of agents) {
      const version = agent.kind ? installed.get(agent.kind) : undefined
      if (version && !began.has(sessionOf(agent))) {
        began.set(sessionOf(agent), version)
        changed = true
      }
    }
    for (const session of began.keys()) {
      if (!live.has(session)) {
        began.delete(session)
        changed = true
      }
    }
    if (changed) {
      void orca.storage.set(BEGAN_KEY, Object.fromEntries(began)).catch(() => undefined)
    }
    return inspectVersions(agents, began, installed, now).map((finding) => {
      const agent = finding.key ? pod.agents[finding.key] : undefined
      return canRestart && agent && restartable(agent) ? { ...finding, restart: true } : finding
    })
  }

  // --- restarting an agent that runs an old program, and only when someone clicks for it

  const canRestart =
    orca.grantedCapabilities.includes('terminal:send') &&
    orca.grantedCapabilities.includes('agent:launch') &&
    orca.api.minor >= 8

  orca.panels.handle('pod.restart', async (input) => {
    const agent = pod.agents[input.key]
    const quit = agent ? quitFor(agent.kind) : null
    if (demo || !canRestart || !agent || !quit || !restartable(agent)) {
      return { restarted: false }
    }
    const terminalId = agent.key.slice(2)
    const workspaceId = agent.workspaceId!
    try {
      // Orca lets a plugin type only into a terminal of the workspace on screen: go there
      // first. It is also where the person wants to be when their agent restarts.
      const { focused } = await orca.host.call('terminal.focus', { terminalId })
      if (!focused) {
        orca.log(`restart ${terminalId}: Orca did not go to the terminal`)
        return { restarted: false }
      }
      // The window needs a moment to arrive there; until then Orca refuses the input.
      let accepted = false
      for (let attempt = 0; ; attempt += 1) {
        try {
          accepted = (
            await orca.host.call('terminal.sendText', { terminalId, text: quit, enter: true })
          ).accepted
          break
        } catch (error) {
          if (attempt >= 8) {
            throw error
          }
          await new Promise((resolve) => setTimeout(resolve, TIMING.quitPollMs / 2))
        }
      }
      if (!accepted) {
        orca.log(`restart ${terminalId}: the terminal did not take the input`)
        return { restarted: false }
      }
      // The program ends and its terminal closes with it. Until Orca no longer lists the agent
      // nothing is started: two programs on one session would be worse than none.
      let gone = false
      for (let poll = 0; poll < TIMING.quitPolls && !gone; poll += 1) {
        await new Promise((resolve) => setTimeout(resolve, TIMING.quitPollMs))
        const { agents } = await orca.host.call('agents.list', { workspaceId })
        gone = !agents.some((listed) => listed.terminalId === terminalId)
      }
      if (!gone) {
        orca.log(`restart ${terminalId}: the agent did not end`)
        return { restarted: false }
      }
      const { started } = await orca.host.call('agent.resume', {
        workspaceId,
        agent: agent.kind as HostParams<'agent.resume'>['agent'],
        sessionId: agent.sessionId!
      })
      orca.log(`restart ${terminalId}: session ${started ? 'taken up again' : 'not started'}`)
      want(workspaceId)
      return { restarted: started }
    } catch (error) {
      orca.log(`restart ${terminalId}: ${String(error)}`)
      want(workspaceId)
      return { restarted: false }
    }
  })

  async function care(): Promise<Finding[]> {
    const now = Date.now()
    if (demo) {
      return inspect(current().agents, now)
    }
    if (now - systemAt >= TIMING.systemMs) {
      systemAt = now
      try {
        const percent = Number(await orca.settings.get('cleanerMemory'))
        const share = Number.isFinite(percent) ? Math.min(50, Math.max(1, percent)) / 100 : undefined
        system = inspectSystem(await PROBE.read(), now, share)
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
    const outdated = await versions(now).catch((error: unknown) => {
      orca.log(`versions: ${String(error)}`)
      return [] as Finding[]
    })
    dormant = inspectWorkspaces(rows, now)
    return [
      ...system,
      ...inspect(Object.values(pod.agents), now, { from: startedAt, at: heardAt }),
      ...outdated,
      ...dormant
    ]
  }

  orca.panels.handle('pod.care', async () => {
    const findings = await care()
    if (demo) {
      return { findings, canTidy: false, ...report(), feats: [], glimpse: false }
    }
    const { findings: sensed, ...more } = await extra.sense(Object.values(pod.agents), Date.now())
    for (const finding of sensed) {
      // A program that asks for an update in its terminal: the same note as an old version,
      // unless the version check already says so.
      if (finding.kind === 'outdated') {
        if (findings.some((known) => known.kind === 'outdated' && known.key === finding.key)) {
          continue
        }
        const agent = finding.key ? pod.agents[finding.key] : undefined
        findings.push(canRestart && agent && restartable(agent) ? { ...finding, restart: true } : finding)
      } else {
        findings.push(finding)
      }
    }
    return { findings, canTidy: true, ...report(), feats: earnedOf(feats), ...more }
  })

  orca.panels.handle('pod.glimpse', async (input) => ({
    mood: demo ? null : await extra.glimpse(pod.agents[input.key]).catch(() => null)
  }))

  orca.panels.handle('pod.resume', async (input) => {
    const started = !demo && (await extra.resume(input.sessionId))
    if (started) {
      want('all')
    }
    return { started }
  })

  /** What the weekly tidy-up automation would run: the fish's own agent, in the fish's home
   *  when it has one. */
  const weeklyPlan = async () => {
    const agent = agentFor(await orca.settings.get('cleanerAgent'))
    const home = placeFor(places, await orca.settings.get('cleanerWorkspace'), null)
    return agent
      ? { agent, prompt: text(lang).cleaner.weeklyPrompt, ...(home ? { workspaceId: home.id } : {}) }
      : null
  }
  void extra.weekly(weeklyPlan)

  /** Today's count and the week it ends, oldest day first. */
  function report(): { today: Day; week: Day[] } {
    const days = weekOf(demo ? [] : week, dateOf(new Date()))
    return { today: days[days.length - 1]!, week: days }
  }

  // Someone clicked "tidy up": one agent, as a chat, with a modest model, away from the
  // person's projects where there is a place for it. Nothing else ever starts an agent.
  /** When a tidy-up agent of each kind was last asked for: a second click, or a second view,
   *  must not start a second one. */
  const tidiedAt = new Map<string, number>()

  orca.panels.handle('pod.tidy', async (input) => {
    if (demo) {
      return { started: false }
    }
    if (Date.now() - (tidiedAt.get(input.kind) ?? 0) < TIMING.tidyGapMs) {
      // The one already on its way is the answer.
      return { started: true }
    }
    tidiedAt.set(input.kind, Date.now())
    try {
      const context = await orca.host.call('workspace.readContext', {}).catch(() => null)
      const place = placeFor(
        places,
        await orca.settings.get('cleanerWorkspace'),
        context?.workspaceId ?? null
      )
      const agent = agentFor(await orca.settings.get('cleanerAgent'))
      if (!place || !agent) {
        orca.log(`tidy ${input.kind}: ${place ? 'no usable agent name' : 'no workspace to run in'}`)
        return { started: false }
      }
      const model = modelFor(agent, await orca.settings.get('cleanerModel'))
      const finding = [...system, ...dormant].find((candidate) => candidate.kind === input.kind)
      await LAUNCH.run({ agent, model, place, prompt: tidyPrompt(input.kind, finding, lang) })
      orca.log(`tidy ${input.kind}: ${agent}${model ? ` (${model})` : ''} in ${place.name}`)
      // The chat has no terminal: it shows up as a helper once its workspace is listed.
      want('all')
      return { started: true }
    } catch (error) {
      orca.log(`tidy ${input.kind}: ${String(error)}`)
      tidiedAt.delete(input.kind)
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
