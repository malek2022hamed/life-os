// Whether realistic 3D planets should be drawn: the setting, then (on Auto) the device and theme.
import { deviceGraphics } from '../planet3d/device'
import { usePrefs } from '../state/prefs'

export function use3DPlanets() {
  const mode = usePrefs((p) => p.planets3d)
  const theme = usePrefs((p) => p.theme)
  return want3D(mode, theme)
}

/** The same answer outside React (e.g. before the first render). */
export function want3D(mode: 'auto' | 'on' | 'off', theme: string) {
  if (mode === 'off') return false
  const d = deviceGraphics()
  if (!d.webgl2) return false
  if (mode === 'on') return true
  // Auto: not on weak devices, and not in Pixel, whose planets are pixel art on purpose
  return theme !== 'pixel' && d.quality !== 'low'
}
