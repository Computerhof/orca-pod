// What the tank looks like around the orcas: the open ocean, a coral reef or a polar sea. A
// scenery tints the water and the seabed and puts its own things there. The tank only knows
// this file's functions; a new scenery is a new entry in each table.
import type { Palette, Scheme } from './theme'

export const SCENERIES = ['ocean', 'reef', 'ice'] as const
export type Scenery = (typeof SCENERIES)[number]

export function sceneryOf(setting: unknown): Scenery {
  return SCENERIES.includes(setting as Scenery) ? (setting as Scenery) : 'ocean'
}

type Tint = Pick<Palette, 'water' | 'bed' | 'bedFar' | 'pebble'>

const TINTS: Record<Exclude<Scenery, 'ocean'>, Record<Scheme, Tint>> = {
  reef: {
    dark: { water: ['#1b6a78', '#12506a', '#0d2f48', '#0a1a2c'], bed: '#3a3324', bedFar: '#463e2c', pebble: '#5a5038' },
    light: { water: ['#8fe3e0', '#5cc3cf', '#3a94b4', '#2a6c95'], bed: '#d9c79a', bedFar: '#e6d7ae', pebble: '#b39f72' }
  },
  ice: {
    dark: { water: ['#234a66', '#17344f', '#0e2034', '#091320'], bed: '#1b2430', bedFar: '#222d3b', pebble: '#3a4658' },
    light: { water: ['#a9d5ea', '#7fb4d6', '#5088b5', '#356491'], bed: '#9aa9b8', bedFar: '#b3c0cc', pebble: '#7f8d9b' }
  }
}

/** The theme's colours as this scenery wears them. */
export function dressed(palette: Palette, scenery: Scenery, scheme: Scheme): Palette {
  return scenery === 'ocean' ? palette : { ...palette, ...TINTS[scenery][scheme] }
}

/** How much kelp grows here: all of it, some between the corals, none under the ice. */
export function kelpShare(scenery: Scenery): number {
  return scenery === 'ocean' ? 1 : scenery === 'reef' ? 0.5 : 0
}

/** Snow falls over a polar sea all year, and over the others in winter. */
export function snows(scenery: Scenery, winter: boolean): boolean {
  return scenery === 'ice' || winter
}

const CORAL = ['#e8748a', '#f2a65a', '#b98be0', '#f2d05a', '#5fc9b8'] as const

function floe(ctx: CanvasRenderingContext2D, x: number, line: number, width: number): void {
  ctx.fillStyle = '#eef6fb'
  ctx.beginPath()
  ctx.roundRect(x - width / 2, line - 5, width, 9, 4)
  ctx.fill()
  ctx.fillStyle = 'rgba(160,196,220,0.7)'
  ctx.fillRect(x - width / 2 + 4, line + 1, width - 8, 2)
}

/** The scenery's own things, painted once into the background: `line` is the waterline. */
export function paintScenery(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  line: number,
  scenery: Scenery,
  winter: boolean
): void {
  const bed = h * 0.965
  if (scenery === 'reef') {
    const spots = Math.max(4, Math.round(w / 90))
    for (let i = 0; i < spots; i += 1) {
      const x = w * ((i + 0.5) / spots) + ((i * 37) % 23) - 11
      const size = 9 + ((i * 13) % 9)
      ctx.fillStyle = CORAL[i % CORAL.length]!
      ctx.strokeStyle = CORAL[i % CORAL.length]!
      if (i % 3 === 0) {
        // A brain coral: a dome with a few furrows.
        ctx.beginPath()
        ctx.arc(x, bed + 2, size * 0.8, Math.PI, 0)
        ctx.fill()
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(x, bed + 2, size * 0.5, Math.PI, 0)
        ctx.stroke()
      } else {
        // A branching coral: a trunk and arms.
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x, bed + 2)
        ctx.lineTo(x, bed - size)
        ctx.moveTo(x, bed - size * 0.4)
        ctx.lineTo(x - size * 0.6, bed - size * 1.1)
        ctx.moveTo(x, bed - size * 0.6)
        ctx.lineTo(x + size * 0.6, bed - size * 1.3)
        if (i % 2 === 0) {
          ctx.moveTo(x - size * 0.3, bed - size * 0.75)
          ctx.lineTo(x - size * 0.1, bed - size * 1.5)
        }
        ctx.stroke()
      }
    }
    // A starfish between them.
    ctx.fillStyle = '#f08a5d'
    ctx.beginPath()
    const sx = w * 0.62
    const sy = bed + 4
    for (let arm = 0; arm < 10; arm += 1) {
      const radius = arm % 2 === 0 ? 6 : 2.4
      const angle = (arm * Math.PI) / 5 - Math.PI / 2
      ctx.lineTo(sx + Math.cos(angle) * radius, sy + Math.sin(angle) * radius * 0.7)
    }
    ctx.fill()
    return
  }
  if (scenery === 'ice') {
    // An iceberg: a little above the water, far more of it below.
    const x = w * 0.78
    const size = Math.min(60, Math.max(26, w * 0.09))
    ctx.fillStyle = 'rgba(214,236,250,0.22)'
    ctx.beginPath()
    ctx.moveTo(x - size * 1.1, line)
    ctx.lineTo(x - size * 0.7, line + size * 1.5)
    ctx.lineTo(x + size * 0.2, line + size * 2.1)
    ctx.lineTo(x + size * 0.9, line + size * 1.1)
    ctx.lineTo(x + size * 1.1, line)
    ctx.fill()
    ctx.fillStyle = '#eef6fb'
    ctx.beginPath()
    ctx.moveTo(x - size, line + 2)
    ctx.lineTo(x - size * 0.45, line - size * 0.55)
    ctx.lineTo(x - size * 0.1, line - size * 0.3)
    ctx.lineTo(x + size * 0.3, line - size * 0.8)
    ctx.lineTo(x + size, line + 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(160,196,220,0.6)'
    ctx.beginPath()
    ctx.moveTo(x + size * 0.3, line - size * 0.8)
    ctx.lineTo(x + size, line + 2)
    ctx.lineTo(x + size * 0.25, line + 2)
    ctx.fill()
    floe(ctx, w * 0.16, line, 46)
    floe(ctx, w * 0.44, line, 30)
    if (w >= 500) {
      floe(ctx, w * 0.6, line, 54)
    }
    return
  }
  if (winter) {
    floe(ctx, w * 0.3, line, 34)
  }
}

/** A shell on the seabed for every feat the pod earned, as many as fit. */
export function paintShells(ctx: CanvasRenderingContext2D, w: number, h: number, count: number): void {
  const fit = Math.min(count, Math.max(3, Math.floor((w * 0.7) / 26)))
  for (let i = 0; i < fit; i += 1) {
    const x = w * 0.16 + i * 26
    const y = h * 0.985
    ctx.fillStyle = i % 2 === 0 ? '#f3d9c4' : '#f0c7d0'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.arc(x, y, 7, Math.PI * 1.08, Math.PI * 1.92)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(90,60,40,0.45)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    for (let rib = -2; rib <= 2; rib += 1) {
      const angle = -Math.PI / 2 + rib * 0.36
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(angle) * 6.5, y + Math.sin(angle) * 6.5)
    }
    ctx.stroke()
  }
}
