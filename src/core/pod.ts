// The Pod as a pure reducer: events in, state out. No Orca API, no DOM.
import { needsYou } from './behavior'
import type { Agent, PodEvent, PodSnapshot, PodState, Summary } from './types'

export const emptyPod: PodState = { agents: {} }

/** Orca names a pane by `terminalId` in listings and by `paneKey` in events (with `terminalId`
 *  when it lists the terminal), so the terminal id wins and the pane key is the fallback. */
export function agentKey(ids: { terminalId?: string | null; paneKey?: string | null }): string | null {
  if (ids.terminalId) {
    return `t:${ids.terminalId}`
  }
  if (ids.paneKey) {
    return `p:${ids.paneKey}`
  }
  return null
}

function fromList(agents: Agent[]): Record<string, Agent> {
  const next: Record<string, Agent> = {}
  for (const agent of agents) {
    next[agent.key] = agent
  }
  return next
}

export function reduce(pod: PodState, event: PodEvent): PodState {
  switch (event.type) {
    case 'synced':
      return { agents: fromList(event.agents) }
    case 'workspaceSynced': {
      const kept = Object.values(pod.agents).filter((a) => a.workspaceId !== event.workspaceId)
      return { agents: fromList([...kept, ...event.agents]) }
    }
    case 'workspaceRemoved': {
      const kept = Object.values(pod.agents).filter((a) => a.workspaceId !== event.workspaceId)
      return kept.length === Object.keys(pod.agents).length ? pod : { agents: fromList(kept) }
    }
    case 'agentChanged': {
      const update = event.agent
      const before = pod.agents[update.key]
      const agent: Agent = {
        key: update.key,
        workspaceId: update.workspaceId ?? before?.workspaceId ?? null,
        workspaceName: update.workspaceName ?? before?.workspaceName ?? null,
        title: update.title ?? before?.title ?? null,
        kind: update.kind ?? before?.kind ?? null,
        state: update.state,
        // An outcome belongs to one `done`; it never carries over into the next state.
        outcome: update.state === 'done' ? (update.outcome ?? null) : null,
        stateStartedAt: update.stateStartedAt,
        sessionId: update.sessionId ?? before?.sessionId ?? null,
        ...((update.helper ?? before?.helper) ? { helper: true } : {}),
        // Told anew with every change; it never carries over.
        ...(update.crew ? { crew: true } : {})
      }
      return { agents: { ...pod.agents, [agent.key]: agent } }
    }
  }
}

/** Families together (by workspace), then a stable order inside each. */
export function listAgents(pod: PodState): Agent[] {
  return Object.values(pod.agents).sort(
    (a, b) =>
      (a.workspaceId ?? '').localeCompare(b.workspaceId ?? '') || a.key.localeCompare(b.key)
  )
}

export function summarize(pod: PodState): Summary {
  const summary: Summary = {
    total: 0,
    working: 0,
    blocked: 0,
    succeeded: 0,
    failed: 0,
    ended: 0,
    workspaces: 0
  }
  const workspaces = new Set<string>()
  for (const agent of Object.values(pod.agents)) {
    summary.total += 1
    if (agent.workspaceId) {
      workspaces.add(agent.workspaceId)
    }
    if (agent.state === 'working') {
      summary.working += 1
    } else if (needsYou(agent)) {
      summary.blocked += 1
    } else if (agent.outcome === 'success') {
      summary.succeeded += 1
    } else if (agent.outcome === 'failure') {
      summary.failed += 1
    } else {
      summary.ended += 1
    }
  }
  summary.workspaces = workspaces.size
  return summary
}

export function snapshot(pod: PodState, projects?: Record<string, string>): PodSnapshot {
  return { agents: listAgents(pod), summary: summarize(pod), ...(projects ? { projects } : {}) }
}

/** The projects a pod's workspaces belong to, in alphabetical order. */
export function projectsOf(pod: PodSnapshot): string[] {
  return [...new Set(Object.values(pod.projects ?? {}))].sort((a, b) => a.localeCompare(b))
}

/** The pod with only one project's agents, counted anew. A project nobody knows (any more)
 *  leaves the pod as it is: an empty tank would look like a fault. */
export function only(pod: PodSnapshot, project: string | null): PodSnapshot {
  const projects = pod.projects ?? {}
  if (!project || !Object.values(projects).includes(project)) {
    return pod
  }
  const agents = pod.agents.filter(
    (agent) => agent.workspaceId !== null && projects[agent.workspaceId] === project
  )
  const state: PodState = { agents: Object.fromEntries(agents.map((agent) => [agent.key, agent])) }
  return { agents, summary: summarize(state), projects }
}

/** What a `.pod` file says: which project its tab shows. Anything else means every project. */
export function projectIn(content: string): string | null {
  try {
    const project = (JSON.parse(content) as { project?: unknown } | null)?.project
    return typeof project === 'string' && project.trim() ? project.trim() : null
  } catch {
    return null
  }
}

export function contentFor(project: string | null): string {
  return `${JSON.stringify(project ? { project } : {}, null, 2)}\n`
}
