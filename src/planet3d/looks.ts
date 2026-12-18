// The app's planets in 3D. Each world and space already has a 2D look (src/ui/Planet.tsx): colour
// stops, bands, cracks, craters, a ring, shards, an atmosphere colour. This turns that same look
// into a 3D planet description, so a world keeps its identity when drawn in 3D. Rendering only:
// the world's data still stores just its style name.
import type { Hex, PlanetPreset, Stop } from './presets'
import type { Structure } from './structures.types'

/** The fields of a 2D look that matter here (same shape as Planet.tsx's Style). */
export type FlatLook = {
  stops: [number, string][]
  freq: number
  bands?: number
  warp?: number
  ring?: string
  atm: string
  night?: string
  spin: number
  cracks?: string
  crackGlow?: number
  craters?: number
  spikes?: string
  thorns?: string
  moon?: string
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** A stable number from a name, for the noise seed. */
export function seedOf(id: string) {
  let h = 7
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973
  return 200 + h
}

/** Normalises 2D colour stops to what the 3D shader holds: six at most, from 0 to 1. */
export function fitStops(stops: [number, string][], from = 0, to = 1): Stop[] {
  let s = stops.filter(([p]) => p >= from - 1e-6 && p <= to + 1e-6).map(([p, c]) => [(p - from) / (to - from || 1), c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c] as Stop)
  if (s.length < 2) s = [[0, s[0]?.[1] ?? stops[0][1]], [1, s[0]?.[1] ?? stops[stops.length - 1][1]]]
  while (s.length > 6) {
    // drop the stop whose neighbours are closest together: it carries the least information
    let k = 1, best = Infinity
    for (let i = 1; i < s.length - 1; i++) {
      const gap = s[i + 1][0] - s[i - 1][0]
      if (gap < best) {
        best = gap
        k = i
      }
    }
    s.splice(k, 1)
  }
  s[0] = [0, s[0][1]]
  s[s.length - 1] = [1, s[s.length - 1][1]]
  for (let i = 1; i < s.length; i++) if (s[i][0] <= s[i - 1][0]) s[i] = [Math.min(1, s[i - 1][0] + 0.001), s[i][1]]
  return s
}

/** The low stops that read as water (clearly blue): where the sea ends, or 0 for none. */
function seaLevel(stops: [number, string][]) {
  let at = -1
  for (let i = 0; i < stops.length && stops[i][0] <= 0.6; i++) {
    const [r, g, b] = rgb(stops[i][1].length === 4 ? `#${stops[i][1][1].repeat(2)}${stops[i][1][2].repeat(2)}${stops[i][1][3].repeat(2)}` : stops[i][1])
    if (b - r > 0.28 && b >= g) at = i
    else if (i > 0) break
  }
  return at >= 1 ? at : -1
}

export function presetFromLook(id: string, f: FlatLook): PlanetPreset {
  const seed = seedOf(id)
  const structures: Structure[] = []
  if (f.ring) structures.push({ type: 'ring', inner: 1.32, outer: 1.86, color: f.ring as Hex, opacity: 0.75, bands: 0.6, gaps: 1, style: 'dust', tilt: [18, 0] })
  if (f.spikes) structures.push({ type: 'spikes', count: 60, shape: 'crystal', height: [0.05, 0.13], width: [0.012, 0.025], where: 'clusters', look: { color: f.spikes as Hex, roughness: 0.4 } })
  if (f.thorns) structures.push({ type: 'tubes', form: 'arcs', count: 8, size: [0.12, 0.3], width: 0.018, style: 'solid', look: { color: f.thorns as Hex, roughness: 0.8 } })
  const atmosphere = { color: f.atm as Hex, strength: 0.85, thickness: 0.035 }
  const common = { id, name: { en: id, ar: id }, family: 'app' as const, seed, tilt: 14, spin: clamp(f.spin * 20, 0.15, 0.7), atmosphere, structures }

  if (f.bands) {
    return {
      ...common,
      kind: 'gas',
      bands: fitStops(f.stops),
      bandCount: clamp(f.bands * 1.6, 3, 16),
      turbulence: clamp((f.warp ?? 1) / 3, 0.15, 1),
      roughness: 0.9,
      storms: [],
      glow: f.cracks ? 0.6 : 0,
    }
  }
  const sea = seaLevel(f.stops)
  const seaAt = sea > 0 ? f.stops[sea][0] : 0
  return {
    ...common,
    kind: 'terrain',
    sea: seaAt,
    deep: sea > 0 ? (f.stops[0][1] as Hex) : undefined,
    shallow: sea > 0 ? (f.stops[sea][1] as Hex) : undefined,
    land: fitStops(f.stops, seaAt),
    scale: clamp(f.freq * 0.5, 0.8, 2),
    warp: clamp((f.warp ?? 1) * 0.55, 0.3, 1.6),
    ridge: 0.55,
    detail: 0.6,
    craters: f.craters ? clamp(f.craters / 14, 0.3, 1) : 0,
    relief: 0.024,
    roughness: { land: 0.85, sea: 0.45, ice: 0.6 },
    cracks: f.cracks ? { style: 'plates', color: f.cracks as Hex, width: 0.05, scale: 2, glow: (f.crackGlow ?? 1) * 1.6 } : undefined,
    lights: f.night ? { color: f.night as Hex, amount: 0.35 } : undefined,
    clouds: sea > 0 ? { coverage: 0.4, opacity: 0.85, scale: 2.3, drift: 1.15 } : undefined,
  }
}
