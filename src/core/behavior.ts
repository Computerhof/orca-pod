// What an orca does, given what its agent does. Pure: no Orca API, no DOM.
import type { Agent } from './types'

/** Depth has meaning: rest at the surface, work in the middle, need you at the glass, fail on
 *  the floor. `back` is the distance: orcas that finished long ago, small and out of the way. */
export type Zone = 'surface' | 'mid' | 'glass' | 'floor' | 'back'

/** What the orca keeps doing while the state lasts. */
export type Pose = 'hunt' | 'nudge' | 'doze' | 'drift' | 'lie'

/** Played once when the state begins. `call` is the jump of an orca that wants you. */
export type Entrance = 'breach' | 'sink' | 'shake' | 'call'

export type Behavior = {
  zone: Zone
  pose: Pose
  entrance: Entrance | null
  bubble: '?' | '?!' | '!' | 'z' | null
  /** 0 calm to 1 eager: tail beat, bubble count, knocking pace. */
  intensity: number
}

const MINUTE = 60_000
export const EAGER_AFTER = 10 * MINUTE
export const IMPATIENT_AFTER = 2 * MINUTE
/** A finished orca dozes off after this long. */
export const DOZING_AFTER = 5 * MINUTE
/** A finished orca moves into the distance after this long. */
export const DISTANT_AFTER = 30 * MINUTE

/** Orca reports an agent that asks you something as `waiting` (measured: an open question in
 *  Claude Code) and has `blocked` beside it; both mean the agent cannot go on without you. */
export function needsYou(agent: Pick<Agent, 'state'>): boolean {
  return agent.state === 'waiting' || agent.state === 'blocked'
}

export function behave(
  agent: Pick<Agent, 'state' | 'outcome' | 'stateStartedAt'>,
  now: number
): Behavior {
  const elapsed = Math.max(0, now - agent.stateStartedAt)
  switch (agent.state) {
    case 'working':
      return {
        zone: 'mid',
        pose: 'hunt',
        entrance: null,
        bubble: null,
        intensity: elapsed >= EAGER_AFTER ? 1 : 0.6
      }
    case 'waiting':
    case 'blocked': {
      const impatient = elapsed >= IMPATIENT_AFTER
      return {
        zone: 'glass',
        pose: 'nudge',
        entrance: 'call',
        bubble: impatient ? '?!' : agent.state === 'waiting' ? '?' : '!',
        intensity: impatient ? 1 : 0.5
      }
    }
    case 'done':
      if (elapsed >= DISTANT_AFTER) {
        return { zone: 'back', pose: 'drift', entrance: null, bubble: null, intensity: 0.1 }
      }
      if (agent.outcome === 'failure') {
        return { zone: 'floor', pose: 'lie', entrance: 'sink', bubble: null, intensity: 0 }
      }
      if (agent.outcome === 'cancellation' || agent.outcome === 'interruption') {
        return { zone: 'surface', pose: 'drift', entrance: 'shake', bubble: null, intensity: 0.2 }
      }
      // Orca often names no outcome for a turn that simply ended; that is a job done too.
      return {
        zone: 'surface',
        pose: 'doze',
        entrance: 'breach',
        bubble: elapsed >= DOZING_AFTER ? 'z' : null,
        intensity: 0.3
      }
  }
}
