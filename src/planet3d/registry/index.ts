// The planet catalogue: every look the 3D renderer knows, grouped in families. Plain data only:
// listing it costs nothing, and a planet's textures are generated only when it is shown.
import { PRESET_IDS, PRESETS, type Family, type PlanetPreset } from '../presets'
import { THEMED_PLANETS } from '../assign'
import { FANTASY } from './fantasy'
import { SOLAR } from './solar'

export type FamilyInfo = { id: Family; name: { en: string; ar: string }; motto: { en: string; ar: string } }

export const FAMILIES: FamilyInfo[] = [
  { id: 'core', name: { en: 'Reference materials', ar: 'المواد الأساسية' }, motto: { en: 'The seven base surfaces', ar: 'الأسطح السبعة الأساسية' } },
  { id: 'solar', name: { en: 'Solar & Beyond', ar: 'المجموعة الشمسية وما بعدها' }, motto: { en: 'Planets, moons and nearby worlds', ar: 'كواكب وأقمار وعوالم قريبة' } },
  { id: 'prismatic', name: { en: 'I. The Prismatic Worlds', ar: '١. العوالم المنشورية' }, motto: { en: 'Crystal · Iridescent · Magical', ar: 'بلّور · قزحي · سحري' } },
  { id: 'elemental', name: { en: 'II. The Elemental Titans', ar: '٢. عمالقة العناصر' }, motto: { en: 'Power · Elements · Extreme', ar: 'قوة · عناصر · تطرّف' } },
  { id: 'living', name: { en: 'III. The Living Worlds', ar: '٣. العوالم الحية' }, motto: { en: 'Nature · Life · Bioluminescent', ar: 'طبيعة · حياة · ضوء حيوي' } },
  { id: 'architecture', name: { en: 'IV. The Celestial Architecture', ar: '٤. العمارة السماوية' }, motto: { en: 'Ancient · Geometric · Monumental', ar: 'قديم · هندسي · ضخم' } },
  { id: 'dream', name: { en: 'V. The Dream Worlds', ar: '٥. عوالم الأحلام' }, motto: { en: 'Surreal · Ethereal · Dreamlike', ar: 'سريالي · أثيري · حالم' } },
  { id: 'exotic', name: { en: 'VI. The Exotic Exoplanets', ar: '٦. الكواكب الغريبة' }, motto: { en: 'Alien · Strange · Otherworldly', ar: 'غريب · عجيب · من عالم آخر' } },
  { id: 'relics', name: { en: 'VII. The Celestial Relics', ar: '٧. الآثار السماوية' }, motto: { en: 'Ancient · Mysterious · Sacred', ar: 'قديم · غامض · مهيب' } },
  { id: 'anomalies', name: { en: 'VIII. The Cosmic Anomalies', ar: '٨. الظواهر الكونية' }, motto: { en: 'Unique · Impossible · Beyond', ar: 'فريد · مستحيل · أبعد' } },
]

export const ALL_PLANETS: PlanetPreset[] = [...PRESET_IDS.map((id) => PRESETS[id]), ...SOLAR, ...FANTASY]

// a theme's own planets are found by id but not listed in the Explorer: they come with the theme
const BY_ID = new Map([...ALL_PLANETS, ...THEMED_PLANETS].map((p) => [p.id, p]))

export function getPlanet(id: string): PlanetPreset {
  return BY_ID.get(id) ?? PRESETS.earthlike
}

export function hasPlanet(id: string) {
  return BY_ID.has(id)
}

export function planetsOf(family: Family) {
  return ALL_PLANETS.filter((p) => p.family === family)
}
