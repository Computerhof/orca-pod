// Feats: small things the pod has achieved, each kept for good and shown as a shell on the
// seabed. Pure: no Orca API, no DOM.
import type { Day } from './day'

export const FEATS = ['nightShift', 'earlyBird', 'greenWave', 'busyDay', 'fullHouse', 'steadyWeek'] as const
export type Feat = (typeof FEATS)[number]

/** Which feats were earned and on which day, and how many turns in a row ended well. */
export type Feats = { earned: Partial<Record<Feat, string>>; streak: number }

export const NO_FEATS: Feats = { earned: {}, streak: 0 }

/** A run of this many turns without a failure is a green wave. */
export const WAVE = 10
/** This many turns ended in one day is a busy day. */
export const BUSY = 25
/** This many orcas hunting at once is a full house. */
export const HOUSE = 5

/** What was stored, as far as it makes sense. */
export function featsOf(stored: unknown): Feats {
  const kept = stored as Partial<Feats> | null
  if (!kept || typeof kept !== 'object') {
    return NO_FEATS
  }
  const earned: Partial<Record<Feat, string>> = {}
  for (const feat of FEATS) {
    const date = (kept.earned as Record<string, unknown> | undefined)?.[feat]
    if (typeof date === 'string') {
      earned[feat] = date
    }
  }
  const streak = typeof kept.streak === 'number' && kept.streak > 0 ? Math.floor(kept.streak) : 0
  return { earned, streak }
}

function earn(feats: Feats, feat: Feat, date: string, when: boolean): Feats {
  return when && !feats.earned[feat] ? { ...feats, earned: { ...feats.earned, [feat]: date } } : feats
}

/** The feats after a turn ended. `hour` is the local hour it ended at, `week` the last seven
 *  days with this turn already counted, today last. */
export function afterTurn(
  feats: Feats,
  turn: { failed: boolean; hour: number; week: readonly Day[] }
): Feats {
  const today = turn.week[turn.week.length - 1]
  const date = today?.date ?? ''
  let next: Feats = { ...feats, streak: turn.failed ? 0 : feats.streak + 1 }
  if (!turn.failed) {
    next = earn(next, 'nightShift', date, turn.hour >= 23 || turn.hour < 4)
    next = earn(next, 'earlyBird', date, turn.hour >= 4 && turn.hour < 7)
    next = earn(next, 'greenWave', date, next.streak >= WAVE)
  }
  next = earn(next, 'busyDay', date, (today?.finished ?? 0) + (today?.failed ?? 0) >= BUSY)
  next = earn(next, 'steadyWeek', date, turn.week.length >= 7 && turn.week.every((day) => day.finished > 0))
  return next.streak === feats.streak && next.earned === feats.earned ? feats : next
}

/** The feats after the pod changed: `hunting` orcas work right now. */
export function afterPod(feats: Feats, hunting: number, date: string): Feats {
  return earn(feats, 'fullHouse', date, hunting >= HOUSE)
}

/** The earned feats, the first earned first. */
export function earnedOf(feats: Feats): { feat: Feat; date: string }[] {
  return FEATS.filter((feat) => feats.earned[feat])
    .map((feat) => ({ feat, date: feats.earned[feat]! }))
    .sort((a, b) => a.date.localeCompare(b.date))
}
