// Which planet's look the app is wearing right now (null = the theme's own colours).
import { create } from 'zustand'
import type { PlanetKind } from '../ui/Planet'

export const useSkin = create<{ kind: PlanetKind | null; set: (k: PlanetKind | null) => void }>()((set) => ({
  kind: null,
  set: (kind) => set({ kind }),
}))
