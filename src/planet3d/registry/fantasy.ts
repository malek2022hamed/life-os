// The forty fantasy worlds, in eight families. Each differs from the others in more than colour:
// its surface pattern, material response, atmosphere, structures and light. Palettes follow the
// design brief; every name here is original.
import type { PlanetPreset } from '../presets'
import { gas, n, terrain } from './make'

const prismatic = terrain('prismatic')
const elemental = terrain('elemental')
const elementalGas = gas('elemental')
const living = terrain('living')
const architecture = terrain('architecture')
const dream = terrain('dream')
const exotic = terrain('exotic')
const exoticGas = gas('exotic')
const relics = terrain('relics')
const anomalies = terrain('anomalies')

export const FANTASY: PlanetPreset[] = [
  // I. The Prismatic Worlds: impossible colours, translucent and iridescent materials
  prismatic({
    id: 'prismara', name: n('Prismara', 'بريزمارا'), epithet: n('The Living Prism', 'المنشور الحي'), seed: 101, tilt: 12, spin: 0.3,
    land: [[0, '#103a4a'], [0.3, '#1d8f93'], [0.55, '#24f0d5'], [0.78, '#7955ff'], [1, '#ff70c7']],
    scale: 1.1, warp: 0.6, ridge: 0.3, detail: 0.4,
    accents: [{ pattern: 'cells', color: '#24f0d5', color2: '#e9fffb', amount: 1, scale: 2.2, width: 0.07, glow: 2.4, relief: -0.7, roughness: 0.3, plateTint: 0.85 }],
    roughness: { land: 0.2 },
    material: { iridescence: 0.8, reflections: 0.7, metalness: { land: 0.15, sea: 0 } },
    structures: [{ type: 'spikes', shape: 'crystal', count: 70, where: 'clusters', height: [0.06, 0.32], width: [0.03, 0.09], lean: 25, look: { color: '#7fe9ff', color2: '#b49cff', opacity: 0.82, roughness: 0.08, metalness: 0.1, iridescence: 1, glow: 0.25, glowColor: '#24f0d5' } }],
    atmosphere: { color: '#7fd8ff', color2: '#c69bff', strength: 0.5, thickness: 0.03 },
  }),
  prismatic({
    id: 'veloria', name: n('Veloria', 'فيلوريا'), epithet: n('The Liquid Glass World', 'عالم الزجاج السائل'), seed: 102, tilt: 18, spin: 0.35,
    sea: 0.62, deep: '#2a6f8a', shallow: '#8debff',
    land: [[0, '#e7c98a'], [0.4, '#ede9ff'], [1, '#ffffff']],
    scale: 1.4, ridge: 0.3,
    accents: [{ pattern: 'swirls', color: '#c8f6ff', color2: '#ede9ff', amount: 0.8, scale: 2, width: 0.05, glow: 0.25, on: 'sea', roughness: 0.03 }],
    roughness: { land: 0.35, sea: 0.04 },
    material: { reflections: 1, iridescence: 0.5 },
    structures: [
      { type: 'sheets', form: 'waves', count: 7, size: 0.07, edge: '#bff3ff', look: { color: '#e8fbff', opacity: 0.38, roughness: 0.05, iridescence: 0.8 } },
      { type: 'ring', inner: 1.55, outer: 1.62, color: '#e7c98a', color2: '#fff3d6', opacity: 0.45, bands: 0.3, style: 'ice' },
    ],
    atmosphere: { color: '#ffb3d9', color2: '#8debff', strength: 0.55, thickness: 0.035 },
  }),
  prismatic({
    id: 'aurelune', name: n('Aurelune', 'أوريلون'), epithet: n('The Golden Moonflower', 'زهرة القمر الذهبية'), seed: 103, tilt: 10, spin: 0.25,
    land: [[0, '#d8c59a'], [0.4, '#efe0b6'], [0.7, '#fff1c9'], [1, '#fffaf0']],
    ridge: 0.4, detail: 0.4,
    accents: [{ pattern: 'veins', color: '#d7a84a', color2: '#ffe3a0', amount: 0.9, scale: 2.2, width: 0.04, relief: 0.5, metalness: 0.9, roughness: 0.3 }],
    roughness: { land: 0.6 },
    material: { reflections: 0.6 },
    structures: [
      { type: 'sheets', form: 'petals', count: 6, size: 0.55, edge: '#ffd98a', look: { color: '#d7a84a', roughness: 0.3, metalness: 0.75, opacity: 0.9, iridescence: 0.3 } },
      { type: 'particles', form: 'shell', count: 500, radius: [1.05, 1.5], size: 0.5, color: '#ffd98a', color2: '#ff8c91' },
    ],
    sun: { color: '#fff0d8' },
    atmosphere: { color: '#ffd98a', color2: '#ff8c91', strength: 0.45, thickness: 0.035 },
  }),
  prismatic({
    id: 'chromara', name: n('Chromara', 'كرومارا'), epithet: n('The Color-Shift Planet', 'الكوكب متغير الألوان'), seed: 104, tilt: 8, spin: 0.4,
    land: [[0, '#3f6bff'], [0.5, '#7a5cff'], [1, '#f34dce']],
    ridge: 0.6, warp: 0.7,
    accents: [
      { pattern: 'rings', color: '#32d6c4', color2: '#c0c8d8', amount: 0.8, scale: 1.2, width: 0.08, relief: -0.8, metalness: 1, roughness: 0.15 },
      { pattern: 'veins', color: '#c9d1e0', amount: 0.7, scale: 2.5, width: 0.03, relief: 0.6, metalness: 1, roughness: 0.25 },
    ],
    roughness: { land: 0.22 },
    material: { metalness: { land: 0.95, sea: 0 }, iridescence: 1, reflections: 1.2 },
    structures: [{ type: 'debris', shape: 'rock', count: 900, radius: [1.5, 1.95], size: [0.004, 0.03], spread: 0.04, arc: 300, clump: 0.5, look: { color: '#b8c2d6', color2: '#f34dce', metalness: 0.9, roughness: 0.3, iridescence: 0.8 } }],
    atmosphere: { color: '#9fb3ff', strength: 0.06, thickness: 0.02 },
  }),
  prismatic({
    id: 'ophalis', name: n('Ophalis', 'أوفاليس'), epithet: n('The Opal Dream', 'حلم الأوبال'), seed: 105, tilt: 20, spin: 0.3,
    land: [[0, '#f4b6d8'], [0.35, '#f6dfe8'], [0.7, '#a8f0d0'], [1, '#fff6e8']],
    scale: 1, warp: 1.4, ridge: 0.2, detail: 0.4, relief: 0.015,
    accents: [{ pattern: 'spots', color: '#c7b7ff', color2: '#a8f0d0', amount: 0.8, scale: 3, width: 0.05, glow: 0.5, relief: 0.3, roughness: 0.1 }],
    roughness: { land: 0.35 },
    material: { iridescence: 0.9, sheen: 0.3, sheenColor: '#c7b7ff', reflections: 0.5 },
    structures: [
      { type: 'ring', inner: 1.6, outer: 1.66, color: '#f6e6f0', color2: '#c7b7ff', opacity: 0.35, style: 'ice' },
      { type: 'ring', inner: 1.78, outer: 1.82, tilt: [4, 0], color: '#f6e6f0', color2: '#a8f0d0', opacity: 0.25, style: 'ice' },
    ],
    atmosphere: { color: '#f4b6d8', color2: '#a8f0d0', strength: 0.6, thickness: 0.035 },
  }),

  // II. The Elemental Titans: lava, ice, oceans and storms on a vast scale
  elemental({
    id: 'pyraxis', name: n('Pyraxis', 'بيراكسيس'), epithet: n('The Eternal Inferno', 'الجحيم الأبدي'), seed: 106, tilt: 14, spin: 0.35,
    land: [[0, '#0e0c12'], [0.3, '#15131c'], [0.6, '#2a2228'], [1, '#463a3c']],
    scale: 1.2, warp: 1.2, ridge: 1, detail: 0.9, craters: 0.5, relief: 0.034,
    accents: [
      { pattern: 'veins', color: '#ff5b22', color2: '#ffc15a', amount: 0.75, scale: 1.6, width: 0.045, glow: 2.6, relief: -0.5 },
      { pattern: 'spots', color: '#ff3a10', color2: '#ffc15a', amount: 0.5, scale: 2.5, width: 0.05, glow: 2, relief: -0.6 },
    ],
    roughness: { land: 0.92 },
    clouds: { coverage: 0.2, opacity: 0.35, scale: 2.2, drift: 1.2, color: '#3a2a28' },
    structures: [{ type: 'debris', shape: 'rock', count: 700, radius: [1.45, 1.8], size: [0.004, 0.02], spread: 0.05, tilt: [8, 0], look: { color: '#2a2224', color2: '#5a3a30', roughness: 0.95 } }],
    atmosphere: { color: '#ff4a2a', color2: '#7a1010', strength: 0.5, thickness: 0.035 },
  }),
  elemental({
    id: 'glaciara', name: n('Glaciara', 'جلاسيارا'), epithet: n('The Frozen Cathedral', 'الكاتدرائية المتجمدة'), seed: 107, tilt: 22, spin: 0.3,
    land: [[0, '#174e96'], [0.3, '#4f8fc7'], [0.6, '#9debff'], [0.85, '#dff6ff'], [1, '#f7fcff']],
    ridge: 0.8, warp: 1,
    cracks: { style: 'lines', color: '#0f3a78', width: 0.03, scale: 2.4, glow: 0 },
    accents: [{ pattern: 'cells', color: '#123f80', color2: '#2d6fb8', amount: 0.7, scale: 2.8, width: 0.035, relief: -0.6, roughness: 0.2, plateTint: 0.25 }],
    roughness: { land: 0.3 },
    material: { reflections: 0.5, iridescence: 0.15 },
    structures: [
      { type: 'spikes', shape: 'crystal', count: 60, where: 'poles', height: [0.08, 0.35], width: [0.03, 0.08], lean: 12, look: { color: '#bff3ff', color2: '#9debff', opacity: 0.75, roughness: 0.05, iridescence: 0.3, glow: 0.15, glowColor: '#9debff' } },
      { type: 'aurora', color: '#5affc8', color2: '#b58cff', strength: 0.9, lat: 68 },
      { type: 'particles', form: 'ring', count: 900, radius: [1.45, 1.75], size: 0.35, color: '#dff6ff', color2: '#9debff' },
    ],
    sun: { color: '#e8f4ff' },
    atmosphere: { color: '#bfe8ff', color2: '#c9b8ff', strength: 0.5, thickness: 0.035 },
  }),
  elemental({
    id: 'thalassyn', name: n('Thalassyn', 'ثالاسين'), epithet: n('The Abyssal Ocean', 'المحيط السحيق'), seed: 108, tilt: 16, spin: 0.4,
    sea: 0.86, deep: '#071c49', shallow: '#006f78',
    land: [[0, '#111114'], [0.5, '#1e1d22'], [1, '#3a3a40']],
    accents: [{ pattern: 'swirls', color: '#5bfff1', color2: '#b8fff6', amount: 0.85, scale: 1.3, width: 0.07, glow: 1.1, on: 'sea' }],
    roughness: { land: 0.8, sea: 0.2 },
    material: { reflections: 0.5 },
    clouds: { coverage: 0.45, opacity: 0.85, scale: 2, drift: 1.2, color: '#7fe3d8', storms: [{ lat: 24, lon: 80, size: 0.24, spin: 3.4 }, { lat: -20, lon: 250, size: 0.2, spin: -3 }] },
    atmosphere: { color: '#3fd6c8', strength: 1, thickness: 0.04 },
  }),
  elementalGas({
    id: 'zephyrion', name: n('Zephyrion', 'زيفيريون'), epithet: n('The Storm Colossus', 'عملاق العواصف'), seed: 109, tilt: 9, spin: 0.7,
    bands: [[0, '#0a5e48'], [0.25, '#0a9b72'], [0.5, '#6046b7'], [0.7, '#3c2c7a'], [0.85, '#9fe8e0'], [1, '#d97942']],
    bandCount: 11, turbulence: 0.9, glow: 1.2,
    storms: [
      { lat: -18, lon: 80, size: 0.3, spin: 4, color: '#9fe8ff' },
      { lat: 30, lon: 220, size: 0.1, spin: -2.4, color: '#d97942' },
      { lat: -42, lon: 250, size: 0.08, spin: 2.2, color: '#d97942' },
    ],
    structures: [{ type: 'ring', inner: 1.7, outer: 2.05, tilt: [6, 0], color: '#a08a70', color2: '#6a5a4a', opacity: 0.25, bands: 0.7, style: 'dust' }],
    atmosphere: { color: '#7fe0c0', color2: '#8c6cff', strength: 0.7, thickness: 0.05 },
  }),
  elemental({
    id: 'terravoss', name: n('Terravoss', 'تيرافوس'), epithet: n('The Shattered Continent', 'القارة المحطمة'), seed: 110, tilt: 20, spin: 0.35,
    land: [[0, '#5a2e22'], [0.3, '#a4553a'], [0.55, '#c86a4a'], [0.8, '#e5c18b'], [1, '#f1dcb2']],
    scale: 1.1, warp: 1.2, ridge: 0.7,
    accents: [
      { pattern: 'cells', color: '#1a1412', color2: '#2a2220', amount: 1, scale: 1.4, width: 0.06, relief: -1 },
      { pattern: 'veins', color: '#145a62', color2: '#2a8a8a', amount: 0.6, scale: 3, width: 0.025, roughness: 0.5, metalness: 0.3 },
    ],
    structures: [{ type: 'debris', shape: 'slab', count: 7, radius: [1.1, 1.22], size: [0.12, 0.22], spread: 1, look: { color: '#a4553a', color2: '#c86a4a', roughness: 0.9 } }],
    sun: { color: '#fff0dc' },
    atmosphere: { color: '#e0a060', strength: 0.55, thickness: 0.035 },
  }),

  // III. The Living Worlds: forests, fungi, reefs and roots that seem alive
  living({
    id: 'mycelora', name: n('Mycelora', 'مايسيلورا'), epithet: n('The Fungal World', 'عالم الفطريات'), seed: 111, tilt: 14, spin: 0.35,
    land: [[0, '#1c0a22'], [0.4, '#42164e'], [0.7, '#5a2466'], [1, '#7a3a7e']],
    accents: [
      { pattern: 'veins', color: '#6dffb1', color2: '#d8fff0', amount: 0.8, scale: 2, width: 0.03, glow: 1.6, on: 'low' },
      { pattern: 'spots', color: '#ff8ca8', color2: '#ffd0dc', amount: 0.6, scale: 5, width: 0.05, glow: 0.8 },
    ],
    material: { sheen: 0.6, sheenColor: '#8a5cff' },
    clouds: { coverage: 0.25, opacity: 0.35, scale: 2.4, drift: 1.1, color: '#8a6aa8' },
    structures: [{ type: 'spikes', shape: 'mushroom', count: 140, where: 'clusters', height: [0.03, 0.16], width: [0.03, 0.07], lean: 14, look: { color: '#3a1a44', color2: '#5a2a66', roughness: 0.8 }, cap: { color: '#6dffb1', color2: '#ff8ca8', roughness: 0.5, glow: 0.9, glowColor: '#6dffb1' } }],
    atmosphere: { color: '#9a5cff', color2: '#6dffb1', strength: 0.6, thickness: 0.035 },
  }),
  living({
    id: 'verdantis', name: n('Verdantis', 'فيردانتيس'), epithet: n('The Emerald Forest', 'الغابة الزمردية'), seed: 112, tilt: 21, spin: 0.45,
    sea: 0.45, deep: '#06302e', shallow: '#14706a',
    land: [[0, '#0a5a3a'], [0.3, '#087c4b'], [0.55, '#42c98b'], [0.8, '#2a6a4a'], [1, '#e9ce75']],
    biomes: { dry: '#e9ce75', wet: '#064a30' },
    accents: [
      { pattern: 'swirls', color: '#42c98b', color2: '#a8f0b0', amount: 0.6, scale: 2, width: 0.06, relief: 0.4, on: 'land' },
      { pattern: 'veins', color: '#1a5a7a', color2: '#3a8aa0', amount: 0.8, scale: 3.5, width: 0.018, relief: -0.3, roughness: 0.2, on: 'land' },
    ],
    material: { sheen: 0.4, sheenColor: '#8adf9a' },
    clouds: { coverage: 0.4, opacity: 0.85, scale: 2.4, drift: 1.15 },
    structures: [{ type: 'ring', inner: 1.6, outer: 1.85, color: '#7fbf8a', color2: '#3a7a5a', opacity: 0.3, style: 'dust' }],
    atmosphere: { color: '#6fe0a0', color2: '#7fb8ff', strength: 0.8, thickness: 0.035 },
  }),
  living({
    id: 'floralis', name: n('Floralis', 'فلوراليس'), epithet: n('The Cosmic Blossom', 'الزهرة الكونية'), seed: 113, tilt: 16, spin: 0.35,
    land: [[0, '#3a1050'], [0.3, '#6a2a8a'], [0.55, '#c56cff'], [0.8, '#ff5daa'], [1, '#ffd0e8']],
    accents: [
      { pattern: 'cells', color: '#ff5daa', color2: '#ffb0d8', amount: 1, scale: 2.5, width: 0.05, relief: -0.3, plateTint: 0.6 },
      { pattern: 'swirls', color: '#6ceeff', amount: 0.5, scale: 2, width: 0.05, glow: 0.6 },
    ],
    material: { sheen: 0.5, sheenColor: '#ffb0e0' },
    structures: [
      { type: 'particles', form: 'shell', count: 900, radius: [1.15, 1.8], size: 0.5, color: '#fff0a0', color2: '#6ceeff' },
      { type: 'particles', form: 'ring', count: 1500, radius: [1.5, 1.75], size: 0.3, color: '#ff9ad8' },
    ],
    atmosphere: { color: '#ff7ad0', color2: '#a06cff', strength: 0.8, thickness: 0.04 },
  }),
  living({
    id: 'biocyra', name: n('Biocyra', 'بيوسيرا'), epithet: n('The Bioluminescent Reef', 'الشعاب المضيئة'), seed: 114, tilt: 12, spin: 0.4,
    sea: 0.55, deep: '#061c3d', shallow: '#0a3a5a',
    land: [[0, '#3a1a3a'], [0.4, '#5a2a4a'], [0.7, '#8a4a5a'], [1, '#c87a6a']],
    accents: [
      { pattern: 'veins', color: '#00e7d8', color2: '#b0fff8', amount: 0.9, scale: 2.4, width: 0.035, glow: 1.6, on: 'land' },
      { pattern: 'spots', color: '#ff985a', color2: '#ffd0a0', amount: 0.5, scale: 6, width: 0.05, glow: 1, on: 'land' },
    ],
    roughness: { sea: 0.3 },
    structures: [{ type: 'spikes', shape: 'obelisk', count: 120, where: 'clusters', height: [0.02, 0.09], width: [0.01, 0.03], lean: 30, look: { color: '#5a2a4a', color2: '#8a4a6a', roughness: 0.9, glow: 0.4, glowColor: '#00e7d8' } }],
    atmosphere: { color: '#3fe8d8', strength: 0.5, thickness: 0.03 },
  }),
  living({
    id: 'arborix', name: n('Arborix', 'أربوريكس'), epithet: n('The World Tree', 'شجرة العالم'), seed: 115, tilt: 12, spin: 0.2,
    land: [[0, '#0e2a1e'], [0.35, '#164a36'], [0.6, '#3a5a2a'], [0.8, '#6a7a3a'], [1, '#c87a4a']],
    accents: [{ pattern: 'veins', color: '#6a4a2a', color2: '#c87a4a', amount: 1, scale: 2, width: 0.05, relief: 0.6, roughness: 0.9 }],
    material: { sheen: 0.5, sheenColor: '#9adf6a' },
    structures: [{ type: 'tubes', form: 'tree', count: 1, size: [0, 1], width: 0.05, style: 'solid', at: { lat: 25, lon: 70 }, look: { color: '#5a3a22', color2: '#3a6a2a', glowColor: '#f2d58b', roughness: 0.85 } }],
    sun: { azimuth: -100, elevation: 12 },
    atmosphere: { color: '#c8d870', color2: '#7ad08a', strength: 0.55, thickness: 0.035 },
  }),

  // IV. The Celestial Architecture: megastructures, artificial rings, ancient geometry
  architecture({
    id: 'astravault', name: n('Astravault', 'أسترافولت'), epithet: n('The Ring Cathedral', 'كاتدرائية الحلقات'), seed: 116, tilt: 10, spin: 0.3,
    land: [[0, '#070b1e'], [0.4, '#111a42'], [0.7, '#1c2858'], [1, '#2c3a6a']],
    accents: [{ pattern: 'grid', color: '#e7c778', color2: '#fff1c0', amount: 0.7, scale: 2.2, width: 0.03, glow: 1, relief: -0.2 }],
    structures: [{ type: 'tubes', form: 'hoops', count: 4, size: [1.35, 1.9], width: 0.02, breaks: 3, segmented: true, style: 'solid', look: { color: '#8a7a50', color2: '#e7c778', glowColor: '#ffd98a', metalness: 0.85, roughness: 0.35 } }],
    atmosphere: { color: '#5a7aff', strength: 0.5, thickness: 0.03 },
  }),
  architecture({
    id: 'monolitha', name: n('Monolitha', 'مونوليثا'), epithet: n('The Obsidian Archive', 'أرشيف السَّبَج'), seed: 117, tilt: 6, spin: 0.2,
    land: [[0, '#0a0a10'], [0.5, '#171721'], [1, '#2a2a36']],
    accents: [{ pattern: 'cells', color: '#22222e', amount: 1, scale: 4, width: 0.03, relief: -0.3, roughness: 0.15, metalness: 0.5 }],
    roughness: { land: 0.4 },
    material: { reflections: 0.6 },
    structures: [{ type: 'spikes', shape: 'block', count: 1800, where: 'clusters', height: [0.02, 0.11], width: [0.008, 0.025], lean: 2, look: { color: '#1a1a24', color2: '#3a3a4a', metalness: 0.8, roughness: 0.25, iridescence: 0.25 } }],
    sun: { azimuth: -64, elevation: 4 },
    atmosphere: { color: '#8c68ff', strength: 0.05, thickness: 0.02 },
  }),
  architecture({
    id: 'chronovale', name: n('Chronovale', 'كرونوفيل'), epithet: n('The Time Fracture', 'صدع الزمن'), seed: 118, tilt: 14, spin: 0.25,
    land: [[0, '#1a173e'], [0.35, '#28235e'], [0.6, '#5a4a6a'], [0.85, '#c8a45d'], [1, '#e8d0a0']],
    accents: [
      { pattern: 'strata', color: '#c8a45d', color2: '#ffe0a0', amount: 0.8, scale: 1.5, width: 0.05, metalness: 0.8, roughness: 0.35 },
      { pattern: 'cells', color: '#9be7ff', color2: '#e0fbff', amount: 0.7, scale: 1.5, width: 0.02, glow: 1.2, relief: -0.6 },
    ],
    structures: [
      { type: 'debris', shape: 'slab', count: 9, radius: [1.08, 1.3], size: [0.1, 0.2], spread: 1, look: { color: '#3a3460', color2: '#c8a45d', metalness: 0.5, roughness: 0.6 } },
      { type: 'debris', shape: 'rock', count: 400, radius: [1.5, 1.9], size: [0.008, 0.035], spread: 0.1, arc: 250, clump: 0.6, look: { color: '#5a4a6a', color2: '#c8a45d', metalness: 0.5, roughness: 0.6 } },
    ],
    atmosphere: { color: '#9be7ff', color2: '#c8a45d', strength: 0.45, thickness: 0.035 },
  }),
  architecture({
    id: 'orbitara', name: n('Orbitara', 'أوربيتارا'), epithet: n('The Mechanical Garden', 'الحديقة الميكانيكية'), seed: 119, tilt: 12, spin: 0.3,
    land: [[0, '#0e2a3a'], [0.35, '#1a9c96'], [0.6, '#2a7a74'], [0.85, '#c17c52'], [1, '#e5d8bc']],
    accents: [{ pattern: 'grid', color: '#c17c52', color2: '#e5d8bc', amount: 0.8, scale: 1.8, width: 0.04, relief: 0.4, metalness: 0.9, roughness: 0.35 }],
    material: { metalness: { land: 0.4, sea: 0 }, reflections: 0.7 },
    structures: [
      { type: 'tubes', form: 'hoops', count: 3, size: [1.3, 1.7], width: 0.025, breaks: 2, segmented: true, style: 'solid', look: { color: '#c17c52', color2: '#e5d8bc', glowColor: '#9ff0e8', metalness: 0.9, roughness: 0.4 } },
      { type: 'tubes', form: 'emerge', count: 2, size: [0.4, 0.6], width: 0.02, style: 'solid', look: { color: '#a8704a', metalness: 0.85, roughness: 0.45 } },
    ],
    atmosphere: { color: '#1a9c96', strength: 0.3, thickness: 0.03 },
  }),
  architecture({
    id: 'ecliptara', name: n('Ecliptara', 'إكليبتارا'), epithet: n('The Eclipse Crown', 'تاج الكسوف'), seed: 120, tilt: 0, spin: 0.2,
    land: [[0, '#08080f'], [0.5, '#140a24'], [1, '#25123f']],
    ridge: 0.3, detail: 0.4,
    accents: [{ pattern: 'spots', color: '#8a1020', color2: '#ff4a4a', amount: 0.3, scale: 3, width: 0.05, glow: 0.9 }],
    roughness: { land: 0.95 },
    structures: [{ type: 'ring', style: 'disc', inner: 0.04, outer: 1.7, color: '#06060a', color2: '#14101c', opacity: 1, rim: '#f5dba2', glow: 4, offset: [0.32, 0.2, -2.4], tilt: [90, 0] }],
    sun: { azimuth: 168, elevation: 8, intensity: 3.6 },
    atmosphere: { color: '#f5dba2', color2: '#7a3aff', strength: 1.4, thickness: 0.03 },
  }),

  // V. The Dream Worlds: soft colour, impossible geography, dreamy weather
  dream({
    id: 'somnia', name: n('Somnia', 'سومنيا'), epithet: n('The Sleeping World', 'العالم النائم'), seed: 121, tilt: 18, spin: 0.3,
    land: [[0, '#6a5ab8'], [0.35, '#a99af4'], [0.6, '#e8a6c8'], [0.85, '#d8e0f8'], [1, '#ffffff']],
    scale: 1.1, warp: 1.3, ridge: 0.8, detail: 0.4,
    clouds: { coverage: 0.55, opacity: 0.85, scale: 1.6, drift: 1.2, color: '#f0e8ff', storms: [{ lat: 20, lon: 60, size: 0.35, spin: 4 }, { lat: -30, lon: 220, size: 0.3, spin: -3.5 }] },
    structures: [
      { type: 'ring', inner: 1.6, outer: 1.95, color: '#b8a8f0', color2: '#e8a6c8', opacity: 0.2, style: 'dust' },
      { type: 'debris', shape: 'island', count: 5, radius: [1.12, 1.25], size: [0.05, 0.09], spread: 1, top: '#e8d0f0', look: { color: '#8a7ac8' } },
    ],
    atmosphere: { color: '#c8b8ff', color2: '#ffb8d8', strength: 1.2, thickness: 0.05 },
  }),
  dream({
    id: 'mirroria', name: n('Mirroria', 'ميروريا'), epithet: n('The Infinite Reflection', 'الانعكاس اللانهائي'), seed: 122, tilt: 10, spin: 0.35,
    sea: 0.5, deep: '#9aa8c8', shallow: '#ced8e8',
    land: [[0, '#0e1a4a'], [0.3, '#1a2a6a'], [0.55, '#2449c8'], [0.8, '#8c73ff'], [1, '#ced8e8']],
    ridge: 0.9,
    roughness: { sea: 0.03 },
    material: { metalness: { land: 0.1, sea: 0.9 }, reflections: 1.4 },
    clouds: { coverage: 0.3, opacity: 0.7, scale: 2.4, drift: 1.2 },
    structures: [{ type: 'ring', inner: 1.55, outer: 1.62, color: '#ced8e8', color2: '#ffffff', opacity: 0.6, style: 'ice' }],
    atmosphere: { color: '#9ab0ff', strength: 0.4, thickness: 0.03 },
  }),
  dream({
    id: 'aetheris', name: n('Aetheris', 'إيثيريس'), epithet: n('The Floating Skylands', 'الجزر السماوية العائمة'), seed: 123, tilt: 14, spin: 0.3,
    sea: 0.5, deep: '#3a8ac8', shallow: '#6de7d2',
    land: [[0, '#cfe8d0'], [0.5, '#f4e6cb'], [1, '#ffffff']],
    clouds: { coverage: 0.9, opacity: 0.95, scale: 1.8, drift: 1.1 },
    structures: [{ type: 'debris', shape: 'island', count: 9, radius: [1.12, 1.3], size: [0.09, 0.17], spread: 1, top: '#6aa84a', look: { color: '#9a8a70', color2: '#f4e6cb' } }],
    sun: { color: '#fff6e8', intensity: 3.4 },
    atmosphere: { color: '#77c9ff', color2: '#ffe8b0', strength: 1.1, thickness: 0.045 },
  }),
  dream({
    id: 'noctilune', name: n('Noctilune', 'نوكتيلون'), epithet: n('The Moonlit Mirage', 'سراب ضوء القمر'), seed: 124, tilt: 18, spin: 0.25,
    land: [[0, '#070b22'], [0.4, '#101a45'], [0.7, '#2a2a60'], [1, '#4a4a80']],
    accents: [{ pattern: 'spots', color: '#a6a1d8', color2: '#93dfff', amount: 0.6, scale: 3, width: 0.05, glow: 0.5, relief: -0.3, roughness: 0.05, metalness: 0.3 }],
    structures: [
      { type: 'tubes', form: 'arcs', count: 5, size: [0.25, 0.45], width: 0.012, style: 'glow', look: { color: '#93dfff', color2: '#d8b8ff', glow: 1.2 } },
      { type: 'ring', inner: 1.5, outer: 1.56, color: '#cfe8ff', color2: '#ffffff', opacity: 0.5, style: 'ice' },
    ],
    sun: { color: '#c8d8ff', intensity: 2.4 },
    atmosphere: { color: '#6a7aff', strength: 0.4, thickness: 0.03 },
  }),
  dream({
    id: 'lumenara', name: n('Lumenara', 'لومينارا'), epithet: n('The Lantern World', 'عالم الفوانيس'), seed: 125, tilt: 12, spin: 0.3,
    land: [[0, '#0a0d26'], [0.4, '#1d2359'], [0.7, '#2a2a5a'], [1, '#4a3a6a']],
    accents: [
      { pattern: 'spots', color: '#ffcb70', color2: '#fff0c0', amount: 0.7, scale: 2.2, width: 0.05, glow: 2.2, relief: -0.4, roughness: 0.1 },
      { pattern: 'veins', color: '#64e7f2', amount: 0.4, scale: 3, width: 0.02, glow: 0.7 },
    ],
    structures: [{ type: 'particles', form: 'ring', count: 700, radius: [1.4, 1.8], size: 0.45, color: '#ffcb70' }],
    atmosphere: { color: '#ffb860', strength: 0.35, thickness: 0.03 },
  }),

  // VI. The Exotic Exoplanets: alien chemistry and strange geology
  exotic({
    id: 'xenoth', name: n('Xenoth', 'زينوث'), epithet: n('The Sulfur Sea', 'بحر الكبريت'), seed: 126, tilt: 20, spin: 0.4,
    sea: 0.45, deep: '#0a3a40', shallow: '#126a70',
    land: [[0, '#25272a'], [0.25, '#5a5a2a'], [0.5, '#a8b43a'], [0.8, '#d7e54d'], [1, '#f0f0a0']],
    accents: [{ pattern: 'rings', color: '#f0a860', color2: '#d7e54d', amount: 0.8, scale: 1.4, width: 0.06, relief: 0.3, on: 'land' }],
    roughness: { sea: 0.15 },
    clouds: { coverage: 0.3, opacity: 0.5, scale: 2.2, drift: 1.15, color: '#d8e080' },
    atmosphere: { color: '#c8d850', color2: '#8ab040', strength: 1.3, thickness: 0.05 },
  }),
  exotic({
    id: 'umbraxis', name: n('Umbraxis', 'أمبراكسيس'), epithet: n('The Light-Eating World', 'العالم آكل الضوء'), seed: 127, tilt: 8, spin: 0.3,
    land: [[0, '#05060b'], [0.4, '#090b14'], [0.7, '#1a1222'], [1, '#2d193a']],
    ridge: 0.9, detail: 1, craters: 0.9, relief: 0.04,
    accents: [
      { pattern: 'veins', color: '#9ba9c4', color2: '#dfe6f4', amount: 0.6, scale: 2, width: 0.025, relief: 0.6, metalness: 1, roughness: 0.2 },
      { pattern: 'spots', color: '#a01020', amount: 0.25, scale: 8, width: 0.05, glow: 0.7 },
    ],
    roughness: { land: 0.95 },
    material: { reflections: 0.8 },
    structures: [
      { type: 'debris', shape: 'shard', count: 40, radius: [1.03, 1.12], size: [0.01, 0.03], spread: 1, look: { color: '#9ba9c4', metalness: 1, roughness: 0.2 } },
      { type: 'debris', shape: 'rock', count: 600, radius: [1.5, 1.9], size: [0.004, 0.02], spread: 0.05, look: { color: '#141018', roughness: 0.95 } },
    ],
    atmosphere: { color: '#6a5a8a', strength: 0.02, thickness: 0.02 },
  }),
  exotic({
    id: 'chrysovia', name: n('Chrysovia', 'كريسوفيا'), epithet: n('The Amber Desert', 'صحراء الكهرمان'), seed: 128, tilt: 24, spin: 0.35,
    land: [[0, '#55331d'], [0.3, '#8a5426'], [0.55, '#d88c36'], [0.8, '#e8b468'], [1, '#f2d4a1']],
    scale: 1.15, warp: 1.4, ridge: 0.8, dunes: 1,
    accents: [
      { pattern: 'strata', color: '#ffb040', color2: '#f2d4a1', amount: 0.7, scale: 1.6, width: 0.06, glow: 0.35, relief: 0.3, roughness: 0.3 },
      { pattern: 'spots', color: '#2a6a6a', amount: 0.3, scale: 4, width: 0.05 },
    ],
    material: { iridescence: 0.1 },
    sun: { azimuth: -80, elevation: 2, color: '#ffe0b8' },
    atmosphere: { color: '#f0b860', strength: 0.6, thickness: 0.035 },
  }),
  exotic({
    id: 'vitrax', name: n('Vitrax', 'فيتراكس'), epithet: n('The Fractured Glass World', 'عالم الزجاج المتصدع'), seed: 129, tilt: 10, spin: 0.35,
    land: [[0, '#503e83'], [0.4, '#7a6ab0'], [0.7, '#a2f2f4'], [1, '#d9e4f0']],
    ridge: 0.3,
    accents: [{ pattern: 'cells', color: '#503e83', color2: '#f08a8a', amount: 1, scale: 1.7, width: 0.09, glow: 0.6, relief: -1, roughness: 0.3, plateTint: 0.3 }],
    roughness: { land: 0.12 },
    material: { iridescence: 0.6, reflections: 0.9 },
    structures: [
      { type: 'debris', shape: 'shard', count: 60, radius: [1.06, 1.25], size: [0.015, 0.05], spread: 1, look: { color: '#c8f6f8', opacity: 0.7, roughness: 0.05, iridescence: 0.8 } },
      { type: 'debris', shape: 'shard', count: 300, radius: [1.5, 1.85], size: [0.006, 0.02], spread: 0.06, look: { color: '#c8f6f8', color2: '#d9e4f0', roughness: 0.1, iridescence: 0.6 } },
    ],
    atmosphere: { color: '#c8f6f8', strength: 0.1, thickness: 0.02 },
  }),
  exoticGas({
    id: 'vortexia', name: n('Vortexia', 'فورتكسيا'), epithet: n('The Cyclone World', 'عالم الأعاصير'), seed: 130, tilt: 12, spin: 0.7,
    bands: [[0, '#6a1a3a'], [0.25, '#c53f69'], [0.45, '#3a2a7a'], [0.65, '#4169ff'], [0.85, '#c8d0e8'], [1, '#e0e4f0']],
    bandCount: 7, turbulence: 1,
    storms: [
      { lat: 20, lon: 40, size: 0.28, spin: 4.5, color: '#4169ff' },
      { lat: -25, lon: 150, size: 0.26, spin: -4.5, color: '#c53f69' },
      { lat: 35, lon: 260, size: 0.2, spin: 4, color: '#c8d0e8' },
      { lat: -10, lon: 320, size: 0.18, spin: -4, color: '#6046b7' },
    ],
    structures: [{ type: 'ring', inner: 1.55, outer: 1.7, tilt: [18, 0], color: '#c8c0d8', color2: '#9a90b8', opacity: 0.45, style: 'ice' }],
    atmosphere: { color: '#8a6aff', strength: 0.7, thickness: 0.05 },
  }),

  // VII. The Celestial Relics: ancient, weathered, sacred-looking bodies
  relics({
    id: 'eidolon', name: n('Eidolon', 'إيدولون'), epithet: n('The Forgotten King', 'الملك المنسي'), seed: 131, tilt: 16, spin: 0.25,
    land: [[0, '#1b2a2a'], [0.3, '#1b4d4c'], [0.55, '#5a5040'], [0.8, '#8c6747'], [1, '#d0b16d']],
    accents: [{ pattern: 'grid', color: '#8c6747', color2: '#d0b16d', amount: 0.7, scale: 1.5, width: 0.05, relief: 0.7, metalness: 0.6, roughness: 0.55 }],
    structures: [
      { type: 'spikes', shape: 'obelisk', count: 26, where: 'clusters', height: [0.08, 0.22], width: [0.02, 0.045], lean: 6, look: { color: '#6a5038', color2: '#8c6747', metalness: 0.55, roughness: 0.7 } },
      { type: 'tubes', form: 'hoops', count: 1, size: [1.55, 1.55], width: 0.025, breaks: 4, style: 'solid', look: { color: '#7a5a3a', color2: '#3a6a5a', metalness: 0.8, roughness: 0.6 } },
    ],
    sun: { color: '#fff0d8' },
    atmosphere: { color: '#c8a070', strength: 0.5, thickness: 0.035 },
  }),
  relics({
    id: 'seraphel', name: n('Seraphel', 'سيرافيل'), epithet: n('The Celestial Sanctuary', 'الملاذ السماوي'), seed: 132, tilt: 8, spin: 0.25,
    land: [[0, '#c8c0a8'], [0.4, '#e8e2d2'], [0.7, '#f4f0e6'], [1, '#ffffff']],
    ridge: 0.3,
    accents: [{ pattern: 'rings', color: '#d8be82', color2: '#f4e6c0', amount: 0.9, scale: 1.1, width: 0.06, relief: 0.6, metalness: 0.5, roughness: 0.35 }],
    roughness: { land: 0.55 },
    material: { sheen: 0.3, sheenColor: '#8bcbe8', reflections: 0.5 },
    structures: [{ type: 'tubes', form: 'hoops', count: 3, size: [1.4, 1.75], width: 0.008, style: 'glow', look: { color: '#ffe8b0', color2: '#8bcbe8', glow: 1.3 } }],
    atmosphere: { color: '#fff0c8', color2: '#8bcbe8', strength: 0.4, thickness: 0.03 },
  }),
  relics({
    id: 'noxfera', name: n('Noxfera', 'نوكسفيرا'), epithet: n('The Void Relic', 'أثر الفراغ'), seed: 133, tilt: 10, spin: 0.2,
    land: [[0, '#0a0a1c'], [0.4, '#14142e'], [0.7, '#2a2238'], [1, '#7b463b']],
    ridge: 0.5, detail: 1, craters: 1,
    accents: [{ pattern: 'veins', color: '#54b9b0', amount: 0.4, scale: 2, width: 0.02, glow: 0.9 }],
    structures: [
      { type: 'cavity', lat: 18, lon: 70, angle: 32, wall: '#1a1426', core: '#7b463b', vein: '#54b9b0' },
      { type: 'debris', shape: 'rock', count: 300, radius: [1.45, 1.8], size: [0.006, 0.025], spread: 0.08, look: { color: '#1a1a26', roughness: 0.9 } },
    ],
    sun: { azimuth: -120, elevation: 15 },
    atmosphere: { color: '#54b9b0', strength: 0.04, thickness: 0.02 },
  }),
  relics({
    id: 'runevara', name: n('Runevara', 'رونيفارا'), epithet: n('The Living Glyph', 'النقش الحي'), seed: 134, tilt: 14, spin: 0.3,
    land: [[0, '#0e1a44'], [0.4, '#203e89'], [0.7, '#2a3a7a'], [1, '#4a4a90']],
    accents: [
      { pattern: 'grid', color: '#d8b56c', color2: '#fff0c0', amount: 0.85, scale: 1.8, width: 0.025, glow: 1.2, relief: -0.4 },
      { pattern: 'veins', color: '#805bd6', amount: 0.5, scale: 3, width: 0.02, metalness: 0.6 },
    ],
    roughness: { land: 0.35 },
    material: { reflections: 0.6, metalness: { land: 0.2, sea: 0 } },
    structures: [{ type: 'particles', form: 'ring', count: 1100, radius: [1.45, 1.62], size: 0.35, color: '#d8b56c' }],
    atmosphere: { color: '#3a5aff', strength: 0.5, thickness: 0.03 },
  }),
  relics({
    id: 'reliquara', name: n('Reliquara', 'ريليكوارا'), epithet: n('The Shattered Crown', 'التاج المحطم'), seed: 135, tilt: 12, spin: 0.25,
    land: [[0, '#2a0e1c'], [0.35, '#59213d'], [0.6, '#7a3a5a'], [0.85, '#b77c99'], [1, '#d8a8b8']],
    accents: [
      { pattern: 'cells', color: '#1a1014', amount: 1, scale: 1.6, width: 0.05, relief: -0.7, plateTint: 0.2 },
      { pattern: 'veins', color: '#c7a15b', color2: '#f0d090', amount: 0.6, scale: 2.6, width: 0.03, metalness: 0.8, roughness: 0.35 },
    ],
    // the crown: a broken golden ring, its pieces drifting off
    structures: [
      { type: 'ring', inner: 1.36, outer: 1.46, color: '#c7a15b', color2: '#f0d090', opacity: 0.95, bands: 0.3, gaps: 3, arc: 250, style: 'ice', glow: 0.35, tilt: [12, 0] },
      { type: 'debris', shape: 'rock', count: 14, radius: [1.4, 1.9], size: [0.06, 0.16], spread: 0.25, arc: 280, tilt: [12, 0], orbit: 0.05, look: { color: '#4a3a3a', color2: '#c7a15b', roughness: 0.8, metalness: 0.2 } },
    ],
    material: { reflections: 0.5 },
    sun: { azimuth: -95, elevation: 10 },
    atmosphere: { color: '#a03a6a', strength: 0.45, thickness: 0.03 },
  }),

  // VIII. The Cosmic Anomalies: magnetic fields, fractal geology, broken gravity, nebulae
  anomalies({
    id: 'magnetara', name: n('Magnetara', 'ماجنيتارا'), epithet: n('The Magnetic Storm', 'العاصفة المغناطيسية'), seed: 136, tilt: 16, spin: 0.3,
    land: [[0, '#0a0e30'], [0.4, '#171d57'], [0.7, '#2a3070'], [1, '#5a6090']],
    accents: [
      { pattern: 'veins', color: '#a8b4d0', amount: 0.7, scale: 2.2, width: 0.03, relief: 0.5, metalness: 0.9, roughness: 0.3 },
      { pattern: 'veins', color: '#39ddf5', amount: 0.4, scale: 3, width: 0.015, glow: 0.8 },
    ],
    material: { reflections: 0.6 },
    structures: [
      { type: 'tubes', form: 'field', count: 9, size: [1.7, 2.3], width: 0.008, style: 'glow', look: { color: '#39ddf5', color2: '#9a7aff', glow: 1.6 } },
      { type: 'aurora', color: '#39ddf5', color2: '#9a7aff', strength: 1, lat: 72 },
    ],
    atmosphere: { color: '#6a7aff', color2: '#39ddf5', strength: 0.45, thickness: 0.03 },
  }),
  anomalies({
    id: 'fractalis', name: n('Fractalis', 'فراكتاليس'), epithet: n('The Infinite Pattern', 'النمط اللانهائي'), seed: 137, tilt: 10, spin: 0.3,
    land: [[0, '#2a1060'], [0.4, '#512a9e'], [0.7, '#6a4ab0'], [1, '#c0c8d8']],
    ridge: 1, warp: 1.6, detail: 1,
    accents: [
      { pattern: 'veins', color: '#39c8bc', color2: '#a0fff0', amount: 0.9, scale: 1.6, width: 0.04, glow: 0.4, relief: -0.6, roughness: 0.3 },
      { pattern: 'spots', color: '#f17f87', amount: 0.35, scale: 7, width: 0.05, relief: 0.2 },
    ],
    structures: [{ type: 'debris', shape: 'block', count: 500, radius: [1.5, 1.7], size: [0.008, 0.02], spread: 0.03, look: { color: '#c0c8d8', color2: '#39c8bc', metalness: 0.7, roughness: 0.3 } }],
    sun: { azimuth: -60, elevation: 20 },
    atmosphere: { color: '#8a6aff', strength: 0.1, thickness: 0.02 },
  }),
  anomalies({
    id: 'gravitara', name: n('Gravitara', 'جرافيتارا'), epithet: n('The Broken Gravity Well', 'بئر الجاذبية المكسور'), seed: 138, tilt: 6, spin: 0.25,
    land: [[0, '#080e28'], [0.4, '#101c46'], [0.7, '#2a3a6a'], [1, '#6a7aa0']],
    craters: 0.6,
    accents: [{ pattern: 'veins', color: '#8e70ff', amount: 0.4, scale: 2, width: 0.02, glow: 0.5 }],
    structures: [
      { type: 'debris', shape: 'rock', count: 500, radius: [1.3, 1.5], size: [0.006, 0.03], spread: 0.1, tilt: [25, 10], look: { color: '#1a2850', color2: '#c5d1e4', metalness: 0.6, roughness: 0.4 } },
      { type: 'debris', shape: 'shard', count: 400, radius: [1.65, 1.85], size: [0.008, 0.03], spread: 0.15, tilt: [-40, 30], look: { color: '#c5d1e4', color2: '#8e70ff', metalness: 0.7, roughness: 0.3 } },
      { type: 'debris', shape: 'rock', count: 250, radius: [2, 2.25], size: [0.01, 0.05], spread: 0.25, tilt: [70, -20], clump: 0.7, look: { color: '#101c46', color2: '#6a7aa0', roughness: 0.7 } },
    ],
    atmosphere: { color: '#8e70ff', strength: 0.2, thickness: 0.025 },
  }),
  anomalies({
    id: 'nebulora', name: n('Nebulora', 'نيبيولورا'), epithet: n('The Nebula Core', 'قلب السديم'), seed: 139, tilt: 10, spin: 0.3,
    land: [[0, '#0e0a1e'], [0.4, '#1a1430'], [0.7, '#2a2040'], [1, '#3a2a50']],
    accents: [{ pattern: 'spots', color: '#d65bff', color2: '#71e7ff', amount: 0.5, scale: 3, width: 0.05, glow: 1, roughness: 0.15 }],
    structures: [
      { type: 'ring', style: 'cloud', inner: 1.25, outer: 2.1, tilt: [10, 0], color: '#234dcc', color2: '#d65bff', opacity: 0.9, glow: 0.5 },
      { type: 'ring', style: 'cloud', inner: 1.35, outer: 1.9, tilt: [16, 8], color: '#ffb58a', color2: '#71e7ff', opacity: 0.55, glow: 0.4 },
    ],
    atmosphere: { color: '#d65bff', color2: '#234dcc', strength: 1, thickness: 0.05 },
  }),
  anomalies({
    id: 'omnivara', name: n('Omnivara', 'أومنيفارا'), epithet: n('The World Between Worlds', 'العالم بين العوالم'), seed: 140, tilt: 14, spin: 0.25,
    land: [[0, '#0c0c24'], [0.35, '#19183f'], [0.6, '#2a2a5a'], [0.85, '#6a5a8a'], [1, '#d6b16a']],
    accents: [
      { pattern: 'veins', color: '#51dcc8', color2: '#c0fff4', amount: 0.75, scale: 1.8, width: 0.03, glow: 1.1, relief: -0.4 },
      { pattern: 'spots', color: '#d6b16a', amount: 0.5, scale: 3, width: 0.05, relief: 0.4, metalness: 0.85, roughness: 0.3 },
    ],
    material: { iridescence: 0.3, reflections: 0.6 },
    structures: [
      { type: 'tubes', form: 'emerge', count: 4, size: [0.45, 0.8], width: 0.03, style: 'solid', look: { color: '#6a5a8a', metalness: 0.7, roughness: 0.35, iridescence: 0.6, glow: 0.3, glowColor: '#51dcc8' } },
      { type: 'debris', shape: 'rock', count: 20, radius: [1.15, 1.45], size: [0.02, 0.06], spread: 0.8, look: { color: '#2a2a5a', color2: '#d6b16a', roughness: 0.6, metalness: 0.4 } },
      { type: 'tubes', form: 'hoops', count: 1, size: [1.75, 1.75], width: 0.018, breaks: 3, segmented: true, style: 'solid', look: { color: '#d6b16a', color2: '#9c6bff', glowColor: '#51dcc8', metalness: 0.8, roughness: 0.4 } },
    ],
    atmosphere: { color: '#9c6bff', color2: '#51dcc8', strength: 0.7, thickness: 0.04 },
  }),
]
