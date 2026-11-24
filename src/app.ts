// The Pod view, shared by the sidebar panel and the editor tab: the tank, one line that says
// in words what the tank shows, and the vendor legend. It asks the plugin's worker for the pod
// and follows what the worker posts. A hidden view neither draws nor ticks.
import type { PodSnapshot } from './core/types'
import { vendorsOf } from './core/vendor'
import { sayingsOf } from './core/sayings'
import { langOf, summaryParts, text, type Lang } from './i18n'
import './protocol'
import type { Motion } from './render/layout'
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
  // Someone who asked their system for less motion gets a still tank, whatever the setting.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'off'
  }
  return value === 'calm' || value === 'off' ? value : 'full'
}

async function readOptions(lang: Lang): Promise<TankOptions> {
  const settings = await orca.settings.get().catch(() => ({}) as Record<string, unknown>)
  const t = text(lang)
  return {
    motion: motionOf(settings.motion),
    showNames: settings.showNames !== false,
    notes: { waiting: t.state.waiting, blocked: t.state.blocked, failure: t.state.failure },
    sayings: sayingsOf(lang),
    font: getComputedStyle(document.body).fontFamily || 'sans-serif'
  }
}

export async function startPod(root: HTMLElement): Promise<void> {
  const style = document.createElement('style')
  style.textContent = STYLE
  document.head.append(style)

  const lang = langOf(orca.locale)
  const t = text(lang)

  const view = el('div', 'pod')
  const head = el('div', 'head')
  const workspaces = el('span', 'muted')
  head.append(el('b', undefined, 'Pod'), workspaces)
  const tankHost = el('div', 'tank')
  const empty = el('div', 'empty', t.empty)
  const line = el('div')
  const legend = el('div', 'legend muted')
  view.append(head, tankHost, line, legend)
  root.replaceChildren(view)

  const tank = new Tank(tankHost, currentScheme(), await readOptions(lang))
  tankHost.append(empty)
  let pod: PodSnapshot | null = null

  /** The words around the tank change only when the pod does, so they are plain DOM. */
  function show(): void {
    if (!pod) {
      return
    }
    tank.setAgents(pod.agents, Date.now())
    empty.hidden = pod.agents.length > 0
    workspaces.textContent = pod.summary.workspaces > 0 ? t.workspaces(pod.summary.workspaces) : ''
    const parts = summaryParts(pod.summary, lang)
    line.replaceChildren()
    parts.forEach((part, index) => {
      if (index > 0) {
        line.append(' · ')
      }
      line.append(el('span', part.tone === 'plain' ? undefined : `${part.tone}-text`, part.text))
    })
    tank.describe(parts.map((part) => part.text).join(', '))
    legend.replaceChildren()
    for (const vendor of vendorsOf(pod.agents.map((agent) => agent.kind))) {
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
        void orca.plugin.request('pod.watch', {}).catch(() => undefined)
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
    void readOptions(lang).then((options) => tank.setOptions(options))
  })
  document.addEventListener('visibilitychange', watch)

  try {
    pod = await orca.plugin.request('pod.get', { locale: orca.locale })
  } catch (error) {
    root.replaceChildren(el('div', 'error muted', `Pod: ${String(error)}`))
    return
  }
  watch()
}
