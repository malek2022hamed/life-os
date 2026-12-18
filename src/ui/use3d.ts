// Whether 3D planets should be drawn: the setting, then (on Auto) the device. In the Pixel theme they
// are drawn as pixel art (planet3d/pixelate.ts).
import { deviceGraphics } from '../planet3d/device'
import { usePrefs } from '../state/prefs'

export function use3DPlanets() {
  return want3D(usePrefs((p) => p.planets3d))
}

/** The same answer outside React (e.g. before the first render). */
export function want3D(mode: 'auto' | 'on' | 'off') {
  if (mode === 'off') return false
  const d = deviceGraphics()
  if (!d.webgl2) return false
  if (mode === 'on') return true
  // Auto: not on weak devices (Pixel draws the same planets as pixel art: pixelate.ts)
  return d.quality !== 'low'
}
