// The view <-> worker contract, declared once: the worker and every Pod view read it.
import type { PodSnapshot } from './core/types'

declare module 'orca' {
  interface PluginRequests {
    /** The pod as the worker knows it now. `locale` is the view's language, which the worker
     *  has no other way to learn; it uses it for the status bar. */
    'pod.get': { input: { locale?: string }; output: PodSnapshot }
    /** Switches the made-up pod (the `demo` setting) and answers the pod shown from now on. */
    'pod.setDemo': { input: { on: boolean }; output: PodSnapshot }
    /** A visible view says it is watching. Only while one is does the worker pass on signs
     *  of life (`pod.pulse`); the lease runs out by itself, so a closed view costs nothing. */
    'pod.watch': { input: Record<string, never>; output: { until: number } }
  }
  interface PluginPanelEvents {
    /** Posted to every open view whenever the pod changes. */
    'pod.changed': PodSnapshot
    /** A working agent showed a sign of life (Orca repeated its status): its orca snaps a
     *  fish. Posted only while a view watches, and at most once per agent every few seconds. */
    'pod.pulse': { key: string }
  }
}
