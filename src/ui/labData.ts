// The Planet Lab catalogue (plain data, its own small chunk), loaded once in the background when 3D
// planets are on, so a world page can take its colours from its 3D planet straight away.
import { useEffect, useSyncExternalStore } from 'react'
import { planetIdFor } from '../planet3d/assign'
import type { PlanetPreset } from '../planet3d/presets'
import { usePrefs } from '../state/prefs'

type Registry = typeof import('../planet3d/registry')
let registry: Registry | null = null
let loading: Promise<void> | null = null
const subs = new Set<() => void>()

export function loadLabData() {
  loading ??= import('../planet3d/registry')
    .then((m) => {
      registry = m
      subs.forEach((f) => f())
    })
    .catch((e) => {
      console.warn('planet catalogue unavailable', e)
      loading = null
    })
  return loading
}

const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))

/** The lab planet that stands for a space or world look, once the catalogue is loaded (else null). */
export function useLabPlanet(kind: string | null, on: boolean): PlanetPreset | null {
  const planetOf = usePrefs((p) => p.planetOf)
  const theme = usePrefs((p) => p.theme)
  const r = useSyncExternalStore(subscribe, () => registry)
  useEffect(() => {
    if (on && !registry) void loadLabData()
  }, [on])
  return on && r && kind ? r.getPlanet(planetIdFor(kind, planetOf, theme)) : null
}
