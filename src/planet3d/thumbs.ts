// Small portraits of planets for a gallery. One offscreen renderer makes them one at a time, at
// low texture resolution, only for the cards on screen; each portrait is kept in the browser's
// Cache Storage, so it is made once per look and never downloaded.
import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three'
import { PlanetBaker } from './bake'
import { DEFAULT_LOOK, PlanetBody, Shapes } from './body'
import { EnvSky } from './env'
import type { PlanetPreset } from './presets'
import type { DrawStyle } from './style'
import { quietShaders } from './warm'

const CACHE = 'planet-thumbs-v1'

/** A short stable hash of a planet's description, so an edited look gets a new portrait. */
export function lookHash(p: PlanetPreset) {
  const s = JSON.stringify(p)
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

const keyUrl = (p: PlanetPreset, style: DrawStyle) => `${location.origin}/__planet-thumbs/${p.id}-${lookHash(p)}${style === 'plain' ? '' : `-${style}`}.webp`

export async function cachedThumb(p: PlanetPreset, style: DrawStyle = 'plain'): Promise<Blob | null> {
  try {
    const hit = await (await caches.open(CACHE)).match(keyUrl(p, style))
    return hit ? await hit.blob() : null
  } catch {
    return null
  }
}

async function storeThumb(p: PlanetPreset, style: DrawStyle, b: Blob) {
  try {
    await (await caches.open(CACHE)).put(keyUrl(p, style), new Response(b, { headers: { 'content-type': b.type } }))
  } catch {
    /* private mode or no Cache Storage: the portrait is simply made again next time */
  }
}

export class ThumbMaker {
  private renderer: WebGLRenderer
  private baker: PlanetBaker
  private shapes = new Shapes()
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.05, 100)
  private sun = new DirectionalLight(0xffffff, 3.2)
  private env: EnvSky
  private size: number

  constructor(size = 224) {
    this.size = size
    const canvas = document.createElement('canvas')
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    quietShaders(this.renderer)
    const r = this.renderer
    if (!r.capabilities.isWebGL2) throw new Error('WebGL 2 is not available')
    r.setPixelRatio(1)
    r.setSize(size, size, false)
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = ACESFilmicToneMapping
    r.setClearColor(0x000000, 0)
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.012
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0x8aa4ff, 0x000000, 0.03))
    this.baker = new PlanetBaker(r, 2)
    this.env = new EnvSky(r)
  }

  /** The portrait from the cache, or a newly made one. */
  async get(p: PlanetPreset, style: DrawStyle = 'plain'): Promise<Blob> {
    const hit = await cachedThumb(p, style)
    if (hit) return hit
    const b = await this.make(p, style)
    void storeThumb(p, style, b)
    return b
  }

  private async make(p: PlanetPreset, style: DrawStyle): Promise<Blob> {
    const maps = await this.baker.bake(p, 512)
    const body = new PlanetBody(p, [96, 48, 24], 0.5, style, this.shapes)
    body.setMaps(maps)
    body.setLook(DEFAULT_LOOK)
    body.setDpr(1)
    // three-quarter light, from the planet's own sun when it has one
    const az = ((p.sun?.azimuth ?? -58) * Math.PI) / 180, el = ((p.sun?.elevation ?? 16) * Math.PI) / 180
    const sunDir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize()
    this.sun.position.copy(sunDir).multiplyScalar(10)
    this.sun.color.set(p.sun?.color ?? '#ffffff')
    const power = p.sun?.intensity ?? 3.2
    this.sun.intensity = power
    const wants = (p.material?.reflections ?? 0) > 0 || (p.structures?.length ?? 0) > 0
    this.scene.environment = wants ? this.env.update(sunDir, this.sun.color, new Color(p.atmosphere.color)) : null
    const ext = Math.max(body.extent, 1.06)
    this.sun.castShadow = body.castsShadows
    const c = this.sun.shadow.camera
    c.left = c.bottom = -ext * 1.05
    c.right = c.top = ext * 1.05
    c.near = 10 - ext * 1.2
    c.far = 10 + ext * 1.2
    c.updateProjectionMatrix()
    const a = Math.atan(0.9 * Math.tan(((this.camera.fov / 2) * Math.PI) / 180))
    this.camera.position.set(0, 0.16, 1).normalize().multiplyScalar(ext / Math.sin(a))
    this.camera.lookAt(0, 0, 0)
    this.camera.updateMatrixWorld()
    this.scene.add(body.group)
    body.tick(0, 0)
    body.frame(this.camera, sunDir, power)
    this.renderer.render(this.scene, this.camera)
    const blob = await new Promise<Blob>((res, rej) => this.renderer.domElement.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/webp', 0.86))
    this.scene.remove(body.group)
    body.dispose()
    maps.dispose()
    return blob
  }

  get pixelSize() {
    return this.size
  }

  dispose() {
    this.env.dispose()
    this.shapes.dispose()
    this.baker.dispose()
    this.renderer.dispose()
  }
}
