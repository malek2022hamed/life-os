// Planet look presets for the 3D renderer: plain data, no three.js, so the app can store, list and
// test them without loading the renderer. Colours are sRGB hex; the baker converts them to linear.
// The textures themselves are generated on the device (see bake.ts): nothing is downloaded.

import type { Structure } from './structures.types'

export type Hex = string
/** A colour stop: position 0..1 along height (terrain) or along a band (gas). */
export type Stop = [number, Hex]

export type Storm = {
  /** Latitude and longitude in degrees. */
  lat: number
  lon: number
  /** Radius on the unit sphere (0.05 small eddy … 0.4 huge storm). */
  size: number
  /** How strongly it winds up; the sign sets the direction. */
  spin: number
  /** Gas giants: the storm's own colour, mixed into its swirl. */
  color?: Hex
}

export type Atmosphere = {
  color: Hex
  /** A second colour for the outer haze, for layered or iridescent atmospheres. */
  color2?: Hex
  /** Overall brightness of the rim (0 = none). */
  strength: number
  /** Shell thickness as a fraction of the radius. */
  thickness: number
}

export type Clouds = {
  /** Share of the sky covered, 0..1. */
  coverage: number
  /** Opacity of the cloud layer, 0..1. */
  opacity: number
  /** Feature size: higher means smaller clouds. */
  scale: number
  /** Speed relative to the surface (1 = same). */
  drift: number
  color?: Hex
  /** Cyclones wound into the clouds. */
  storms?: Storm[]
}

/**
 * A surface pattern laid over the terrain: glowing veins, crystal plates, scattered windows, basin
 * rings, spiral currents, rock strata, a geometric groove network, or one hemisphere. It can raise or
 * carve the relief, change the colour, roughness and metalness, and glow.
 */
export type Accent = {
  pattern: 'veins' | 'cells' | 'spots' | 'rings' | 'swirls' | 'strata' | 'grid' | 'cap'
  color: Hex
  /** Second colour: the hot core of a glow, or the other end of a tint. */
  color2?: Hex
  /** Share of the globe it covers, 0..1 (1 = everywhere). */
  amount: number
  /** Pattern size: higher means smaller, more numerous features. */
  scale: number
  /** Line or edge width (veins, cells, grid, rings, swirls). */
  width: number
  /** Light it gives off; 0 = none. */
  glow?: number
  /** Raises (+) or carves (-) the relief, -1..1. */
  relief?: number
  roughness?: number
  metalness?: number
  /** Where it may appear. */
  on?: 'all' | 'land' | 'sea' | 'low' | 'high'
  /** Cells only: how much each plate takes its own colour from the land ramp, 0..1. */
  plateTint?: number
}

/** How the surface responds to light, beyond the maps. */
export type MaterialSpec = {
  /** Base metalness of land and sea, 0..1. */
  metalness?: { land: number; sea: number }
  /** Thin-film colour shift with the viewing angle (opal, anodised metal, oil on water), 0..1. */
  iridescence?: number
  /** Reflections of the sky and the star; 0 = none. Mirrors, glass and metal need it. */
  reflections?: number
  /** Soft velvet sheen for vegetation and fungal mats, 0..1. */
  sheen?: number
  sheenColor?: Hex
}

/** Light for this planet's scene. The lab starts from it; the user can still move the sun. */
export type SunSpec = { azimuth?: number; elevation?: number; intensity?: number; color?: Hex }

export type Family =
  | 'core' | 'solar'
  | 'prismatic' | 'elemental' | 'living' | 'architecture' | 'dream' | 'exotic' | 'relics' | 'anomalies'
  /** Looks made from the app's own 2D planets (see looks.ts); not in the lab's catalogue. */
  | 'app'

type Common = {
  id: PresetId
  name: { en: string; ar: string }
  family: Family
  /** A short subtitle ("The Living Prism"). */
  epithet?: { en: string; ar: string }
  /** Life areas the world suits ("Balance · Growth"). */
  tagline?: { en: string; ar: string }
  seed: number
  /** Axial tilt in degrees. */
  tilt: number
  /** Rotation in turns per minute at speed 1. */
  spin: number
  atmosphere: Atmosphere
  material?: MaterialSpec
  /** Objects around or on the planet: rings, debris, crystals, arcs… (see structures.ts). */
  structures?: Structure[]
  sun?: SunSpec
  /** A non-spherical body (x, y, z scale), e.g. a fast-spinning dwarf planet. */
  stretch?: [number, number, number]
}

export type TerrainPreset = Common & {
  kind: 'terrain'
  /** Sea level on the 0..1 height scale; 0 means no ocean. */
  sea: number
  deep?: Hex
  shallow?: Hex
  /** Land colour by height above sea level. */
  land: Stop[]
  /** Continent size: higher means more, smaller land masses. */
  scale: number
  /** Domain warp: how twisted the coastlines and ranges are. */
  warp: number
  /** Ridged mountain chains, 0..1. */
  ridge: number
  /** Fine surface detail, 0..1. */
  detail: number
  /** Impact craters, 0..1. */
  craters: number
  /** Sand ripples, 0..1. */
  dunes?: number
  /** Crack network: lava rifts between crust plates (style 'plates', glowing when glow > 0), or long ice lineae ('lines'). */
  cracks?: { style: 'plates' | 'lines'; color: Hex; width: number; scale: number; glow: number }
  /** Polar caps from this |sin(latitude)| upward. */
  ice?: { color: Hex; from: number }
  roughness: { land: number; sea: number; ice: number }
  /** Height of the relief used for the normal map, in planet radii. */
  relief: number
  clouds?: Clouds
  /** Night-side city lights. */
  lights?: { color: Hex; amount: number }
  /** Climate zones: land colour from moisture and latitude (deserts, forests), not height alone. */
  biomes?: { dry: Hex; wet: Hex }
  /** Up to two surface patterns. */
  accents?: Accent[]
}

export type GasPreset = Common & {
  kind: 'gas'
  /** Colours across a band, 0 = belt middle, 1 = zone middle. */
  bands: Stop[]
  /** Number of bands from pole to pole. */
  bandCount: number
  /** How much the bands wander and break into eddies, 0..1. */
  turbulence: number
  storms: Storm[]
  roughness: number
  /** The storms glow with their own colour (a luminous vortex); 0 = no. */
  glow?: number
}

export type PlanetPreset = TerrainPreset | GasPreset

/** The seven reference materials the lab started with. The full catalogue is in registry/. */
export const PRESET_IDS = ['earthlike', 'rocky', 'desert', 'ice', 'gas', 'volcanic', 'ocean'] as const
export type CoreId = (typeof PRESET_IDS)[number]
export type PresetId = string

export const PRESETS: Record<CoreId, PlanetPreset> = {
  earthlike: {
    id: 'earthlike', name: { en: 'Earthlike', ar: 'شبه الأرض' }, family: 'core', kind: 'terrain', seed: 7, tilt: 23, spin: 0.5,
    sea: 0.52, deep: '#061d45', shallow: '#13608c',
    land: [[0, '#55703a'], [0.2, '#46602c'], [0.42, '#6d6a4a'], [0.62, '#6b5d4e'], [0.84, '#8f8880'], [1, '#f1f1ee']],
    biomes: { dry: '#b39465', wet: '#2b4a1f' },
    scale: 1.25, warp: 0.9, ridge: 0.7, detail: 0.6, craters: 0,
    ice: { color: '#eef3f7', from: 0.86 },
    roughness: { land: 0.88, sea: 0.5, ice: 0.6 }, relief: 0.022,
    clouds: { coverage: 0.5, opacity: 0.92, scale: 2.4, drift: 1.18, storms: [{ lat: 18, lon: 40, size: 0.16, spin: 2.6 }, { lat: -24, lon: 200, size: 0.13, spin: -2.4 }] },
    lights: { color: '#ffb768', amount: 0.55 },
    atmosphere: { color: '#5d96ff', strength: 1, thickness: 0.035 },
  },
  rocky: {
    id: 'rocky', name: { en: 'Rocky', ar: 'صخري' }, family: 'core', kind: 'terrain', seed: 3, tilt: 6, spin: 0.35,
    sea: 0,
    land: [[0, '#2f2b28'], [0.35, '#4f4943'], [0.6, '#6e6760'], [0.85, '#8d877f'], [1, '#a39d94']],
    scale: 1.4, warp: 0.5, ridge: 0.35, detail: 0.9, craters: 1,
    roughness: { land: 0.95, sea: 1, ice: 1 }, relief: 0.03,
    atmosphere: { color: '#9aa3b0', strength: 0.08, thickness: 0.02 },
  },
  desert: {
    id: 'desert', name: { en: 'Desert', ar: 'صحراوي' }, family: 'core', kind: 'terrain', seed: 11, tilt: 25, spin: 0.45,
    sea: 0,
    land: [[0, '#4a2614'], [0.25, '#8a4520'], [0.45, '#b8692f'], [0.62, '#d39150'], [0.8, '#e6b77a'], [1, '#f1d5a4']],
    scale: 1.1, warp: 1.3, ridge: 0.55, detail: 0.7, craters: 0.3, dunes: 0.8,
    ice: { color: '#f4ece2', from: 0.93 },
    roughness: { land: 0.92, sea: 1, ice: 0.7 }, relief: 0.026,
    atmosphere: { color: '#e3a06a', strength: 0.45, thickness: 0.03 },
  },
  ice: {
    id: 'ice', name: { en: 'Ice', ar: 'جليدي' }, family: 'core', kind: 'terrain', seed: 5, tilt: 12, spin: 0.3,
    sea: 0,
    land: [[0, '#6f8798'], [0.3, '#a3b8c6'], [0.6, '#cfdde6'], [1, '#f2f6f9']],
    scale: 1.6, warp: 0.8, ridge: 0.25, detail: 0.5, craters: 0.15,
    cracks: { style: 'lines', color: '#8a5a44', width: 0.03, scale: 3.2, glow: 0 },
    roughness: { land: 0.5, sea: 1, ice: 0.45 }, relief: 0.018,
    clouds: { coverage: 0.22, opacity: 0.35, scale: 3.2, drift: 1.1 },
    atmosphere: { color: '#bfe0ff', strength: 0.45, thickness: 0.03 },
  },
  gas: {
    id: 'gas', name: { en: 'Gas giant', ar: 'عملاق غازي' }, family: 'core', kind: 'gas', seed: 9, tilt: 3, spin: 0.7,
    bands: [[0, '#a8532e'], [0.25, '#d27c4f'], [0.5, '#e9b48c'], [0.72, '#f3dcc2'], [0.88, '#faf1e4'], [1, '#e7f0ea']],
    bandCount: 9, turbulence: 0.75, roughness: 0.92,
    storms: [
      { lat: -22, lon: 60, size: 0.2, spin: 2.8, color: '#4f9c97' },
      { lat: 34, lon: 210, size: 0.09, spin: -2.2, color: '#f6ead8' },
      { lat: -40, lon: 280, size: 0.07, spin: 2, color: '#c56a42' },
    ],
    atmosphere: { color: '#f1c9a0', strength: 0.7, thickness: 0.05 },
  },
  volcanic: {
    id: 'volcanic', name: { en: 'Volcanic', ar: 'بركاني' }, family: 'core', kind: 'terrain', seed: 13, tilt: 15, spin: 0.4,
    sea: 0,
    land: [[0, '#16110f'], [0.3, '#2a211c'], [0.55, '#3d3029'], [0.8, '#54443a'], [1, '#6b5a4c']],
    scale: 1.3, warp: 1.1, ridge: 0.8, detail: 0.8, craters: 0.25,
    cracks: { style: 'plates', color: '#ff4a12', width: 0.06, scale: 1.9, glow: 2.2 },
    roughness: { land: 0.9, sea: 1, ice: 1 }, relief: 0.03,
    clouds: { coverage: 0.25, opacity: 0.4, scale: 2.2, drift: 1.25, color: '#5a4d47' },
    atmosphere: { color: '#ff7a45', strength: 0.35, thickness: 0.03 },
  },
  ocean: {
    id: 'ocean', name: { en: 'Ocean', ar: 'محيطي' }, family: 'core', kind: 'terrain', seed: 21, tilt: 18, spin: 0.45,
    sea: 0.72, deep: '#041a40', shallow: '#0f6a9a',
    land: [[0, '#c9b98a'], [0.3, '#4f6b33'], [0.7, '#3d5226'], [1, '#79806a']],
    biomes: { dry: '#a89062', wet: '#2e4d22' },
    scale: 1.5, warp: 1, ridge: 0.5, detail: 0.5, craters: 0,
    ice: { color: '#eef4f8', from: 0.9 },
    roughness: { land: 0.85, sea: 0.46, ice: 0.6 }, relief: 0.016,
    clouds: { coverage: 0.44, opacity: 0.9, scale: 2.2, drift: 1.2, storms: [{ lat: 22, lon: 120, size: 0.2, spin: 3 }, { lat: -15, lon: 300, size: 0.14, spin: -2.6 }] },
    atmosphere: { color: '#68a6ff', strength: 1.1, thickness: 0.038 },
  },
}

export type Quality = 'high' | 'mobile' | 'low'

export type QualitySpec = {
  /** Width of the generated textures (height is half). */
  tex: 512 | 1024 | 2048
  /** Sphere segments for near, middle and far views. */
  segments: [number, number, number]
  /** Highest device pixel ratio used. */
  dpr: number
  /** Frames per second while the planet turns. */
  fps: 30 | 60
  anisotropy: number
  stars: number
  /** Shadow map size for structures; 0 = no shadow map. */
  shadow: number
  /** Share of structure pieces (debris, crystals, motes) to make. */
  detail: number
}

export const QUALITY: Record<Quality, QualitySpec> = {
  high: { tex: 2048, segments: [192, 96, 48], dpr: 2, fps: 60, anisotropy: 8, stars: 2600, shadow: 2048, detail: 1 },
  mobile: { tex: 1024, segments: [128, 64, 32], dpr: 1.5, fps: 60, anisotropy: 4, stars: 1600, shadow: 1024, detail: 0.6 },
  low: { tex: 512, segments: [72, 40, 20], dpr: 1, fps: 30, anisotropy: 1, stars: 900, shadow: 0, detail: 0.35 },
}

export type DeviceHints = {
  /** A touch screen is the main pointer. */
  coarse: boolean
  /** Shorter side of the screen in CSS pixels. */
  minSide: number
  /** navigator.deviceMemory in GB, when the browser tells. */
  memory?: number
  /** navigator.hardwareConcurrency, when the browser tells. */
  cores?: number
  /** The GPU's largest texture side. */
  maxTexture: number
}

/** A sensible starting quality for this device; the user can change it. */
export function pickQuality(d: DeviceHints): Quality {
  if (d.maxTexture < 2048 || (d.memory !== undefined && d.memory <= 2) || (d.cores !== undefined && d.cores <= 2)) return 'low'
  if (d.coarse || d.minSide < 700) return d.memory !== undefined && d.memory <= 3 ? 'low' : 'mobile'
  return d.maxTexture >= 4096 ? 'high' : 'mobile'
}

/** Latitude/longitude in degrees to a point on the unit sphere, in the same frame as the textures. */
export function latLonToVec(lat: number, lon: number): [number, number, number] {
  const th = ((90 - lat) * Math.PI) / 180
  const ph = (lon * Math.PI) / 180
  return [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]
}

/** The strongest light the surface gives off; the emissive map is baked relative to it. */
export function glowPeak(p: PlanetPreset): number {
  if (p.kind === 'gas') return p.glow ?? 0
  const g = Math.max(p.cracks?.glow ?? 0, ...(p.accents ?? []).map((a) => a.glow ?? 0))
  return g > 0 ? Math.max(g, p.lights ? 1.6 : 0) : p.lights ? 1.6 : 0
}
