import { describe, expect, it } from 'vitest'
import { PRESET_IDS, PRESETS, QUALITY, latLonToVec, pickQuality, type PlanetPreset } from './presets'

const hex = /^#[0-9a-f]{6}$/i
const colours = (p: PlanetPreset): string[] => {
  const c = [p.atmosphere.color]
  if (p.kind === 'gas') c.push(...p.bands.map((s) => s[1]), ...p.storms.flatMap((s) => (s.color ? [s.color] : [])))
  else {
    c.push(...p.land.map((s) => s[1]))
    for (const v of [p.deep, p.shallow, p.ice?.color, p.cracks?.color, p.clouds?.color, p.lights?.color, p.biomes?.dry, p.biomes?.wet]) if (v) c.push(v)
  }
  return c
}

describe('planet presets', () => {
  it('has the seven looks the brief asks for, each under its own id', () => {
    expect([...PRESET_IDS]).toEqual(['earthlike', 'rocky', 'desert', 'ice', 'gas', 'volcanic', 'ocean'])
    for (const id of PRESET_IDS) expect(PRESETS[id].id).toBe(id)
  })

  it('names every look in Arabic and English', () => {
    for (const id of PRESET_IDS) {
      expect(PRESETS[id].name.ar.length).toBeGreaterThan(1)
      expect(PRESETS[id].name.en.length).toBeGreaterThan(1)
    }
  })

  it('uses valid colours, sorted colour stops that fit the shader, and sane ranges', () => {
    for (const id of PRESET_IDS) {
      const p = PRESETS[id]
      for (const c of colours(p)) expect(c, `${id} ${c}`).toMatch(hex)
      const stops = p.kind === 'gas' ? p.bands : p.land
      expect(stops.length).toBeGreaterThanOrEqual(2)
      expect(stops.length).toBeLessThanOrEqual(6) // the bake shader holds six stops
      expect(stops[0][0]).toBe(0)
      expect(stops[stops.length - 1][0]).toBe(1)
      for (let i = 1; i < stops.length; i++) expect(stops[i][0]).toBeGreaterThan(stops[i - 1][0])
      expect(p.atmosphere.thickness).toBeGreaterThan(0)
      expect(p.atmosphere.thickness).toBeLessThan(0.1)
      if (p.kind === 'gas') {
        expect(p.storms.length).toBeLessThanOrEqual(4) // the shader holds four storms
      } else {
        expect(p.sea).toBeGreaterThanOrEqual(0)
        expect(p.sea).toBeLessThan(1)
        if (p.sea > 0) expect(p.deep && p.shallow).toBeTruthy()
        expect((p.clouds?.storms ?? []).length).toBeLessThanOrEqual(4)
        for (const r of Object.values(p.roughness)) expect(r).toBeGreaterThan(0)
      }
    }
  })

  it('keeps glowing surfaces to the lava world and city lights to the inhabited ones', () => {
    const glow = PRESET_IDS.filter((id) => {
      const p = PRESETS[id]
      return p.kind === 'terrain' && (p.cracks?.glow ?? 0) > 0
    })
    expect(glow).toEqual(['volcanic'])
    const lights = PRESET_IDS.filter((id) => {
      const p = PRESETS[id]
      return p.kind === 'terrain' && !!p.lights
    })
    expect(lights).toEqual(['earthlike'])
  })
})

describe('quality', () => {
  const desktop = { coarse: false, minSide: 1080, memory: 8, cores: 8, maxTexture: 16384 }

  it('picks high detail for a desktop GPU', () => {
    expect(pickQuality(desktop)).toBe('high')
  })

  it('picks the mobile mode for phones and small screens', () => {
    expect(pickQuality({ ...desktop, coarse: true, minSide: 412 })).toBe('mobile')
    expect(pickQuality({ ...desktop, minSide: 600 })).toBe('mobile')
  })

  it('drops to low on weak devices', () => {
    expect(pickQuality({ ...desktop, coarse: true, minSide: 412, memory: 2 })).toBe('low')
    expect(pickQuality({ ...desktop, cores: 2 })).toBe('low')
    expect(pickQuality({ ...desktop, maxTexture: 1024 })).toBe('low')
  })

  it('uses smaller textures and fewer triangles at each lower level', () => {
    expect(QUALITY.high.tex).toBeGreaterThan(QUALITY.mobile.tex)
    expect(QUALITY.mobile.tex).toBeGreaterThan(QUALITY.low.tex)
    for (const q of Object.values(QUALITY)) {
      expect(q.segments[0]).toBeGreaterThan(q.segments[1])
      expect(q.segments[1]).toBeGreaterThan(q.segments[2])
    }
  })
})

describe('latLonToVec', () => {
  it('matches three.js SphereGeometry: north pole up, longitude 0 on -x, 90° on +z', () => {
    const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))
    close(latLonToVec(90, 0), [0, 1, 0])
    close(latLonToVec(0, 0), [-1, 0, 0])
    close(latLonToVec(0, 90), [0, 0, 1])
    const v = latLonToVec(-35, 210)
    expect(Math.hypot(...v)).toBeCloseTo(1, 6)
  })
})
