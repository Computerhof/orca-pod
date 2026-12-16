// The cleaner fish looks after the pod and the machine it runs on: it notices what a person
// would want tidied up and offers a way to do it. It never does anything by itself.
// Pure: no Orca API, no DOM.
import { needsYou } from './behavior'
import type { Agent } from './types'

/** `forgotten`: an agent has been asking for a long time. `stuck`: one works but has given no
 *  sign of life for a long time. `outdated`: its program was updated since its session began,
 *  so it still runs the old one. `stale`: one finished long ago and is still open.
 *  `memory`, `disk`: the machine is running short. */
export type FindingKind =
  | 'forgotten'
  | 'stuck'
  | 'outdated'
  | 'stale'
  | 'memory'
  | 'disk'
  /** Workspaces nobody has touched for a long time: one finding for all of them. */
  | 'dormant'
  /** A session that ended in the middle of its work (only with the session history). */
  | 'interrupted'

export type Finding = {
  /** Stable while the finding is about the same thing: what "done" remembers. */
  id: string
  kind: FindingKind
  /** The agent's key; null when the finding is about the machine. */
  key: string | null
  /** Epoch milliseconds: since when. For the machine: when it was measured. */
  since: number
  /** For the machine: bytes still free, and of how many. */
  free?: number
  total?: number
  /** For `outdated`: the version the session runs and the one installed now. */
  runs?: string
  installed?: string
  /** For `outdated`: the fish can restart this one itself. */
  restart?: boolean
  /** For `dormant`: how many workspaces, and the names of the longest untouched ones. */
  count?: number
  names?: string[]
  /** For `interrupted`: the session to take up again. */
  session?: string
}

/** What the fish needs to know of a workspace to call it dormant. */
export type WorkspaceRow = {
  kind: string
  name: string
  terminalCount: number
  /** Epoch milliseconds; null when Orca does not know. */
  lastActivityAt: number | null
  /** The project's own checkout, not a worktree beside it: it can never be removed. */
  main?: boolean
}

/** A path as one spelling: Orca names the same folder with either slash, and a drive letter
 *  in either case. */
export function pathKey(path: string): string {
  const plain = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[A-Za-z]:/.test(plain) ? plain.toLowerCase() : plain
}

/** The main checkouts among the workspaces: a project's own folder is one, every other
 *  worktree of the project lies somewhere else. Hosts are told apart, since two machines can
 *  have the same path. */
export function mainCheckouts(
  projects: readonly { path: string; hostId: string | null }[]
): (workspace: { path: string; hostId: string | null }) => boolean {
  const key = (item: { path: string; hostId: string | null }) =>
    `${item.hostId ?? 'local'}|${pathKey(item.path)}`
  const mains = new Set(projects.map(key))
  return (workspace) => mains.has(key(workspace))
}

/** Free memory and disk space, in bytes. */
export type SystemSample = { memFree: number; memTotal: number; diskFree: number; diskTotal: number }

/** When the worker last heard from each agent. Before `from` it was not listening, so silence
 *  older than that proves nothing. */
export type Seen = { from: number; at: ReadonlyMap<string, number> }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const GB = 1024 ** 3
export const FORGOTTEN_AFTER = HOUR
/** Orca repeats a working agent's status again and again; this long without is suspicious. */
export const STUCK_AFTER = 45 * MINUTE
export const STALE_AFTER = DAY
/** Short of memory below this share of the total. */
export const MEMORY_SHARE = 0.05
/** Short of disk below this share of the total, or below this many bytes. */
export const DISK_SHARE = 0.05
export const DISK_BYTES = 10 * GB

/** What matters most comes first: the machine, someone waiting for you, a hunter that may
 *  hang, then what merely lies around. */
const ORDER: readonly FindingKind[] = [
  'memory',
  'disk',
  'forgotten',
  'stuck',
  'interrupted',
  'outdated',
  'stale',
  'dormant'
]
/** A worktree without a terminal that nobody touched for this long is dormant. */
export const DORMANT_AFTER = 30 * DAY

function about(agent: Agent, now: number, seen: Seen): Finding | null {
  const found = (kind: FindingKind, since: number): Finding => ({
    id: `${kind}:${agent.key}:${agent.stateStartedAt}`,
    kind,
    key: agent.key,
    since
  })
  const started = agent.stateStartedAt
  if (needsYou(agent)) {
    return now - started >= FORGOTTEN_AFTER ? found('forgotten', started) : null
  }
  if (agent.state === 'working') {
    const last = Math.max(started, seen.at.get(agent.key) ?? seen.from)
    return now - last >= STUCK_AFTER ? found('stuck', last) : null
  }
  // A helper leaves by itself when it is done; there is nothing to tidy up.
  return !agent.helper && now - started >= STALE_AFTER ? found('stale', started) : null
}

function sorted(findings: Finding[]): Finding[] {
  return findings.sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.since - b.since
  )
}

/** Every finding about the agents, the most pressing first and, within a kind, the oldest
 *  first. Without `seen`, a working agent counts as heard from when its state began. */
export function inspect(
  agents: readonly Agent[],
  now: number,
  seen: Seen = { from: 0, at: new Map() }
): Finding[] {
  const findings: Finding[] = []
  for (const agent of agents) {
    const finding = about(agent, now, seen)
    if (finding) {
      findings.push(finding)
    }
  }
  return sorted(findings)
}

/** What the machine is short of. Waving one away lasts for the day. */
export function inspectSystem(
  sample: SystemSample,
  now: number,
  memoryShare: number = MEMORY_SHARE
): Finding[] {
  const day = Math.floor(now / DAY)
  const findings: Finding[] = []
  if (sample.memTotal > 0 && sample.memFree < sample.memTotal * memoryShare) {
    findings.push({
      id: `memory:${day}`,
      kind: 'memory',
      key: null,
      since: now,
      free: sample.memFree,
      total: sample.memTotal
    })
  }
  if (
    sample.diskTotal > 0 &&
    (sample.diskFree < sample.diskTotal * DISK_SHARE || sample.diskFree < DISK_BYTES)
  ) {
    findings.push({
      id: `disk:${day}`,
      kind: 'disk',
      key: null,
      since: now,
      free: sample.diskFree,
      total: sample.diskTotal
    })
  }
  return findings
}

/** Worktrees nobody has touched for a long time, as one finding however many there are: they
 *  cost disk space, and a list of thirty would bury everything else. Folder workspaces are not
 *  counted (they are no checkout that could be removed), nor is a project's main checkout
 *  (the same holds for it), nor is one Orca knows no activity of.
 *  Waving it away lasts for the week. */
export function inspectWorkspaces(rows: readonly WorkspaceRow[], now: number): Finding[] {
  const dormant = rows
    .filter(
      (row) =>
        row.kind === 'worktree' &&
        !row.main &&
        row.terminalCount === 0 &&
        row.lastActivityAt !== null &&
        now - row.lastActivityAt >= DORMANT_AFTER
    )
    .sort((a, b) => a.lastActivityAt! - b.lastActivityAt!)
  const oldest = dormant[0]
  if (!oldest) {
    return []
  }
  return [
    {
      id: `dormant:${Math.floor(now / (7 * DAY))}`,
      kind: 'dormant',
      key: null,
      since: oldest.lastActivityAt!,
      count: dormant.length,
      names: dormant.slice(0, 5).map((row) => row.name)
    }
  ]
}

/** "2.1.346" out of whatever a program prints for `--version`; null when there is none. */
export function parseVersion(output: string): string | null {
  return /\d+\.\d+(\.\d+)?[\w.+-]*/.exec(output)?.[0] ?? null
}

/** A session is one agent in one terminal from start to end; a restart is a new one. */
export function sessionOf(agent: Pick<Agent, 'key' | 'sessionId'>): string {
  return `${agent.key}|${agent.sessionId ?? ''}`
}

/** Agents whose program was updated under them. `began` holds, per session, the version that
 *  was installed when the session was first seen; `installed` the version per agent kind now.
 *  Only an agent at rest is named: nobody restarts one in the middle of its work. */
export function inspectVersions(
  agents: readonly Agent[],
  began: ReadonlyMap<string, string>,
  installed: ReadonlyMap<string, string>,
  now: number
): Finding[] {
  const findings: Finding[] = []
  for (const agent of agents) {
    const runs = began.get(sessionOf(agent))
    const current = agent.kind ? installed.get(agent.kind) : undefined
    if (agent.state === 'done' && !agent.helper && runs && current && runs !== current) {
      findings.push({
        id: `outdated:${sessionOf(agent)}:${current}`,
        kind: 'outdated',
        key: agent.key,
        since: now,
        runs,
        installed: current
      })
    }
  }
  return findings
}

/** How to ask an agent's program to end, typed into its terminal. Only programs listed here
 *  can be restarted by the fish; for every other it only points the way. Each command is the
 *  one the program's own documentation or source names; none is guessed. */
const QUIT: Readonly<Record<string, string>> = {
  claude: '/exit',
  codex: '/quit',
  gemini: '/quit',
  'qwen-code': '/quit',
  copilot: '/exit'
}

export function quitFor(kind: string | null): string | null {
  return (kind && QUIT[kind.toLowerCase()]) || null
}

/** Whether the fish can restart this agent: at rest, in a terminal, with a session to take up
 *  again and a program it knows how to end. */
export function restartable(agent: Agent): boolean {
  return (
    agent.state === 'done' &&
    agent.key.startsWith('t:') &&
    !!agent.sessionId &&
    !!agent.workspaceId &&
    quitFor(agent.kind) !== null
  )
}

/** Everything the fish found, in order, without what a person waved away. */
export function pending(findings: readonly Finding[], done: ReadonlySet<string>): Finding[] {
  return sorted(findings.filter((finding) => !done.has(finding.id)))
}
