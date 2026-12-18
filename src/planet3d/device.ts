// What this device can draw: WebGL 2 and a quality level. No three.js here, so the app can ask
// before loading any 3D code. The answer is worked out once and kept.
import { pickQuality, type Quality } from './presets'

let cached: { webgl2: boolean; quality: Quality } | undefined

export function deviceGraphics() {
  if (cached) return cached
  let maxTexture = 0
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (gl) {
      maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    /* no WebGL at all */
  }
  const nav = navigator as Navigator & { deviceMemory?: number }
  cached = {
    webgl2: maxTexture > 0,
    quality: pickQuality({
      coarse: matchMedia('(pointer: coarse)').matches,
      minSide: Math.min(screen.width, screen.height),
      memory: nav.deviceMemory,
      cores: navigator.hardwareConcurrency,
      maxTexture,
    }),
  }
  return cached
}
