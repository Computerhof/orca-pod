// The tank's colours, for Orca's dark and light themes.

export type Scheme = 'light' | 'dark'

export type Palette = {
  sky: readonly [string, string]
  /** The sky by daylight, laid over `sky` when the tank follows the clock; null leaves the
   *  theme's own sky as it is. */
  daySky: readonly [string, string] | null
  /** How strongly night darkens the sky, 0 to 1: a pale sky needs more to become night. */
  night: number
  sun: string
  water: readonly [string, string, string, string]
  waterline: string
  ray: string
  bed: string
  bedFar: string
  pebble: string
  kelp: string
  bubble: string
  splash: string
  fish: string
  orcaBody: string
  orcaOutline: string
  orcaBelly: string
  orcaEye: string
  tag: string
  tagText: string
  blocked: string
  blockedText: string
  blockedInk: string
  success: string
  failure: string
}

const DARK: Palette = {
  sky: ['#20222f', '#2a3346'],
  daySky: ['#27405f', '#3d6690'],
  night: 0.6,
  sun: '#ffe9a3',
  water: ['#1c5270', '#133a58', '#0d2238', '#0a1524'],
  waterline: 'rgba(143,208,238,0.55)',
  ray: 'rgba(191,230,255,0.15)',
  bed: '#141b29',
  bedFar: '#1a2233',
  pebble: '#2b3650',
  kelp: 'rgba(47,122,99,0.8)',
  bubble: 'rgba(191,230,255,0.5)',
  splash: '#cfeeff',
  fish: '#9fc3d8',
  orcaBody: '#0b1018',
  orcaOutline: '#7d93b4',
  orcaBelly: '#eef3f8',
  orcaEye: '#cfe0f2',
  tag: 'rgba(11,16,24,0.72)',
  tagText: '#e6e8f2',
  blocked: '#f5b54a',
  blockedText: '#ffd98a',
  blockedInk: '#2a1c00',
  success: '#3fbf7f',
  failure: '#e06c75'
}

const LIGHT: Palette = {
  sky: ['#eef3f8', '#d6e6f2'],
  daySky: ['#cfe4f5', '#a9d2ee'],
  night: 0.88,
  sun: '#ffc234',
  water: ['#8fd0e8', '#5fa9cf', '#3c7fae', '#2a5f8c'],
  waterline: 'rgba(255,255,255,0.85)',
  ray: 'rgba(255,255,255,0.22)',
  bed: '#8a7c62',
  bedFar: '#a39474',
  pebble: '#6f6450',
  kelp: 'rgba(38,110,84,0.85)',
  bubble: 'rgba(255,255,255,0.75)',
  splash: '#ffffff',
  fish: '#e8f4fb',
  orcaBody: '#10151d',
  orcaOutline: '#06090d',
  orcaBelly: '#ffffff',
  orcaEye: '#cfe0f2',
  tag: 'rgba(11,16,24,0.74)',
  tagText: '#f2f4f8',
  blocked: '#f0a020',
  blockedText: '#ffd98a',
  blockedInk: '#2a1c00',
  success: '#3fbf7f',
  failure: '#e06c75'
}

export function paletteOf(scheme: Scheme): Palette {
  return scheme === 'light' ? LIGHT : DARK
}

/** Orca puts `light` or `dark` on `<html>` before any plugin script runs. */
export function currentScheme(): Scheme {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark'
}
