import { describe, expect, it } from 'vitest'
import { WORLD_STYLES } from '../db/repo'
import { DEFAULT_PLANETS, planetIdFor } from './assign'
import { hasPlanet } from './registry'
import themed from './themed.json'

describe('planet for each space and look', () => {
  it('every space and world look has a real lab planet', () => {
    for (const k of ['projects', 'learning', 'fitness', 'calendar', 'focus', 'settings', 'hobbies', 'library', 'insights', 'notes', 'tasks', ...WORLD_STYLES]) {
      expect(hasPlanet(planetIdFor(k)), k).toBe(true)
    }
    for (const id of Object.values(DEFAULT_PLANETS)) expect(hasPlanet(id), id).toBe(true)
  })
  it("the user's choice wins", () => {
    expect(planetIdFor('projects', { projects: 'prismara' })).toBe('prismara')
    expect(planetIdFor('ocean', { projects: 'prismara' })).toBe('thalassyn')
  })
  it('a theme without planets of its own shows the usual ones', () => {
    for (const theme of ['cosmos', 'pixel', 'neon', 'nothing']) if (!(theme in themed)) expect(planetIdFor('projects', {}, theme)).toBe('jupiter-grand')
  })
})

describe('world colours from the 3D planet', () => {
  it('every lab planet gives usable tones and a full palette in both modes', async () => {
    const { labTones, paletteFrom } = await import('../ui/palette')
    const { ALL_PLANETS } = await import('./registry')
    for (const p of ALL_PLANETS) {
      const t = labTones(p)
      for (const c of [t.atm, t.deep, t.light]) expect(c, p.id).toMatch(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i)
      for (const mode of ['dark', 'light'] as const) {
        const v = paletteFrom(t, 'cosmos', mode)
        for (const k of ['--bg', '--pri', '--pri-ink', '--ink', '--glow']) expect(v[k], `${p.id} ${mode} ${k}`).toBeTruthy()
      }
    }
  })
  it('Neon Drive gives every planet neon colours, and not the same ones to all', async () => {
    const { labTones } = await import('../ui/palette')
    const { ALL_PLANETS } = await import('./registry')
    const seen = new Set<string>()
    for (const p of ALL_PLANETS) {
      const t = labTones(p, 'neon')
      for (const c of [t.atm, t.deep, t.light]) expect(c, p.id).toMatch(/^#[0-9a-f]{6}$/)
      expect(t.atm).not.toBe(t.light)
      seen.add(t.atm)
    }
    expect(seen.size).toBeGreaterThan(5)
  })
})
