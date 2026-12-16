// Everything the tank shows is drawn once into a small bitmap and then only copied: an orca
// per look, a name tag per text, a fish, a speech bubble. Drawing paths, text and glow every
// frame is what would make a toy expensive.
import type { Identity } from '../core/identity'
import type { Palette } from './theme'

export type Sprite = { image: HTMLCanvasElement; width: number; height: number }

/** The orca is designed in a 220 x 120 box, nose to the right. */
const BOX_W = 220
const BOX_H = 120
/** Room around the box for a tall fin and the glow. */
const PAD = 18

const BODY = new Path2D(
  'M205,70 C203,54 172,40 130,40 C95,40 60,48 32,62 L8,44 C16,56 17,62 15,66 C17,70 16,78 8,90 L32,72 C60,86 100,94 140,92 C176,90 204,84 205,70 Z'
)
const PECTORAL = new Path2D('M152,86 Q142,108 120,112 Q131,96 136,84 Z')
const BELLY = new Path2D(
  'M203,73 C192,85 162,92 132,92 C102,92 76,87 58,79 C84,83 108,81 130,79 C156,77 182,76 203,73 Z'
)
const FLANK = new Path2D('M96,84 C84,76 68,71 54,72 C64,67 82,69 100,79 Z')
const SADDLES = [
  new Path2D('M94,46 C81,46 68,50 59,57 C72,55 86,53 97,50 Z'),
  new Path2D('M96,45 C86,44 74,47 66,52 C76,52 88,51 98,49 Z'),
  new Path2D('M94,46 C80,45 64,50 54,60 C66,56 76,56 84,58 C82,54 90,52 97,50 Z')
] as const
/** rx, ry, rotation in radians. */
const EYE_PATCHES = [
  [10, 4.6, -0.21],
  [8, 5.5, -0.07],
  [12, 3.6, -0.31]
] as const

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const image = document.createElement('canvas')
  image.width = Math.max(1, Math.ceil(width))
  image.height = Math.max(1, Math.ceil(height))
  return [image, image.getContext('2d')!]
}

function dorsal(look: Identity): Path2D {
  const tipX = 108 - look.finLean * 10
  const tipY = 43 - 37 * look.finHeight
  const fin = new Path2D()
  fin.moveTo(98, 43)
  fin.quadraticCurveTo(101 - look.finLean * 4, 43 - 23 * look.finHeight, tipX, tipY)
  fin.quadraticCurveTo(118 - look.finLean * 3, 43 - 17 * look.finHeight, 131, 41)
  fin.closePath()
  return fin
}

export type OrcaStyle = {
  look: Identity
  /** The vendor's colour: the saddle patch. */
  color: string
  /** Length in CSS pixels, before the look's own size factor. */
  length: number
  /** Device pixels per CSS pixel. */
  ratio: number
  /** Amber halo: the agent needs you. */
  glow: boolean
  /** Washed out: the agent failed. */
  faded: boolean
}

/** One orca, nose to the right, centred in its bitmap. */
export function orcaSprite(style: OrcaStyle, palette: Palette): Sprite {
  const scale = (style.length * style.look.size) / BOX_W
  const width = (BOX_W + PAD * 2) * scale
  const height = (BOX_H + PAD * 2) * scale
  const [image, ctx] = canvas(width * style.ratio, height * style.ratio)
  ctx.scale(scale * style.ratio, scale * style.ratio)
  ctx.translate(PAD, PAD)
  if (style.faded) {
    ctx.filter = 'saturate(0.3)'
    ctx.globalAlpha = 0.62
  }
  const fin = dorsal(style.look)
  if (style.glow) {
    // The halo is painted here, once; the frame loop never touches shadowBlur.
    ctx.save()
    ctx.shadowColor = palette.blocked
    ctx.shadowBlur = 12 * scale * style.ratio
    ctx.fillStyle = palette.blocked
    ctx.fill(BODY)
    ctx.fill(fin)
    ctx.restore()
  }
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.1
  ctx.strokeStyle = palette.orcaOutline
  ctx.fillStyle = palette.orcaBody
  for (const part of [PECTORAL, BODY, fin]) {
    ctx.fill(part)
    ctx.stroke(part)
  }
  ctx.fillStyle = palette.orcaBelly
  ctx.fill(BELLY)
  ctx.fill(FLANK)
  const [rx, ry, turn] = EYE_PATCHES[style.look.eyePatch]
  ctx.beginPath()
  ctx.ellipse(176, 58, rx, ry, turn, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = style.color
  ctx.fill(SADDLES[style.look.saddle])
  ctx.fillStyle = palette.orcaEye
  ctx.beginPath()
  ctx.arc(189, 65, 1.5, 0, Math.PI * 2)
  ctx.fill()
  return { image, width, height }
}

export type TagTone = 'plain' | 'blocked' | 'success' | 'failure'

/** A name tag: vendor dot, name, optional note ("needs you"). */
export function tagSprite(
  name: string,
  note: string | null,
  color: string,
  tone: TagTone,
  ratio: number,
  palette: Palette,
  font: string
): Sprite {
  const label = name.length > 26 ? `${name.slice(0, 25)}…` : name
  const text = note ? `${label} · ${note}` : label
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `11px ${font}`
  const width = Math.ceil(measure.measureText(text).width) + 30
  const height = 20
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.beginPath()
  ctx.roundRect(0.5, 0.5, width - 1, height - 1, 10)
  ctx.fillStyle = palette.tag
  ctx.fill()
  if (tone !== 'plain') {
    ctx.strokeStyle = palette[tone]
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(11, height / 2, 3.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.font = `11px ${font}`
  ctx.textBaseline = 'middle'
  ctx.fillStyle = tone === 'blocked' ? palette.blockedText : palette.tagText
  ctx.fillText(text, 20, height / 2 + 0.5)
  return { image, width, height }
}

/** A small fish, nose to the right. */
export function fishSprite(ratio: number, palette: Palette): Sprite {
  const width = 22
  const height = 12
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = palette.fish
  ctx.fill(new Path2D('M6,6 q7,-5 14,0 q-7,5 -14,0 z M6,6 l-5,-3.5 v7 z'))
  return { image, width, height }
}

/** The cleaner fish, nose to the right: a slim blue wrasse with a dark stripe from nose to
 *  tail. With `count` it carries an amber mark that says how much it found. */
export function cleanerSprite(ratio: number, count: number, font: string): Sprite {
  const width = 34
  const height = 26
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  const body = new Path2D('M8,18 q10,-7 22,0 q-12,7 -22,0 z')
  ctx.fillStyle = '#3aa7e8'
  ctx.fill(body)
  ctx.fill(new Path2D('M9,18 l-7,-5 v10 z'))
  ctx.save()
  ctx.clip(body)
  ctx.fillStyle = '#f2d95c'
  ctx.fillRect(22, 10, 10, 16)
  ctx.fillStyle = '#10151d'
  ctx.fillRect(2, 17, 30, 2.4)
  ctx.restore()
  ctx.fillStyle = '#10151d'
  ctx.fillRect(2, 16.6, 8, 2.8)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(26, 16.2, 1.2, 0, Math.PI * 2)
  ctx.fill()
  if (count > 0) {
    ctx.fillStyle = '#f2b84b'
    ctx.beginPath()
    ctx.arc(26, 7, 6.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1b1404'
    ctx.font = `700 9px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(count > 9 ? '9+' : String(count), 26, 7.5)
  }
  return { image, width, height }
}

/** The speech bubble of an orca that needs you: "?" or, after a while, "?!". */
export function bubbleSprite(text: string, ratio: number, palette: Palette, font: string): Sprite {
  const width = text.length > 1 ? 46 : 36
  const height = 44
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = palette.blocked
  ctx.beginPath()
  ctx.roundRect(0, 0, width, 32, 9)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(10, 31)
  ctx.lineTo(10, 43)
  ctx.lineTo(22, 31)
  ctx.fill()
  ctx.font = `700 19px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.blockedInk
  ctx.fillText(text, width / 2, 17)
  return { image, width, height }
}

/** The blow of an orca breathing at the surface: a bushy puff, drawn growing and fading. */
export function mistSprite(ratio: number, palette: Palette): Sprite {
  const width = 34
  const height = 40
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = palette.splash
  for (const [x, y, r, alpha] of [
    [17, 34, 3, 0.5],
    [16, 27, 5, 0.42],
    [19, 19, 7, 0.34],
    [13, 13, 7, 0.26],
    [21, 9, 6, 0.2]
  ] as const) {
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  return { image, width, height }
}

/** The crab that lives on the seabed. It has no job. */
export function crabSprite(ratio: number): Sprite {
  const width = 26
  const height = 16
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.strokeStyle = '#c8553d'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const side of [-1, 1]) {
    for (let leg = 0; leg < 3; leg += 1) {
      ctx.moveTo(13 + side * 5, 10)
      ctx.lineTo(13 + side * (9 + leg), 14 - leg * 0.5)
    }
    // Claw arm.
    ctx.moveTo(13 + side * 5, 8)
    ctx.lineTo(13 + side * 10, 4)
  }
  ctx.stroke()
  ctx.fillStyle = '#e0694c'
  ctx.beginPath()
  ctx.ellipse(13, 9, 7, 4.5, 0, 0, Math.PI * 2)
  ctx.fill()
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(13 + side * 10.5, 3.5, 2.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#10151d'
    ctx.beginPath()
    ctx.arc(13 + side * 2.5, 4.2, 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e0694c'
  }
  return { image, width, height }
}

/** The "z z" over a dozing orca. */
export function dozeSprite(ratio: number, palette: Palette, font: string): Sprite {
  const width = 26
  const height = 24
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = palette.tagText
  ctx.globalAlpha = 0.85
  ctx.font = `italic 13px ${font}`
  ctx.fillText('z', 2, 20)
  ctx.globalAlpha = 0.6
  ctx.font = `italic 10px ${font}`
  ctx.fillText('z', 14, 10)
  return { image, width, height }
}

/** A thought: a light pill with the line in it and two small circles leading down to the orca. */
export function thoughtSprite(text: string, ratio: number, font: string): Sprite {
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `600 11px ${font}`
  const width = Math.ceil(measure.measureText(text).width) + 18
  const height = 33
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = 'rgba(244,247,251,0.96)'
  ctx.beginPath()
  ctx.roundRect(0, 0, width, 21, 10.5)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(13, 25.5, 2.6, 0, Math.PI * 2)
  ctx.arc(9, 30.5, 1.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.font = `600 11px ${font}`
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#10151d'
  ctx.fillText(text, 9, 11)
  return { image, width, height }
}

/** A small boat, bow to the right. It sits on the waterline with its lowest 8 pixels wet. */
export function boatSprite(ratio: number, festive = false): Sprite {
  const width = 58
  const height = 34
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.strokeStyle = '#d9dee6'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(26, 13)
  ctx.lineTo(26, 2)
  ctx.stroke()
  ctx.fillStyle = '#f5b54a'
  ctx.fill(new Path2D('M26,2 l9,3 l-9,3 z'))
  ctx.fillStyle = '#f1f4f8'
  ctx.fillRect(18, 12, 18, 10)
  ctx.fillStyle = '#4a6076'
  ctx.fillRect(21, 14, 4, 4)
  ctx.fillRect(28, 14, 4, 4)
  ctx.fillStyle = '#b5483a'
  ctx.fill(new Path2D('M3,21 L56,21 L47,33 L9,33 Z'))
  ctx.fillStyle = '#f1f4f8'
  ctx.fillRect(5, 23, 49, 1.6)
  if (festive) {
    // A red cap on the cabin and lights along the rail.
    ctx.fillStyle = '#d63b3b'
    ctx.fill(new Path2D('M17,12 L27,4 L37,12 Z'))
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(16, 11, 22, 2)
    ctx.beginPath()
    ctx.arc(27, 4, 1.8, 0, Math.PI * 2)
    ctx.fill()
    const lights = ['#ffd166', '#7fd6ff', '#b9f18c', '#ef6f8f']
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = lights[i % lights.length]!
      ctx.fillRect(7 + i * 6, 20, 1.8, 1.8)
    }
  }
  return { image, width, height }
}

/** A sea turtle, swimming right. */
export function turtleSprite(ratio: number): Sprite {
  const width = 46
  const height = 26
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = '#7fae7a'
  // Flippers and tail behind the shell.
  ctx.fill(new Path2D('M27,14 q8,-12 14,-10 q-3,6 -9,11 z'))
  ctx.fill(new Path2D('M14,17 q-6,6 -11,5 q3,-5 8,-8 z'))
  ctx.fill(new Path2D('M24,18 q3,7 0,7 q-4,-2 -4,-6 z'))
  ctx.beginPath()
  ctx.ellipse(38, 13, 5, 3.6, -0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#4d7f5a'
  ctx.beginPath()
  ctx.ellipse(21, 13, 14, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(210,235,200,0.55)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(21, 13, 8, 4.5, 0, 0, Math.PI * 2)
  ctx.moveTo(13, 13)
  ctx.lineTo(7, 13)
  ctx.moveTo(29, 13)
  ctx.lineTo(35, 13)
  ctx.moveTo(21, 8.5)
  ctx.lineTo(21, 5)
  ctx.moveTo(21, 17.5)
  ctx.lineTo(21, 21)
  ctx.stroke()
  ctx.fillStyle = '#10151d'
  ctx.beginPath()
  ctx.arc(40, 12, 0.9, 0, Math.PI * 2)
  ctx.fill()
  return { image, width, height }
}

/** A seal on an ice floe, looking right. The floe is the lowest 10 pixels. */
export function sealSprite(ratio: number): Sprite {
  const width = 66
  const height = 34
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.fillStyle = '#eef6fb'
  ctx.beginPath()
  ctx.roundRect(1, 24, 64, 9, 4)
  ctx.fill()
  ctx.fillStyle = '#c9dbe8'
  ctx.fillRect(5, 30, 56, 2)
  ctx.fillStyle = '#8d98a6'
  ctx.fill(new Path2D('M15,20 l-9,-5 l3,7 l-4,4 z'))
  ctx.beginPath()
  ctx.ellipse(30, 19, 17, 6.5, -0.08, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(47, 13, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#b4bdc8'
  ctx.beginPath()
  ctx.ellipse(32, 21.5, 12, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#10151d'
  ctx.beginPath()
  ctx.arc(49, 12, 1.1, 0, Math.PI * 2)
  ctx.arc(53, 14.5, 0.9, 0, Math.PI * 2)
  ctx.fill()
  return { image, width, height }
}

/** A jellyfish, see-through. Drawn taller and shorter in turn, it pulses. */
export function jellySprite(ratio: number): Sprite {
  const width = 28
  const height = 40
  const [image, ctx] = canvas(width * ratio, height * ratio)
  ctx.scale(ratio, ratio)
  ctx.strokeStyle = 'rgba(214,160,255,0.55)'
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < 4; i += 1) {
    const x = 6 + i * 5.3
    ctx.moveTo(x, 14)
    ctx.bezierCurveTo(x - 4, 22, x + 4, 28, x - 1, 38 - (i % 2) * 5)
  }
  ctx.stroke()
  const bell = new Path2D('M2,15 A12,13 0 0 1 26,15 Q20,18 14,15 Q8,18 2,15 Z')
  ctx.fillStyle = 'rgba(214,160,255,0.5)'
  ctx.fill(bell)
  ctx.strokeStyle = 'rgba(238,214,255,0.85)'
  ctx.stroke(bell)
  return { image, width, height }
}
