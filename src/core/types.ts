// The Pod's data model. Pure types: no Orca API, no DOM.

export type AgentState = 'working' | 'blocked' | 'waiting' | 'done'

export type Outcome =
  | 'success'
  | 'failure'
  | 'cancellation'
  | 'superseded'
  | 'interruption'
  | 'unconfirmed'

/** One agent in a terminal pane; one orca in the Pod. */
export type Agent = {
  /** Stable while the pane lives; see `agentKey`. */
  key: string
  workspaceId: string | null
  workspaceName: string | null
  title: string | null
  /** What Orca calls the agent (`claude`, `codex`, ...); null until a listing names it. */
  kind: string | null
  state: AgentState
  /** Only meaningful while `state` is `done`. */
  outcome: Outcome | null
  /** Epoch milliseconds. */
  stateStartedAt: number
  sessionId: string | null
  /** An agent without a terminal: a session Orca runs by itself (a bot, a dispatched chat).
   *  A helper is in the pod only while it has something to do. */
  helper?: boolean
  /** Its subagents are still at work although the agent itself has finished its turn. Orca
   *  tells no more about subagents than that: not how many, and nothing while the agent
   *  itself works. */
  crew?: boolean
}

/** A status change: what an event knows. Missing fields keep the agent's earlier value. */
export type AgentUpdate = Pick<Agent, 'key' | 'state' | 'stateStartedAt'> &
  Partial<Omit<Agent, 'key' | 'state' | 'stateStartedAt'>>

export type PodState = { readonly agents: Readonly<Record<string, Agent>> }

export type PodEvent =
  /** A full listing of every workspace replaces the whole pod. */
  | { type: 'synced'; agents: Agent[] }
  /** A listing of one workspace replaces that workspace's agents. */
  | { type: 'workspaceSynced'; workspaceId: string; agents: Agent[] }
  | { type: 'agentChanged'; agent: AgentUpdate }
  | { type: 'workspaceRemoved'; workspaceId: string }

export type Summary = {
  total: number
  working: number
  /** Agents that cannot go on without you: Orca's `waiting` (a question) and `blocked`. */
  blocked: number
  succeeded: number
  failed: number
  /** Done without a clear success or failure. */
  ended: number
  workspaces: number
}

/** What the worker hands to every open Pod view. */
export type PodSnapshot = {
  agents: Agent[]
  summary: Summary
  /** The project each workspace belongs to, by workspace id, where Orca names one. */
  projects?: Record<string, string>
}
