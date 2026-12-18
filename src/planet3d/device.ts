// What this device can draw: WebGL 2 and a quality level. No imports at all, so the app can ask at
// start without loading any 3D code. The answer is worked out once and kept.

export type Quality = 'high' | 'mobile' | 'low'

export type DeviceHints = {
  /** A touch screen is the main pointer. */
  coarse: boolean
  /** Shorter side of the screen in CSS pixels. */
  minSide: number
  /** navigator.deviceMemory in GB, when the browser tells. */
  memory?: number
  /** navigator.hardwareConcurrency, when the browser tells. */
  cores?: number
  /** The GPU's largest texture side. */
  maxTexture: number
}

/** A sensible starting quality for this device; the user can change it. */
export function pickQuality(d: DeviceHints): Quality {
  if (d.maxTexture < 2048 || (d.memory !== undefined && d.memory <= 2) || (d.cores !== undefined && d.cores <= 2)) return 'low'
  if (d.coarse || d.minSide < 700) return d.memory !== undefined && d.memory <= 3 ? 'low' : 'mobile'
  return d.maxTexture >= 4096 ? 'high' : 'mobile'
}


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
