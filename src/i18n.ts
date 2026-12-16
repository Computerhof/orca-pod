// Every sentence the Pod says, in German and English. Pure: no Orca API, no DOM.
import type { Day } from './core/day'
import { needsYou } from './core/behavior'
import type { Finding } from './core/cleaner'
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
    cleaner: {
      name: 'Putzerfisch',
      clean: 'Alles sauber.',
      today: (parts: string) => `Heute: ${parts}`,
      asked: (n: number) => (n === 1 ? '1 Rückfrage' : `${n} Rückfragen`),
      found: (n: number) => (n === 1 ? '1 Hinweis' : `${n} Hinweise`),
      forgotten: (name: string, time: string) => `${name} wartet seit ${time} auf dich`,
      stuck: (name: string, time: string) => `${name} jagt, aber seit ${time} ohne Lebenszeichen`,
      outdated: (name: string, runs: string, installed: string) =>
        `${name} läuft noch mit ${runs}, installiert ist ${installed}: neu starten`,
      memory: (free: string, total: string) => `Arbeitsspeicher knapp: ${free} von ${total} frei`,
      disk: (free: string, total: string) => `Platte fast voll: ${free} von ${total} frei`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} seit ${time} unberührt`
          : `${n} Workspaces seit über 30 Tagen unberührt, der älteste seit ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `In Orca liegen ${n} Workspaces (Git-Worktrees), die seit über 30 Tagen niemand angefasst hat, darunter: ${names}. Prüfe, welche gefahrlos entfernt werden können: \`orca workspace cleanup preview\` zeigt, was Orcas Aufräumregeln entfernen würden (nur die Vorschau, nicht ausführen), und Git zeigt je Worktree uncommittete Änderungen, nicht gepushte Commits und ob der Branch gemergt ist. Entferne nichts ohne meine ausdrückliche Zustimmung: Lege mir zuerst eine Liste mit Zustand, Größe und Empfehlung vor.`,
      tidy: 'Aufräum-Bot',
      starting: 'Bot wird gestartet …',
      restart: 'Neu starten',
      restarting: 'Wird neu gestartet …',
      notRestarted: 'Der Neustart hat nicht geklappt.',
      failed: 'Der Bot ließ sich nicht starten.',
      prompt: {
        memory: (free: string, total: string) =>
          `Der Arbeitsspeicher dieses Rechners ist knapp: ${free} von ${total} frei. Finde heraus, welche Prozesse am meisten belegen und welche davon entbehrlich sind (vergessene Dev-Server, Build-Prozesse, verwaiste Node- oder Docker-Prozesse). Wenn die Orca-Kommandozeile da ist, zeigt \`orca diagnostics memory\`, was Orca und seine Terminals belegen. Beende nichts ohne meine ausdrückliche Zustimmung: Lege mir zuerst eine Liste mit Belegung und Empfehlung vor.`,
        disk: (free: string, total: string) =>
          `Der Plattenplatz dieses Rechners ist knapp: ${free} von ${total} frei. Finde heraus, was am meisten Platz belegt und entbehrlich ist (alte Git-Worktrees, node_modules, Build-Ordner, Caches, temporäre Dateien, Docker-Images). Wenn die Orca-Kommandozeile da ist, zeigt \`orca workspace cleanup preview\`, welche Workspaces Orcas Aufräumregeln entfernen würden (nur die Vorschau, nicht ausführen). Lösche nichts ohne meine ausdrückliche Zustimmung: Lege mir zuerst eine Liste mit Größe und Empfehlung vor.`
      },
      stale: (name: string, time: string) => `${name} ist seit ${time} fertig und noch offen`,
      go: 'Hin',
      done: 'Erledigt',
      close: 'Schließen'
    },
    state: {
      working: 'jagt',
      blocked: 'braucht dich',
      waiting: 'fragt dich',
      success: 'fertig',
      failure: 'gescheitert',
      helper: 'Helfer',
      crew: 'Subagenten arbeiten noch',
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
    cleaner: {
      name: 'Cleaner fish',
      clean: 'All clean.',
      today: (parts: string) => `Today: ${parts}`,
      asked: (n: number) => (n === 1 ? '1 question' : `${n} questions`),
      found: (n: number) => (n === 1 ? '1 note' : `${n} notes`),
      forgotten: (name: string, time: string) => `${name} has waited ${time} for you`,
      stuck: (name: string, time: string) => `${name} hunts, but gave no sign of life for ${time}`,
      outdated: (name: string, runs: string, installed: string) =>
        `${name} still runs ${runs}, installed is ${installed}: restart it`,
      memory: (free: string, total: string) => `Short of memory: ${free} of ${total} free`,
      disk: (free: string, total: string) => `Disk nearly full: ${free} of ${total} free`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} untouched for ${time}`
          : `${n} workspaces untouched for over 30 days, the oldest for ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `Orca holds ${n} workspaces (Git worktrees) nobody has touched for over 30 days, among them: ${names}. Check which can go safely: \`orca workspace cleanup preview\` shows what Orca's cleanup rules would remove (the preview only, do not run them), and Git shows for each worktree uncommitted changes, unpushed commits and whether its branch is merged. Remove nothing without my explicit consent: first show me a list with state, size and a recommendation.`,
      tidy: 'Tidy-up bot',
      starting: 'Starting the bot …',
      restart: 'Restart',
      restarting: 'Restarting …',
      notRestarted: 'The restart did not work.',
      failed: 'The bot could not be started.',
      prompt: {
        memory: (free: string, total: string) =>
          `This machine is short of memory: ${free} of ${total} free. Find out which processes use the most and which of them can go (forgotten dev servers, build processes, orphaned Node or Docker processes). If the Orca command line is there, \`orca diagnostics memory\` shows what Orca and its terminals use. End nothing without my explicit consent: first show me a list with usage and a recommendation.`,
        disk: (free: string, total: string) =>
          `This machine is short of disk space: ${free} of ${total} free. Find out what uses the most space and can go (old Git worktrees, node_modules, build folders, caches, temporary files, Docker images). If the Orca command line is there, \`orca workspace cleanup preview\` shows which workspaces Orca's cleanup rules would remove (the preview only, do not run them). Delete nothing without my explicit consent: first show me a list with sizes and a recommendation.`
      },
      stale: (name: string, time: string) => `${name} finished ${time} ago and is still open`,
      go: 'Go',
      done: 'Done',
      close: 'Close'
    },
    state: {
      working: 'hunting',
      blocked: 'needs you',
      waiting: 'asks you',
      success: 'done',
      failure: 'failed',
      helper: 'helper',
      crew: 'subagents still at work',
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

/** "8 m", "2 h", "3 d": how long the agent has been in its state. */
export function since(stateStartedAt: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - stateStartedAt) / 60_000))
  if (minutes < 1) {
    return '<1 m'
  }
  if (minutes < 60) {
    return `${minutes} m`
  }
  const hours = Math.floor(minutes / 60)
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} d`
}

/** One finding of the cleaner fish as a sentence. */
export function findingText(
  finding: Finding,
  agent: Pick<Agent, 'title' | 'workspaceName'> | undefined,
  now: number,
  lang: Lang
): string {
  const t = TEXT[lang].cleaner
  if (finding.kind === 'memory' || finding.kind === 'disk') {
    return t[finding.kind](bytes(finding.free ?? 0, lang), bytes(finding.total ?? 0, lang))
  }
  if (finding.kind === 'dormant') {
    return t.dormant(finding.count ?? 1, namesOf(finding), since(finding.since, now))
  }
  const name = agent ? nameOf(agent) : 'Orca'
  if (finding.kind === 'outdated') {
    return t.outdated(name, finding.runs ?? '?', finding.installed ?? '?')
  }
  return t[finding.kind](name, since(finding.since, now))
}

/** "a, b, c …": the names a finding carries, with a mark when there are more. */
function namesOf(finding: Pick<Finding, 'count' | 'names'>): string {
  const names = finding.names ?? []
  return names.join(', ') + ((finding.count ?? names.length) > names.length ? ' …' : '')
}

/** "7.4 GB", in German "7,4 GB". */
export function bytes(amount: number, lang: Lang): string {
  const value = (amount / 1024 ** 3).toFixed(1)
  return `${lang === 'de' ? value.replace('.', ',') : value} GB`
}

/** What the tidy-up agent is asked to do. */
export function tidyPrompt(
  kind: 'memory' | 'disk' | 'dormant',
  finding: Pick<Finding, 'free' | 'total' | 'count' | 'names'> | undefined,
  lang: Lang
): string {
  if (kind === 'dormant') {
    return TEXT[lang].cleaner.dormantPrompt(finding?.count ?? 0, finding ? namesOf(finding) : '')
  }
  return TEXT[lang].cleaner.prompt[kind](
    bytes(finding?.free ?? 0, lang),
    bytes(finding?.total ?? 0, lang)
  )
}

/** The fish's daily report in one line, or null when nothing happened yet today. */
export function dayText(day: Pick<Day, 'finished' | 'failed' | 'asked'>, lang: Lang): string | null {
  const t = TEXT[lang]
  const parts = [
    day.finished > 0 ? t.succeeded(day.finished) : null,
    day.failed > 0 ? t.failed(day.failed) : null,
    day.asked > 0 ? t.cleaner.asked(day.asked) : null
  ].filter((part): part is string => part !== null)
  return parts.length > 0 ? t.cleaner.today(parts.join(' · ')) : null
}

/** What the pointer shows over the cleaner fish. */
export function cleanerCard(count: number, lang: Lang): string {
  const t = TEXT[lang].cleaner
  return `${t.name}\n${count === 0 ? t.clean : t.found(count)}`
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
  if (agent.crew) {
    facts.push(t.state.crew)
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
