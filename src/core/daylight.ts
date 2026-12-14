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

const SUNRISE = 6.5
const SUNSET = 19.5

/** 0 below `from`, 1 above `to`, a straight ramp between. */
function ramp(value: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (value - from) / (to - from)))
}

export function daylight(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24
  // Night falls in the two hours after sunset and lifts in the two before sunrise.
  const dark = h >= 12 ? ramp(h, SUNSET - 0.5, SUNSET + 1.5) : 1 - ramp(h, SUNRISE - 1.5, SUNRISE + 0.5)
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
