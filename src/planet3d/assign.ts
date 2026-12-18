// Which Planet Lab planet stands for each space and world look in 3D. A sensible match by default
// (the planet's own life areas or look); the user can pick another in the Planet Explorer, and
// that choice is kept in the preferences (planetOf). No imports: plain data.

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

/** The planet for a space or look: the user's own choice, else the default match. */
export function planetIdFor(kind: string, chosen: Record<string, string> = {}): string {
  return chosen[kind] ?? SPACES[kind] ?? LOOKS[kind] ?? 'earth-prime'
}

export const DEFAULT_PLANETS = { ...SPACES, ...LOOKS }
