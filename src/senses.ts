// The Pod's optional senses, as the worker uses them. Each one is off until its setting is
// switched on, needs a capability and an Orca new enough, and asks Orca only when a view asks
// the worker: nothing here runs by itself. The logic is in ./core/extras; this file only talks
// to Orca.
import type { OrcaWorkerApi } from 'orca/worker'
import type { HostParams } from 'orca/host'
import { sessionOf, type Finding } from './core/cleaner'
import {
  appetite,
  asksForUpdate,
  glimpseOf,
  lostBetween,
  rememberLost,
  stillLost,
  type Lost,
  type SessionRow,
  type Upcoming
} from './core/extras'
import type { Mood } from './core/sayings'
import type { Agent, PodState } from './core/types'

export const SENSES = {
  /** The session history and the automations are asked for at most this often. */
  listMs: 300_000,
  /** At most one glimpse into a terminal in this time, whoever asks. */
  glimpseMs: 10_000,
  /** A resting agent's terminal is looked at for an update notice at most this often. */
  noticeMs: 1_800_000,
  /** How many of a terminal's newest lines a glimpse reads. */
  lines: 30
}

const LOST_KEY = 'senses.lost'
const WEEKLY_KEY = 'senses.weekly'
/** Mondays at nine. */
const WEEKLY_CRON = '0 9 * * 1'

export type Sensed = {
  findings: Finding[]
  tokens?: Record<string, number>
  tokensToday?: number
  automations?: Upcoming[]
  /** The view may ask for glimpses. */
  glimpse: boolean
}

export type Senses = {
  /** Everything the senses add to what the cleaner fish found. */
  sense(agents: readonly Agent[], now: number): Promise<Sensed>
  /** What the agent is at, by the look of its terminal; null when nothing tells. */
  glimpse(agent: Agent | undefined): Promise<Mood | null>
  /** The pod changed by a listing: remember who vanished in the middle of work. */
  compare(before: PodState, after: PodState): void
  /** Takes a session up again that was cut short. */
  resume(sessionId: string): Promise<boolean>
  /** Creates or removes the weekly tidy-up automation, as its setting says. */
  weekly(make: () => Promise<{ prompt: string; agent: string; workspaceId?: string } | null>): Promise<void>
}

export function senses(orca: OrcaWorkerApi): Senses {
  const granted = (capability: string) => orca.grantedCapabilities.includes(capability)
  const on = async (setting: string, capability: string, minor: number) =>
    orca.api.minor >= minor && granted(capability) && (await orca.settings.get(setting)) === true

  let sessions: SessionRow[] = []
  let sessionsAt = 0
  async function history(now: number): Promise<SessionRow[] | null> {
    if (!(await on('appetite', 'history:read', 9))) {
      return null
    }
    if (now - sessionsAt >= SENSES.listMs) {
      sessionsAt = now
      const listed = await orca.host.call('agent.listSessions', { limit: 200 })
      sessions = listed.sessions
    }
    return sessions
  }

  let upcoming: Upcoming[] = []
  let upcomingAt = 0
  async function automations(now: number): Promise<Upcoming[] | null> {
    if (!(await on('automations', 'automation:read', 8))) {
      return null
    }
    if (now - upcomingAt >= SENSES.listMs) {
      upcomingAt = now
      const listed = await orca.host.call('automation.list')
      upcoming = listed.automations
        .filter((each) => each.enabled && each.nextRunAt !== null)
        .map((each) => ({ name: each.name, nextRunAt: each.nextRunAt! }))
        .sort((a, b) => a.nextRunAt - b.nextRunAt)
        .slice(0, 5)
    }
    return upcoming.filter((each) => each.nextRunAt > now)
  }

  async function read(agent: Agent): Promise<string[] | null> {
    if (!agent.key.startsWith('t:') || agent.helper) {
      return null
    }
    const { lines } = await orca.host.call('terminal.read', {
      terminalId: agent.key.slice(2),
      maxLines: SENSES.lines
    })
    return lines
  }

  /** Per session: when its terminal was last looked at, and what it said then. */
  const noticed = new Map<string, { at: number; asks: boolean }>()
  async function notices(agents: readonly Agent[], now: number): Promise<Finding[]> {
    if (!(await on('terminalText', 'terminal:read', 3))) {
      return []
    }
    const findings: Finding[] = []
    for (const agent of agents) {
      if (agent.state !== 'done' || agent.helper || !agent.key.startsWith('t:')) {
        continue
      }
      const session = sessionOf(agent)
      let known = noticed.get(session)
      if (!known || now - known.at >= SENSES.noticeMs) {
        const lines = await read(agent).catch(() => null)
        known = { at: now, asks: lines ? asksForUpdate(lines) : false }
        noticed.set(session, known)
      }
      if (known.asks) {
        findings.push({ id: `notice:${session}`, kind: 'outdated', key: agent.key, since: known.at })
      }
    }
    for (const session of noticed.keys()) {
      if (!agents.some((agent) => sessionOf(agent) === session)) {
        noticed.delete(session)
      }
    }
    return findings
  }

  let lost: Lost[] | null = null
  async function known(): Promise<Lost[]> {
    if (lost === null) {
      const stored = await orca.storage.get(LOST_KEY).catch(() => null)
      lost = Array.isArray(stored)
        ? (stored as Lost[]).filter(
            (each) =>
              each &&
              typeof each.sessionId === 'string' &&
              typeof each.kind === 'string' &&
              typeof each.workspaceId === 'string' &&
              typeof each.name === 'string' &&
              typeof each.at === 'number'
          )
        : []
    }
    return lost
  }
  function keep(next: Lost[]): void {
    lost = next
    void orca.storage.set(LOST_KEY, next).catch(() => undefined)
  }

  let glimpsedAt = 0

  return {
    async sense(agents, now) {
      const sensed: Sensed = { findings: [], glimpse: false }
      const fail = (what: string) => (error: unknown) => {
        orca.log(`${what}: ${String(error)}`)
        return null
      }
      const rows = await history(now).catch(fail('session history'))
      if (rows) {
        const dayStart = new Date(now).setHours(0, 0, 0, 0)
        const eaten = appetite(agents, rows, dayStart)
        sensed.tokens = eaten.tokens
        sensed.tokensToday = eaten.today
        const remembered = await known()
        const offered = stillLost(remembered, agents, rows, now)
        // What the history no longer offers is forgotten, except while the history is stale.
        if (offered.length !== remembered.length && now - sessionsAt === 0) {
          keep(offered)
        }
        for (const each of offered) {
          sensed.findings.push({
            id: `interrupted:${each.sessionId}`,
            kind: 'interrupted',
            key: null,
            since: each.at,
            names: [each.name],
            session: each.sessionId
          })
        }
      }
      const next = await automations(now).catch(fail('automations'))
      if (next) {
        sensed.automations = next
      }
      sensed.findings.push(...((await notices(agents, now).catch(fail('terminal'))) ?? []))
      sensed.glimpse = await on('terminalText', 'terminal:read', 3).catch(() => false)
      return sensed
    },

    async glimpse(agent) {
      const now = Date.now()
      if (!agent || agent.state !== 'working' || now - glimpsedAt < SENSES.glimpseMs) {
        return null
      }
      if (!(await on('terminalText', 'terminal:read', 3))) {
        return null
      }
      glimpsedAt = now
      const lines = await read(agent).catch(() => null)
      return lines ? glimpseOf(lines) : null
    },

    compare(before, after) {
      // Remembered whatever the setting says: it costs nothing, and a session lost before the
      // setting was switched on can still be offered after.
      const gone = lostBetween(before, after, Date.now())
      if (gone.length > 0) {
        void known().then((remembered) => keep(rememberLost(remembered, gone)))
      }
    },

    async resume(sessionId) {
      const remembered = await known()
      const session = remembered.find((each) => each.sessionId === sessionId)
      if (!session || !granted('agent:launch') || orca.api.minor < 8) {
        return false
      }
      try {
        const { started } = await orca.host.call('agent.resume', {
          workspaceId: session.workspaceId,
          agent: session.kind as HostParams<'agent.resume'>['agent'],
          sessionId
        })
        orca.log(`resume ${sessionId}: ${started ? 'taken up again' : 'already running'}`)
        keep(remembered.filter((each) => each.sessionId !== sessionId))
        return started
      } catch (error) {
        orca.log(`resume ${sessionId}: ${String(error)}`)
        return false
      }
    },

    async weekly(make) {
      if (!granted('automation:write') || orca.api.minor < 8) {
        return
      }
      const wanted = (await orca.settings.get('weeklyTidy')) === true
      const stored = await orca.storage.get(WEEKLY_KEY).catch(() => null)
      const id = typeof stored === 'string' ? stored : null
      try {
        if (wanted && !id) {
          const plan = await make()
          if (!plan) {
            orca.log('weekly tidy-up: no agent to run it')
            return
          }
          const { automationId } = await orca.host.call('automation.create', {
            name: 'Pod: weekly tidy-up',
            prompt: plan.prompt,
            agent: plan.agent,
            ...(plan.workspaceId ? { workspaceId: plan.workspaceId } : {}),
            schedule: WEEKLY_CRON,
            creationKey: 'pod-weekly-tidy'
          })
          await orca.storage.set(WEEKLY_KEY, automationId)
          orca.log(`weekly tidy-up: automation ${automationId} created`)
        } else if (!wanted && id) {
          const { deleted, reason } = await orca.host.call('automation.delete', { automationId: id })
          if (deleted || reason !== 'cancelled') {
            await orca.storage.delete(WEEKLY_KEY)
          }
          orca.log(`weekly tidy-up: automation ${deleted ? 'removed' : `kept (${reason})`}`)
        }
      } catch (error) {
        orca.log(`weekly tidy-up: ${String(error)}`)
      }
    }
  }
}
