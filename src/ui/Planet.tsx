// Procedural rotating planets, one per space. Textures come from 3D value noise sampled
// on the sphere (no seams), lit from the top-left, with relief shading and a soft atmosphere.
// Decorative only: aria-hidden, paused when off screen, still when motion is reduced.
import { useEffect, useRef } from 'react'
import type { LabStyle, WorldStyle } from '../db/repo'
import { flatLookFor } from '../planet3d/assign'
import { useLabPlanet } from './labData'
import { labTones } from './palette'
import { use3DPlanets } from './use3d'
import { usePrefs, type Theme } from '../state/prefs'
import { motionHeld } from './hold'

export type BuiltinKind = 'projects' | 'learning' | 'fitness' | 'calendar' | 'focus' | 'settings' | 'hobbies' | 'library' | 'insights' | 'notes' | 'tasks'
export type PlanetKind = BuiltinKind | WorldStyle | LabStyle

type Stop = [number, string]
type Style = {
  stops: Stop[]; freq: number; bands?: number; warp?: number; ring?: string; atm: string; night?: string; spin: number
  /** Glowing veins (lava, blood, gold) cut into the surface, and how brightly they glow (default 1). */
  cracks?: string; crackGlow?: number
  /** Impact craters, as a count. */
  craters?: number
  /** Rock or ice shards standing out of the surface, in this colour. */
  spikes?: string
  /** A wreath of thorny vines in place of a plain ring, in this colour. */
  thorns?: string
  /** A small moon on its own orbit, in this colour. */
  moon?: string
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
  // Painters' pigments and a few more skies.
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
  // Dark fantasy: abyssal black, arterial crimson, iron, tarnished gold, bone.
  eclipse: { stops: [[0, '#0c0b0e'], [0.4, '#3a0a0e'], [0.55, '#7a0f14'], [0.68, '#c81d25'], [0.8, '#e2563a'], [1, '#f4b06a']], freq: 2.6, warp: 1.6, ring: '#e0402a', cracks: '#ff7a2a', crackGlow: 0.7, atm: '#ff4a3a', spin: 0.018 },
  iron: { stops: [[0, '#0d0e10'], [0.45, '#2d3136'], [0.62, '#4a4f56'], [0.78, '#6b7078'], [1, '#9aa0a8']], freq: 3.6, warp: 1, spikes: '#3a3e44', cracks: '#ff5a1a', atm: '#ff6a3a', spin: 0.012 },
  ovum: { stops: [[0, '#2a0a08'], [0.4, '#6e2a1e'], [0.56, '#a8503a'], [0.7, '#c8785a'], [0.85, '#e0a888'], [1, '#f0d0b8']], freq: 2.2, warp: 2.2, cracks: '#c81d25', crackGlow: 0.45, atm: '#e06a5a', spin: 0.02 },
  paradise: { stops: [[0, '#5a5040'], [0.35, '#b8a888'], [0.55, '#e8dcc0'], [0.75, '#f6eedc'], [1, '#ffffff']], freq: 1.4, bands: 5, warp: 2, ring: '#e8e4dc', atm: '#f4ead0', spin: 0.02 },
  sigil: { stops: [[0, '#08080a'], [0.5, '#1c1a1c'], [0.65, '#2e2a2a'], [1, '#4a4442']], freq: 3.2, warp: 1.2, cracks: '#ff6a1a', crackGlow: 1.2, atm: '#ff5a2a', spin: 0.02 },
  abyss: { stops: [[0, '#050307'], [0.45, '#150a1c'], [0.6, '#341d3a'], [0.72, '#4a2650'], [1, '#7a4a80']], freq: 1.4, bands: 6, warp: 1.8, ring: '#b03a8a', atm: '#8a3aa0', spin: 0.016 },
  bone: { stops: [[0, '#5a5650'], [0.35, '#9a958c'], [0.55, '#cfc8b8'], [0.75, '#e5dac7'], [1, '#fbf6ea']], freq: 3, warp: 0.8, craters: 16, ring: '#a8a8a8', atm: '#d8d0c0', spin: 0.014 },
  astral: { stops: [[0, '#0e0618'], [0.4, '#2a1050'], [0.55, '#5a2a9a'], [0.68, '#8a4ad0'], [0.82, '#7ad04a'], [1, '#d8f0c0']], freq: 1.6, warp: 3, thorns: '#6a5262', atm: '#9a5ae0', spin: 0.022 },
  wrath: { stops: [[0, '#0a0605'], [0.45, '#241612'], [0.6, '#3a2a24'], [0.75, '#4a3a32'], [1, '#6a5a50']], freq: 2.8, warp: 2, cracks: '#ff4a10', crackGlow: 1.3, night: '#ff7a1a', atm: '#ff5a1a', spin: 0.026 },
  styx: { stops: [[0, '#02060c'], [0.42, '#0a1a3a'], [0.55, '#0f3a4a'], [0.66, '#1f8a9a'], [0.78, '#5ae8f0'], [1, '#e0ffff']], freq: 1.8, warp: 3, night: '#5ae8f0', atm: '#4ae0f0', spin: 0.02 },
  // Gothic: black stone, penitent crimson, sacred gold, ossuary bone, incense violet.
  penance: { stops: [[0, '#2a2624'], [0.4, '#5a5450'], [0.6, '#8a8480'], [0.78, '#b0aaa4'], [1, '#d8d2cc']], freq: 3, warp: 1, cracks: '#b81d24', crackGlow: 0.85, thorns: '#8a6446', atm: '#c84a4a', spin: 0.016 },
  guilt: { stops: [[0, '#0b0a0c'], [0.5, '#24262a'], [0.66, '#34373d'], [1, '#5a5e66']], freq: 3.6, spikes: '#3a3d44', cracks: '#e0202a', atm: '#e04040', spin: 0.012 },
  ossuary: { stops: [[0, '#4a4038'], [0.35, '#8a8070'], [0.55, '#c8bca8'], [0.75, '#e4d8c1'], [1, '#fbf6ea']], freq: 2.6, warp: 1, craters: 12, ring: '#a89a88', atm: '#d8ccb8', spin: 0.014 },
  bell: { stops: [[0, '#2a1a0a'], [0.35, '#6a4a20'], [0.5, '#9a6a30'], [0.62, '#c59b38'], [0.74, '#7a5a24'], [1, '#e8c878']], freq: 1, bands: 12, warp: 0.4, ring: '#b08a40', atm: '#d8a850', spin: 0.024 },
  cathedral: { stops: [[0, '#3a2408'], [0.35, '#8a6418'], [0.5, '#c59b38'], [0.62, '#f0d070'], [0.7, '#7b1113'], [0.76, '#c59b38'], [1, '#fff4d0']], freq: 3.8, warp: 0.5, night: '#ffd27a', atm: '#f0c050', spin: 0.018 },
  altar: { stops: [[0, '#1a2a40'], [0.4, '#5a7a9a'], [0.58, '#a8c4d8'], [0.74, '#d8e8f0'], [1, '#ffffff']], freq: 3, warp: 1, spikes: '#d4e8f4', ring: '#c8dce8', atm: '#bfe0f4', spin: 0.014 },
  miracle: { stops: [[0, '#3a1008'], [0.4, '#7a2a1a'], [0.55, '#a85a40'], [0.7, '#d0a088'], [1, '#f0dcc8']], freq: 2.4, warp: 1.6, cracks: '#b81d24', crackGlow: 0.6, thorns: '#8a5232', atm: '#d04a3a', spin: 0.02 },
  ink: { stops: [[0, '#03040a'], [0.45, '#0f1428'], [0.6, '#1c2448'], [0.7, '#1f4a54'], [0.8, '#3a3d48'], [1, '#8a90a0']], freq: 1.6, warp: 3.2, atm: '#4a6a8a', spin: 0.018 },
  grief: { stops: [[0, '#2a0406'], [0.45, '#7b1113'], [0.6, '#b81d24'], [0.74, '#d84a3a'], [1, '#f0a080']], freq: 2.6, warp: 1.6, cracks: '#f0c040', atm: '#e04a3a', spin: 0.022 },
  twinmoon: { stops: [[0, '#14102a'], [0.4, '#3c2242'], [0.56, '#6a6080'], [0.7, '#b8b4c8'], [0.85, '#e0dce8'], [1, '#ffffff']], freq: 2.4, warp: 1.2, craters: 8, ring: '#c8c0d8', moon: '#e8e0c8', atm: '#a89ad0', spin: 0.016 },
}

const COSMOS: Record<BuiltinKind, Style> = {
  projects: { stops: [[0, '#2a1458'], [0.45, '#6d3fe0'], [0.6, '#a78bfa'], [0.75, '#e9d5ff'], [1, '#fff']], freq: 3, warp: 1.2, ring: '#c4b5fd', atm: '#a78bfa', spin: 0.018 },
  learning: { stops: [[0, '#04233f'], [0.42, '#0369a1'], [0.5, '#38bdf8'], [0.56, '#e0f2fe'], [0.7, '#f8fafc'], [1, '#bae6fd']], freq: 2.4, warp: 0.6, atm: '#38bdf8', spin: 0.022 },
  fitness: { stops: [[0, '#140400'], [0.45, '#3b0a02'], [0.62, '#b91c1c'], [0.72, '#fb923c'], [0.82, '#fde047'], [1, '#fff7cc']], freq: 3.5, warp: 1.6, atm: '#fb923c', night: '#ff6a00', spin: 0.026 },
  calendar: { stops: [[0, '#3a2a12'], [0.3, '#a16207'], [0.5, '#f5c76b'], [0.7, '#fde68a'], [1, '#fff7e0']], freq: 1.2, bands: 9, warp: 0.9, atm: '#f5c76b', spin: 0.03 },
  focus: { stops: [[0, '#012a3a'], [0.4, '#0e7490'], [0.55, '#22e1ff'], [0.7, '#a5f3fc'], [1, '#ecfeff']], freq: 2, bands: 5, warp: 2.2, atm: '#22e1ff', spin: 0.02 },
  settings: { stops: [[0, '#1e1b2e'], [0.5, '#4b4870'], [0.7, '#9a9db6'], [1, '#e5e7f0']], freq: 4, atm: '#9a9db6', spin: 0.012 },
  hobbies: { stops: [[0, '#1f0600'], [0.42, '#7c2d12'], [0.58, '#fb923c'], [0.72, '#fed7aa'], [1, '#fff7ed']], freq: 2.8, warp: 2, atm: '#fb923c', night: '#ff8a3d', spin: 0.024 },
  library: { stops: [[0, '#1c1300'], [0.4, '#7a5a12'], [0.55, '#f5c76b'], [0.62, '#2f9e8f'], [0.8, '#fde68a'], [1, '#fffbeb']], freq: 3.6, warp: 0.8, atm: '#f5c76b', spin: 0.02 },
  insights: { stops: [[0, '#2a0618'], [0.45, '#9d174d'], [0.6, '#f472b6'], [0.75, '#fbcfe8'], [1, '#fff']], freq: 1.6, bands: 6, warp: 1.8, atm: '#f472b6', spin: 0.028 },
  notes: { stops: [[0, '#0f1b2e'], [0.45, '#3f6a8a'], [0.6, '#9fd8cb'], [0.75, '#f1f5d8'], [1, '#fff']], freq: 1.8, bands: 4, warp: 1.4, atm: '#9fd8cb', spin: 0.022 },
  tasks: { stops: [[0, '#0b2a1a'], [0.42, '#15803d'], [0.58, '#4ade80'], [0.74, '#d9f99d'], [1, '#fff']], freq: 2.6, bands: 3, warp: 1.1, atm: '#4ade80', spin: 0.024 },
}
const STYLES: Record<Theme, Record<BuiltinKind, Style>> = {
  cosmos: COSMOS,
  // the same worlds, under glass (see `glaze` below and planet3d/glass.ts)
  glass: COSMOS,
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
    notes: { stops: [[0, '#1e5a3a'], [0.5, '#3df59a'], [0.72, '#fff8e7'], [1, '#fff']], freq: 2.4, atm: '#3df59a', spin: 0.022 },
    tasks: { stops: [[0, '#0b3a7a'], [0.5, '#5bc0ff'], [0.72, '#f2f0e6'], [1, '#fff']], freq: 2.6, bands: 3, atm: '#5bc0ff', spin: 0.024 },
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
    notes: { stops: [[0, '#001a14'], [0.5, '#00c98d'], [0.68, '#7dffd0'], [1, '#f0fff8']], freq: 1.6, bands: 6, warp: 1.2, atm: '#7dffd0', spin: 0.022 },
    tasks: { stops: [[0, '#001433'], [0.5, '#3d7bff'], [0.68, '#9ec0ff'], [1, '#f0f6ff']], freq: 2.2, bands: 5, warp: 1.3, atm: '#9ec0ff', spin: 0.024 },
  },
}
export const styleOf = (theme: Theme, kind: PlanetKind): Style =>
  kind.startsWith('lab:') ? WORLD[flatLookFor(kind.slice(4)) as WorldStyle] : kind in WORLD ? WORLD[kind as WorldStyle] : STYLES[theme][kind as BuiltinKind]
export const atmOf = (theme: Theme, kind: PlanetKind) => styleOf(theme, kind).atm
/** How much room a planet needs around its disc for rings, wreaths, moons and shards. */
const padOf = (st: Style) => (st.ring || st.thorns || st.moon ? 1.7 : st.spikes ? 1.45 : 1)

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
type Tex = { col: Uint8ClampedArray; h: Float32Array; e: Float32Array | null }
const TEX = new Map<string, Tex>()
function texture(theme: Theme, kind: PlanetKind): Tex {
  const key = theme + kind
  const hit = TEX.get(key)
  if (hit) return hit
  const st = styleOf(theme, kind)
  const col = new Uint8ClampedArray(TW * TH * 3)
  const h = new Float32Array(TW * TH)
  const seed = kind.length * 7.3 + theme.length * 3.1
  const e = st.cracks ? new Float32Array(TW * TH) : null
  // Craters: random spots on the sphere (seeded, so a world always looks the same).
  let rs = Math.floor(seed * 1000) + 11
  const rand = () => (rs = (rs * 16807) % 2147483647) / 2147483647
  const craters = Array.from({ length: st.craters ?? 0 }, () => {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, q = Math.sqrt(1 - z * z)
    return { x: q * Math.cos(a), y: z, z: q * Math.sin(a), r: 0.1 + rand() * rand() * 0.32 }
  })
  for (let y = 0; y < TH; y++) {
    const lat = (y / (TH - 1) - 0.5) * Math.PI
    for (let x = 0; x < TW; x++) {
      const lon = (x / TW) * Math.PI * 2
      const nx = Math.cos(lat) * Math.cos(lon), ny = Math.sin(lat), nz = Math.cos(lat) * Math.sin(lon)
      const f = st.freq
      const w = st.warp ? fbm(nx * f + seed, ny * f, nz * f, 3) * st.warp : 0
      let v = fbm(nx * f + w + seed, ny * f + w, nz * f - w)
      if (st.bands) v = 0.5 + 0.5 * Math.sin(ny * st.bands * Math.PI + (v - 0.5) * 6 * (st.warp ?? 1))
      for (const k of craters) {
        const d = Math.sqrt(Math.max(0, 2 - 2 * (nx * k.x + ny * k.y + nz * k.z))) / k.r
        if (d < 1) v -= 0.2 * (1 - d * d)
        else if (d < 1.35) v += 0.09 * (1 - (d - 1) / 0.35)
      }
      v = Math.min(1, Math.max(0, (v - 0.5) * 1.6 + 0.5))
      const i = y * TW + x
      if (e) {
        // Veins follow a level line of a second noise field: thin, branching, never repeating.
        const n = fbm(nx * 2.2 - seed, ny * 2.2 + 5.1, nz * 2.2 + 2.3, 3)
        const m = Math.max(0, 1 - Math.abs(n - 0.5) / 0.022)
        e[i] = m * m * (st.crackGlow ?? 1)
        v *= 1 - 0.5 * m
      }
      const c = ramp(st.stops, v)
      col[i * 3] = c[0]
      col[i * 3 + 1] = c[1]
      col[i * 3 + 2] = c[2]
      h[i] = v
    }
  }
  const tex = { col, h, e }
  TEX.set(key, tex)
  return tex
}

/** Paints the planet's flat surface map (its texture, lit from above) into a canvas: the backdrop of a world page. */
export function paintSurface(cv: HTMLCanvasElement, theme: Theme, kind: PlanetKind) {
  const tex = texture(theme, kind)
  const st = styleOf(theme, kind)
  const glowC = st.cracks ? hex(st.cracks) : [0, 0, 0]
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
      const em = tex.e ? tex.e[i] : 0
      img.data[o] = tex.col[i * 3] * k + glowC[0] * em
      img.data[o + 1] = tex.col[i * 3 + 1] * k + glowC[1] * em
      img.data[o + 2] = tex.col[i * 3 + 2] * k + glowC[2] * em
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
}

// ---------- one shared clock for every planet ----------
// Planets are drawn pixel by pixel, so drawing each one 60 times a second (each with its own
// animation loop) kept phones busy and made the whole app feel slow. They turn slowly, so each
// planet is redrawn only when its surface has moved about a pixel, from one shared loop.
type Job = { due: number; run: (t: number) => number }
const jobs = new Set<Job>()
let loop = 0
function pump(t: number) {
  loop = 0
  if (!motionHeld()) for (const j of jobs) if (t >= j.due) j.due = t + j.run(t)
  if (jobs.size) loop = requestAnimationFrame(pump)
}
function addJob(j: Job) {
  jobs.add(j)
  if (!loop) loop = requestAnimationFrame(pump)
}
function removeJob(j: Job) {
  jobs.delete(j)
  if (!jobs.size && loop) {
    cancelAnimationFrame(loop)
    loop = 0
  }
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

/** The Liquid Glass theme on a flat planet: a clear rim, light gathered low, a soft window up high. */
function glaze(ctx: CanvasRenderingContext2D, c: number, r: number, atm: string) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, r, 0, 6.2832)
  ctx.clip()
  const low = ctx.createRadialGradient(c - r * 0.22, c - r * 0.3, r * 0.72, c - r * 0.12, c - r * 0.16, r * 1.2)
  low.addColorStop(0, atm + '00')
  low.addColorStop(0.7, atm + 'b0')
  low.addColorStop(1, '#ffffffc0')
  ctx.fillStyle = low
  ctx.fillRect(c - r, c - r, r * 2, r * 2)
  const rim = ctx.createRadialGradient(c, c, r * 0.84, c, c, r)
  rim.addColorStop(0, '#ffffff00')
  rim.addColorStop(1, '#ffffffb0')
  ctx.fillStyle = rim
  ctx.fillRect(c - r, c - r, r * 2, r * 2)
  ctx.translate(c - r * 0.38, c - r * 0.52)
  ctx.rotate(-0.62)
  const win = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.2)
  win.addColorStop(0, '#fffffff0')
  win.addColorStop(1, '#ffffff30')
  ctx.fillStyle = win
  ctx.beginPath()
  ctx.ellipse(0, 0, r * 0.4, r * 0.17, 0, 0, 6.2832)
  ctx.fill()
  ctx.restore()
}

/**
 * A planet. With 3D planets on, the flat look would show the old colours: a soft sphere in the 3D
 * planet's own colours stands in instead (the 3D planet itself fades in over it where it is drawn).
 */
export function Planet({ kind, size, room, className = '' }: { kind: PlanetKind; size: number; room?: number; className?: string }) {
  const three = use3DPlanets()
  const lab = useLabPlanet(String(kind), three)
  const theme = usePrefs((p) => p.theme)
  if (lab) {
    const t = labTones(lab, theme)
    return (
      <span
        className={`planet labdot ${className}`}
        style={{
          width: size,
          height: size,
          ['--atm' as string]: t.atm,
          // Pixel: hard bands instead of a smooth shade, like the pixel-art planet that replaces it
          background:
            theme === 'pixel' ? `radial-gradient(circle at 34% 30%, ${t.light} 0 18%, ${t.atm} 18% 46%, ${t.deep} 46% 70%, #05060d 70%)`
            : theme === 'neon' ? `radial-gradient(circle at 34% 30%, ${t.atm} 0%, color-mix(in srgb, ${t.atm} 45%, ${t.deep}) 45%, ${t.deep} 74%, ${t.light} 100%)`
            : `radial-gradient(circle at 34% 30%, ${t.light} 0%, ${t.atm} 38%, ${t.deep} 72%, #05060d 100%)`,
        }}
        aria-hidden="true"
      />
    )
  }
  return <FlatPlanet kind={kind} size={size} room={room} className={className} />
}

/** The disc's width: smaller than `size` when its rings would leave the `room` around it (see PlanetBadge). */
const discOf = (st: Style, size: number, room = Infinity) => Math.min(size, (size + 2 * room) / padOf(st))

function FlatPlanet({ kind, size, room, className = '' }: { kind: PlanetKind; size: number; room?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { theme, motion, planets } = usePrefs()

  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const pixel = theme === 'pixel'
    const st = styleOf(theme, kind)
    const ringPad = padOf(st)
    // 1.5x is sharp enough for a soft, glowing sphere and draws about half the pixels of 2x.
    const dpr = pixel ? 0.25 : Math.min(devicePixelRatio || 1, 1.5)
    const S = Math.max(16, Math.round(discOf(st, size, room) * dpr))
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
    const crack = st.cracks ? hex(st.cracks) : null
    // Shards: fixed directions on the sphere, turned with the planet each frame.
    let ss = kind.length * 131 + 7
    const sr = () => (ss = (ss * 16807) % 2147483647) / 2147483647
    const shards = st.spikes
      ? Array.from({ length: 22 }, () => ({ lat: Math.asin(sr() * 1.8 - 0.9), lon: sr() * Math.PI * 2, len: 0.22 + sr() * 0.28, w: 0.1 + sr() * 0.08 }))
      : []
    const shardRGB = st.spikes ? hex(st.spikes) : [0, 0, 0]
    const speed = !planets ? 0 : { expressive: 1, balanced: 0.8, subtle: 0.5, reduced: 0 }[motion]
    let last = 0
    let rot = (kind.length * 0.13) % 1

    // Ellipse point for a ring of radius R at angle a (same tilt and squash as the plain ring).
    const onRing = (a: number, R: number): [number, number] => {
      const x = Math.cos(a) * R, y = Math.sin(a) * R * 0.28, c = Math.cos(-0.35), s = Math.sin(-0.35)
      return [W / 2 + x * c - y * s, W / 2 + x * s + y * c]
    }
    const wreath = (front: boolean) => {
      const a0 = front ? 0 : Math.PI, a1 = a0 + Math.PI, R = S * 0.8
      ctx.save()
      ctx.strokeStyle = st.thorns!
      ctx.fillStyle = st.thorns!
      ctx.lineCap = 'round'
      ctx.globalAlpha = front ? 1 : 0.75
      for (const ph of [0, Math.PI]) {
        ctx.lineWidth = Math.max(1, S * 0.03)
        ctx.beginPath()
        for (let a = a0; a <= a1 + 0.001; a += 0.05) {
          const [x, y] = onRing(a, R + Math.sin(a * 9 + ph) * S * 0.035)
          if (a === a0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        // a lit edge along the top of each vine
        ctx.save()
        ctx.globalAlpha *= 0.55
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = Math.max(0.5, S * 0.008)
        ctx.translate(-S * 0.006, -S * 0.008)
        ctx.globalCompositeOperation = 'overlay'
        ctx.stroke()
        ctx.restore()
      }
      // thorns along the vines, pointing every which way
      for (let a = a0 + 0.12, i = 0; a < a1; a += 0.21, i++) {
        const out = i % 2 ? 1.13 : 0.87
        const [bx, by] = onRing(a, R)
        const [tx, ty] = onRing(a + 0.06 * (i % 3 ? 1 : -1), R * out)
        const nx = -(ty - by), ny = tx - bx, l = Math.hypot(nx, ny) || 1, w = S * 0.022
        ctx.beginPath()
        ctx.moveTo(bx + (nx / l) * w, by + (ny / l) * w)
        ctx.lineTo(bx - (nx / l) * w, by - (ny / l) * w)
        ctx.lineTo(tx, ty)
        ctx.fill()
      }
      ctx.restore()
    }
    // Shards are cones from the surface outwards; each half (behind / in front of the disc) is drawn in its own pass.
    const drawShards = (front: boolean) => {
      const r = S / 2, cx = W / 2, cy = W / 2, t = 0.25
      for (const sh of shards) {
        const a = sh.lon - rot * Math.PI * 2
        const px = Math.cos(sh.lat) * Math.sin(a), yy = -Math.sin(sh.lat), zz = Math.cos(sh.lat) * Math.cos(a)
        const py = yy * Math.cos(t) + zz * Math.sin(t), pz = -yy * Math.sin(t) + zz * Math.cos(t)
        if (pz >= 0 !== front) continue
        const k = 1 + sh.len
        const bx = cx + px * r * 0.9, by = cy + py * r * 0.9, tx = cx + px * r * k, ty = cy + py * r * k
        // a shard pointing straight at the viewer still gets a sensible base direction
        const l = Math.hypot(tx - bx, ty - by)
        const dx = l < 0.5 ? 1 : (tx - bx) / l, dy = l < 0.5 ? 0 : (ty - by) / l
        const nx = -dy, ny = dx, w = sh.w * r
        const lum = Math.max(0, px * -0.55 + py * -0.5 + pz * 0.67)
        const f = 0.3 + 0.95 * lum
        ctx.fillStyle = `rgb(${shardRGB[0] * f} ${shardRGB[1] * f} ${shardRGB[2] * f})`
        ctx.beginPath()
        ctx.moveTo(bx + nx * w, by + ny * w)
        ctx.lineTo(tx, ty)
        ctx.lineTo(bx - nx * w, by - ny * w)
        ctx.fill()
        // a lit edge on the side that faces the light
        ctx.strokeStyle = `rgb(${Math.min(255, shardRGB[0] * f + 60)} ${Math.min(255, shardRGB[1] * f + 60)} ${Math.min(255, shardRGB[2] * f + 60)} / 0.6)`
        ctx.lineWidth = Math.max(0.5, S * 0.008)
        ctx.beginPath()
        ctx.moveTo(bx + nx * w, by + ny * w)
        ctx.lineTo(tx, ty)
        ctx.stroke()
      }
    }
    const drawMoon = (front: boolean) => {
      const a = rot * Math.PI * 6 + 1
      if (Math.sin(a) > 0 !== front) return
      const [mx, my] = onRing(a, S * 0.7)
      const mr = S * 0.12
      const g = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.1, mx, my, mr)
      g.addColorStop(0, st.moon!)
      g.addColorStop(0.7, st.moon!)
      g.addColorStop(1, 'rgb(20 16 30)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(mx, my, mr, 0, Math.PI * 2)
      ctx.fill()
    }

    const ring = (front: boolean) => {
      if (st.thorns) wreath(front)
      if (st.moon) drawMoon(front)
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
      const { col, h, e } = tex
      const pulse = 0.8 + 0.2 * Math.sin(t / 700)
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
        if (crack && e) {
          const em = e[ti] * pulse * (0.6 + 0.4 * Math.max(0, L.light[k] + 0.3))
          r += crack[0] * em; g += crack[1] * em; b += crack[2] * em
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
      if (shards.length) drawShards(false)
      const p = (W - S) / 2
      ctx.drawImage(off, p, p)
      if (theme === 'glass') glaze(ctx, W / 2, S / 2, st.atm)
      if (shards.length) drawShards(true)
      ring(true)
    }

    // Redraw when the surface has moved about 1.5 canvas pixels at the equator (moons and shards
    // move faster), at most 25 times a second; glowing cracks also need their slow pulse.
    const pxPerSec = st.spin * speed * Math.PI * S * (st.moon ? 4 : 1) * (shards.length ? 1.3 : 1)
    const every = Math.min(crack ? 100 : 600, Math.max(40, 1500 / Math.max(pxPerSec, 0.001)))
    const job: Job = { due: 0, run: (t) => (draw(t), every) }
    const io = new IntersectionObserver(([e]) => {
      last = 0
      if (e.isIntersecting && speed > 0) {
        job.due = performance.now() + Math.random() * every // spread planets over different frames
        addJob(job)
      } else removeJob(job)
    })
    io.observe(cv)
    draw(0)
    return () => {
      removeJob(job)
      io.disconnect()
    }
  }, [theme, kind, size, room, motion, planets])

  const st = styleOf(theme, kind)
  const box = Math.round(discOf(st, size, room) * padOf(st))
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`planet ${className}`}
      style={{ width: box, height: box, ['--atm' as string]: st.atm, margin: box > size ? -(box - size) / 2 : 0 }}
    />
  )
}
