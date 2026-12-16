// The Pod view, shared by the sidebar panel and the editor tab: the tank, one line that says
// in words what the tank shows, and the vendor legend. It asks the plugin's worker for the pod
// and follows what the worker posts. A hidden view neither draws nor ticks.
import { pending, type Finding } from './core/cleaner'
import type { Day } from './core/day'
import type { Feat } from './core/feats'
import { contentFor, only, projectIn, projectsOf } from './core/pod'
import type { PodSnapshot } from './core/types'
import type { EditorDocumentApi } from 'orca/frame'
import { vendorsOf } from './core/vendor'
import { sayingsOf, timedOf } from './core/sayings'
import { cardOf, cleanerCard, dayText, findingText, tokensText, upcomingText, weekText, langOf, summaryParts, text, type Lang } from './i18n'
import './protocol'
import type { Motion } from './render/layout'
import { sceneryOf } from './render/scene'
import { Tank, type TankOptions } from './render/tank'
import { currentScheme } from './render/theme'

const STYLE = `
  html, body { height: 100%; }
  body { margin: 0; overflow: hidden; font: 13px var(--orca-font-sans, system-ui, sans-serif);
    color: var(--orca-foreground); background: var(--orca-background); }
  .pod { box-sizing: border-box; height: 100%; padding: 10px 12px; display: flex;
    flex-direction: column; gap: 8px; }
  .head { display: flex; justify-content: space-between; align-items: baseline; }
  .muted { color: var(--orca-muted-foreground); font-size: 12px; }
  .tank { flex: 1; min-height: 120px; border: 1px solid var(--orca-border);
    border-radius: var(--orca-radius, 8px); overflow: hidden; position: relative; }
  .empty { position: absolute; inset: 0; display: grid; place-items: center; color: #fff;
    opacity: .75; pointer-events: none; text-shadow: 0 1px 3px rgba(0,0,0,.5); }
  .empty[hidden] { display: none; }
  .blocked-text { color: #d9962a; font-weight: 600; }
  .success-text { color: #3fbf7f; }
  .failure-text { color: #e06c75; }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; min-height: 16px; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; }
  .error { padding: 12px; }
  .care { position: absolute; left: 8px; right: 8px; bottom: 8px; max-height: 60%;
    overflow: auto; padding: 8px 10px; border: 1px solid var(--orca-border);
    border-radius: var(--orca-radius, 8px); background: var(--orca-background);
    display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
  .care[hidden] { display: none; }
  .care-row { display: flex; align-items: center; gap: 6px; }
  .head select { margin-left: auto; max-width: 50%; font: inherit; font-size: 12px; color: inherit; background: var(--orca-background); border: 1px solid var(--orca-border); border-radius: 4px; }
  .care-row > span, .care-row > b { flex: 1; }
  .week { display: flex; align-items: flex-end; gap: 3px; height: 30px; }
  .week-day { display: flex; flex-direction: column; justify-content: flex-end; width: 10px; height: 100%; border-bottom: 1px solid var(--orca-border, currentColor); }
  .week-good { background: var(--orca-muted-foreground); }
  .week-bad { background: #e06c75; }
  .care button { font: inherit; color: inherit; background: transparent; cursor: pointer;
    border: 1px solid var(--orca-border); border-radius: 6px; padding: 2px 8px; }
  .care button:hover { background: var(--orca-border); }
`

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  content?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) {
    node.className = className
  }
  if (content !== undefined) {
    node.textContent = content
  }
  return node
}

function motionOf(value: unknown): Motion {
  // The Motion setting alone decides. The frame's `prefers-reduced-motion` does not: Orca
  // 1.4.277 reported `reduce` on a Windows that asks for no such thing, and the tank stood
  // still with no hint why. The report to the worker still carries what the frame says.
  return value === 'calm' || value === 'off' ? value : 'full'
}

/** Where the findings a person waved away are kept, for every view of the plugin. */
const DONE_KEY = 'cleaner.done'

/** How long a view waits before it asks a silent worker again. */
const RETRY_MS = 30_000

async function readOptions(lang: Lang): Promise<TankOptions & { cleaner: boolean }> {
  const settings = await orca.settings.get().catch(() => ({}) as Record<string, unknown>)
  const t = text(lang)
  return {
    cleaner: settings.cleaner !== false,
    motion: motionOf(settings.motion),
    showNames: settings.showNames !== false,
    chatter: settings.chatter !== false,
    daylight: settings.daylight !== false,
    latitude: typeof settings.latitude === 'number' ? settings.latitude : 48,
    notes: { waiting: t.state.waiting, blocked: t.state.blocked, failure: t.state.failure, helper: t.state.helper },
    scenery: sceneryOf(settings.scenery),
    sayings: sayingsOf(lang),
    timed: timedOf(lang),
    font: getComputedStyle(document.body).fontFamily || 'sans-serif'
  }
}

export async function startPod(
  root: HTMLElement,
  /** In a tab: the `.pod` file, which says which project the tab shows. */
  file?: EditorDocumentApi
): Promise<void> {
  const style = document.createElement('style')
  style.textContent = STYLE
  document.head.append(style)

  const lang = langOf(orca.locale)
  const t = text(lang)

  const view = el('div', 'pod')
  const head = el('div', 'head')
  const workspaces = el('span', 'muted')
  const chooser = document.createElement('select')
  chooser.hidden = true
  chooser.setAttribute('aria-label', t.project.label)
  head.append(el('b', undefined, 'Pod'), workspaces, chooser)
  const tankHost = el('div', 'tank')
  const empty = el('div', 'empty', t.empty)
  const line = el('div')
  const legend = el('div', 'legend muted')
  view.append(head, tankHost, line, legend)
  root.replaceChildren(view)

  let options = await readOptions(lang)
  const tank = new Tank(tankHost, currentScheme(), options)
  const care = el('div', 'care')
  care.hidden = true
  tankHost.append(empty, care)
  tank.onOpen = (key) => {
    void orca.plugin.request('pod.focus', { key }).catch(() => undefined)
  }
  /** With "Token appetite": tokens per agent key. */
  let tokens: Record<string, number> = {}
  let tokensToday = 0
  let upcoming: { name: string; nextRunAt: number }[] = []
  tank.card = (agent) => {
    const eaten = tokens[agent.key]
    return cardOf(agent, Date.now(), lang) + (eaten ? `\n${tokensText(eaten, lang)}` : '')
  }
  const glimpse = (key: string) =>
    orca.plugin.request('pod.glimpse', { key }).then((answer) => answer.mood)
  let pod: PodSnapshot | null = null
  /** The project this tab shows alone; null for every project (always so in the sidebar). */
  let project: string | null = null
  let fileVersion = 0
  if (file) {
    file.onDidChange((next) => {
      fileVersion = next.version
      const named = next.content.kind === 'text' ? projectIn(next.content.text) : null
      if (named !== project) {
        project = named
        show()
      }
    })
    chooser.addEventListener('change', () => {
      project = chooser.value || null
      show()
      void file
        .applyEdit({ baseVersion: fileVersion, content: { kind: 'text', text: contentFor(project) } })
        // A read-only file: the choice holds for as long as the tab is open.
        .catch(() => undefined)
    })
  }

  /** The projects to choose from: only in a tab, and only when there is a choice. */
  function choices(all: PodSnapshot): void {
    const names = projectsOf(all)
    chooser.hidden = !file || names.length < 2
    const wanted = ['', ...names].join('\n')
    if (chooser.dataset.names !== wanted) {
      chooser.dataset.names = wanted
      chooser.replaceChildren(
        ...['', ...names].map((name) => {
          const option = document.createElement('option')
          option.value = name
          option.textContent = name || t.project.all
          return option
        })
      )
    }
    chooser.value = project && names.includes(project) ? project : ''
  }

  // The cleaner fish: what it found, and what a person waved away.
  let done = new Set<string>()
  /** Everything the worker found; `findings` is what is left after "done". */
  let found: Finding[] = []
  let findings: Finding[] = []
  let canTidy = false
  let today: Day | null = null
  let week: Day[] = []
  let feats: { feat: Feat; date: string }[] = []
  let asked = 0
  void orca.storage
    .get(DONE_KEY)
    .then((stored) => {
      if (Array.isArray(stored)) {
        done = new Set(stored.filter((id): id is string => typeof id === 'string'))
        place()
      }
    })
    .catch(() => undefined)

  function button(label: string, act: () => void): HTMLButtonElement {
    const node = el('button', undefined, label)
    node.type = 'button'
    node.addEventListener('click', act)
    return node
  }

  function go(key: string): void {
    void orca.plugin.request('pod.focus', { key }).catch(() => undefined)
  }

  function wave(id: string): void {
    done.add(id)
    // Keep only what is still a finding, so the list cannot grow for ever.
    const live = new Set(found.map((finding) => finding.id))
    done = new Set([...done].filter((kept) => live.has(kept)))
    void orca.storage.set(DONE_KEY, [...done]).catch(() => undefined)
    place()
  }

  function tidy(finding: Finding, row: HTMLElement): void {
    if (finding.kind !== 'memory' && finding.kind !== 'disk' && finding.kind !== 'dormant') {
      return
    }
    // Starting takes a few seconds: the row says so at once, so nobody clicks twice and gets
    // two bots.
    row.replaceChildren(el('span', 'muted', t.cleaner.starting))
    void orca.plugin
      .request('pod.tidy', { kind: finding.kind })
      .catch(() => ({ started: false }))
      .then(({ started }) => {
        if (started) {
          // The bot is an orca in the pod now; the note has done its job.
          wave(finding.id)
        } else {
          row.replaceChildren(el('span', 'muted', t.cleaner.failed))
        }
      })
  }

  /** The list the fish opens: one row per finding, a way there and a way to wave it off. */
  function list(): void {
    const now = Date.now()
    const head = el('div', 'care-row')
    head.append(
      el('b', undefined, t.cleaner.name),
      button(t.cleaner.close, () => {
        care.hidden = true
      })
    )
    care.replaceChildren(head)
    if (findings.length === 0) {
      care.append(el('div', 'muted', t.cleaner.clean))
    }
    for (const finding of findings) {
      const agent = pod?.agents.find((candidate) => candidate.key === finding.key)
      const row = el('div', 'care-row')
      const key = finding.key
      row.append(el('span', undefined, findingText(finding, agent, now, lang)))
      if (key && finding.restart) {
        row.append(
          button(t.cleaner.restart, () => {
            row.replaceChildren(el('span', 'muted', t.cleaner.restarting))
            void orca.plugin
              .request('pod.restart', { key })
              .catch(() => ({ restarted: false }))
              .then(({ restarted }) => {
                if (restarted) {
                  wave(finding.id)
                } else {
                  row.replaceChildren(el('span', 'muted', t.cleaner.notRestarted))
                }
              })
          })
        )
      }
      const session = finding.session
      if (key) {
        row.append(button(t.cleaner.go, () => go(key)))
      } else if (finding.kind === 'interrupted' && session) {
        row.append(
          button(t.cleaner.resume, () => {
            row.replaceChildren(el('span', 'muted', t.cleaner.resuming))
            void orca.plugin
              .request('pod.resume', { sessionId: session })
              .catch(() => ({ started: false }))
              .then(({ started }) => {
                if (started) {
                  wave(finding.id)
                } else {
                  row.replaceChildren(el('span', 'muted', t.cleaner.notResumed))
                }
              })
          })
        )
      } else if (canTidy && finding.kind !== 'interrupted') {
        row.append(button(t.cleaner.tidy, () => tidy(finding, row)))
      }
      row.append(button(t.cleaner.done, () => wave(finding.id)))
      care.append(row)
    }
    // The day so far, below everything that wants attention.
    const counted = today ? dayText(today, lang) : null
    const report = [counted, tokensToday > 0 ? tokensText(tokensToday, lang) : null]
      .filter((part): part is string => part !== null)
      .join(' · ')
    if (report) {
      care.append(el('div', 'muted', report))
    }
    const next = upcomingText(upcoming, now, lang)
    if (next) {
      care.append(el('div', 'muted', next))
    }
    if (feats.length > 0) {
      const row = el('div', 'muted', `${t.cleaner.feats}: `)
      feats.forEach(({ feat }, index) => {
        const name = el('span', undefined, t.feat[feat][0])
        name.title = t.feat[feat][1]
        row.append(index > 0 ? ' · ' : '', name)
      })
      care.append(row)
    }
    // The week as seven small bars, today last: how much ended each day, failures in red.
    const most = Math.max(...week.map((day) => day.finished + day.failed), 0)
    if (most > 0 && week.some((day, index) => index < week.length - 1 && day.finished + day.failed > 0)) {
      const bars = el('div', 'week')
      bars.setAttribute('role', 'img')
      bars.setAttribute('aria-label', weekText(week, lang))
      bars.title = weekText(week, lang)
      for (const day of week) {
        const bar = el('span', 'week-day')
        const good = el('span', 'week-good')
        const bad = el('span', 'week-bad')
        good.style.height = `${Math.round((day.finished / most) * 28)}px`
        bad.style.height = `${Math.round((day.failed / most) * 28)}px`
        bar.append(bad, good)
        bars.append(bar)
      }
      care.append(bars)
    }
  }

  /** Asks the worker what the fish found; it knows the machine and who was heard from. */
  function tend(): void {
    if (!options.cleaner || !pod) {
      asked += 1
      found = []
      findings = []
      care.hidden = true
      tank.setCleaner(null)
      return
    }
    const mine = (asked += 1)
    void orca.plugin
      .request('pod.care', {})
      .then((answer) => {
        // An older answer must not overwrite a newer one.
        if (mine === asked) {
          found = answer.findings
          canTidy = answer.canTidy
          today = answer.today
          week = answer.week
          feats = answer.feats
          tank.setShells(feats.length)
          tokens = answer.tokens ?? {}
          tokensToday = answer.tokensToday ?? 0
          tank.setAppetite(tokens)
          upcoming = answer.automations ?? []
          const soon = Date.now() + 15 * 60_000
          tank.setClockFish(upcoming.map((each) => each.nextRunAt <= soon))
          tank.glimpse = answer.glimpse ? glimpse : null
          place()
        }
      })
      .catch(() => undefined)
  }

  function place(): void {
    if (!options.cleaner) {
      return
    }
    findings = pending(found, done)
    tank.setCleaner({
      key: findings[0]?.key ?? null,
      count: findings.length,
      card: cleanerCard(findings.length, lang)
    })
    if (!care.hidden) {
      list()
    }
  }
  tank.onCleaner = () => {
    care.hidden = !care.hidden
    if (!care.hidden) {
      list()
    }
  }

  /** The words around the tank change only when the pod does, so they are plain DOM. */
  function show(): void {
    if (!pod) {
      return
    }
    choices(pod)
    const seen = only(pod, project)
    tank.setAgents(seen.agents, Date.now())
    tend()
    empty.hidden = seen.agents.length > 0
    workspaces.textContent = seen.summary.workspaces > 0 ? t.workspaces(seen.summary.workspaces) : ''
    const parts = summaryParts(seen.summary, lang)
    line.replaceChildren()
    parts.forEach((part, index) => {
      if (index > 0) {
        line.append(' · ')
      }
      line.append(el('span', part.tone === 'plain' ? undefined : `${part.tone}-text`, part.text))
    })
    tank.describe(parts.map((part) => part.text).join(', '))
    legend.replaceChildren()
    for (const vendor of vendorsOf(seen.agents.map((agent) => agent.kind))) {
      const item = el('span')
      const dot = el('span', 'dot')
      dot.style.background = vendor.color
      item.append(dot, vendor.label)
      legend.append(item)
    }
  }

  // An orca grows impatient or falls asleep with time alone; once a minute is all that needs,
  // and only while someone can see it.
  let minute: ReturnType<typeof setInterval> | undefined
  function watch(): void {
    clearInterval(minute)
    minute = undefined
    const visible = document.visibilityState === 'visible'
    tank.setVisible(visible)
    if (visible) {
      show()
      // Once a minute: let time-driven changes show, and tell the worker someone still watches.
      minute = setInterval(() => {
        show()
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        void orca.plugin
          .request('pod.watch', { health: { ...tank.health(), reduced } })
          .catch(() => undefined)
      }, 60_000)
      void orca.plugin.request('pod.watch', {}).catch(() => undefined)
    }
  }

  orca.plugin.on('pod.changed', (next) => {
    pod = next
    // A hidden view only remembers; it draws when it is shown again.
    if (document.visibilityState === 'visible') {
      show()
    }
  })
  orca.plugin.on('pod.pulse', ({ key }) => {
    if (document.visibilityState === 'visible') {
      tank.pulse(key)
    }
  })
  orca.on('theme', ({ colorScheme }) => tank.setScheme(colorScheme))
  orca.settings.onDidChange(() => {
    void readOptions(lang).then((next) => {
      options = next
      tank.setOptions(next)
      show()
    })
  })
  document.addEventListener('visibilitychange', watch)

  // The worker may not answer yet (Orca starting, the plugin reloading): keep the tank and ask
  // again rather than give up for as long as the view lives.
  const notice = el('div', 'error muted')
  notice.hidden = true
  view.append(notice)
  async function load(): Promise<void> {
    try {
      pod = await orca.plugin.request('pod.get', { locale: orca.locale })
    } catch (error) {
      notice.textContent = `Pod: ${String(error)}`
      notice.hidden = false
      setTimeout(() => void load(), RETRY_MS)
      return
    }
    notice.hidden = true
    watch()
  }
  await load()
}
