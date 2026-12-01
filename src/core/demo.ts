// A made-up pod that shows every state and several vendors: for development, screenshots and
// the `demo` setting. Pure: no Orca API, no DOM.
import type { Agent, AgentState, Outcome } from './types'

const MINUTE = 60_000

function demoAgent(
  n: number,
  workspace: string,
  title: string,
  kind: string,
  state: AgentState,
  minutesAgo: number,
  now: number,
  outcome: Outcome | null = null
): Agent {
  return {
    key: `demo:${n}`,
    workspaceId: `demo:${workspace}`,
    workspaceName: workspace,
    title,
    kind,
    state,
    outcome,
    stateStartedAt: now - minutesAgo * MINUTE,
    sessionId: `demo-session-${n}`
  }
}

export function demoAgents(now: number): Agent[] {
  return [
    demoAgent(1, 'shop', 'api-tests', 'claude', 'working', 4, now),
    demoAgent(2, 'shop', 'review', 'codex', 'working', 12, now),
    demoAgent(3, 'docs', 'docs-draft', 'gemini', 'waiting', 8, now),
    demoAgent(4, 'docs', 'fix-login', 'claude', 'blocked', 1, now),
    demoAgent(5, 'infra', 'migration', 'claude', 'done', 2, now, 'success'),
    demoAgent(6, 'infra', 'sync-tests', 'deepseek', 'done', 6, now, 'failure'),
    demoAgent(7, 'tools', 'refactor', 'claude', 'working', 1, now),
    demoAgent(8, 'tools', 'triage', 'gemini', 'working', 3, now),
    demoAgent(9, 'tools', 'old-notes', 'codex', 'done', 95, now),
    demoAgent(10, 'shop', 'last-week', 'claude', 'done', 240, now, 'success'),
    { ...demoAgent(11, 'triage-bot', '', 'claude', 'working', 2, now), title: null, helper: true }
  ]
}
