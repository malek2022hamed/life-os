// Which Planet Lab planet stands for each space and world look in 3D. A sensible match by default
// (the planet's own life areas or look); the user can pick another in the Planet Explorer, and
// that choice is kept in the preferences (planetOf). Plain data only.
//
// A theme can bring its own planets: themed.json holds them, by theme and then by space or look. It is
// written by scripts/import-planets.mjs from a planet-kit folder; a theme without an entry shows the
// planets below.
import type { PlanetPreset } from './presets'
import themed from './themed.json'

const THEMED = themed as unknown as Record<string, Record<string, PlanetPreset>>
export const THEMED_PLANETS: PlanetPreset[] = Object.values(THEMED).flatMap((t) => Object.values(t))

/** The built-in spaces, by the life areas in the planets' taglines. */
const SPACES: Record<string, string> = {
  projects: 'jupiter-grand', // Expansion · Success
  learning: 'neptune-deep', // Wisdom · Knowledge
  focus: 'saturn-zen', // Focus · Discipline
  fitness: 'kepler-oasis', // Health · Wellness
  calendar: 'pallas-mind', // Strategy · Planning
  hobbies: 'makemake-joy', // Joy · Happiness
  library: 'titania-dream', // Fantasy · Inspiration
  insights: 'sedna-depth', // Depth · Introspection
  notes: 'europa-ice', // Clarity · Focus
  tasks: 'mars-inferno', // Courage · Action
  settings: 'mercury-swift', // Speed · Efficiency
}

/** A world's or hobby's 2D look, by colour and mood. */
const LOOKS: Record<string, string> = {
  ocean: 'thalassyn', ember: 'pyraxis', moss: 'verdantis', rose: 'floralis', storm: 'zephyrion',
  gold: 'aurelune', ice: 'glaciara', violet: 'ophalis', sand: 'chrysovia', coral: 'biocyra',
  teal: 'veloria', lime: 'mycelora', night: 'noctilune', aurora: 'aetheris', mint: 'enceladus-life',
  starry: 'lumenara', marble: 'terravoss', fresco: 'arborix', gilded: 'venus-glow', sepia: 'chronovale',
  lapis: 'europa-ice', nebula: 'nebulora', jade: 'prismara', crimson: 'mars-inferno', obsidian: 'monolitha',
  eclipse: 'ecliptara', iron: 'orbitara', ovum: 'somnia', paradise: 'earth-prime', sigil: 'runevara',
  abyss: 'umbraxis', bone: 'callisto-stone', astral: 'omnivara', wrath: 'io-blaze', styx: 'xenoth',
  penance: 'reliquara', guilt: 'eidolon', ossuary: 'noxfera', bell: 'vitrax', cathedral: 'astravault',
  altar: 'gravitara', miracle: 'seraphel', ink: 'vortexia', grief: 'rhea-silent', twinmoon: 'iapetus-dual',
}

/** The planet for a space or look: a lab look names it, else the user's own choice, the theme's planet, or the default match. */
export function planetIdFor(kind: string, chosen: Record<string, string> = {}, theme = ''): string {
  if (kind.startsWith('lab:')) return kind.slice(4)
  return chosen[kind] ?? THEMED[theme]?.[kind]?.id ?? SPACES[kind] ?? LOOKS[kind] ?? 'earth-prime'
}

/** The 2D look closest to a lab planet, for where planets are flat (the Pixel theme, no WebGL). */
export function flatLookFor(id: string): string {
  const hit = Object.keys(LOOKS).find((k) => LOOKS[k] === id)
  if (hit) return hit
  const keys = Object.keys(LOOKS)
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return keys[h % keys.length]
}

export const DEFAULT_PLANETS = { ...SPACES, ...LOOKS }

/** A random look for a new world: a lab planet ("lab:<id>") with 3D on, else one of the flat looks. */
export function randomPlanetStyle<F extends string>(three: boolean, flat: readonly F[]): F | `lab:${string}` {
  if (!three) return flat[Math.floor(Math.random() * flat.length)]
  const ids = [...new Set(Object.values(DEFAULT_PLANETS))]
  return `lab:${ids[Math.floor(Math.random() * ids.length)]}`
}
