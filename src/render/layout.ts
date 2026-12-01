// Where each orca belongs in the tank and how often the tank needs redrawing. Pure: no DOM.
import type { Zone } from '../core/behavior'

export type Box = { width: number; height: number }
export type Point = { x: number; y: number }
export type Motion = 'full' | 'calm' | 'off'

/** The waterline, as a fraction of the tank's height. Above it is air: room for a breach. */
export const WATERLINE = 0.15

/** Each zone's band, as fractions of the tank's height. */
const BANDS: Record<Zone, readonly [number, number]> = {
  // The surface has no band: see `homes`.
  surface: [0.2, 0.4],
  mid: [0.38, 0.8],
  glass: [0.36, 0.82],
  floor: [0.9, 0.9],
  back: [0.24, 0.66]
}

/** An orca's length in pixels: a share of the tank's width, smaller when the pod is large. */
export function orcaLength(box: Box, count: number): number {
  const base = Math.min(170, Math.max(64, Math.min(box.width * 0.36, box.height * 0.2)))
  const crowd = count > 6 ? Math.max(0.6, 1 - (count - 6) * 0.05) : 1
  return Math.round(base * crowd)
}

/** The golden ratio spreads any number of orcas along a line without two landing together. */
function spread(index: number): number {
  return (index * 0.618034) % 1
}

/** Orcas of one family next to each other, families in the order they first turn up; an orca
 *  without a family is one of its own. Returns each orca with its family's number. */
function byFamily(
  items: readonly { key: string; family?: string | null }[]
): { key: string; family: number }[] {
  const numbers = new Map<string, number>()
  return items
    .map((item, index) => {
      const name = item.family ?? `\0${item.key}`
      if (!numbers.has(name)) {
        numbers.set(name, numbers.size)
      }
      return { key: item.key, family: numbers.get(name)!, index }
    })
    .sort((a, b) => a.family - b.family || a.index - b.index)
}

/** A home spot for every orca: each zone is cut into lanes so no two share a depth (or, on the
 *  floor, a place to lie). Orcas of one `family` (a workspace) take neighbouring lanes, so a
 *  family keeps loosely together. The order of `items` decides the rest, so pass a stable one. */
export function homes(
  items: readonly { key: string; zone: Zone; family?: string | null }[],
  box: Box,
  length: number
): Map<string, Point> {
  const result = new Map<string, Point>()
  for (const zone of Object.keys(BANDS) as Zone[]) {
    const members = byFamily(items.filter((item) => item.zone === zone))
    const keys = members.map((member) => member.key)
    // Hunters of several families: each family keeps to one side of the tank.
    const families = new Set(members.map((member) => member.family)).size
    const sided = families > 1 && families < members.length
    const [top, bottom] = BANDS[zone]
    keys.forEach((key, index) => {
      const side = sided ? members[index]!.family : index
      const lane = (index + 0.5) / keys.length
      if (zone === 'surface') {
        // Resting orcas lie at the surface with the fin out of the water, side by side; when
        // the row is full, the next one lies below it.
        const perRow = Math.max(1, Math.floor(box.width / (length * 1.25)))
        const row = Math.floor(index / perRow)
        const inRow = Math.min(perRow, keys.length - row * perRow)
        result.set(key, {
          x: box.width * (0.14 + (0.72 * ((index % perRow) + 0.5)) / inRow),
          y: box.height * WATERLINE + length * (0.1 + 0.5 * row)
        })
      } else if (zone === 'floor') {
        result.set(key, { x: box.width * (0.14 + 0.72 * lane), y: box.height * top })
      } else if (zone === 'back') {
        // The distance has the whole width: spread wide, since these wander anyway.
        result.set(key, {
          x: box.width * (0.14 + 0.72 * spread(index + 1)),
          y: box.height * (top + (bottom - top) * lane)
        })
      } else if (zone === 'glass') {
        result.set(key, {
          x: length * 0.5 + 10,
          y: box.height * (top + (bottom - top) * lane)
        })
      } else {
        result.set(key, {
          // Neighbouring lanes take opposite sides, so a crowded zone overlaps as little as
          // it can; a small spread keeps each side from lining up like a parade.
          x: box.width * ((side % 2 === 0 ? 0.26 : 0.66) + 0.1 * spread(index)),
          y: box.height * (top + (bottom - top) * lane)
        })
      }
    })
  }
  return result
}

export type Activity = {
  motion: Motion
  visible: boolean
  /** Orcas in the tank. */
  count: number
  /** Orcas playing a one-off entrance or still travelling to a new home. */
  busy: number
}

/** Frames per second the tank needs right now. Nothing to see or nothing moving costs nothing;
 *  ambient swimming is slow enough for few frames; only a breach or a move gets the full rate. */
export function frameRate(activity: Activity): 0 | 6 | 12 | 30 {
  if (!activity.visible || activity.motion === 'off' || activity.count === 0) {
    return 0
  }
  if (activity.motion === 'calm') {
    return activity.busy > 0 ? 12 : 6
  }
  return activity.busy > 0 ? 30 : 12
}
