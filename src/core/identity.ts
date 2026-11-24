// Real orcas are told apart by dorsal fin and saddle patch. So are these: the same agent always
// gets the same look, derived from a stable key. Pure: no Orca API, no DOM.
import type { Agent } from './types'

export type Identity = {
  /** Body length factor, 0.85 to 1.15. */
  size: number
  /** Dorsal fin height factor, 0.8 to 1.3. */
  finHeight: number
  /** How far the fin tip leans back, 0 (upright) to 1. */
  finLean: number
  /** Which of the three saddle patch shapes. */
  saddle: 0 | 1 | 2
  /** Which of the three eye patch shapes. */
  eyePatch: 0 | 1 | 2
  /** Seed for everything else that should differ per orca (swim phase, home spot). */
  seed: number
}

/** FNV-1a, 32 bit. */
export function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32: a small seeded generator, so a look never depends on Math.random. */
export function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The session outlives a pane, so it names the animal when Orca reports one. */
export function identityKey(agent: Pick<Agent, 'key' | 'sessionId'>): string {
  return agent.sessionId ?? agent.key
}

export function identityOf(key: string): Identity {
  const seed = hash(key)
  const next = random(seed)
  return {
    size: 0.85 + next() * 0.3,
    finHeight: 0.8 + next() * 0.5,
    finLean: next(),
    saddle: Math.floor(next() * 3) as 0 | 1 | 2,
    eyePatch: Math.floor(next() * 3) as 0 | 1 | 2,
    seed
  }
}
