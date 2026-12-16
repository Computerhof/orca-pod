// The Pod's optional senses, each behind a setting that is off by default because it needs
// access the Pod otherwise does without: the session history (how much an agent has eaten,
// which sessions were cut short) and the terminals' text (what an agent is really doing,
// whether its program asks for an update). Pure: no Orca API, no DOM.
import type { Mood } from './sayings'
import type { Agent, PodState } from './types'

// --- appetite: an orca grows round with the tokens its session has used

/** Below this many tokens an orca keeps its figure. Orca's count includes what a session read
 *  from its cache again and again, so a long session runs into the billions. */
export const LEAN = 10_000_000
/** From this many on it is as round as it gets. */
export const STUFFED = 3_000_000_000
export const MAX_GIRTH = 1.3

/** How much taller than its usual self an orca is drawn: 1 up to `MAX_GIRTH`. */
export function girthOf(tokens: number | undefined): number {
  if (!tokens || !Number.isFinite(tokens) || tokens <= LEAN) {
    return 1
  }
  const part = Math.min(1, Math.log(tokens / LEAN) / Math.log(STUFFED / LEAN))
  return Math.round((1 + (MAX_GIRTH - 1) * part) * 100) / 100
}

/** What Orca's session history says of one session. */
export type SessionRow = {
  sessionId: string
  agent: string
  workspaceId: string | null
  updatedAt: number
  totalTokens: number
  running: boolean
}

/** Tokens per agent in the pod, by agent key, and the tokens of every session that was
 *  touched since `dayStart` (those sessions' whole count: the history knows no finer one). */
export function appetite(
  agents: readonly Pick<Agent, 'key' | 'sessionId'>[],
  sessions: readonly SessionRow[],
  dayStart: number
): { tokens: Record<string, number>; today: number } {
  const bySession = new Map(sessions.map((session) => [session.sessionId, session.totalTokens]))
  const tokens: Record<string, number> = {}
  for (const agent of agents) {
    const eaten = agent.sessionId ? bySession.get(agent.sessionId) : undefined
    if (eaten) {
      tokens[agent.key] = eaten
    }
  }
  const today = sessions
    .filter((session) => session.updatedAt >= dayStart)
    .reduce((sum, session) => sum + session.totalTokens, 0)
  return { tokens, today }
}

// --- sessions cut short: an agent that vanished in the middle of its work

/** An agent that was at work when it disappeared from the pod. */
export type Lost = {
  sessionId: string
  kind: string
  workspaceId: string
  name: string
  at: number
}

export const MAX_LOST = 8
/** A session cut short longer ago than this is no longer offered. */
export const LOST_FOR = 3 * 24 * 60 * 60_000

/** The agents of `before` that were working and are gone in `after`. Whether they crashed or
 *  someone closed their terminal the pod cannot tell; the history can (see `stillLost`). */
export function lostBetween(before: PodState, after: PodState, now: number): Lost[] {
  const lost: Lost[] = []
  for (const agent of Object.values(before.agents)) {
    if (
      agent.state === 'working' &&
      !agent.helper &&
      agent.sessionId &&
      agent.kind &&
      agent.workspaceId &&
      !after.agents[agent.key] &&
      !Object.values(after.agents).some((other) => other.sessionId === agent.sessionId)
    ) {
      lost.push({
        sessionId: agent.sessionId,
        kind: agent.kind,
        workspaceId: agent.workspaceId,
        name: agent.title?.trim() || agent.workspaceName?.trim() || 'Orca',
        at: now
      })
    }
  }
  return lost
}

/** The remembered list with `more` added: one entry per session, the newest kept. */
export function rememberLost(known: readonly Lost[], more: readonly Lost[]): Lost[] {
  const bySession = new Map<string, Lost>()
  for (const lost of [...known, ...more]) {
    bySession.set(lost.sessionId, lost)
  }
  return [...bySession.values()].sort((a, b) => b.at - a.at).slice(0, MAX_LOST)
}

/** What is still worth offering: not too old, not running again (in the pod or, by the
 *  history's word, anywhere in Orca), and known to the history at all. */
export function stillLost(
  known: readonly Lost[],
  agents: readonly Pick<Agent, 'sessionId'>[],
  sessions: readonly SessionRow[],
  now: number
): Lost[] {
  const inPod = new Set(agents.map((agent) => agent.sessionId))
  const rows = new Map(sessions.map((session) => [session.sessionId, session]))
  return known.filter((lost) => {
    const row = rows.get(lost.sessionId)
    return now - lost.at < LOST_FOR && !inPod.has(lost.sessionId) && !!row && !row.running
  })
}

// --- a glimpse of the terminal: what the agent is at, as a mood and nothing more

const GLIMPSES: readonly (readonly [Mood, RegExp])[] = [
  ['testsRed', /\b[1-9]\d* (tests? )?(failed|failing|failures?)\b|\btests? failed\b|^\s*(✖|✗|×)\s/i],
  // A test runner's own shout, in capitals only: "0 failed" must not count.
  ['testsRed', /\bFAIL(ED)?\b/],
  ['testsGreen', /\b[1-9]\d* (tests? )?(passed|passing)\b|\ball tests passed\b|\btests? passed\b|^\s*ok\s+\S+\s+[\d.]+s/i],
  ['erroring', /(error|exception)\b|\b(traceback|panicked|fatal)\b/i],
  ['committing', /\bgit (commit|push)\b|^\s*\[[\w./-]+ [0-9a-f]{7,}\]|\bcreate mode \d+|\b[0-9a-f]{7,}\.\.[0-9a-f]{7,}\b/i],
  ['installing', /\b(npm|pnpm|yarn|bun) (install|add|i|ci)\b|\bpip3? install\b|\badded \d+ packages?\b|\bcargo (add|install)\b|\binstalling\b/i],
  ['building', /\b(compiling|compiled|building|bundling|transpiling)\b|\b(vite|webpack|cargo|dotnet|go|gradle) build\b|\btsc\b|\bmsbuild\b/i],
  ['searching', /\b(grep|ripgrep|searching|searched)\b|\brg \S/i]
]

/** What the newest telling line of a terminal says the agent is at, or null when nothing
 *  tells. Only this word ever leaves the worker; the text itself is dropped at once. */
export function glimpseOf(lines: readonly string[]): Mood | null {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]!
    for (const [mood, pattern] of GLIMPSES) {
      if (pattern.test(line)) {
        return mood
      }
    }
  }
  return null
}

const NOTICE =
  /update available|new version (is )?available|auto-?update failed|update installed|restart to (apply|update|upgrade)|run [`'"]?\S+ (update|upgrade)\b/i

/** Whether a terminal's newest lines carry a program's word that it wants an update. */
export function asksForUpdate(lines: readonly string[]): boolean {
  return lines.some((line) => NOTICE.test(line))
}

// --- automations: the next runs, as the tank shows them

/** An automation and when it runs next, in epoch milliseconds. */
export type Upcoming = { name: string; nextRunAt: number }
