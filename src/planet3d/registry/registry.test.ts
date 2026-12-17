import { describe, expect, it } from 'vitest'
import { glowPeak, type PlanetPreset } from '../presets'
import { FANTASY } from './fantasy'
import { ALL_PLANETS, FAMILIES, getPlanet, hasPlanet, planetsOf } from './index'
import { SOLAR } from './solar'

const hex = /^#[0-9a-f]{6}$/i

/** Every colour a planet names, wherever it sits in the description. */
function colours(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string' && v.startsWith('#')) out.push(v)
  else if (Array.isArray(v)) v.forEach((x) => colours(x, out))
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => colours(x, out))
  return out
}

/** The major traits a viewer would notice: the brief asks every planet to differ in three. */
function traits(p: PlanetPreset): Record<string, string> {
  const stops = p.kind === 'gas' ? p.bands : p.land
  return {
    kind: p.kind,
    palette: `${stops[0][1]}-${stops[stops.length - 1][1]}`,
    surface: p.kind === 'terrain' ? [p.sea > 0 ? 'sea' : '', p.craters > 0 ? 'craters' : '', p.cracks ? p.cracks.style : '', p.dunes ? 'dunes' : ''].join(',') : `bands${p.bandCount}`,
    accents: p.kind === 'terrain' ? (p.accents ?? []).map((a) => a.pattern).join(',') : '',
    structures: (p.structures ?? []).map((s) => s.type).sort().join(','),
    atmosphere: p.atmosphere.color,
    glow: glowPeak(p) > 0 ? 'glows' : '',
    clouds: p.kind === 'terrain' && p.clouds ? 'clouds' : '',
    material: p.material ? Object.keys(p.material).sort().join(',') : '',
    shape: p.stretch ? 'stretched' : '',
  }
}

describe('planet catalogue', () => {
  it('holds the seven base looks, forty real-world and forty fantasy planets', () => {
    expect(SOLAR).toHaveLength(40)
    expect(FANTASY).toHaveLength(40)
    expect(ALL_PLANETS).toHaveLength(87)
    expect(new Set(ALL_PLANETS.map((p) => p.id)).size).toBe(87)
    expect(new Set(ALL_PLANETS.map((p) => p.seed)).size).toBe(87)
  })

  it('puts five planets in each of the eight fantasy families, and every planet in a listed family', () => {
    for (const f of FAMILIES.slice(2)) expect(planetsOf(f.id), f.id).toHaveLength(5)
    const known = new Set(FAMILIES.map((f) => f.id))
    for (const p of ALL_PLANETS) expect(known.has(p.family), p.id).toBe(true)
  })

  it('names everything in Arabic and English', () => {
    for (const p of ALL_PLANETS) {
      expect(p.name.en.length, p.id).toBeGreaterThan(1)
      expect(p.name.ar.length, p.id).toBeGreaterThan(1)
      expect(/[؀-ۿ]/.test(p.name.ar), p.id).toBe(true)
    }
    for (const p of FANTASY) expect(p.epithet?.ar && p.epithet.en, p.id).toBeTruthy()
    for (const p of SOLAR) expect(p.tagline?.ar && p.tagline.en, p.id).toBeTruthy()
    for (const f of FAMILIES) expect(f.name.ar && f.name.en && f.motto.ar && f.motto.en).toBeTruthy()
  })

  it('fits what the shader can hold, with valid colours', () => {
    for (const p of ALL_PLANETS) {
      for (const c of colours(p)) expect(c, `${p.id} ${c}`).toMatch(hex)
      const stops = p.kind === 'gas' ? p.bands : p.land
      expect(stops.length, p.id).toBeGreaterThanOrEqual(2)
      expect(stops.length, p.id).toBeLessThanOrEqual(6)
      expect(stops[0][0], p.id).toBe(0)
      expect(stops[stops.length - 1][0], p.id).toBe(1)
      for (let i = 1; i < stops.length; i++) expect(stops[i][0], p.id).toBeGreaterThan(stops[i - 1][0])
      if (p.kind === 'gas') expect(p.storms.length, p.id).toBeLessThanOrEqual(4)
      else {
        expect((p.accents ?? []).length, p.id).toBeLessThanOrEqual(2)
        expect((p.clouds?.storms ?? []).length, p.id).toBeLessThanOrEqual(4)
        expect(p.sea, p.id).toBeLessThan(1)
      }
      expect(p.atmosphere.thickness, p.id).toBeGreaterThan(0)
      expect(p.atmosphere.thickness, p.id).toBeLessThan(0.1)
    }
  })

  it('makes every fantasy planet differ from every other in at least three major traits', () => {
    for (let i = 0; i < FANTASY.length; i++) {
      const a = traits(FANTASY[i])
      for (let j = i + 1; j < FANTASY.length; j++) {
        const b = traits(FANTASY[j])
        const diff = Object.keys(a).filter((k) => a[k] !== b[k]).length
        expect(diff, `${FANTASY[i].id} vs ${FANTASY[j].id}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('finds planets by id and falls back to the Earth-like look for unknown ones', () => {
    expect(getPlanet('saturn-zen').name.en).toBe('Saturn Zen')
    expect(hasPlanet('omnivara')).toBe(true)
    expect(hasPlanet('nope')).toBe(false)
    expect(getPlanet('nope').id).toBe('earthlike')
  })
})
