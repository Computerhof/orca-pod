// What happened in the pod today: the cleaner fish's daily report. Pure: no Orca API, no DOM.
import type { AgentState, Outcome } from './types'

/** One day's count. `date` is the local calendar day, "2026-12-16". */
export type Day = { date: string; finished: number; failed: number; asked: number }

export function dateOf(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

export function emptyDay(date: string): Day {
  return { date, finished: 0, failed: 0, asked: 0 }
}

/** What was stored, when it is today's count; else a fresh day. */
export function dayOf(stored: unknown, date: string): Day {
  const day = stored as Partial<Day> | null
  const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)
  return day && typeof day === 'object' && day.date === date
    ? { date, finished: count(day.finished), failed: count(day.failed), asked: count(day.asked) }
    : emptyDay(date)
}

/** The count after an agent went from one state to another. A turn that ends counts as
 *  finished or, when Orca calls it a failure, as failed; an agent that begins to need a
 *  person counts as asked. Going on needing one, or a repeat, counts nothing. A new calendar
 *  day starts from zero. */
export function tally(
  day: Day,
  date: string,
  before: AgentState,
  after: AgentState,
  outcome: Outcome | null
): Day {
  const today = day.date === date ? day : emptyDay(date)
  const needs = (state: AgentState) => state === 'waiting' || state === 'blocked'
  if (before === after) {
    return today
  }
  if (after === 'done') {
    return outcome === 'failure'
      ? { ...today, failed: today.failed + 1 }
      : { ...today, finished: today.finished + 1 }
  }
  return needs(after) && !needs(before) ? { ...today, asked: today.asked + 1 } : today
}
