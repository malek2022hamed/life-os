// Ready-made textures for the catalogue's planets. Baking a look on the phone means compiling the
// bake shaders first, and on a phone GPU that alone takes seconds per kind of planet. So every
// catalogue planet is baked once, ahead of time (scripts/prebake-planets.mjs), at the size the small
// planets use, and shipped as one image per planet under public/planets/. The app loads that image
// instead of baking; the service worker keeps it for offline use.
//
// The file name carries a hash of the planet's description and of the bake shader, so a changed
// look or shader never picks up an old picture: the file simply isn't there, and the planet is
// baked on the device as before. Bigger sizes (a planet up close) are still baked on the device.
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace, Texture } from 'three'
import { BAKE_FRAG, BAKE_VERT } from './bake.glsl'
import { glowPeak, type PlanetPreset } from './presets'

/** Width of the shipped maps (height is half). */
export const PREBAKED_WIDTH = 512

export type MapName = 'albedo' | 'normal' | 'orm' | 'emissive' | 'clouds'

/** The maps a planet has, in the order they are stacked in its image (top to bottom). */
export function mapsOf(p: PlanetPreset): MapName[] {
  if (p.art) return p.art.maps
  const m: MapName[] = ['albedo', 'normal', 'orm']
  if (glowPeak(p) > 0) m.push('emissive')
  if (p.kind === 'terrain' && p.clouds) m.push('clouds')
  return m
}

function fnv(s: string, h = 2166136261) {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

let shaderHash: number | undefined

/** The image's name: the planet, plus a hash of its look and of the bake shader. */
export function prebakedName(p: PlanetPreset) {
  if (p.art) return p.art.file
  shaderHash ??= fnv(BAKE_VERT, fnv(BAKE_FRAG))
  return `${p.id}-${fnv(JSON.stringify(p), shaderHash).toString(36)}.webp`
}

/** The width of the shipped maps to use when `width` is asked for, or null: bake it on the device. */
export const shippedWidth = (p: PlanetPreset, width: number) => p.art?.width ?? (width === PREBAKED_WIDTH ? width : null)

export type LoadedMaps = Partial<Record<MapName, Texture>>

/** Images being fetched and decoded, by file name: started early, taken by the first bake. */
const pending = new Map<string, Promise<ImageBitmap[] | null>>()

async function fetchMaps(p: PlanetPreset): Promise<ImageBitmap[] | null> {
  if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return null
  try {
    const res = await fetch(new URL(`planets/${prebakedName(p)}`, document.baseURI))
    // a missing file can come back as the app's own page (a dev server's fallback): not a picture
    if (!res.ok || /text\/html/.test(res.headers.get('content-type') ?? '')) return null
    const blob = await res.blob()
    const w = p.art?.width ?? PREBAKED_WIDTH, h = w / 2
    // decoded off the main thread; each map is a slice of the image, rows as the GPU wrote them
    const bitmaps = await Promise.all(
      mapsOf(p).map((_, i) => createImageBitmap(blob, 0, i * h, w, h, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
    )
    if (bitmaps.some((b) => b.width !== w || b.height !== h)) {
      bitmaps.forEach((b) => b.close())
      return null
    }
    return bitmaps
  } catch {
    return null
  }
}

/**
 * Starts fetching and decoding a planet's shipped maps now, so a page with many planets gets
 * them all at once instead of one after another.
 */
export function preloadPrebaked(p: PlanetPreset) {
  const name = prebakedName(p)
  if (pending.has(name)) return
  pending.set(name, fetchMaps(p))
  // not taken after all (the page changed): let it go
  setTimeout(() => pending.delete(name), 30_000)
}

/** The planet's shipped maps, or null when there are none for this exact look (or they can't be read). */
export async function loadPrebaked(p: PlanetPreset, anisotropy: number): Promise<LoadedMaps | null> {
  const name = prebakedName(p)
  const job = pending.get(name) ?? fetchMaps(p)
  pending.delete(name)
  const bitmaps = await job
  if (!bitmaps) return null
  const out: LoadedMaps = {}
  mapsOf(p).forEach((n, i) => {
    const t = new Texture(bitmaps[i])
    t.flipY = false
    t.colorSpace = n === 'albedo' || n === 'emissive' ? SRGBColorSpace : NoColorSpace
    t.wrapS = RepeatWrapping
    t.wrapT = ClampToEdgeWrapping
    t.generateMipmaps = true
    t.minFilter = LinearMipmapLinearFilter
    t.magFilter = LinearFilter
    t.anisotropy = anisotropy
    t.needsUpdate = true
    out[n] = t
  })
  return out
}
