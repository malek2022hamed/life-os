// The theme's way of drawing planets. Plain data and maths only (no three.js), so the interface can
// use the same colours as the 3D planets.
import type { PlanetPreset } from './presets'

/** `glass`: inside a ball of clear glass (glass.ts). `neon`: dark worlds drawn in neon light (neon.ts). */
export type DrawStyle = 'plain' | 'glass' | 'neon'

export const drawStyleOf = (theme: string): DrawStyle => (theme === 'glass' || theme === 'neon' ? theme : 'plain')

/** Neon tubes: a planet's own hue picks the nearest one, and each has a partner for its other side. */
const TUBES = [
  { hue: 332, a: '#ff3d9a', b: '#2de2ff', deep: '#3a0b4a' }, // pink
  { hue: 8, a: '#ff4d5e', b: '#ffb52e', deep: '#430a35' }, // red
  { hue: 30, a: '#ff9a3c', b: '#ff3d9a', deep: '#47103a' }, // orange
  { hue: 54, a: '#ffe14d', b: '#ff5ca8', deep: '#3f1440' }, // yellow
  { hue: 140, a: '#4dffa6', b: '#a66bff', deep: '#0b2f4a' }, // green
  { hue: 186, a: '#2de2ff', b: '#ff5ca8', deep: '#0b1f55' }, // cyan
  { hue: 222, a: '#4d7dff', b: '#2de2ff', deep: '#120f5c' }, // blue
  { hue: 274, a: '#b45cff', b: '#ff5ca8', deep: '#250b5c' }, // violet
]

function hueSat(hex: string): [number, number] {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const hi = Math.max(r, g, b), d = hi - Math.min(r, g, b)
  if (!d) return [0, 0]
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, d / hi]
}

/** A planet's neon colours: `a` its own, `b` for the far side, `deep` for the dark ground. */
export function neonOf(p: PlanetPreset): { a: string; b: string; deep: string } {
  // the most colourful of its colours says what planet it is
  const cols = [p.atmosphere.color, ...(p.kind === 'gas' ? p.bands.map((s) => s[1]) : [...p.land.map((s) => s[1]), ...(p.sea > 0.2 && p.deep ? [p.deep] : [])])]
  const [h, s] = cols.map(hueSat).sort((x, y) => y[1] - x[1])[0]
  // a grey world has no hue of its own: its seed picks one
  if (s < 0.22) return TUBES[(p.seed * 7) % TUBES.length]
  const far = (x: number) => Math.min(Math.abs(x - h), 360 - Math.abs(x - h))
  return TUBES.reduce((best, t) => (far(t.hue) < far(best.hue) ? t : best))
}
