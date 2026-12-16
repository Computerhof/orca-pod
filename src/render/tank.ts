// The tank: a canvas that shows the pod. It follows these resource rules:
// the background is painted once per size and theme, every orca and tag is a bitmap that is
// only copied, the frame rate follows what is happening, and a hidden tank does nothing.
//
// What makes it worth watching: the bodies move (a tail beat runs through each orca, turns are
// swum, the nose follows the path), the moves are an orca's own (see ./moves), and a hunter
// snaps a fish whenever its agent shows a sign of life.
import { behave, needsYou, type Behavior } from '../core/behavior'
import {
  daylight,
  daylightStep,
  daypartOf,
  hourOf,
  isWinter,
  NO_DAYLIGHT,
  occasionOf,
  sunAt,
  type Daylight,
  type Occasion
} from '../core/daylight'
import { girthOf } from '../core/extras'
import { identityKey, identityOf, random, type Identity } from '../core/identity'
import { dressed, kelpShare, paintScenery, paintShells, snows, type Scenery } from './scene'
import { sayingFor, type Mood, type Sayings, type Timed } from '../core/sayings'
import type { Agent } from '../core/types'
import { vendorOf } from '../core/vendor'
import { frameRate, homes, orcaLength, WATERLINE, type Motion, type Point } from './layout'
import { MOVE_SECONDS, movePose, tailWave, type MoveKind, type MovePose } from './moves'
import {
  boatSprite,
  bubbleSprite,
  cleanerSprite,
  crabSprite,
  dozeSprite,
  fishSprite,
  jellySprite,
  mistSprite,
  orcaSprite,
  sealSprite,
  turtleSprite,
  tagSprite,
  thoughtSprite,
  type Sprite,
  type TagTone
} from './sprite'
import { paletteOf, type Palette, type Scheme } from './theme'

const MAX_PARTICLES = 64
const MAX_SCHOOLS = 6
const SCHOOL = 5
const MAX_PIXELS = 3_000_000
const MAX_RINGS = 6
const MAX_FOAM = 4
const LUNGE_SECONDS = 0.8
const BLOW_SECONDS = 1.5
const LIE_ANGLE = Math.PI * 0.955
/** Orcas in the distance are drawn at this share of the size, and this faint. */
const BACK_SCALE = 0.5
const BACK_ALPHA = 0.4
/** How long a thought stays over an orca. */
const SAY_SECONDS = 4.5
/** The rare guests and how long each takes to pass through, in seconds. */
const GUESTS = { boat: 26, seal: 38, jelly: 46, turtle: 44 } as const
type GuestKind = keyof typeof GUESTS
/** The rear half of the body is drawn in this many slices, each riding the tail beat. */
const SLICES = 8

type Actor = {
  agent: Agent
  /** A long way from where it is headed: the one kind of swimming that needs the fast rate. */
  far: boolean
  look: Identity
  behavior: Behavior
  /** What decides the sprite and tag; a change means new bitmaps. */
  style: string
  sprite: Sprite | null
  tag: Sprite | null
  home: Point
  x: number
  y: number
  angle: number
  /** Where the nose points: 1 right, -1 left. */
  facing: 1 | -1
  /** The drawn width, from -1 to 1: it follows `facing`, so a turn is swum, not flipped. */
  turn: number
  /** Pixels per second, smoothed: the faster, the harder the tail beats. */
  speed: number
  phase: number
  /** Phase of the tail beat. */
  beat: number
  move: { kind: MoveKind; age: number; beat: number; wet: boolean; depth: number; reach: number } | null
  /** Tank time of the next spyhop; only an orca that needs you does that. */
  hopAt: number
  /** The last knock on the glass that was counted, so each one rings once. */
  knock: number
  /** How far the current lunge at a fish is (-1: none), and whether it has bitten yet. */
  lunge: number
  bitten: boolean
  /** Tank time of the next lunge that happens without a sign of life from the agent. */
  lungeAt: number
  /** Fish left in the school, and seconds since the school arrived (negative: on its way). */
  fish: number
  schoolAge: number
  /** Tank time of the next blow, and how far the current one is (-1: none). */
  blowAt: number
  blow: number
  /** What it is thinking out loud, and for how much longer. */
  say: Sprite | null
  sayLeft: number
  /** Where something worth watching happened, and for how much longer it watches. */
  lookAt: number
  lookLeft: number
  /** Seconds left of sinking: a slower way down than an ordinary move. */
  sinking: number
  leaving: boolean
  placed: boolean
}

type Guest = { kind: GuestKind; age: number; from: 1 | -1; lane: number; noticed: boolean }

type Ring = { y: number; age: number }
type Foam = { x: number; age: number; size: number }
type Particle = { x: number; y: number; vx: number; vy: number; life: number; drop: boolean }

export type TankOptions = {
  motion: Motion
  showNames: boolean
  /** Thought bubbles, remarks and guests. */
  chatter: boolean
  /** The tank follows the clock: sun, dusk, moon and stars. */
  daylight: boolean
  /** Where the person lives, north to south: it decides how long the tank's days are. */
  latitude: number
  notes: { waiting: string; blocked: string; failure: string; helper: string }
  /** What surrounds the orcas: the open ocean, a coral reef or a polar sea. */
  scenery: Scenery
  sayings: Sayings
  /** Lines for the morning, the evening and the night; used while the tank follows the clock. */
  timed: Timed
  font: string
}

const CALF = 0.62
/** Kelp: where along the seabed, how tall (both as shares of the tank), and whether it only
 *  grows in a wide tank. */
const KELP: readonly (readonly [number, number, boolean])[] = [
  [0.08, 0.1, false],
  [0.12, 0.06, false],
  [0.9, 0.13, false],
  [0.94, 0.08, false],
  [0.31, 0.05, true],
  [0.34, 0.08, true],
  [0.63, 0.07, true]
]

/** The cleaner fish as the view wants it: beside the orca `key` when it found something there,
 *  on its rounds near the seabed otherwise. */
export type CleanerState = { key: string | null; count: number; card: string }

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

export class Tank {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private background: HTMLCanvasElement | null = null
  /** The quarter of an hour the background was painted for; see `daylightStep`. */
  private skyStep = -1
  private scheme: Scheme
  /** What the last painted background knew of the day: winter, how dark it is, a marked day. */
  private winter = false
  private dark = 0
  private occasion: Occasion | null = null
  /** Feats the pod earned: a shell on the seabed for each. */
  private shells = 0
  private appetite: Record<string, number> = {}
  private clockFish: boolean[] = []
  /** Set by the view when it may: what a working agent is at, by the look of its terminal. */
  glimpse: ((key: string) => Promise<Mood | null>) | null = null
  private palette: Palette
  private width = 0
  private height = 0
  private ratio = 1
  private length = 100
  private readonly actors = new Map<string, Actor>()
  private readonly particles: Particle[] = []
  private readonly rings: Ring[] = []
  private readonly foam: Foam[] = []
  private readonly sprites = new Map<string, Sprite>()
  private fish: Sprite | null = null
  private doze: Sprite | null = null
  private mist: Sprite | null = null
  private crab: Sprite | null = null
  /** Tank time at which a resting orca next slaps its flukes; see `update`. */
  private playAt = 10
  /** Tank time of the next thought out of nowhere. */
  private sayAt = 5
  /** A remark someone will make shortly, about what another orca just did. */
  private remark: { at: number; mood: Mood; except: string } | null = null
  private guest: Guest | null = null
  /** Tank time at which the next guest turns up. */
  private guestAt = 18
  private time = 0
  private last = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private frame = 0
  private frames = 0
  /** Set by the view: someone asked to go to this agent. */
  onOpen: (key: string) => void = () => undefined
  /** Set by the view: someone clicked the cleaner fish. */
  onCleaner: () => void = () => undefined
  private cleaner: (CleanerState & { x: number; y: number; facing: 1 | -1; placed: boolean }) | null =
    null
  /** Set by the view: the words the pointer shows over an orca. */
  card: (agent: Agent) => string = () => ''
  private failed: string | null = null
  private visible = true
  private first = true
  private readonly observer: ResizeObserver

  constructor(
    private readonly host: HTMLElement,
    scheme: Scheme,
    private options: TankOptions
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.style.cssText = 'display:block;width:100%;height:100%'
    this.canvas.setAttribute('role', 'img')
    host.append(this.canvas)
    this.ctx = this.canvas.getContext('2d')!
    this.scheme = scheme
    this.palette = dressed(paletteOf(scheme), options.scenery, scheme)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.canvas.addEventListener('click', (event) => this.poke(event.offsetX, event.offsetY))
    this.canvas.addEventListener('dblclick', (event) => this.open(event.offsetX, event.offsetY))
    this.canvas.addEventListener('mousemove', (event) => this.hover(event.offsetX, event.offsetY))
    this.canvas.addEventListener('mouseleave', () => this.hover(-1, -1))
    this.resize()
  }

  // --- what the view tells the tank

  setScheme(scheme: Scheme): void {
    this.scheme = scheme
    this.palette = dressed(paletteOf(scheme), this.options.scenery, scheme)
    this.forget()
    this.wake()
  }

  /** Tokens each agent's session has used, by agent key; an orca grows round with them. */
  setAppetite(tokens: Record<string, number>): void {
    this.appetite = tokens
    this.wake()
  }

  /** The automations that run next, as small fish with a clock: `soon` ones swim higher. */
  setClockFish(soon: readonly boolean[]): void {
    this.clockFish = soon.slice(0, 5)
    this.wake()
  }

  /** How many feats the pod has earned; each lies on the seabed as a shell. */
  setShells(count: number): void {
    if (count !== this.shells) {
      this.shells = count
      this.background = null
      this.wake()
    }
  }

  setOptions(options: TankOptions): void {
    this.options = options
    this.palette = dressed(paletteOf(this.scheme), options.scenery, this.scheme)
    this.forget()
    this.wake()
  }

  setVisible(visible: boolean): void {
    this.visible = visible
    this.wake()
  }

  /** Shows the cleaner fish, or takes it out with null. */
  setCleaner(state: CleanerState | null): void {
    const before = this.cleaner
    this.cleaner = state
      ? { x: 0, y: 0, facing: 1, placed: false, ...before, ...state }
      : null
    this.wake()
  }

  /** Where the cleaner fish wants to be right now. */
  private cleanerSpot(): Point {
    const actor = this.cleaner?.key ? this.actors.get(this.cleaner.key) : undefined
    if (actor && !actor.leaving) {
      const size = actor.behavior.zone === 'back' ? BACK_SCALE : 1
      return {
        x: clamp(actor.x + this.length * 0.34 * size, 20, this.width - 20),
        y: actor.y - this.length * 0.24 * size + Math.sin(this.time * 1.3) * 3
      }
    }
    return {
      x: this.width * (0.5 + 0.34 * Math.sin(this.time * 0.06 + 3)),
      y: this.height * 0.87 + Math.sin(this.time * 0.5) * 5
    }
  }

  private overCleaner(x: number, y: number): boolean {
    const fish = this.cleaner
    return fish !== null && Math.hypot(fish.x - x, fish.y - y) < 20
  }

  describe(text: string): void {
    this.canvas.setAttribute('aria-label', text)
  }

  setAgents(agents: readonly Agent[], now: number): void {
    // The view calls this once a minute anyway: the moment to let the sky move on.
    const step = this.options.daylight ? daylightStep(new Date(now)) : -1
    if (step !== this.skyStep) {
      this.skyStep = step
      this.background = null
    }
    const seen = new Set<string>()
    for (const agent of agents) {
      seen.add(agent.key)
      const behavior = behave(agent, now)
      const actor = this.actors.get(agent.key)
      if (!actor) {
        const look = identityOf(identityKey(agent))
        this.actors.set(agent.key, {
          agent,
          look,
          behavior,
          style: '',
          sprite: null,
          tag: null,
          home: { x: 0, y: 0 },
          x: 0,
          y: 0,
          angle: 0,
          facing: 1,
          turn: 1,
          speed: 0,
          phase: random(look.seed)() * Math.PI * 2,
          beat: 0,
          move: null,
          // An orca found needing you stands up right away: the one thing not to miss.
          hopAt: 0,
          knock: 0,
          lunge: -1,
          bitten: false,
          lungeAt: this.time + 4 + Math.random() * 8,
          fish: SCHOOL,
          schoolAge: 9,
          blowAt: this.time + 2 + Math.random() * 9,
          blow: -1,
          say: null,
          sayLeft: 0,
          lookAt: 0,
          lookLeft: 0,
          far: true,
          sinking: 0,
          leaving: false,
          // The orcas of the first listing are simply there; later ones swim in from the side.
          placed: this.first
        })
        continue
      }
      // A new state, or the same state now known to have ended differently.
      const changed =
        actor.agent.state !== agent.state || actor.behavior.entrance !== behavior.entrance
      actor.agent = agent
      actor.behavior = behavior
      actor.leaving = false
      // An entrance is played for a change we watched happen, never for a state we found.
      if (changed && this.options.motion !== 'off') {
        if (behavior.entrance === 'breach' || behavior.entrance === 'shake') {
          this.start(actor, behavior.entrance)
          if (behavior.entrance === 'breach') {
            this.audience(actor)
          }
        } else if (behavior.entrance === 'sink') {
          actor.sinking = 6
          this.remark = { at: this.time + 2.5, mood: 'ouch', except: agent.key }
        } else if (behavior.entrance === 'call') {
          // First the dash to the glass, then it stands up.
          actor.hopAt = this.time + 1.2
        }
      }
    }
    for (const [key, actor] of this.actors) {
      if (!seen.has(key)) {
        actor.leaving = true
      }
    }
    this.first = false
    this.arrange()
    this.wake()
  }

  /** A sign of life from a working agent: its orca snaps a fish. */
  pulse(key: string): void {
    const actor = this.actors.get(key)
    if (!actor || actor.behavior.pose !== 'hunt' || this.options.motion !== 'full') {
      return
    }
    // The agent is audibly alive, so the lunges need no clock of their own for a while.
    actor.lungeAt = this.time + 20
    if (actor.lunge < 0 && actor.fish > 0 && actor.schoolAge > 0.6) {
      actor.lunge = 0
      actor.bitten = false
    }
  }

  destroy(): void {
    this.observer.disconnect()
    this.stop()
    this.canvas.remove()
  }

  // --- size, homes and bitmaps

  private resize(): void {
    const width = Math.floor(this.host.clientWidth)
    const height = Math.floor(this.host.clientHeight)
    if (width < 2 || height < 2 || (width === this.width && height === this.height)) {
      return
    }
    this.width = width
    this.height = height
    // Sharp on a dense display, but never more pixels than a toy deserves.
    const wanted = Math.min(window.devicePixelRatio || 1, 2)
    this.ratio = Math.min(wanted, Math.sqrt(MAX_PIXELS / (width * height)))
    this.canvas.width = Math.round(width * this.ratio)
    this.canvas.height = Math.round(height * this.ratio)
    this.forget()
    this.arrange()
    this.wake()
  }

  /** Drops every bitmap; they are painted again when next needed. */
  private forget(): void {
    this.background = null
    this.sprites.clear()
    this.fish = null
    this.doze = null
    this.mist = null
    this.crab = null
    for (const actor of this.actors.values()) {
      actor.style = ''
      actor.say = null
    }
  }

  private arrange(): void {
    if (this.width === 0) {
      return
    }
    const staying = [...this.actors.values()].filter((actor) => !actor.leaving)
    // The distance takes no room: only the orcas up front decide how big they can be.
    const upFront = staying.filter((actor) => actor.behavior.zone !== 'back').length
    this.length = orcaLength({ width: this.width, height: this.height }, upFront)
    const spots = homes(
      staying.map((actor) => ({
        key: actor.agent.key,
        zone: actor.behavior.zone,
        family: actor.agent.workspaceId
      })),
      { width: this.width, height: this.height },
      this.length
    )
    for (const actor of this.actors.values()) {
      const spot = spots.get(actor.agent.key)
      if (actor.leaving) {
        actor.home = { x: this.width + this.length, y: actor.y || this.height * 0.5 }
      } else if (spot) {
        actor.home = spot
      }
      if (!actor.placed) {
        actor.placed = true
        actor.x = -this.length
        actor.y = actor.home.y
      } else if (actor.x === 0 && actor.y === 0) {
        actor.x = actor.home.x
        actor.y = actor.home.y
        actor.angle = this.restAngle(actor)
        if (actor.behavior.zone === 'glass') {
          actor.facing = -1
          actor.turn = -1
        }
      }
      this.dress(actor)
    }
  }

  private cached(key: string, paint: () => Sprite): Sprite {
    let sprite = this.sprites.get(key)
    if (!sprite) {
      // A pod never needs many; a runaway cache would mean a bug, so it is simply emptied.
      if (this.sprites.size > 160) {
        this.sprites.clear()
      }
      sprite = paint()
      this.sprites.set(key, sprite)
    }
    return sprite
  }

  /** Gives the actor the bitmaps that match its state; only paints when they changed. */
  private dress(actor: Actor): void {
    const { agent, behavior } = actor
    const glow = needsYou(agent)
    const faded = behavior.pose === 'lie'
    const vendor = vendorOf(agent.kind)
    const name = agent.title?.trim() || agent.workspaceName?.trim() || 'Orca'
    const tone: TagTone = glow
      ? 'blocked'
      : agent.state === 'done' && agent.outcome === 'success'
        ? 'success'
        : faded
          ? 'failure'
          : 'plain'
    // A helper is a calf: the same animal, a good deal smaller.
    const length = this.length * (agent.helper ? CALF : 1)
    const style = [
      vendor.color,
      length,
      glow,
      faded,
      name,
      tone,
      agent.state,
      behavior.zone,
      this.options.showNames
    ].join('|')
    if (style === actor.style) {
      return
    }
    actor.style = style
    actor.sprite = this.cached(`o|${actor.look.seed}|${vendor.color}|${length}|${glow}|${faded}`, () =>
      orcaSprite(
        { look: actor.look, color: vendor.color, length, ratio: this.ratio, glow, faded },
        this.palette
      )
    )
    const note = glow
      ? this.options.notes[agent.state === 'waiting' ? 'waiting' : 'blocked']
      : faded
        ? this.options.notes.failure
        : agent.helper
          ? this.options.notes.helper
          : null
    // Orcas in the distance carry no tag: they are out of the way on purpose.
    actor.tag =
      this.options.showNames && behavior.zone !== 'back'
        ? this.cached(`t|${name}|${note}|${vendor.color}|${tone}`, () =>
            tagSprite(name, note, vendor.color, tone, this.ratio, this.palette, this.options.font)
          )
        : null
  }

  private paintBackground(): HTMLCanvasElement {
    const layer = document.createElement('canvas')
    layer.width = this.canvas.width
    layer.height = this.canvas.height
    const ctx = layer.getContext('2d')!
    ctx.scale(this.ratio, this.ratio)
    const w = this.width
    const h = this.height
    const line = h * WATERLINE
    const p = this.palette

    const sky = ctx.createLinearGradient(0, 0, 0, line)
    sky.addColorStop(0, p.sky[0])
    sky.addColorStop(1, p.sky[1])
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, line + 10)

    // The time of day, laid over the theme's own sky: night darkens it, dawn and dusk warm
    // the horizon, and the sun or the moon stands where the clock puts it.
    const today = new Date()
    const light: Daylight = this.options.daylight
      ? daylight(hourOf(today), sunAt(today, this.options.latitude))
      : NO_DAYLIGHT
    this.winter = this.options.daylight && isWinter(today, this.options.latitude)
    this.dark = light.dark
    this.occasion = this.options.daylight ? occasionOf(today) : null
    if (p.daySky && light.body.lift >= 0 && light.dark < 1) {
      // A dark theme's sky is a night sky; by day it turns blue, as far as it is day.
      const day = ctx.createLinearGradient(0, 0, 0, line)
      day.addColorStop(0, p.daySky[0])
      day.addColorStop(1, p.daySky[1])
      ctx.globalAlpha = 1 - light.dark
      ctx.fillStyle = day
      ctx.fillRect(0, 0, w, line + 10)
      ctx.globalAlpha = 1
    }
    if (light.dark > 0) {
      ctx.fillStyle = `rgba(6,9,22,${p.night * light.dark})`
      ctx.fillRect(0, 0, w, line + 10)
      // Stars: the same few every night, so they do not jump from one painting to the next.
      ctx.fillStyle = `rgba(255,255,255,${0.75 * light.dark})`
      let seed = 7
      for (let i = 0; i < Math.round(w / 22); i += 1) {
        seed = (seed * 16807) % 2147483647
        const sx = (seed % 1000) / 1000
        seed = (seed * 16807) % 2147483647
        const sy = (seed % 1000) / 1000
        ctx.fillRect(sx * w, sy * (line - 10) + 2, i % 4 === 0 ? 1.6 : 1, i % 4 === 0 ? 1.6 : 1)
      }
    }
    if (light.warm > 0) {
      const glow = ctx.createLinearGradient(0, 0, 0, line)
      glow.addColorStop(0, `rgba(110,80,150,${0.25 * light.warm})`)
      glow.addColorStop(1, `rgba(255,140,80,${0.5 * light.warm})`)
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, line + 10)
    }
    if (light.body.lift >= 0) {
      const bx = w * (0.08 + 0.84 * light.body.across)
      const by = line - 6 - (line - 16) * 0.8 * light.body.lift
      const size = Math.max(5, Math.min(11, line * 0.14))
      ctx.fillStyle = light.body.moon ? '#e9edf5' : light.warm > 0.3 ? '#ffb86b' : p.sun
      ctx.beginPath()
      ctx.arc(bx, by, size, 0, Math.PI * 2)
      ctx.fill()
      if (light.body.moon) {
        // A crescent: the sky's own colour takes a bite out of the disc.
        ctx.fillStyle = 'rgba(14,18,34,0.92)'
        ctx.beginPath()
        ctx.arc(bx + size * 0.45, by - size * 0.15, size * 0.85, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const wave = new Path2D()
    wave.moveTo(0, line)
    for (let x = 0; x < w + 36; x += 36) {
      wave.quadraticCurveTo(x + 9, line - 8, x + 18, line)
      wave.quadraticCurveTo(x + 27, line + 8, x + 36, line)
    }
    const body = new Path2D(wave)
    body.lineTo(w + 36, h)
    body.lineTo(0, h)
    body.closePath()
    const water = ctx.createLinearGradient(0, line, 0, h)
    water.addColorStop(0, p.water[0])
    water.addColorStop(0.35, p.water[1])
    water.addColorStop(0.75, p.water[2])
    water.addColorStop(1, p.water[3])
    ctx.fillStyle = water
    ctx.fill(body)
    if (light.dark > 0 || light.warm > 0) {
      // The water takes the sky's mood: darker at night, a touch of warmth at the edges of day.
      ctx.fillStyle = `rgba(4,7,18,${0.3 * light.dark})`
      ctx.fill(body)
      ctx.fillStyle = `rgba(255,140,80,${0.07 * light.warm})`
      ctx.fill(body)
    }

    // Light falling in: a few slanted bands that fade with depth; fainter by moonlight.
    ctx.globalAlpha = 1 - 0.6 * light.dark
    const rays = Math.max(2, Math.round(w / 300))
    for (let i = 0; i < rays; i += 1) {
      const x = (w * (i + 0.5)) / rays
      const lean = (i % 2 === 0 ? -1 : 1) * w * 0.06
      const ray = ctx.createLinearGradient(0, line, 0, h * 0.8)
      ray.addColorStop(0, p.ray)
      ray.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = ray
      ctx.beginPath()
      ctx.moveTo(x - w * 0.04, line)
      ctx.lineTo(x + w * 0.04, line)
      ctx.lineTo(x + lean + w * 0.08, h * 0.8)
      ctx.lineTo(x + lean - w * 0.08, h * 0.8)
      ctx.fill()
    }

    ctx.globalAlpha = 1
    ctx.strokeStyle = p.waterline
    ctx.lineWidth = 1.4
    ctx.stroke(wave)

    // Seabed: two dunes, a few pebbles, kelp at the sides.
    const dune = (top: number, color: string, shift: number): void => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, h * top)
      for (let x = 0; x <= w; x += w / 4) {
        ctx.quadraticCurveTo(x + w / 8, h * top + ((shift + (x / w) * 14) % 16) - 8, x + w / 4, h * top)
      }
      ctx.lineTo(w, h)
      ctx.lineTo(0, h)
      ctx.fill()
    }
    dune(0.945, p.bedFar, 3)
    dune(0.968, p.bed, 9)
    ctx.fillStyle = p.pebble
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath()
      ctx.arc(w * (0.1 + i * 0.16), h * (0.975 + (i % 2) * 0.01), 1.8, 0, Math.PI * 2)
      ctx.fill()
    }
    paintScenery(ctx, w, h, line, this.options.scenery, this.winter)
    paintShells(ctx, w, h, this.shells)
    return layer
  }

  // --- the loop: runs only while there is something to see, at the rate that needs

  /** Orcas doing something fast. Slow moves (a spyhop, a lobtail, a lunge) read fine at the
   *  ambient rate and must not raise it: one orca that needs you would otherwise keep the
   *  tank at full rate for as long as you are away. */
  private busy(): number {
    let busy = 0
    for (const actor of this.actors.values()) {
      if (
        actor.move?.kind === 'breach' ||
        actor.move?.kind === 'shake' ||
        actor.leaving ||
        actor.far
      ) {
        busy += 1
      }
    }
    return busy + (this.particles.some((particle) => particle.drop) ? 1 : 0)
  }

  private rate(): number {
    return frameRate({
      motion: this.options.motion,
      visible: this.visible && this.width > 0,
      count: this.actors.size,
      busy: this.busy()
    })
  }

  private stop(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    cancelAnimationFrame(this.frame)
    this.last = 0
  }

  /** Something changed: draw now, and keep drawing if anything moves. */
  private wake(): void {
    this.stop()
    if (!this.visible || this.width === 0) {
      return
    }
    this.frame = requestAnimationFrame((at) => this.tick(at))
  }

  /** What the loop did since the last call, for the view's report to the worker. */
  health(): {
    frames: number
    rate: number
    orcas: number
    motion: string
    visible: boolean
    width: number
    error?: string
  } {
    const report = {
      frames: this.frames,
      rate: this.rate(),
      orcas: this.actors.size,
      motion: this.options.motion,
      visible: this.visible,
      width: this.width,
      ...(this.failed ? { error: this.failed } : {})
    }
    this.frames = 0
    this.failed = null
    return report
  }

  private tick(at: number): void {
    const rate = this.rate()
    const step = rate === 0 || this.last === 0 ? 0 : Math.min(0.25, (at - this.last) / 1000)
    this.last = at
    this.time += step
    // One frame that fails must not end the loop: the tank would stand still for good.
    try {
      this.update(step, rate === 0)
      this.draw()
    } catch (error) {
      this.failed ??= error instanceof Error ? (error.stack ?? error.message).slice(0, 600) : String(error)
    }
    this.frames += 1
    if (rate === 0) {
      // A still tank holds no timer; `wake` starts it again when something changes.
      this.last = 0
      return
    }
    // A slow rate sleeps between frames instead of waking 60 times a second to do nothing.
    this.timer = setTimeout(() => {
      this.frame = requestAnimationFrame((next) => this.tick(next))
    }, 1000 / rate - 4)
  }

  private restAngle(actor: Actor): number {
    return actor.behavior.pose === 'lie' ? LIE_ANGLE : 0
  }

  private start(actor: Actor, kind: MoveKind): void {
    const waterline = this.height * WATERLINE
    if (kind === 'breach') {
      // It leaps towards the open water, never at the wall.
      actor.facing = actor.x < this.width / 2 ? 1 : -1
      actor.turn = actor.facing
    }
    const ahead = actor.facing === 1 ? this.width - actor.x : actor.x
    actor.move = {
      kind,
      age: 0,
      beat: 0,
      wet: true,
      depth: Math.max(0, actor.y - waterline),
      reach: ahead - this.length * 0.7
    }
    actor.lunge = -1
    actor.blow = -1
  }

  private poseOf(actor: Actor): MovePose | null {
    const move = actor.move
    if (!move) {
      return null
    }
    return movePose(move.kind, move.age / MOVE_SECONDS[move.kind], {
      length: this.length,
      // A breach is flown from where it began; the slow moves follow the orca.
      depth: move.kind === 'breach' ? move.depth : Math.max(0, actor.y - this.height * WATERLINE),
      reach: move.reach
    })
  }

  // --- thoughts, the audience and the guests

  /** The mood an orca is in when nothing in particular happened. */
  private moodOf(actor: Actor): Mood {
    const { pose, intensity, bubble } = actor.behavior
    if (pose === 'hunt') {
      return actor.agent.helper ? 'helping' : intensity >= 1 ? 'eager' : 'working'
    }
    if (pose === 'nudge') {
      return intensity >= 1 ? 'impatient' : 'asking'
    }
    if (pose === 'lie') {
      return 'failed'
    }
    return bubble === 'z' ? 'dozing' : 'finished'
  }

  private speak(actor: Actor, mood: Mood): void {
    const now = new Date()
    const part = this.options.daylight
      ? daypartOf(hourOf(now), sunAt(now, this.options.latitude))
      : null
    const also = part ? this.options.timed[part][mood] : undefined
    const line = sayingFor(this.options.sayings, mood, Math.random(), also)
    if (!line) {
      return
    }
    actor.say = this.cached(`s|${line}`, () => thoughtSprite(line, this.ratio, this.options.font))
    actor.sayLeft = SAY_SECONDS
  }

  /** An orca up front that is free to say something; never `except`. */
  private someone(except: string): Actor | null {
    const free: Actor[] = []
    for (const actor of this.actors.values()) {
      if (!actor.leaving && !actor.move && !actor.say && actor.behavior.zone !== 'back' && actor.agent.key !== except) {
        free.push(actor)
      }
    }
    return free[Math.floor(Math.random() * free.length)] ?? null
  }

  /** A breach is watched: the resting orcas turn to it, and one has something to say. */
  private audience(star: Actor): void {
    for (const actor of this.actors.values()) {
      if (actor !== star && actor.behavior.zone === 'surface') {
        actor.lookAt = star.x
        actor.lookLeft = 3.5
      }
    }
    this.remark = { at: this.time + 2, mood: 'cheer', except: star.agent.key }
  }

  /** Whether an orca is standing up by the glass right now. */
  private standing(): boolean {
    for (const actor of this.actors.values()) {
      if (actor.move?.kind === 'spyhop' && actor.behavior.zone === 'glass') {
        return true
      }
    }
    return false
  }

  private guestX(guest: Guest): number {
    const part = guest.age / GUESTS[guest.kind]
    const span = this.width + 90
    return guest.from === 1 ? -45 + span * part : this.width + 45 - span * part
  }

  /** Thoughts, remarks and guests: only with full motion, and never more than one guest. */
  private happenings(step: number): void {
    const t = this.time
    if (t >= this.sayAt) {
      this.sayAt = t + 13 + Math.random() * 17
      const actor = this.someone('')
      if (actor) {
        const key = actor.agent.key
        if (this.glimpse && actor.behavior.pose === 'hunt' && !actor.agent.helper) {
          // What it says fits what it does, when its terminal tells; else its mood.
          const say = (mood: Mood | null): void => {
            if (this.actors.get(key) === actor && !actor.say && !actor.leaving) {
              this.speak(actor, mood ?? this.moodOf(actor))
              this.wake()
            }
          }
          void this.glimpse(key).then(say, () => say(null))
        } else {
          this.speak(actor, this.moodOf(actor))
        }
      }
    }
    if (this.remark && t >= this.remark.at) {
      const actor = this.someone(this.remark.except)
      if (actor) {
        this.speak(actor, this.remark.mood)
      }
      this.remark = null
    }
    const guest = this.guest
    if (!guest) {
      if (t >= this.guestAt && this.actors.size > 0) {
        const kinds = Object.keys(GUESTS) as GuestKind[]
        this.guest = {
          kind: kinds[Math.floor(Math.random() * kinds.length)]!,
          age: 0,
          from: Math.random() < 0.5 ? 1 : -1,
          lane: 0.2 + Math.random() * 0.6,
          noticed: false
        }
      }
      return
    }
    guest.age += step
    const part = guest.age / GUESTS[guest.kind]
    if (part >= 1) {
      this.guest = null
      this.guestAt = t + 60 + Math.random() * 100
      return
    }
    if (guest.noticed || part < 0.25) {
      return
    }
    if (guest.kind === 'seal') {
      // A resting orca the floe drifts over stands up to have a look at it.
      const x = this.guestX(guest)
      const waterline = this.height * WATERLINE
      for (const actor of this.actors.values()) {
        if (
          actor.behavior.zone === 'surface' &&
          !actor.move &&
          !actor.leaving &&
          actor.y < waterline + this.length * 0.3 &&
          Math.abs(actor.x - x) < this.length * 0.8
        ) {
          guest.noticed = true
          actor.facing = x >= actor.x ? 1 : -1
          actor.turn = actor.facing
          this.start(actor, 'spyhop')
          this.speak(actor, 'seal')
          return
        }
      }
      if (part < 0.8) {
        return
      }
    }
    guest.noticed = true
    this.remark = { at: t, mood: guest.kind, except: '' }
  }

  /** The orca up front under a point, if any. */
  private hit(x: number, y: number): Actor | null {
    let nearest: Actor | null = null
    let best = this.length * 0.55
    for (const actor of this.actors.values()) {
      // An orca in the middle of a move is drawn away from where it swims: aim at the picture.
      const pose = this.poseOf(actor)
      const distance = Math.hypot(actor.x + (pose?.dx ?? 0) - x, actor.y + (pose?.dy ?? 0) - y)
      if (!actor.leaving && actor.behavior.zone !== 'back' && distance < best) {
        best = distance
        nearest = actor
      }
    }
    return nearest
  }

  /** The pointer over an orca: a hand, and a card with what the tank knows about it. The card
   *  is the browser's own tooltip, so it costs no frame. */
  private hover(x: number, y: number): void {
    const fish = x >= 0 && this.overCleaner(x, y)
    const actor = x < 0 || fish ? null : this.hit(x, y)
    const card = fish ? this.cleaner!.card : actor ? this.card(actor.agent) : ''
    if (this.canvas.title !== card) {
      this.canvas.title = card
      this.canvas.style.cursor = card ? 'pointer' : ''
    }
  }

  /** A double click on any orca goes to its agent. */
  private open(x: number, y: number): void {
    const actor = this.hit(x, y)
    if (actor) {
      this.onOpen(actor.agent.key)
    }
  }

  /** A click on an orca that needs you goes to its agent; on any other it sets it off: the
   *  tank is a toy. */
  private poke(x: number, y: number): void {
    if (this.overCleaner(x, y)) {
      this.onCleaner()
      return
    }
    const nearest = this.hit(x, y)
    if (!nearest) {
      return
    }
    if (nearest.behavior.pose === 'nudge') {
      this.onOpen(nearest.agent.key)
      return
    }
    if (this.options.motion === 'off' || nearest.move) {
      return
    }
    const { pose, zone } = nearest.behavior
    this.start(nearest, pose === 'lie' ? 'shake' : zone === 'glass' ? 'spyhop' : 'breach')
    this.wake()
  }

  private update(step: number, still: boolean): void {
    const t = this.time
    const full = this.options.motion === 'full'
    const waterline = this.height * WATERLINE
    const length = this.length
    // Now and then a resting orca slaps the water with its flukes, just because.
    if (full && !still && t >= this.playAt) {
      this.playAt = t + 16 + Math.random() * 22
      const idle = [...this.actors.values()].filter(
        (actor) =>
          actor.behavior.zone === 'surface' &&
          !actor.move &&
          !actor.leaving &&
          actor.y < waterline + length * 0.3
      )
      const pick = idle[Math.floor(Math.random() * idle.length)]
      if (pick) {
        this.start(pick, 'slap')
      }
    }
    if (full && !still && this.options.chatter) {
      this.happenings(step)
    } else {
      this.guest = null
      this.remark = null
    }
    for (const [key, actor] of this.actors) {
      const { behavior } = actor
      let tx = actor.home.x
      let ty = actor.home.y
      let level = this.restAngle(actor)
      if (still) {
        // No motion: every orca rests exactly at home.
        actor.x = tx
        actor.y = ty
        actor.angle = level
        actor.facing = behavior.zone === 'glass' ? -1 : 1
        actor.turn = actor.facing
        actor.move = null
        actor.sinking = 0
        actor.lunge = -1
        actor.blow = -1
        actor.say = null
        if (actor.leaving) {
          this.actors.delete(key)
        }
        continue
      }
      actor.lookLeft = Math.max(0, actor.lookLeft - step)
      if (actor.say) {
        actor.sayLeft -= step
        if (actor.sayLeft <= 0) {
          actor.say = null
        }
      }
      if (actor.leaving) {
        // Nothing to do but swim out.
      } else if (behavior.pose === 'hunt') {
        // A slow figure of eight around its school.
        // A helper is always in a hurry.
        const pace = (0.35 + behavior.intensity * 0.3) * (actor.agent.helper ? 1.7 : 1)
        const reach = Math.min(this.width * 0.26, this.width / 2 - length * 0.55)
        const swing = t * pace + actor.phase
        // Hunters keep clear of the glass: that strip belongs to an orca that needs you.
        tx = clamp(tx + Math.sin(swing) * Math.max(0, reach), length * 1.8, this.width - length * 0.6)
        ty += Math.sin(swing * 2) * length * 0.14
        if (full && Math.random() < step * behavior.intensity * 1.2) {
          this.emit(actor.x - actor.facing * length * 0.42, actor.y - 4, 0, -14, false)
        }
        this.hunt(actor, step, full)
      } else if (behavior.pose === 'nudge') {
        if (!actor.move) {
          const pace = 1.6 + behavior.intensity * 2.4
          tx += Math.abs(Math.sin(t * pace + actor.phase)) * 9
          // Each time the nose meets the glass, the glass rings.
          const knock = Math.floor((t * pace + actor.phase) / Math.PI)
          if (knock !== actor.knock) {
            actor.knock = knock
            if (actor.x < actor.home.x + 14 && this.rings.length < MAX_RINGS) {
              this.rings.push({ y: actor.y, age: 0 })
            }
          }
          // And it keeps standing up to look for you: more often once it is impatient.
          if (t >= actor.hopAt && actor.x < actor.home.x + length) {
            if (this.standing()) {
              // They all surface at the same spot by the glass: one at a time.
              actor.hopAt = t + 1.5
            } else {
              this.start(actor, 'spyhop')
              actor.hopAt = t + (full ? (behavior.intensity >= 1 ? 8 : 14) : 30)
            }
          }
        }
      } else if (behavior.zone === 'back') {
        tx += Math.sin(t * 0.07 + actor.phase) * this.width * 0.16
        ty += Math.sin(t * 0.3 + actor.phase) * 4
      } else if (behavior.pose === 'doze' || behavior.pose === 'drift') {
        tx += Math.sin(t * 0.13 + actor.phase) * this.width * 0.035
        ty += Math.sin(t * 0.7 + actor.phase) * 1.5
        level = Math.sin(t * 0.5 + actor.phase) * 0.03
        // Breathing: a blow now and then, when it lies at the surface.
        if (actor.blow >= 0) {
          actor.blow += step
          if (actor.blow >= BLOW_SECONDS) {
            actor.blow = -1
          }
        } else if (!actor.move && t >= actor.blowAt && actor.y < waterline + length * 0.3) {
          actor.blow = 0
          actor.blowAt = t + 7 + Math.random() * 11
        }
      }

      const fromX = actor.x
      const fromY = actor.y
      // A breach is flown, not eased: the orca stays put underneath it until it has landed.
      if (actor.move?.kind !== 'breach') {
        actor.sinking = Math.max(0, actor.sinking - step)
        const ease = 1 - Math.exp(-step * (actor.sinking > 0 ? 0.7 : actor.leaving ? 1.2 : 2.4))
        // Far from where it is headed (not from home: a hunter's figure of eight leaves home
        // all the time, which is no reason for the fast rate).
        actor.far = Math.abs(tx - actor.x) + Math.abs(ty - actor.y) > length * 0.9
        actor.x += (tx - actor.x) * ease
        actor.y += (ty - actor.y) * ease
      }
      const vx = step > 0 ? (actor.x - fromX) / step : 0
      const vy = step > 0 ? (actor.y - fromY) / step : 0
      const quick = Math.min(1, step * 5)
      actor.speed += (Math.hypot(vx, vy) - actor.speed) * quick

      if (!actor.move) {
        // The nose points where the orca goes; at the glass it points at you.
        if (behavior.zone === 'glass' && !actor.leaving) {
          actor.facing = -1
        } else if (actor.lookLeft > 0 && behavior.zone === 'surface') {
          actor.facing = actor.lookAt >= actor.x ? 1 : -1
        } else if (behavior.pose !== 'lie' && Math.abs(vx) > length * 0.06) {
          actor.facing = vx > 0 ? 1 : -1
        }
        // It also pitches into a climb or a dive.
        if (behavior.pose !== 'lie' && behavior.pose !== 'nudge') {
          level += clamp(Math.atan2(vy, Math.abs(vx) + length * 0.4), -0.45, 0.45)
        }
        actor.angle += (level - actor.angle) * quick
        actor.turn += (actor.facing - actor.turn) * Math.min(1, step * 4)
      }
      actor.beat += step * Math.PI * 2 * (0.45 + Math.min(1.8, actor.speed / (length * 0.45)))

      const move = actor.move
      if (move) {
        move.age += step
        const done = move.age >= MOVE_SECONDS[move.kind]
        const pose = done
          ? movePose(move.kind, 1, { length, depth: move.depth, reach: move.reach })
          : this.poseOf(actor)!
        if (move.kind === 'breach') {
          // Out of the water and back in: a splash each way, the way back much the bigger.
          const wet = actor.y + pose.dy > waterline - length * 0.05
          if (wet !== move.wet) {
            move.wet = wet
            this.splash(actor.x + actor.facing * pose.dx, wet ? 16 : 7, wet ? 1.5 : 1)
          }
        } else if (pose.beat > move.beat) {
          move.beat = pose.beat
          const along = pose.at * length * Math.cos(pose.angle)
          this.splash(actor.x + actor.facing * (pose.dx + along), move.kind === 'slap' ? 6 : 3, 0.7)
        }
        if (done) {
          // The breach has carried it somewhere; from there it swims home.
          actor.x += actor.facing * pose.dx
          actor.y += pose.dy
          actor.angle = pose.angle
          actor.move = null
        }
      }
      if (actor.leaving && actor.x > this.width + length * 0.6) {
        this.actors.delete(key)
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i]!
      ring.age += step
      if (ring.age > 0.7) {
        this.rings.splice(i, 1)
      }
    }
    for (let i = this.foam.length - 1; i >= 0; i -= 1) {
      const foam = this.foam[i]!
      foam.age += step
      if (foam.age > 1.4) {
        this.foam.splice(i, 1)
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i]!
      particle.life -= step
      particle.x += particle.vx * step
      particle.y += particle.vy * step
      if (particle.drop) {
        particle.vy += 190 * step
      }
      const gone = particle.drop
        ? particle.life <= 0 || (particle.vy > 0 && particle.y > waterline + 2)
        : particle.life <= 0 || particle.y < waterline + 4
      if (gone) {
        this.particles.splice(i, 1)
      }
    }
  }

  /** The hunter and its school: a lunge on a sign of life from the agent (see `pulse`) or,
   *  when Orca sends none, now and then by itself. Each lunge takes one fish; an eaten school
   *  is followed by a new one. */
  private hunt(actor: Actor, step: number, full: boolean): void {
    actor.schoolAge += step
    if (actor.fish === 0 && actor.schoolAge >= 0) {
      actor.fish = SCHOOL
    }
    if (actor.lunge >= 0) {
      actor.lunge += step
      if (!actor.bitten && actor.lunge >= LUNGE_SECONDS * 0.5) {
        actor.bitten = true
        actor.fish = Math.max(0, actor.fish - 1)
        if (actor.fish === 0) {
          // The next school is a moment away.
          actor.schoolAge = -1.6
        }
        const mouth = actor.x + actor.facing * this.length * 0.75
        for (let i = 0; i < 3; i += 1) {
          this.emit(mouth + (i - 1) * 4, actor.y - 2, (i - 1) * 6, -16 - i * 4, false)
        }
      }
      if (actor.lunge >= LUNGE_SECONDS) {
        actor.lunge = -1
      }
    } else if (full && this.time >= actor.lungeAt && actor.fish > 0 && actor.schoolAge > 0.6) {
      actor.lunge = 0
      actor.bitten = false
      actor.lungeAt = this.time + 9 + Math.random() * 9
    }
  }

  private emit(x: number, y: number, vx: number, vy: number, drop: boolean): void {
    if (this.particles.length < MAX_PARTICLES) {
      this.particles.push({ x, y, vx, vy, life: drop ? 1.3 : 5, drop })
    }
  }

  /** Water thrown up from the surface at `x`, and foam spreading where it was. */
  private splash(x: number, drops: number, power: number): void {
    const waterline = this.height * WATERLINE
    if (this.options.motion === 'full') {
      for (let i = 0; i < drops; i += 1) {
        const side = (i / Math.max(1, drops - 1)) * 2 - 1
        this.emit(
          x + side * 8 * power,
          waterline,
          side * (30 + Math.random() * 30) * power,
          -(60 + Math.random() * 80) * power,
          true
        )
      }
    }
    if (this.foam.length < MAX_FOAM) {
      this.foam.push({ x, age: 0, size: power })
    }
  }

  /** Copies an orca's bitmap in body slices, the rear ones riding the tail beat. The context
   *  is already at the orca's middle, turned and mirrored. */
  private blit(sprite: Sprite, phase: number, amplitude: number): void {
    const ctx = this.ctx
    const { image, width, height } = sprite
    if (amplitude < 0.4) {
      ctx.drawImage(image, -width / 2, -height / 2, width, height)
      return
    }
    const half = Math.round(image.width / 2)
    const scale = width / image.width
    // The front half is one piece: the head does not wag.
    ctx.drawImage(
      image,
      half,
      0,
      image.width - half,
      image.height,
      -width / 2 + half * scale,
      -height / 2,
      (image.width - half) * scale,
      height
    )
    let right = half
    for (let i = 0; i < SLICES; i += 1) {
      const left = Math.round(half * (1 - (i + 1) / SLICES))
      const shift = tailWave((i + 0.5) / SLICES, phase, amplitude)
      // Half a pixel wider than its share, so no gap shows between neighbours.
      ctx.drawImage(
        image,
        left,
        0,
        right - left,
        image.height,
        -width / 2 + left * scale,
        -height / 2 + shift,
        (right - left) * scale + 0.5,
        height
      )
      right = left
    }
  }

  private draw(): void {
    const ctx = this.ctx
    const p = this.palette
    this.background ??= this.paintBackground()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(this.background, 0, 0)
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    const t = this.time
    const moving = this.options.motion !== 'off'
    const full = this.options.motion === 'full'
    const waterline = this.height * WATERLINE
    const length = this.length

    // Snow over a polar sea, and over the others in winter: a few flakes, placed by the clock
    // alone, so they need no memory.
    if (moving && snows(this.options.scenery, this.winter)) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      const flakes = Math.min(16, Math.round(this.width / 36))
      for (let i = 0; i < flakes; i += 1) {
        const fall = (t * (9 + (i % 4) * 3) + i * 37) % (waterline + 6)
        const fx = ((i * 0.618034 * this.width) % this.width) + Math.sin(t * 0.7 + i) * 6
        const size = i % 3 === 0 ? 2 : 1.4
        ctx.fillRect(fx, fall - 3, size, size)
      }
    }
    // The turn of the year: a rocket bursts over the water every few seconds.
    if (moving && this.occasion === 'newYear' && this.dark > 0.5) {
      const round = Math.floor(t / 4)
      const part = (t % 4) / 1.5
      if (part < 1) {
        const fx = this.width * (0.15 + ((round * 0.37) % 0.7))
        const fy = waterline * (0.25 + ((round * 0.53) % 0.35))
        const reach = 4 + part * Math.min(30, waterline * 0.4)
        ctx.fillStyle = ['#ffd166', '#ef6f8f', '#7fd6ff', '#b9f18c'][round % 4]!
        ctx.globalAlpha = 1 - part
        for (let spark = 0; spark < 12; spark += 1) {
          const angle = (spark * Math.PI) / 6
          ctx.fillRect(fx + Math.cos(angle) * reach, fy + Math.sin(angle) * reach, 2, 2)
        }
        ctx.globalAlpha = 1
      }
    }

    // A shoal in the distance: the more orcas hunt, the more fish it has.
    if (this.actors.size > 0) {
      let hunters = 0
      for (const actor of this.actors.values()) {
        if (actor.behavior.pose === 'hunt' && !actor.leaving) {
          hunters += 1
        }
      }
      this.fish ??= fishSprite(this.ratio, p)
      const fish = this.fish
      const count = Math.min(24, 3 + hunters * 3)
      const heading = Math.cos(t * 0.05) >= 0 ? 1 : -1
      const cx = this.width * (0.5 + 0.34 * Math.sin(t * 0.05))
      const cy = this.height * (0.74 + 0.05 * Math.sin(t * 0.083))
      ctx.save()
      ctx.globalAlpha = 0.4
      ctx.scale(heading, 1)
      for (let i = 0; i < count; i += 1) {
        const angle = i * 2.399
        const reach = 5 + Math.sqrt(i) * 8
        const x = cx + Math.cos(angle) * reach * 1.7 + (moving ? Math.sin(t * 0.9 + i) * 2 : 0)
        const y = cy + Math.sin(angle) * reach * 0.7
        ctx.drawImage(fish.image, heading * x - fish.width * 0.3, y, fish.width * 0.6, fish.height * 0.6)
      }
      ctx.restore()
    }

    // An automation is a small fish with a clock, near the seabed; one that runs soon comes up.
    if (this.clockFish.length > 0) {
      this.fish ??= fishSprite(this.ratio, p)
      const fish = this.fish
      this.clockFish.forEach((soon, i) => {
        const x = this.width * (0.22 + i * 0.14) + (moving ? Math.sin(t * 0.3 + i * 2.1) * 14 : 0)
        const y = this.height * (soon ? 0.62 : 0.88) + (moving ? Math.sin(t * 0.7 + i) * 3 : 0)
        ctx.drawImage(fish.image, x - fish.width / 2, y - fish.height / 2, fish.width, fish.height)
        ctx.fillStyle = soon ? p.blocked : p.tagText
        ctx.beginPath()
        ctx.arc(x, y - 11, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = p.blockedInk
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, y - 11)
        ctx.lineTo(x, y - 14)
        ctx.moveTo(x, y - 11)
        ctx.lineTo(x + 2.2, y - 10)
        ctx.stroke()
      })
    }

    // Kelp sways in the current: a handful of strokes, more of them in a wide tank.
    const kelp = kelpShare(this.options.scenery)
    ctx.strokeStyle = p.kelp
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.beginPath()
    const root = this.height * 0.965
    KELP.forEach(([at, tall, wide], i) => {
      if ((wide && this.width < 700) || kelp === 0 || (kelp < 1 && i % 2 === 1)) {
        return
      }
      const kx = this.width * at
      const rise = this.height * tall
      const sway = moving ? Math.sin(t * 0.55 + i * 1.7) : 0
      ctx.moveTo(kx, root)
      ctx.bezierCurveTo(
        kx - 9 + sway * 3,
        root - rise / 3,
        kx + 9 + sway * 6,
        root - (rise * 2) / 3,
        kx - 3 + sway * 9,
        root - rise
      )
    })
    ctx.stroke()

    // The cleaner fish: on its rounds, or beside the orca it has something to say about.
    const cleaner = this.cleaner
    if (cleaner && this.actors.size > 0) {
      const spot = this.cleanerSpot()
      if (!cleaner.placed || !moving) {
        cleaner.x = spot.x
        cleaner.y = spot.y
        cleaner.placed = true
      } else {
        const dx = spot.x - cleaner.x
        // A frame is the clock here: the fish is slow enough for the ambient rate.
        cleaner.x += dx * 0.06
        cleaner.y += (spot.y - cleaner.y) * 0.06
        if (Math.abs(dx) > 3) {
          cleaner.facing = dx > 0 ? 1 : -1
        }
      }
      const count = cleaner.count
      const sprite = this.cached(`c|${count}`, () =>
        cleanerSprite(this.ratio, count, this.options.font)
      )
      ctx.drawImage(
        sprite.image,
        cleaner.x - sprite.width / 2,
        cleaner.y - sprite.height * 0.7,
        sprite.width,
        sprite.height
      )
    }

    this.crab ??= crabSprite(this.ratio)
    ctx.drawImage(
      this.crab.image,
      this.width * (0.5 + 0.3 * Math.sin(t * 0.045 + 1)) - this.crab.width / 2,
      this.height * 0.962 - this.crab.height - Math.abs(Math.sin(t * 3)) * 1.5,
      this.crab.width,
      this.crab.height
    )

    // A guest passing through: on the surface, or rising through the water.
    const guest = this.guest
    if (guest) {
      const kind = guest.kind
      const festive = kind === 'boat' && this.occasion === 'christmas'
      const sprite = this.cached(`g|${kind}|${festive}`, () =>
        kind === 'boat'
          ? boatSprite(this.ratio, festive)
          : kind === 'seal'
            ? sealSprite(this.ratio)
            : kind === 'turtle'
              ? turtleSprite(this.ratio)
              : jellySprite(this.ratio)
      )
      const part = guest.age / GUESTS[kind]
      if (kind === 'jelly') {
        const pulse = 1 + 0.13 * Math.sin(t * 2.6)
        const bottom = this.height * 0.9
        ctx.globalAlpha = Math.min(1, part * 8, (1 - part) * 8) * 0.8
        ctx.drawImage(
          sprite.image,
          this.width * guest.lane + Math.sin(t * 0.4) * 18 - sprite.width / 2,
          bottom - (bottom - waterline - 50) * part,
          sprite.width,
          sprite.height * pulse
        )
        ctx.globalAlpha = 1
      } else if (kind === 'turtle') {
        // Paddling through the middle of the tank, in no hurry.
        ctx.save()
        ctx.translate(
          this.guestX(guest),
          waterline + (this.height * 0.9 - waterline) * guest.lane + Math.sin(t * 0.8) * 5
        )
        ctx.scale(guest.from, 1)
        ctx.drawImage(sprite.image, -sprite.width / 2, 0, sprite.width, sprite.height)
        ctx.restore()
      } else {
        ctx.save()
        ctx.translate(this.guestX(guest), waterline - sprite.height + (kind === 'boat' ? 8 : 9) + Math.sin(t * 1.2) * 1.4)
        ctx.scale(guest.from, 1)
        ctx.drawImage(sprite.image, -sprite.width / 2, 0, sprite.width, sprite.height)
        ctx.restore()
      }
    }

    // The glass lights up where an orca waits for you.
    ctx.fillStyle = p.blocked
    ctx.globalAlpha = 0.55
    for (const actor of this.actors.values()) {
      if (actor.behavior.zone === 'glass' && !actor.leaving) {
        ctx.fillRect(0, actor.y - length * 0.32, 5, length * 0.64)
      }
    }
    // Each knock sends a ring out from the glass.
    ctx.strokeStyle = p.blocked
    ctx.lineWidth = 2
    for (const ring of this.rings) {
      ctx.globalAlpha = 0.7 * Math.max(0, 1 - ring.age / 0.7)
      ctx.beginPath()
      ctx.arc(3, ring.y, 8 + ring.age * 46, -Math.PI / 2, Math.PI / 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1

    // A school of fish ahead of each hunter, as far as the budget goes.
    if (full) {
      this.fish ??= fishSprite(this.ratio, p)
      const fish = this.fish
      let schools = 0
      for (const actor of this.actors.values()) {
        if (actor.behavior.pose !== 'hunt' || actor.leaving || schools >= MAX_SCHOOLS) {
          continue
        }
        schools += 1
        if (actor.fish === 0 || actor.schoolAge < 0) {
          continue
        }
        const side = actor.turn >= 0 ? 1 : -1
        // A new school swims in from ahead.
        const arriving = 1 - Math.min(1, actor.schoolAge / 1.2)
        ctx.globalAlpha = 1 - arriving
        // The nearest fish is the next to go, so the school shrinks from the orca's end.
        for (let i = SCHOOL - actor.fish; i < SCHOOL; i += 1) {
          const ahead = length * (0.78 + i * 0.09 + arriving * 0.8)
          const fx = actor.x + side * ahead + Math.sin(t * 2 + i + actor.phase) * 3
          const fy = actor.y + (((i * 7) % 5) - 2) * 8 + Math.cos(t * 1.7 + i * 2 + actor.phase) * 3
          if (fx < 6 || fx > this.width - 6) {
            continue
          }
          ctx.save()
          ctx.translate(fx, fy)
          ctx.scale(side, 1)
          ctx.drawImage(fish.image, -fish.width / 2, -fish.height / 2, fish.width, fish.height)
          ctx.restore()
        }
      }
      ctx.globalAlpha = 1
    }

    // The distance first, so everyone up front swims over it.
    for (let pass = 0; pass < 2; pass += 1)
    for (const actor of this.actors.values()) {
      const sprite = actor.sprite
      const distant = actor.behavior.zone === 'back'
      if (!sprite || distant !== (pass === 0)) {
        continue
      }
      const pose = this.poseOf(actor)
      // Mid-move the orca shows its full side; otherwise it may be in the middle of a turn.
      let across = pose ? actor.facing : actor.turn
      if (Math.abs(across) < 0.22) {
        across = across < 0 ? -0.22 : 0.22
      }
      const side = across < 0 ? -1 : 1
      let x = actor.x
      let y = actor.y
      let angle = actor.angle
      if (pose) {
        x += actor.facing * pose.dx
        y += pose.dy
        angle = pose.angle
      }
      if (actor.lunge >= 0) {
        x += side * Math.sin((Math.PI * actor.lunge) / LUNGE_SECONDS) * length * 0.42
      }
      // Subagents still at work: a calf keeps at the orca's side.
      if (actor.agent.crew && !pose && !distant && !actor.leaving) {
        const small = Math.round(length * 0.4)
        const color = vendorOf(actor.agent.kind).color
        const calf = this.cached(`o|${actor.look.seed}|${color}|${small}|false|false`, () =>
          orcaSprite(
            { look: actor.look, color, length: small, ratio: this.ratio, glow: false, faded: false },
            p
          )
        )
        ctx.save()
        ctx.translate(
          x - side * length * 0.42,
          y + length * 0.2 + Math.sin(t * 1.6 + actor.phase) * 3
        )
        ctx.scale(across, 1)
        this.blit(calf, actor.beat * 1.4 + actor.phase, moving ? small * 0.03 : 0)
        ctx.restore()
      }
      // The tail beats with the speed; lying on the floor it does not beat at all.
      const beating =
        !moving || actor.behavior.pose === 'lie'
          ? 0
          : length *
            (0.018 + Math.min(0.05, (actor.speed / length) * 0.07) + (actor.lunge >= 0 ? 0.03 : 0))
      ctx.save()
      ctx.translate(x, y)
      if (distant) {
        ctx.globalAlpha = BACK_ALPHA
        ctx.scale(across * BACK_SCALE, BACK_SCALE)
      } else {
        ctx.scale(across, 1)
      }
      ctx.rotate(angle)
      // An orca that has eaten many tokens is rounder: taller, not longer.
      const girth = girthOf(this.appetite[actor.agent.key])
      if (girth > 1) {
        ctx.scale(1, girth)
      }
      this.blit(sprite, actor.beat + actor.phase, beating)
      ctx.restore()

      if (actor.leaving || distant) {
        continue
      }
      if (actor.blow >= 0) {
        this.mist ??= mistSprite(this.ratio, p)
        const part = actor.blow / BLOW_SECONDS
        const grow = 0.7 + part * 0.8
        ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, part * 1.15)) * 0.9
        ctx.drawImage(
          this.mist.image,
          x + side * length * 0.18 - (this.mist.width * grow) / 2,
          waterline - this.mist.height * grow + 4,
          this.mist.width * grow,
          this.mist.height * grow
        )
        ctx.globalAlpha = 1
      }
      // How upright the orca stands: its bubble belongs over its head, wherever that is.
      const upright = Math.min(1, Math.abs(angle) / (Math.PI / 2))
      const bubble = actor.behavior.bubble
      const say = actor.say
      if (say) {
        // A thought takes the place of the bubble for as long as it lasts.
        ctx.globalAlpha = clamp(Math.min(actor.sayLeft * 3, (SAY_SECONDS - actor.sayLeft) * 5), 0, 1)
        ctx.drawImage(
          say.image,
          clamp(x - 9 + length * 0.1 * upright, 2, Math.max(2, this.width - say.width - 2)),
          Math.max(2, y - length * (0.3 + 0.24 * upright) - say.height),
          say.width,
          say.height
        )
        ctx.globalAlpha = 1
      } else if (bubble === 'z') {
        if (!pose && actor.blow < 0) {
          this.doze ??= dozeSprite(this.ratio, p, this.options.font)
          ctx.drawImage(this.doze.image, x + length * 0.2, y - length * 0.42, this.doze.width, this.doze.height)
        }
      } else if (bubble) {
        const speech = this.cached(`b|${bubble}`, () => bubbleSprite(bubble, this.ratio, p, this.options.font))
        ctx.drawImage(
          speech.image,
          Math.max(2, x - length * 0.42 * (1 - upright) + length * 0.1 * upright),
          Math.max(2, y - length * (0.3 + 0.24 * upright) - speech.height),
          speech.width,
          speech.height
        )
      }
      if (actor.tag && !pose) {
        const tag = actor.tag
        const left = Math.min(Math.max(4, x - tag.width / 2), Math.max(4, this.width - tag.width - 4))
        const above = actor.behavior.pose === 'lie'
        const top = above ? y - length * 0.3 - tag.height : y + length * 0.24
        ctx.drawImage(tag.image, left, top, tag.width, tag.height)
      }
    }

    // Foam on the surface where something came down: two short strokes drifting apart.
    if (this.foam.length > 0) {
      ctx.strokeStyle = p.splash
      ctx.lineCap = 'round'
      for (const foam of this.foam) {
        const part = foam.age / 1.4
        const out = (10 + part * 46) * foam.size
        ctx.globalAlpha = 0.8 * (1 - part)
        ctx.lineWidth = 2.5 * (1 - part * 0.6)
        ctx.beginPath()
        ctx.moveTo(foam.x - out - 9 * foam.size, waterline)
        ctx.lineTo(foam.x - out, waterline)
        ctx.moveTo(foam.x + out, waterline)
        ctx.lineTo(foam.x + out + 9 * foam.size, waterline)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }

    // Bubbles in one stroke, droplets in one fill.
    if (this.particles.length > 0) {
      ctx.strokeStyle = p.bubble
      ctx.lineWidth = 1
      ctx.beginPath()
      for (const particle of this.particles) {
        if (!particle.drop) {
          ctx.moveTo(particle.x + 2.4, particle.y)
          ctx.arc(particle.x, particle.y, 2.4, 0, Math.PI * 2)
        }
      }
      ctx.stroke()
      ctx.fillStyle = p.splash
      ctx.beginPath()
      for (const particle of this.particles) {
        if (particle.drop) {
          ctx.moveTo(particle.x + 2, particle.y)
          ctx.arc(particle.x, particle.y, 2, 0, Math.PI * 2)
        }
      }
      ctx.fill()
    }
  }
}
