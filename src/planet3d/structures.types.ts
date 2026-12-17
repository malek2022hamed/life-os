// What can sit on or around a planet, as plain data. structures.ts turns these into three.js
// objects; keeping the types apart lets the registry and its tests run without loading three.js.
// Distances are in planet radii, angles in degrees.

type Hex = string

/** How a structure's material looks. */
export type Look = {
  color: Hex
  /** Second colour: per-piece variation, or the far end of a gradient. */
  color2?: Hex
  roughness?: number
  metalness?: number
  /** 0..1; below 1 the piece is see-through. */
  opacity?: number
  /** Self-lit colour and its strength. */
  glow?: number
  glowColor?: Hex
  iridescence?: number
}

/** A flat banded ring or disc around the equator (tilt turns it off the equator). */
export type RingSpec = {
  type: 'ring'
  inner: number
  outer: number
  /** Tilt off the equator: about x, then about z. */
  tilt?: [number, number]
  color: Hex
  color2?: Hex
  /** Overall density, 0..1. */
  opacity: number
  /** How finely it is split into ringlets, 0..1. */
  bands?: number
  /** Dark gaps like divisions, count. */
  gaps?: number
  /** Degrees of the circle that exist (360 = whole). */
  arc?: number
  /** 'dust' fine and soft, 'ice' bright and sharp, 'cloud' a diffuse nebular torus, 'disc' a solid dark disc. */
  style?: 'dust' | 'ice' | 'cloud' | 'disc'
  glow?: number
  /** Disc only: moves it off the planet's centre, toward the camera's first view. */
  offset?: [number, number, number]
  /** Disc only: the luminous edge. */
  rim?: Hex
}

/** Many separate pieces: an asteroid belt, a broken crown, floating crust plates, glass shards. */
export type DebrisSpec = {
  type: 'debris'
  count: number
  shape: 'rock' | 'shard' | 'slab' | 'block' | 'island'
  /** Distance from the centre, min..max. */
  radius: [number, number]
  /** Piece size, min..max. */
  size: [number, number]
  /** Vertical spread: 0 a flat belt, 1 a full shell. */
  spread: number
  tilt?: [number, number]
  /** Only this many degrees of the circle are filled (a broken crown). */
  arc?: number
  /** Clumps instead of an even scatter, 0..1. */
  clump?: number
  /** Turns per minute around the planet. */
  orbit?: number
  look: Look
  /** Islands: the colour of the top surface (grass, snow). */
  top?: Hex
}

/** Things standing on the surface: crystals, ice spires, monoliths, obelisks, fungal towers. */
export type SpikeSpec = {
  type: 'spikes'
  count: number
  shape: 'crystal' | 'block' | 'obelisk' | 'mushroom'
  /** Height above the surface, min..max. */
  height: [number, number]
  /** Width at the base, min..max. */
  width: [number, number]
  /** 'poles' near both poles, 'clusters' in groups, 'band' near the equator, 'all' anywhere. */
  where: 'all' | 'poles' | 'clusters' | 'band'
  /** Lean away from the vertical, degrees. */
  lean?: number
  look: Look
  /** Mushrooms: the cap. */
  cap?: Look
}

/** Tubes along curves: rings of architecture, magnetic loops, arcs over the horizon, a world tree. */
export type TubeSpec = {
  type: 'tubes'
  /**
   * 'hoops' whole or broken circles at many inclinations; 'field' dipole loops from pole to pole;
   * 'arcs' arches rising from the surface; 'emerge' huge arches leaving the surface and re-entering it
   * far away; 'tree' one branching tree.
   */
  form: 'hoops' | 'field' | 'arcs' | 'emerge' | 'tree'
  count: number
  /** Hoops: radius; field: largest loop; arcs: arch height; emerge: height; tree: trunk height. */
  size: [number, number]
  /** Tube thickness. */
  width: number
  /** Hoops: broken into this many pieces, 0 = whole. */
  breaks?: number
  /** 'solid' lit metal or stone; 'glow' a luminous ribbon of light; 'glass' clear. */
  style: 'solid' | 'glow' | 'glass'
  /** Hoops: square-sectioned architecture with lit segments. */
  segmented?: boolean
  look: Look
  /** Where the tree or the arcs stand. */
  at?: { lat: number; lon: number }
}

/** A sparse cloud of tiny glowing motes. */
export type ParticleSpec = {
  type: 'particles'
  count: number
  /** 'shell' all around, 'ring' a flat belt, 'plume' jets from the south pole. */
  form: 'shell' | 'ring' | 'plume'
  radius: [number, number]
  size: number
  color: Hex
  color2?: Hex
  tilt?: [number, number]
}

/** Thin curved sheets: monumental petals around the planet, or frozen waves on its surface. */
export type SheetSpec = {
  type: 'sheets'
  form: 'petals' | 'waves'
  count: number
  /** Petals: length of each; waves: height. */
  size: number
  look: Look
  /** The luminous edge. */
  edge?: Hex
}

/** Curtains of light around the poles. */
export type AuroraSpec = { type: 'aurora'; color: Hex; color2?: Hex; strength: number; lat: number }

/** A vast opening in the crust showing a layered interior. */
export type CavitySpec = {
  type: 'cavity'
  lat: number
  lon: number
  /** Opening's half-angle, degrees. */
  angle: number
  wall: Hex
  core: Hex
  vein: Hex
}

export type Structure = RingSpec | DebrisSpec | SpikeSpec | TubeSpec | ParticleSpec | SheetSpec | AuroraSpec | CavitySpec
