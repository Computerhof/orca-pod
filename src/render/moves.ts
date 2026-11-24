// The one-off moves of an orca, as paths: where the body is and how it is turned at each
// moment of the move. Pure: no DOM. Real orcas do these, which is why none of them is a plain
// hop or a spin: a breach winds up, flies and slams down flat; a spyhop stands in the water
// and looks at you; a lobtail lifts the flukes and whacks the surface.

export type MoveKind = 'breach' | 'spyhop' | 'slap' | 'shake'

export const MOVE_SECONDS: Record<MoveKind, number> = {
  breach: 2.3,
  spyhop: 3.4,
  slap: 2.8,
  shake: 0.8
}

export type MoveContext = {
  /** The orca's length in pixels. */
  length: number
  /** How far the orca's middle is below the waterline when the move begins, in pixels. */
  depth: number
  /** Free water ahead of the nose, in pixels: a breach lands inside the tank. */
  reach: number
}

export type MovePose = {
  /** Pixels forward, the way the nose points. */
  dx: number
  /** Pixels down (negative: up). */
  dy: number
  /** Radians, negative with the nose up. */
  angle: number
  /** Counts the moments that splash: each slap of the flukes, the head breaking the surface. */
  beat: number
  /** Where along the body the splash of a beat belongs: -0.5 flukes, 0 middle, 0.5 nose. */
  at: number
}

function smooth(value: number): number {
  const p = Math.min(1, Math.max(0, value))
  return p * p * (3 - 2 * p)
}

function breach(p: number, { length, depth, reach }: MoveContext): MovePose {
  const windUp = 0.2
  const landed = 0.82
  // Back and down first, then out; it comes down on the surface, further along.
  const sx = -0.15 * length
  const sy = 0.25 * length
  const ex = Math.max(0.3 * length, Math.min(1.3 * length, reach))
  const ey = -depth + 0.1 * length
  // High enough that the whole body clears the water at the top.
  const height = (sy + ey) / 2 + depth + 0.7 * length
  const slope = (q: number): number => Math.atan2(ey - sy - 4 * height * (1 - 2 * q), ex - sx)
  if (p < windUp) {
    const k = smooth(p / windUp)
    return { dx: sx * k, dy: sy * k, angle: slope(0) * k, beat: 0, at: 0 }
  }
  if (p < landed) {
    const q = (p - windUp) / (landed - windUp)
    // On the way up the body follows its path; past the top it stops turning and falls flat.
    const top = slope(0.5)
    return {
      dx: sx + (ex - sx) * q,
      dy: sy + (ey - sy) * q - 4 * height * q * (1 - q),
      angle: q < 0.5 ? slope(q) : top + (0.3 - top) * smooth((q - 0.5) / 0.5),
      beat: 0,
      at: 0
    }
  }
  const k = (p - landed) / (1 - landed)
  return {
    dx: ex,
    dy: ey + 0.14 * length * Math.sin(Math.min(1, k) * Math.PI),
    angle: 0.3 * (1 - smooth(k)),
    beat: 0,
    at: 0
  }
}

function spyhop(p: number, { length, depth }: MoveContext): MovePose {
  // Stand up, hold with the head out and look around, lie back down.
  const up = p < 0.25 ? smooth(p / 0.25) : p < 0.8 ? 1 : 1 - smooth((p - 0.8) / 0.2)
  const holding = p >= 0.25 && p < 0.8
  const rise = Math.max(0, depth - 0.12 * length)
  return {
    dx: -0.1 * length * up,
    dy: -rise * up + (holding ? Math.sin(p * 40) * 0.02 * length : 0),
    angle: (-Math.PI / 2) * up + (holding ? Math.sin(p * 14) * 0.07 : 0),
    beat: p >= 0.25 ? 1 : 0,
    at: 0
  }
}

function slap(p: number, { length }: MoveContext): MovePose {
  // Nose down so the flukes come out, three whacks, level again.
  const tilt = p < 0.2 ? smooth(p / 0.2) : p < 0.8 ? 1 : 1 - smooth((p - 0.8) / 0.2)
  const beats = Math.min(3, Math.max(0, ((p - 0.2) / 0.6) * 3))
  const part = beats % 1
  // The flukes lift slowly and come down fast.
  const lift = beats >= 3 ? 0 : part < 0.75 ? part / 0.75 : 1 - (part - 0.75) / 0.25
  return {
    dx: 0,
    dy: 0.12 * length * tilt,
    angle: tilt * (0.8 + 0.4 * lift),
    beat: Math.floor(beats),
    at: -0.45
  }
}

function shake(p: number): MovePose {
  return { dx: Math.sin(p * 30) * 4 * (1 - p), dy: 0, angle: 0, beat: 0, at: 0 }
}

/** The pose at `part` (0 to 1) of a move. At 1 a breach has moved the orca; the others end
 *  where they began. */
export function movePose(kind: MoveKind, part: number, context: MoveContext): MovePose {
  const p = Math.min(1, Math.max(0, part))
  switch (kind) {
    case 'breach':
      return breach(p, context)
    case 'spyhop':
      return spyhop(p, context)
    case 'slap':
      return slap(p, context)
    case 'shake':
      return shake(p)
  }
}

/** How far each slice of the body is pushed down by the tail beat. `along` runs from 0 at the
 *  shoulders to 1 at the flukes: the wave grows towards the tail and travels down the body. */
export function tailWave(along: number, phase: number, amplitude: number): number {
  return amplitude * along * along * Math.sin(phase - along * 2.2)
}
