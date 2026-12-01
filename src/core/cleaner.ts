// The cleaner fish looks after the pod: it notices what a person would want tidied up and
// offers to take them there. It never does anything by itself. Pure: no Orca API, no DOM.
import { needsYou } from './behavior'
import type { Agent } from './types'

/** `forgotten`: an agent has been asking for a long time. `stuck`: one has been working for
 *  hours without ever changing state. `stale`: one finished long ago and is still open. */
export type FindingKind = 'forgotten' | 'stuck' | 'stale'

export type Finding = {
  /** Stable while the agent stays in the state the finding is about: what "done" remembers. */
  id: string
  kind: FindingKind
  /** The agent's key. */
  key: string
  /** Epoch milliseconds: since when. */
  since: number
}

const HOUR = 3_600_000
export const FORGOTTEN_AFTER = HOUR
export const STUCK_AFTER = 3 * HOUR
export const STALE_AFTER = 24 * HOUR

/** What matters most comes first: someone waiting for you, then a hunter that may hang, then
 *  what merely lies around. */
const ORDER: readonly FindingKind[] = ['forgotten', 'stuck', 'stale']

function kindOf(agent: Agent, now: number): FindingKind | null {
  const elapsed = now - agent.stateStartedAt
  if (needsYou(agent)) {
    return elapsed >= FORGOTTEN_AFTER ? 'forgotten' : null
  }
  if (agent.state === 'working') {
    return elapsed >= STUCK_AFTER ? 'stuck' : null
  }
  // A helper leaves by itself when it is done; there is nothing to tidy up.
  return !agent.helper && elapsed >= STALE_AFTER ? 'stale' : null
}

/** Every finding in the pod, the most pressing first and, within a kind, the oldest first.
 *  `done` holds the ids a person waved away. */
export function inspect(
  agents: readonly Agent[],
  now: number,
  done: ReadonlySet<string> = new Set()
): Finding[] {
  const findings: Finding[] = []
  for (const agent of agents) {
    const kind = kindOf(agent, now)
    if (kind) {
      const id = `${kind}:${agent.key}:${agent.stateStartedAt}`
      if (!done.has(id)) {
        findings.push({ id, kind, key: agent.key, since: agent.stateStartedAt })
      }
    }
  }
  return findings.sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.since - b.since
  )
}
