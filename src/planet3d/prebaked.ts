// Ready-made textures for the catalogue's planets. Baking a look on the phone means compiling the
// bake shaders first, and that alone takes seconds per kind of planet, on a laptop too (up to 9 s, with
// the whole screen standing still). So every catalogue planet is baked once, ahead of time
// (scripts/prebake-planets.mjs), in two sizes: one for small planets, one for a planet up close. The app
// loads those images under public/planets/ instead of baking; the service worker keeps them for offline use.
//
// The file name carries a hash of the planet's description and of the bake shader, so a changed
// look or shader never picks up an old picture: the file simply isn't there, and the planet is
// baked on the device as before (Planet Lab, which can ask for other seeds and sizes, does that too).
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace, Texture } from 'three'
import { BAKE_FRAG, BAKE_VERT } from './bake.glsl'
import { glowPeak, type PlanetPreset } from './presets'

/** Widths of the shipped maps (height is half): small planets, and one seen up close. */
export const PREBAKED_WIDTH = 512
export const HD_WIDTH = 1024
export type ShippedWidth = typeof PREBAKED_WIDTH | typeof HD_WIDTH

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

/** The image's name: the planet, plus a hash of its look and of the bake shader; the big one ends in -hd. */
export function prebakedName(p: PlanetPreset, width: ShippedWidth = PREBAKED_WIDTH) {
  if (p.art) return p.art.file
  shaderHash ??= fnv(BAKE_VERT, fnv(BAKE_FRAG))
  return `${p.id}-${fnv(JSON.stringify(p), shaderHash).toString(36)}${width === HD_WIDTH ? '-hd' : ''}.webp`
}

/** The width of the shipped maps to use when `width` is asked for. */
export const shippedWidth = (p: PlanetPreset, width: number): number => p.art?.width ?? (width <= PREBAKED_WIDTH ? PREBAKED_WIDTH : HD_WIDTH)

export type LoadedMaps = Partial<Record<MapName, Texture>>

/** Images fetched and decoded, by file name: started early, and kept a moment since a page can show one planet twice. */
const pending = new Map<string, Promise<ImageBitmap[] | null>>()
const KEEP_MS = 15_000

async function fetchMaps(p: PlanetPreset, w: number): Promise<ImageBitmap[] | null> {
  if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return null
  try {
    const res = await fetch(new URL(`planets/${prebakedName(p, w as ShippedWidth)}`, document.baseURI))
    // a missing file can come back as the app's own page (a dev server's fallback): not a picture
    if (!res.ok || /text\/html/.test(res.headers.get('content-type') ?? '')) return null
    const blob = await res.blob()
    const h = w / 2
    // decoded once, off the main thread; each map is a slice of the image, rows as the GPU wrote them
    const raw = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const
    const whole = await createImageBitmap(blob, raw)
    const bitmaps = await Promise.all(mapsOf(p).map((_, i) => createImageBitmap(whole, 0, i * h, w, h, raw)))
    whole.close()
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
export function preloadPrebaked(p: PlanetPreset, width: number) {
  void take(p, shippedWidth(p, width))
}

function take(p: PlanetPreset, w: number) {
  const name = prebakedName(p, w as ShippedWidth)
  let job = pending.get(name)
  if (!job) {
    job = fetchMaps(p, w)
    pending.set(name, job)
    setTimeout(() => pending.delete(name), KEEP_MS)
  }
  return job
}

/** The planet's shipped maps, or null when there are none for this exact look (or they can't be read). */
export async function loadPrebaked(p: PlanetPreset, width: number, anisotropy: number): Promise<LoadedMaps | null> {
  const w = shippedWidth(p, width)
  // offline before the big one was ever shown: the small one is there
  const bitmaps = (await take(p, w)) ?? (w > PREBAKED_WIDTH && !p.art ? await take(p, PREBAKED_WIDTH) : null)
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
