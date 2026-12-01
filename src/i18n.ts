// Every sentence the Pod says, in German and English. Pure: no Orca API, no DOM.
import { needsYou } from './core/behavior'
import type { Agent, Summary } from './core/types'
import { vendorOf } from './core/vendor'

export type Lang = 'de' | 'en'

/** Orca's locale is a BCP-47 tag; German speakers get German, everyone else English. */
export function langOf(locale: string | null | undefined): Lang {
  return locale?.toLowerCase().startsWith('de') ? 'de' : 'en'
}

const TEXT = {
  de: {
    empty: 'Kein Orca unterwegs',
    orcas: (n: number) => (n === 1 ? '1 Orca' : `${n} Orcas`),
    working: (n: number) => (n === 1 ? '1 jagt' : `${n} jagen`),
    blocked: (n: number) => (n === 1 ? '1 wartet auf dich' : `${n} warten auf dich`),
    succeeded: (n: number) => `${n} fertig`,
    failed: (n: number) => `${n} gescheitert`,
    ended: (n: number) => (n === 1 ? '1 ruht' : `${n} ruhen`),
    workspaces: (n: number) => (n === 1 ? '1 Workspace' : `${n} Workspaces`),
    notify: (name: string) => `${name} braucht dich`,
    go: { click: 'Klick: zum Agenten', double: 'Doppelklick: zum Agenten' },
    state: {
      working: 'jagt',
      blocked: 'braucht dich',
      waiting: 'fragt dich',
      success: 'fertig',
      failure: 'gescheitert',
      helper: 'Helfer',
      ended: 'ruht'
    }
  },
  en: {
    empty: 'No orca in sight',
    orcas: (n: number) => (n === 1 ? '1 orca' : `${n} orcas`),
    working: (n: number) => `${n} hunting`,
    blocked: (n: number) => (n === 1 ? '1 waiting for you' : `${n} waiting for you`),
    succeeded: (n: number) => `${n} done`,
    failed: (n: number) => `${n} failed`,
    ended: (n: number) => `${n} resting`,
    workspaces: (n: number) => (n === 1 ? '1 workspace' : `${n} workspaces`),
    notify: (name: string) => `${name} needs you`,
    go: { click: 'Click: go to the agent', double: 'Double click: go to the agent' },
    state: {
      working: 'hunting',
      blocked: 'needs you',
      waiting: 'asks you',
      success: 'done',
      failure: 'failed',
      helper: 'helper',
      ended: 'resting'
    }
  }
} as const

export function text(lang: Lang) {
  return TEXT[lang]
}

export type StateTone = 'working' | 'blocked' | 'waiting' | 'success' | 'failure' | 'ended'

/** One word for how an agent is doing; the same six cases the summary counts. */
export function stateTone(agent: Pick<Agent, 'state' | 'outcome'>): StateTone {
  if (agent.state !== 'done') {
    return agent.state
  }
  if (agent.outcome === 'success') {
    return 'success'
  }
  return agent.outcome === 'failure' ? 'failure' : 'ended'
}

/** Name tag: the terminal title, else the workspace, else just "Orca". */
export function nameOf(agent: Pick<Agent, 'title' | 'workspaceName'>): string {
  return agent.title?.trim() || agent.workspaceName?.trim() || 'Orca'
}

/** "8 m", "2 h": how long the agent has been in its state. */
export function since(stateStartedAt: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - stateStartedAt) / 60_000))
  if (minutes < 1) {
    return '<1 m'
  }
  return minutes < 60 ? `${minutes} m` : `${Math.floor(minutes / 60)} h`
}

/** What the pointer shows over an orca: who it is, where it lives, how it is doing and for how
 *  long, and how to get to its agent. Lines, top to bottom. */
export function cardOf(agent: Agent, now: number, lang: Lang): string {
  const t = TEXT[lang]
  const name = nameOf(agent)
  const workspace = agent.workspaceName?.trim()
  const lines = [name]
  if (workspace && workspace !== name) {
    lines.push(workspace)
  }
  const facts = [vendorOf(agent.kind).label, t.state[stateTone(agent)]]
  if (agent.helper) {
    facts.push(t.state.helper)
  }
  facts.push(since(agent.stateStartedAt, now))
  lines.push(facts.join(' · '))
  lines.push(needsYou(agent) ? t.go.click : t.go.double)
  return lines.join('\n')
}

/** A part of a line; `tone` lets a view colour it without parsing the sentence. */
export type Part = { text: string; tone: 'plain' | 'blocked' | 'success' | 'failure' }

/** The line under the tank: every count that is not zero, the pod size first. */
export function summaryParts(summary: Summary, lang: Lang): Part[] {
  const t = TEXT[lang]
  if (summary.total === 0) {
    return [{ text: t.empty, tone: 'plain' }]
  }
  const parts: Part[] = [{ text: t.orcas(summary.total), tone: 'plain' }]
  if (summary.working > 0) {
    parts.push({ text: t.working(summary.working), tone: 'plain' })
  }
  if (summary.blocked > 0) {
    parts.push({ text: t.blocked(summary.blocked), tone: 'blocked' })
  }
  if (summary.succeeded > 0) {
    parts.push({ text: t.succeeded(summary.succeeded), tone: 'success' })
  }
  if (summary.failed > 0) {
    parts.push({ text: t.failed(summary.failed), tone: 'failure' })
  }
  if (summary.ended > 0) {
    parts.push({ text: t.ended(summary.ended), tone: 'plain' })
  }
  return parts
}

/** The status bar has room for little: who needs you first, then who works. */
export function statusBarText(summary: Summary, lang: Lang): string {
  const t = TEXT[lang]
  if (summary.total === 0) {
    return 'Pod'
  }
  const parts: string[] = []
  if (summary.blocked > 0) {
    parts.push(t.blocked(summary.blocked))
  }
  if (summary.working > 0) {
    parts.push(t.working(summary.working))
  }
  return parts.length > 0 ? parts.join(' · ') : t.orcas(summary.total)
}

export type StatusTone = 'neutral' | 'warning' | 'danger'

/** Amber when an agent needs you: the one thing the status bar must not let you miss. */
export function statusBarTone(summary: Summary): StatusTone {
  return summary.blocked > 0 ? 'warning' : 'neutral'
}
