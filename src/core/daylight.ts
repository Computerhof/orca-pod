// The time of day over the tank: how dark it is, how warm the light, and where the sun or the
// moon stands. Pure: no Orca API, no DOM. The hour is the person's local time, 0 to 24.

export type Daylight = {
  /** 0 by day to 1 in the dead of night. */
  dark: number
  /** 0 to 1: the warm light around sunrise and sunset. */
  warm: number
  /** The sun by day, the moon by night: `across` runs 0 (rising) to 1 (setting), `lift` is its
   *  height, 0 at the horizon to 1 at its highest. */
  body: { moon: boolean; across: number; lift: number }
}

/** When the sun rises and sets, as hours of the local clock. */
export type Sun = { rise: number; set: number }

/** The middle of the day on the clock. The sun stands highest around noon in winter and
 *  around one where summer time applies; half past twelve is wrong by at most half an hour
 *  either way, and the tank needs no more. */
const MIDDAY = 12.5
/** Without a latitude the day is as long as at an equinox, a little longer for the twilight. */
export const EVEN_SUN: Sun = { rise: 6.5, set: 19.5 }
const DEGREES = Math.PI / 180

/** Sunrise and sunset for a day of the year at a latitude (degrees, south negative), from the
 *  sun's declination alone: no place, no time zone, no network. Good to about half an hour,
 *  which is all a toy sky needs. Near the poles the day never gets shorter than two hours or
 *  longer than twenty-two, so the tank always has a dawn and a dusk. */
export function sunAt(date: Date, latitude: number): Sun {
  const start = new Date(date.getFullYear(), 0, 0)
  const day = Math.round((date.getTime() - start.getTime()) / 86_400_000)
  const declination = -23.44 * DEGREES * Math.cos((2 * Math.PI * (day + 10)) / 365)
  const lat = Math.min(89, Math.max(-89, Number.isFinite(latitude) ? latitude : 0)) * DEGREES
  const cos = Math.min(1, Math.max(-1, -Math.tan(lat) * Math.tan(declination)))
  const length = Math.min(22, Math.max(2, (2 * Math.acos(cos)) / DEGREES / 15))
  return { rise: MIDDAY - length / 2, set: MIDDAY + length / 2 }
}

/** 0 below `from`, 1 above `to`, a straight ramp between. */
function ramp(value: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (value - from) / (to - from)))
}

export function daylight(hour: number, sun: Sun = EVEN_SUN): Daylight {
  const SUNRISE = sun.rise
  const SUNSET = sun.set
  const h = ((hour % 24) + 24) % 24
  // Night falls in the two hours after sunset and lifts in the two before sunrise.
  const dark = h >= (SUNRISE + SUNSET) / 2 ? ramp(h, SUNSET - 0.5, SUNSET + 1.5) : 1 - ramp(h, SUNRISE - 1.5, SUNRISE + 0.5)
  const near = Math.min(Math.abs(h - SUNRISE), Math.abs(h - SUNSET))
  const warm = Math.max(0, 1 - near / 1.5)
  const day = h >= SUNRISE && h < SUNSET
  const across = day
    ? (h - SUNRISE) / (SUNSET - SUNRISE)
    : ((h - SUNSET + 24) % 24) / (24 - SUNSET + SUNRISE)
  return { dark, warm, body: { moon: !day, across, lift: Math.sin(Math.PI * across) } }
}

/** What the tank looks like with the time of day switched off: plain noon, nothing in the sky. */
export const NO_DAYLIGHT: Daylight = { dark: 0, warm: 0, body: { moon: false, across: 0.5, lift: -1 } }

/** The background is painted anew when this changes: every quarter of an hour. */
export function daylightStep(date: Date): number {
  return date.getHours() * 4 + Math.floor(date.getMinutes() / 15)
}

/** The hour as a number, 14.5 for half past two. */
export function hourOf(date: Date): number {
  return date.getHours() + date.getMinutes() / 60
}

/** The part of the day an orca may remark on; null for the plain day. */
export type Daypart = 'morning' | 'evening' | 'night'

/** Morning around sunrise, evening around sunset, night between the two. */
export function daypartOf(hour: number, sun: Sun = EVEN_SUN): Daypart | null {
  if (hour >= sun.rise - 0.5 && hour < sun.rise + 2.5) {
    return 'morning'
  }
  if (hour >= sun.set - 1.5 && hour < sun.set + 1) {
    return 'evening'
  }
  return hour < sun.rise || hour >= sun.set ? 'night' : null
}

/** Whether it is winter where the person lives: December to February north of the equator,
 *  June to August south of it. */
export function isWinter(date: Date, latitude: number): boolean {
  const month = date.getMonth()
  return latitude >= 0 ? month === 11 || month <= 1 : month >= 5 && month <= 7
}

/** A day the tank marks: Christmas (the boat's crew dresses up) and the turn of the year
 *  (fireworks, once it is dark). */
export type Occasion = 'christmas' | 'newYear'

export function occasionOf(date: Date): Occasion | null {
  const month = date.getMonth()
  const day = date.getDate()
  if (month === 11 && day >= 24 && day <= 26) {
    return 'christmas'
  }
  if ((month === 11 && day === 31 && date.getHours() >= 17) || (month === 0 && day === 1 && date.getHours() < 3)) {
    return 'newYear'
  }
  return null
}
