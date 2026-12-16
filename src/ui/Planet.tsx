// Procedural rotating planets, one per space. Textures come from 3D value noise sampled
// on the sphere (no seams), lit from the top-left, with relief shading and a soft atmosphere.
// Decorative only: aria-hidden, paused when off screen, still when motion is reduced.
import { useEffect, useRef } from 'react'
import type { WorldStyle } from '../db/repo'
import { usePrefs, type Theme } from '../state/prefs'

export type BuiltinKind = 'projects' | 'learning' | 'fitness' | 'calendar' | 'focus' | 'settings' | 'hobbies' | 'library' | 'insights'
export type PlanetKind = BuiltinKind | WorldStyle

type Stop = [number, string]
type Style = { stops: Stop[]; freq: number; bands?: number; warp?: number; ring?: string; atm: string; night?: string; spin: number }

const STYLES: Record<Theme, Record<BuiltinKind, Style>> = {
  cosmos: {
    projects: { stops: [[0, '#2a1458'], [0.45, '#6d3fe0'], [0.6, '#a78bfa'], [0.75, '#e9d5ff'], [1, '#fff']], freq: 3, warp: 1.2, ring: '#c4b5fd', atm: '#a78bfa', spin: 0.018 },
    learning: { stops: [[0, '#04233f'], [0.42, '#0369a1'], [0.5, '#38bdf8'], [0.56, '#e0f2fe'], [0.7, '#f8fafc'], [1, '#bae6fd']], freq: 2.4, warp: 0.6, atm: '#38bdf8', spin: 0.022 },
    fitness: { stops: [[0, '#140400'], [0.45, '#3b0a02'], [0.62, '#b91c1c'], [0.72, '#fb923c'], [0.82, '#fde047'], [1, '#fff7cc']], freq: 3.5, warp: 1.6, atm: '#fb923c', night: '#ff6a00', spin: 0.026 },
    calendar: { stops: [[0, '#3a2a12'], [0.3, '#a16207'], [0.5, '#f5c76b'], [0.7, '#fde68a'], [1, '#fff7e0']], freq: 1.2, bands: 9, warp: 0.9, atm: '#f5c76b', spin: 0.03 },
    focus: { stops: [[0, '#012a3a'], [0.4, '#0e7490'], [0.55, '#22e1ff'], [0.7, '#a5f3fc'], [1, '#ecfeff']], freq: 2, bands: 5, warp: 2.2, atm: '#22e1ff', spin: 0.02 },
    settings: { stops: [[0, '#1e1b2e'], [0.5, '#4b4870'], [0.7, '#9a9db6'], [1, '#e5e7f0']], freq: 4, atm: '#9a9db6', spin: 0.012 },
    hobbies: { stops: [[0, '#1f0600'], [0.42, '#7c2d12'], [0.58, '#fb923c'], [0.72, '#fed7aa'], [1, '#fff7ed']], freq: 2.8, warp: 2, atm: '#fb923c', night: '#ff8a3d', spin: 0.024 },
    library: { stops: [[0, '#1c1300'], [0.4, '#7a5a12'], [0.55, '#f5c76b'], [0.62, '#2f9e8f'], [0.8, '#fde68a'], [1, '#fffbeb']], freq: 3.6, warp: 0.8, atm: '#f5c76b', spin: 0.02 },
    insights: { stops: [[0, '#2a0618'], [0.45, '#9d174d'], [0.6, '#f472b6'], [0.75, '#fbcfe8'], [1, '#fff']], freq: 1.6, bands: 6, warp: 1.8, atm: '#f472b6', spin: 0.028 },
  },
  pixel: {
    projects: { stops: [[0, '#5b1050'], [0.5, '#ff4fd8'], [0.7, '#ffb3f0'], [1, '#fff']], freq: 3, ring: '#ffd25a', atm: '#ff4fd8', spin: 0.02 },
    learning: { stops: [[0, '#0b3a7a'], [0.48, '#5bc0ff'], [0.55, '#3df59a'], [0.75, '#1e7a3a'], [1, '#f2f0e6']], freq: 2.2, atm: '#5bc0ff', spin: 0.022 },
    fitness: { stops: [[0, '#3a1100'], [0.5, '#f28c28'], [0.7, '#ffd25a'], [1, '#fff']], freq: 3.2, warp: 1.2, atm: '#f28c28', spin: 0.026 },
    calendar: { stops: [[0, '#2b2466'], [0.5, '#b9a6ff'], [1, '#fff']], freq: 1, bands: 7, atm: '#b9a6ff', spin: 0.03 },
    focus: { stops: [[0, '#5a4700'], [0.5, '#ffd25a'], [1, '#fff8e7']], freq: 2, bands: 4, warp: 1.5, atm: '#ffd25a', spin: 0.02 },
    settings: { stops: [[0, '#1a1f4d'], [0.6, '#bdbbda'], [1, '#fff']], freq: 4, atm: '#bdbbda', spin: 0.012 },
    hobbies: { stops: [[0, '#4a1400'], [0.5, '#f28c28'], [0.72, '#ffd25a'], [1, '#fff']], freq: 2.6, warp: 1.6, atm: '#f28c28', spin: 0.024 },
    library: { stops: [[0, '#2b2466'], [0.5, '#b9a6ff'], [0.62, '#ffd25a'], [1, '#fff']], freq: 3, atm: '#b9a6ff', spin: 0.02 },
    insights: { stops: [[0, '#5a0f14'], [0.5, '#ff7a7a'], [0.7, '#ffd0d0'], [1, '#fff']], freq: 1.4, bands: 5, atm: '#ff7a7a', spin: 0.028 },
  },
  neon: {
    projects: { stops: [[0, '#1a0b24'], [0.5, '#ff5ca8'], [0.65, '#ffb3d6'], [1, '#fff']], freq: 2.6, warp: 1.4, ring: '#00f0ff', atm: '#ff5ca8', spin: 0.018 },
    learning: { stops: [[0, '#00222b'], [0.45, '#007a94'], [0.6, '#00f0ff'], [1, '#e0ffff']], freq: 1.4, bands: 6, warp: 1.1, atm: '#00f0ff', spin: 0.022 },
    fitness: { stops: [[0, '#0d1a00'], [0.5, '#4d7a00'], [0.68, '#b6ff3b'], [1, '#f4ffd6']], freq: 3.2, warp: 1.5, atm: '#b6ff3b', night: '#b6ff3b', spin: 0.026 },
    calendar: { stops: [[0, '#2a1400'], [0.5, '#ffb86b'], [0.7, '#ffe66b'], [1, '#fff']], freq: 1, bands: 8, warp: 0.8, atm: '#ffb86b', spin: 0.03 },
    focus: { stops: [[0, '#1a0033'], [0.5, '#bc6cff'], [0.7, '#e2c2ff'], [1, '#fff']], freq: 2, bands: 5, warp: 2, atm: '#bc6cff', spin: 0.02 },
    settings: { stops: [[0, '#0b0f2b'], [0.6, '#c6b9e2'], [1, '#fff']], freq: 4, atm: '#c6b9e2', spin: 0.012 },
    hobbies: { stops: [[0, '#2a1000'], [0.5, '#ff8a3d'], [0.68, '#ffb86b'], [1, '#fff3e0']], freq: 2.4, warp: 2.2, atm: '#ffb86b', night: '#ff5ca8', spin: 0.024 },
    library: { stops: [[0, '#1a1600'], [0.5, '#c9a800'], [0.66, '#ffe66b'], [1, '#fffbe0']], freq: 1.2, bands: 9, warp: 0.6, atm: '#ffe66b', spin: 0.02 },
    insights: { stops: [[0, '#2a0a00'], [0.5, '#ff5c3d'], [0.68, '#ff8c6b'], [1, '#fff']], freq: 1.6, bands: 7, warp: 1.6, atm: '#ff8c6b', spin: 0.028 },
  },
  renaissance: {
    projects: { stops: [[0, '#0f1a3d'], [0.45, '#1f3a8a'], [0.6, '#3b5bb8'], [0.72, '#d9a843'], [1, '#fff1c1']], freq: 2.6, warp: 1.6, ring: '#d9a843', atm: '#8fa8e8', spin: 0.016 },
    learning: { stops: [[0, '#0d2a26'], [0.45, '#2f6f62'], [0.6, '#7fb8a4'], [0.75, '#e8dcc0'], [1, '#fff8e6']], freq: 2.4, warp: 0.9, atm: '#7fb8a4', spin: 0.02 },
    fitness: { stops: [[0, '#2a0c05'], [0.45, '#8c2f1c'], [0.62, '#c8553a'], [0.78, '#e8a06a'], [1, '#fbe3c0']], freq: 3, warp: 1.6, atm: '#e07a55', night: '#ffb070', spin: 0.024 },
    calendar: { stops: [[0, '#3a2608'], [0.4, '#8a6420'], [0.55, '#d9a843'], [0.7, '#f7e3a3'], [1, '#fffaf0']], freq: 1.1, bands: 9, warp: 0.8, atm: '#e8c060', spin: 0.028 },
    focus: { stops: [[0, '#0b1433'], [0.45, '#1f3a8a'], [0.6, '#5878c8'], [0.72, '#f2d27a'], [1, '#fff6cc']], freq: 1.6, bands: 4, warp: 3, atm: '#f2d27a', spin: 0.02 },
    settings: { stops: [[0, '#7d776c'], [0.35, '#cfc8b8'], [0.6, '#eee8dc'], [1, '#ffffff']], freq: 2.2, bands: 3, warp: 3.2, atm: '#e8e0cc', spin: 0.012 },
    hobbies: { stops: [[0, '#2a1405'], [0.45, '#8a4a1a'], [0.62, '#c98a3a'], [0.78, '#eac07a'], [1, '#fff2d6']], freq: 2.6, warp: 2, atm: '#e0a050', spin: 0.022 },
    library: { stops: [[0, '#3a2a18'], [0.45, '#7a5a36'], [0.62, '#c8a878'], [0.78, '#eadbb8'], [1, '#fbf4e2']], freq: 3.4, warp: 0.8, atm: '#d8bc8a', spin: 0.018 },
    insights: { stops: [[0, '#2a0610'], [0.45, '#7a1a2e'], [0.62, '#b8405a'], [0.76, '#e8a0a8'], [1, '#fff']], freq: 1.5, bands: 6, warp: 1.8, atm: '#e07a8a', spin: 0.026 },
  },
}

/** Looks for user-created worlds: the same in every theme (Pixel still renders them pixelated). */
const WORLD: Record<WorldStyle, Style> = {
  ocean: { stops: [[0, '#031b3a'], [0.5, '#0a5bd8'], [0.56, '#2fd0c7'], [0.62, '#3c8a3a'], [0.8, '#7a6a3a'], [1, '#f4f4f4']], freq: 2.2, warp: 0.8, atm: '#5fb6ff', night: '#ffd27a', spin: 0.02 },
  ember: { stops: [[0, '#1a0500'], [0.5, '#5a1300'], [0.66, '#e0401a'], [0.8, '#ffb02e'], [1, '#fff3b0']], freq: 3.4, warp: 1.8, atm: '#ff7a3d', night: '#ff5a00', spin: 0.024 },
  moss: { stops: [[0, '#0e1f0a'], [0.45, '#2f5a1e'], [0.62, '#7cb342'], [0.78, '#c5e1a5'], [1, '#f1f8e9']], freq: 2.8, warp: 1.2, atm: '#9ccc65', spin: 0.02 },
  rose: { stops: [[0, '#2a0a1e'], [0.45, '#9d2a6a'], [0.6, '#f472b6'], [0.75, '#fbcfe8'], [1, '#fff']], freq: 1.3, bands: 7, warp: 1.3, atm: '#f472b6', spin: 0.026 },
  storm: { stops: [[0, '#0d1220'], [0.45, '#2b3a55'], [0.6, '#6b7fa3'], [0.75, '#c9d6ea'], [1, '#fff']], freq: 1.6, bands: 4, warp: 2.4, atm: '#93a8cf', spin: 0.03 },
  gold: { stops: [[0, '#2a1a00'], [0.4, '#7a5200'], [0.58, '#e0a82e'], [0.72, '#ffe08a'], [1, '#fffbe6']], freq: 1.1, bands: 10, warp: 0.7, atm: '#ffd166', spin: 0.028 },
  ice: { stops: [[0, '#0b2a40'], [0.45, '#3f88b5'], [0.6, '#bfe6ff'], [0.75, '#eef9ff'], [1, '#fff']], freq: 3, warp: 0.9, atm: '#bfe6ff', spin: 0.016 },
  sand: { stops: [[0, '#2a1c0a'], [0.45, '#9c6b30'], [0.6, '#e8c48a'], [0.78, '#f7e6c4'], [1, '#fffaf0']], freq: 1.4, bands: 5, warp: 2.6, atm: '#f0c987', spin: 0.02 },
  coral: { stops: [[0, '#2a0808'], [0.45, '#c2410c'], [0.58, '#ff7f6e'], [0.72, '#ffd0c4'], [1, '#fff']], freq: 3, warp: 1.4, atm: '#ff8a7a', spin: 0.024 },
  teal: { stops: [[0, '#012624'], [0.45, '#0f766e'], [0.56, '#2dd4bf'], [0.64, '#e7d8a8'], [0.8, '#99f6e4'], [1, '#f0fdfa']], freq: 2.6, warp: 1, atm: '#2dd4bf', spin: 0.022 },
  lime: { stops: [[0, '#121a00'], [0.45, '#4d7c0f'], [0.6, '#a3e635'], [0.76, '#ecfccb'], [1, '#fff']], freq: 2, bands: 6, warp: 1.5, atm: '#a3e635', spin: 0.03 },
  night: { stops: [[0, '#05070f'], [0.5, '#1e293b'], [0.62, '#475569'], [0.8, '#94a3b8'], [1, '#e2e8f0']], freq: 3.2, warp: 1, atm: '#7dd3fc', night: '#fde68a', spin: 0.016 },
  aurora: { stops: [[0, '#06121f'], [0.4, '#134e4a'], [0.55, '#34d399'], [0.66, '#a78bfa'], [0.8, '#f0abfc'], [1, '#fff']], freq: 1.2, bands: 4, warp: 2.8, atm: '#5eead4', spin: 0.026 },
  mint: { stops: [[0, '#06201a'], [0.45, '#15803d'], [0.6, '#6ee7b7'], [0.75, '#fef3c7'], [1, '#fff']], freq: 3.4, warp: 0.9, atm: '#6ee7b7', spin: 0.02 },
  violet: { stops: [[0, '#12052a'], [0.45, '#4c1d95'], [0.6, '#8b5cf6'], [0.72, '#c4b5fd'], [1, '#fff']], freq: 2.4, warp: 2, atm: '#a78bfa', night: '#c4b5fd', spin: 0.022 },
  // Added with the Renaissance theme: painters' pigments and a few more skies.
  starry: { stops: [[0, '#0b1433'], [0.42, '#1f3a8a'], [0.58, '#4f6fc4'], [0.7, '#9fb4e6'], [0.8, '#f2d27a'], [1, '#fff6cc']], freq: 1.4, bands: 3, warp: 3.4, atm: '#f2d27a', night: '#f2d27a', spin: 0.02 },
  marble: { stops: [[0, '#6f695e'], [0.3, '#bdb5a4'], [0.55, '#ece6da'], [1, '#ffffff']], freq: 2.2, bands: 3, warp: 3.2, atm: '#e8e0cc', spin: 0.012 },
  fresco: { stops: [[0, '#3a1a0c'], [0.42, '#9a4a2a'], [0.56, '#d08a5a'], [0.68, '#8fb3a8'], [0.82, '#efe0c0'], [1, '#fff8ea']], freq: 2.6, warp: 1.4, atm: '#e0a07a', spin: 0.018 },
  gilded: { stops: [[0, '#2a1a04'], [0.35, '#7a5410'], [0.5, '#d9a843'], [0.6, '#1f1a12'], [0.7, '#f2d27a'], [1, '#fffaf0']], freq: 4.2, warp: 0.4, ring: '#f2d27a', atm: '#f2c04a', spin: 0.02 },
  sepia: { stops: [[0, '#2e2012'], [0.45, '#6e5032'], [0.62, '#b8966a'], [0.78, '#e6d4b0'], [1, '#fbf4e2']], freq: 3.2, warp: 1, atm: '#d8bc8a', spin: 0.016 },
  lapis: { stops: [[0, '#060c26'], [0.45, '#14307a'], [0.6, '#2f56c0'], [0.7, '#d9b44a'], [0.76, '#2f56c0'], [1, '#c9d6f5']], freq: 3.6, warp: 1.2, atm: '#6f8fe0', spin: 0.02 },
  nebula: { stops: [[0, '#0a0418'], [0.4, '#3b0f5c'], [0.55, '#b0306a'], [0.68, '#f08a4b'], [0.82, '#fde2b0'], [1, '#fff']], freq: 1.6, warp: 2.8, atm: '#f08aa8', night: '#ffd6a0', spin: 0.024 },
  jade: { stops: [[0, '#03201a'], [0.45, '#0b6b4f'], [0.6, '#3fb58a'], [0.74, '#bfeadb'], [1, '#f4fff9']], freq: 2.8, bands: 2, warp: 2.2, atm: '#5fd3a8', spin: 0.02 },
  crimson: { stops: [[0, '#1f0306'], [0.45, '#7a0f1e'], [0.6, '#c0283a'], [0.74, '#f08a8a'], [1, '#fff0f0']], freq: 2, bands: 5, warp: 1.6, atm: '#f06a7a', spin: 0.026 },
  obsidian: { stops: [[0, '#050507'], [0.5, '#16161c'], [0.62, '#34343f'], [0.7, '#9a7dff'], [0.74, '#22222a'], [1, '#5a5a66']], freq: 3, warp: 1.8, ring: '#9a7dff', atm: '#9a7dff', night: '#b9a4ff', spin: 0.018 },
}
export const styleOf = (theme: Theme, kind: PlanetKind): Style => (kind in WORLD ? WORLD[kind as WorldStyle] : STYLES[theme][kind as BuiltinKind])
export const atmOf = (theme: Theme, kind: PlanetKind) => styleOf(theme, kind).atm

// ---------- noise ----------
const P = new Uint8Array(512)
{
  let s = 1337
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647
    const j = s % (i + 1)
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]
}
const fade = (t: number) => t * t * (3 - 2 * t)
const hash = (x: number, y: number, z: number) => P[(P[(P[x & 255] + y) & 511] + z) & 511] / 255
function vnoise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz)
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  )
}
function fbm(x: number, y: number, z: number, oct = 5) {
  let a = 0.5, f = 1, s = 0, n = 0
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f, z * f)
    n += a
    a *= 0.5
    f *= 2.03
  }
  return s / n
}

const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
function ramp(stops: Stop[], v: number) {
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [p0, c0] = stops[i - 1], [p1, c1] = stops[i]
      const t = (v - p0) / (p1 - p0 || 1)
      const a = hex(c0), b = hex(c1)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    }
  }
  return hex(stops[stops.length - 1][1])
}

// ---------- textures (equirectangular, cached) ----------
const TW = 256, TH = 128
type Tex = { col: Uint8ClampedArray; h: Float32Array }
const TEX = new Map<string, Tex>()
function texture(theme: Theme, kind: PlanetKind): Tex {
  const key = theme + kind
  const hit = TEX.get(key)
  if (hit) return hit
  const st = styleOf(theme, kind)
  const col = new Uint8ClampedArray(TW * TH * 3)
  const h = new Float32Array(TW * TH)
  const seed = kind.length * 7.3 + theme.length * 3.1
  const paint = theme === 'renaissance'
  for (let y = 0; y < TH; y++) {
    const lat = (y / (TH - 1) - 0.5) * Math.PI
    for (let x = 0; x < TW; x++) {
      const lon = (x / TW) * Math.PI * 2
      const nx = Math.cos(lat) * Math.cos(lon), ny = Math.sin(lat), nz = Math.cos(lat) * Math.sin(lon)
      const f = st.freq
      const w = st.warp ? fbm(nx * f + seed, ny * f, nz * f, 3) * st.warp : 0
      let v = fbm(nx * f + w + seed, ny * f + w, nz * f - w)
      if (st.bands) v = 0.5 + 0.5 * Math.sin(ny * st.bands * Math.PI + (v - 0.5) * 6 * (st.warp ?? 1))
      // Renaissance: visible brushwork — short streaks running along the planet's turn.
      if (paint) v += (vnoise(nx * 5 + seed, ny * 46, nz * 5) - 0.5) * 0.16
      v = Math.min(1, Math.max(0, (v - 0.5) * 1.6 + 0.5))
      const c = ramp(st.stops, v)
      const i = y * TW + x
      col[i * 3] = c[0]
      col[i * 3 + 1] = c[1]
      col[i * 3 + 2] = c[2]
      h[i] = v
    }
  }
  const tex = { col, h }
  TEX.set(key, tex)
  return tex
}

/** Paints the planet's flat surface map (its texture, lit from above) into a canvas: the backdrop of a world page. */
export function paintSurface(cv: HTMLCanvasElement, theme: Theme, kind: PlanetKind) {
  const tex = texture(theme, kind)
  const W = theme === 'pixel' ? 96 : TW, H = theme === 'pixel' ? 48 : TH
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(W, H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const tx = Math.floor((x / W) * TW), ty = Math.floor((y / H) * TH)
      const i = ty * TW + tx, o = (y * W + x) * 4
      const bump = (tex.h[i] - tex.h[ty * TW + ((tx + 1) % TW)]) * 2.4
      const k = 0.78 + bump + 0.22 * (1 - y / H)
      img.data[o] = tex.col[i * 3] * k
      img.data[o + 1] = tex.col[i * 3 + 1] * k
      img.data[o + 2] = tex.col[i * 3 + 2] * k
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
}

// ---------- per-size lookup: sphere coords + lighting ----------
type Lut = { idx: Int32Array; u: Float32Array; v: Int32Array; light: Float32Array; rim: Float32Array; n: number }
const LUTS = new Map<number, Lut>()
function lut(S: number): Lut {
  const hit = LUTS.get(S)
  if (hit) return hit
  const r = S / 2
  const idx: number[] = [], u: number[] = [], v: number[] = [], light: number[] = [], rim: number[] = []
  const L = [-0.55, -0.5, 0.67] // light from top-left, towards viewer
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (x + 0.5 - r) / r, dy = (y + 0.5 - r) / r
      const d2 = dx * dx + dy * dy
      if (d2 > 1) continue
      const dz = Math.sqrt(1 - d2)
      idx.push(y * S + x)
      // tilt the axis a little for a natural look
      const tilt = 0.25
      const yy = dy * Math.cos(tilt) - dz * Math.sin(tilt)
      const zz = dy * Math.sin(tilt) + dz * Math.cos(tilt)
      u.push(Math.atan2(dx, zz) / (Math.PI * 2))
      v.push(Math.min(TH - 1, Math.max(0, Math.round((Math.asin(-yy) / Math.PI + 0.5) * (TH - 1)))))
      light.push(dx * L[0] + dy * L[1] + dz * L[2])
      rim.push(Math.pow(1 - dz, 3))
    }
  const out = { idx: Int32Array.from(idx), u: Float32Array.from(u), v: Int32Array.from(v), light: Float32Array.from(light), rim: Float32Array.from(rim), n: idx.length }
  LUTS.set(S, out)
  return out
}

export function Planet({ kind, size, className = '' }: { kind: PlanetKind; size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { theme, motion, planets } = usePrefs()

  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const pixel = theme === 'pixel'
    const st = styleOf(theme, kind)
    const ringPad = st.ring ? 1.7 : 1
    const dpr = pixel ? 0.25 : Math.min(devicePixelRatio || 1, 2)
    const S = Math.max(16, Math.round(size * dpr))
    const W = Math.round(S * ringPad)
    cv.width = W
    cv.height = W
    const tex = texture(theme, kind)
    const L = lut(S)
    const img = ctx.createImageData(S, S)
    const off = new OffscreenCanvas(S, S)
    const octx = off.getContext('2d')!
    const atm = hex(st.atm)
    const night = st.night ? hex(st.night) : null
    const speed = !planets ? 0 : { expressive: 1, balanced: 0.8, subtle: 0.5, reduced: 0 }[motion]
    let raf = 0, visible = true, last = 0
    let rot = (kind.length * 0.13) % 1

    const ring = (front: boolean) => {
      if (!st.ring) return
      ctx.save()
      ctx.translate(W / 2, W / 2)
      ctx.rotate(-0.35)
      ctx.scale(1, 0.28)
      ctx.beginPath()
      ctx.arc(0, 0, S * 0.78, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2)
      ctx.strokeStyle = st.ring
      ctx.globalAlpha = 0.85
      ctx.lineWidth = Math.max(1, S * 0.07)
      ctx.stroke()
      ctx.globalAlpha = 0.35
      ctx.lineWidth = Math.max(1, S * 0.025)
      ctx.beginPath()
      ctx.arc(0, 0, S * 0.92, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    const draw = (t: number) => {
      if (speed > 0) rot = (rot + ((t - (last || t)) / 1000) * st.spin * speed) % 1
      last = t
      const d = img.data
      const { col, h } = tex
      for (let k = 0; k < L.n; k++) {
        const tx = (((L.u[k] + rot) % 1) + 1) % 1
        const xi = Math.floor(tx * TW) % TW
        const ti = L.v[k] * TW + xi
        // relief: compare height with the neighbour towards the light
        const bump = (h[ti] - h[L.v[k] * TW + ((xi + 1) % TW)]) * 2.2
        const lit = Math.max(0, L.light[k] + bump)
        const shade = 0.08 + 0.95 * Math.pow(lit, 0.8)
        const o = L.idx[k] * 4
        let r = col[ti * 3] * shade, g = col[ti * 3 + 1] * shade, b = col[ti * 3 + 2] * shade
        if (night && L.light[k] < 0.05 && h[ti] > 0.72) {
          const e = Math.min(1, (h[ti] - 0.72) * 4) * Math.min(1, (0.05 - L.light[k]) * 4)
          r += night[0] * e; g += night[1] * e; b += night[2] * e
        }
        const rm = L.rim[k] * 0.9
        d[o] = r + (atm[0] - r) * rm
        d[o + 1] = g + (atm[1] - g) * rm
        d[o + 2] = b + (atm[2] - b) * rm
        d[o + 3] = 255
      }
      octx.putImageData(img, 0, 0)
      ctx.clearRect(0, 0, W, W)
      ring(false)
      const p = (W - S) / 2
      ctx.drawImage(off, p, p)
      ring(true)
      if (speed > 0 && visible) raf = requestAnimationFrame(draw)
    }

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting && !document.hidden
      cancelAnimationFrame(raf)
      last = 0
      if (visible) raf = requestAnimationFrame(draw)
    })
    io.observe(cv)
    draw(0)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [theme, kind, size, motion, planets])

  const st = styleOf(theme, kind)
  const box = Math.round(size * (st.ring ? 1.7 : 1))
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`planet ${className}`}
      style={{ width: box, height: box, ['--atm' as string]: st.atm, margin: st.ring ? -(box - size) / 2 : 0 }}
    />
  )
}
