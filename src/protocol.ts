// The view <-> worker contract, declared once: the worker and every Pod view read it.
import type { Finding } from './core/cleaner'
import type { Day } from './core/day'
import type { PodSnapshot } from './core/types'

/** How a visible view fared since it last reported: the worker writes a view that stands
 *  still, or one whose drawing failed, to the plugin log, the only place a developer can read. */
export type ViewHealth = {
  /** Frames drawn since the last report. */
  frames: number
  /** The frame rate the tank wants now; 0 means it means to stand still. */
  rate: number
  orcas: number
  /** Why the rate is what it is: the motion in force, whether the tank believes it is seen,
   *  its width, and whether the system asks for less motion. */
  motion: string
  visible: boolean
  width: number
  reduced: boolean
  /** The first error a frame threw since the last report. */
  error?: string
}

declare module 'orca' {
  interface PluginRequests {
    /** The pod as the worker knows it now. `locale` is the view's language, which the worker
     *  has no other way to learn; it uses it for the status bar. */
    'pod.get': { input: { locale?: string }; output: PodSnapshot }
    /** Switches the made-up pod (the `demo` setting) and answers the pod shown from now on. */
    'pod.setDemo': { input: { on: boolean }; output: PodSnapshot }
    /** A visible view says it is watching. Only while one is does the worker pass on signs
     *  of life (`pod.pulse`); the lease runs out by itself, so a closed view costs nothing. */
    'pod.watch': { input: { health?: ViewHealth }; output: { until: number } }
    /** Someone clicked an orca to go to its agent: Orca shows the terminal's workspace and
     *  focuses its pane. `focused` is false when Orca did not move there (or cannot: an older
     *  Orca, the made-up pod, an agent without a terminal). */
    'pod.focus': { input: { key: string }; output: { focused: boolean } }
    /** What the cleaner fish found, about the agents and the machine, before anything a person
     *  waved away is taken out. `canTidy`: the worker may start a tidy-up agent. */
    'pod.care': {
      input: Record<string, never>
      /** `today`: what happened in the pod since midnight, as far as the worker saw it. */
      output: { findings: Finding[]; canTidy: boolean; today: Day }
    }
    /** Someone asked the cleaner fish to tidy up: starts an agent, in the background, that
     *  looks into what the machine is short of and proposes what to do. It is told to delete
     *  or end nothing without asking. Where and with which model: see ./core/launch. */
    'pod.tidy': { input: { kind: 'memory' | 'disk' | 'dormant' }; output: { started: boolean } }
    /** Someone asked the cleaner fish to restart an agent that runs an old program: the worker
     *  asks the program to end (its terminal closes with it), waits until Orca no longer lists
     *  the agent, and takes its session up again in a new terminal. `restarted` is false when
     *  any step did not happen; if the agent did not end, nothing else is tried. */
    'pod.restart': { input: { key: string }; output: { restarted: boolean } }
    /** The last report a view sent and when, for `orca plugin dev request . pod.health`. */
    'pod.health': { input: Record<string, never>; output: { at: number; health: ViewHealth } | null }
  }
  interface PluginPanelEvents {
    /** Posted to every open view whenever the pod changes. */
    'pod.changed': PodSnapshot
    /** A working agent showed a sign of life (Orca repeated its status): its orca snaps a
     *  fish. Posted only while a view watches, and at most once per agent every few seconds. */
    'pod.pulse': { key: string }
  }
}
