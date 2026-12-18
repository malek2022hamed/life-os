import { describe, expect, it } from 'vitest'
import { WORLD_STYLES } from '../db/repo'
import { THEMES } from '../state/prefs'
import { styleOf, type BuiltinKind, type PlanetKind } from '../ui/Planet'
import { fitStops, presetFromLook, seedOf } from './looks'

const hex = /^#[0-9a-f]{6}$/i
const BUILTIN: BuiltinKind[] = ['projects', 'learning', 'fitness', 'calendar', 'focus', 'settings', 'hobbies', 'library', 'insights']

function colours(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string' && v.startsWith('#')) out.push(v)
  else if (Array.isArray(v)) v.forEach((x) => colours(x, out))
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => colours(x, out))
  return out
}

describe('3D looks from the 2D planets', () => {
  const all: [string, PlanetKind][] = [
    ...WORLD_STYLES.map((w) => ['cosmos', w] as [string, PlanetKind]),
    ...THEMES.flatMap((th) => BUILTIN.map((k) => [th, k] as [string, PlanetKind])),
  ]

  it('turns every world style and every theme’s space planets into a valid 3D planet', () => {
    for (const [theme, kind] of all) {
      const p = presetFromLook(String(kind), styleOf(theme as never, kind))
      const id = `${theme}:${kind}`
      for (const c of colours(p)) expect(c, `${id} ${c}`).toMatch(hex)
      const stops = p.kind === 'gas' ? p.bands : p.land
      expect(stops.length, id).toBeGreaterThanOrEqual(2)
      expect(stops.length, id).toBeLessThanOrEqual(6)
      expect(stops[0][0], id).toBe(0)
      expect(stops[stops.length - 1][0], id).toBe(1)
      for (let i = 1; i < stops.length; i++) expect(stops[i][0], id).toBeGreaterThan(stops[i - 1][0])
      if (p.kind === 'terrain') {
        expect(p.sea, id).toBeGreaterThanOrEqual(0)
        expect(p.sea, id).toBeLessThan(1)
        if (p.sea > 0) expect(p.deep && p.shallow, id).toBeTruthy()
      }
    }
  })

  it('keeps the 2D look’s features: bands, cracks, craters, rings, shards, night lights', () => {
    const look = (k: PlanetKind) => presetFromLook(String(k), styleOf('cosmos', k))
    expect(look('gold').kind).toBe('gas') // banded
    const ocean = look('ocean')
    expect(ocean.kind === 'terrain' && ocean.sea).toBeGreaterThan(0)
    expect(ocean.kind === 'terrain' && ocean.lights).toBeTruthy()
    const sigil = look('sigil')
    expect(sigil.kind === 'terrain' && sigil.cracks?.glow).toBeGreaterThan(0)
    const bone = look('bone')
    expect(bone.kind === 'terrain' && bone.craters).toBeGreaterThan(0)
    expect(bone.structures?.some((s) => s.type === 'ring')).toBe(true)
    expect(look('iron').structures?.some((s) => s.type === 'spikes')).toBe(true)
    expect(look('astral').structures?.some((s) => s.type === 'tubes')).toBe(true)
  })

  it('gives each look its own stable seed', () => {
    expect(seedOf('ocean')).toBe(seedOf('ocean'))
    expect(new Set(WORLD_STYLES.map(seedOf)).size).toBe(WORLD_STYLES.length)
  })

  it('thins out colour stops to six, keeping both ends', () => {
    const s = fitStops([[0, '#000000'], [0.1, '#111111'], [0.2, '#222222'], [0.5, '#555555'], [0.6, '#666666'], [0.7, '#777777'], [0.9, '#999999'], [1, '#fff']])
    expect(s).toHaveLength(6)
    expect(s[0]).toEqual([0, '#000000'])
    expect(s[5]).toEqual([1, '#ffffff'])
  })
})
