// Small helpers so each catalogue entry lists only what makes it different.
import type { Family, GasPreset, TerrainPreset } from '../presets'

type TerrainIn = Omit<TerrainPreset, 'kind' | 'family' | 'sea' | 'scale' | 'warp' | 'ridge' | 'detail' | 'craters' | 'roughness' | 'relief' | 'tilt' | 'spin'> &
  Partial<Pick<TerrainPreset, 'sea' | 'scale' | 'warp' | 'ridge' | 'detail' | 'craters' | 'relief' | 'tilt' | 'spin'>> & {
    roughness?: Partial<TerrainPreset['roughness']>
  }

type GasIn = Omit<GasPreset, 'kind' | 'family' | 'tilt' | 'spin' | 'roughness' | 'storms'> & Partial<Pick<GasPreset, 'tilt' | 'spin' | 'roughness' | 'storms'>>

export const terrain =
  (family: Family) =>
  ({ roughness, ...o }: TerrainIn): TerrainPreset => ({
    kind: 'terrain',
    family,
    sea: 0,
    scale: 1.3,
    warp: 0.9,
    ridge: 0.5,
    detail: 0.6,
    craters: 0,
    relief: 0.022,
    tilt: 15,
    spin: 0.4,
    ...o,
    roughness: { land: 0.85, sea: 0.5, ice: 0.6, ...roughness },
  })

export const gas =
  (family: Family) =>
  (o: GasIn): GasPreset => ({ kind: 'gas', family, tilt: 6, spin: 0.6, roughness: 0.9, storms: [], ...o })

export const n = (en: string, ar: string) => ({ en, ar })
