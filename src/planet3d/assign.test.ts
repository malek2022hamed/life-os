import { describe, expect, it } from 'vitest'
import { WORLD_STYLES } from '../db/repo'
import { DEFAULT_PLANETS, planetIdFor } from './assign'
import { hasPlanet } from './registry'

describe('planet for each space and look', () => {
  it('every space and world look has a real lab planet', () => {
    for (const k of ['projects', 'learning', 'fitness', 'calendar', 'focus', 'settings', 'hobbies', 'library', 'insights', ...WORLD_STYLES]) {
      expect(hasPlanet(planetIdFor(k)), k).toBe(true)
    }
    for (const id of Object.values(DEFAULT_PLANETS)) expect(hasPlanet(id), id).toBe(true)
  })
  it("the user's choice wins", () => {
    expect(planetIdFor('projects', { projects: 'prismara' })).toBe('prismara')
    expect(planetIdFor('ocean', { projects: 'prismara' })).toBe('thalassyn')
  })
})
