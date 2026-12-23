// Runs in the browser for scripts/export-planets.mjs and import-planets.mjs: turns a planet the app
// draws by code into ordinary files (maps as PNG, a GLB model, a picture), and painted maps back into
// the one image the app loads. In the PNG files north is up; the app keeps rows the way the GPU does.
import { CanvasTexture, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, SphereGeometry, Vector2, WebGLRenderer, Color, Vector4 } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { DEFAULT_PLANETS } from '../../src/planet3d/assign'
import { PlanetBaker } from '../../src/planet3d/bake'
import { DEFAULT_LOOK } from '../../src/planet3d/body'
import { mapsOf, type MapName } from '../../src/planet3d/prebaked'
import { glowPeak } from '../../src/planet3d/presets'
import { getPlanet } from '../../src/planet3d/registry'
import { buildStructure } from '../../src/planet3d/structures'
import { ThumbMaker } from '../../src/planet3d/thumbs'

const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') })
const baker = new PlanetBaker(renderer, 1)
let thumbs: ThumbMaker | undefined
let files: Record<string, Blob> = {}

async function b64(b: Blob) {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let bin = ''
  for (let j = 0; j < bytes.length; j += 0x8000) bin += String.fromCharCode(...bytes.subarray(j, j + 0x8000))
  return btoa(bin)
}
const png = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'))

function canvasOf(px: Uint8Array, w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const img = new ImageData(w, h)
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
  c.getContext('2d')!.putImageData(img, 0, 0)
  return c
}

const tex = (c: HTMLCanvasElement, color: boolean, jpeg = color) => {
  const t = new CanvasTexture(c)
  t.wrapS = RepeatWrapping
  if (color) t.colorSpace = SRGBColorSpace
  if (jpeg) t.userData.mimeType = 'image/jpeg'
  return t
}

/** Makes the files of the planet that stands for `space`; read them one by one with file(). */
async function make(space: string, width: number) {
  const id = DEFAULT_PLANETS[space as keyof typeof DEFAULT_PLANETS]
  if (!id) throw new Error(`unknown space or look: ${space}`)
  const p = getPlanet(id)
  const { targets } = await baker.bakeTargets(p, width)
  const cv: Partial<Record<MapName, HTMLCanvasElement>> = {}
  for (const n of mapsOf(p)) {
    const buf = new Uint8Array(width * width * 2)
    renderer.readRenderTargetPixels(targets[n]!, 0, 0, width, width / 2, buf)
    cv[n] = canvasOf(buf, width, width / 2)
  }
  Object.values(targets).forEach((t) => t?.dispose())

  // the model: the globe, its clouds and its rings, with ordinary materials any 3D program reads
  const root = new Group()
  root.name = p.name.en
  const orm = tex(cv.orm!, false)
  const globe = new Mesh(
    new SphereGeometry(1, 128, 64),
    new MeshStandardMaterial({
      name: 'surface', map: tex(cv.albedo!, true), normalMap: tex(cv.normal!, false), roughnessMap: orm, metalnessMap: orm, metalness: 1, roughness: 1,
      normalScale: new Vector2(DEFAULT_LOOK.normalScale, DEFAULT_LOOK.normalScale),
      ...(cv.emissive ? { emissive: new Color('#ffffff'), emissiveMap: tex(cv.emissive, true), emissiveIntensity: glowPeak(p) } : {}),
    }),
  )
  globe.name = 'globe'
  if (p.stretch) globe.scale.set(...p.stretch)
  root.add(globe)
  if (cv.clouds && p.kind === 'terrain' && p.clouds) {
    const c = document.createElement('canvas')
    c.width = width
    c.height = width / 2
    const x = c.getContext('2d')!
    const img = cv.clouds.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    const tint = new Color(p.clouds.color ?? '#ffffff')
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(tint.getHexString().padStart(6, '0').slice(i - 1, i + 1), 16))
    for (let i = 0; i < img.data.length; i += 4) img.data.set([r, g, b, img.data[i + 1] * p.clouds!.opacity], i)
    x.putImageData(img, 0, 0)
    const clouds = new Mesh(new SphereGeometry(1.008, 128, 64), new MeshStandardMaterial({ name: 'clouds', map: tex(c, true, false), transparent: true, roughness: 0.95 }))
    clouds.name = 'clouds'
    root.add(clouds)
  }
  const shared = Object.fromEntries(['uSun', 'uSunPower', 'uPlanetC', 'uHoleV', 'uTime', 'uDpr'].map((k) => [k, { value: k === 'uHoleV' ? new Vector4() : 1 }]))
  p.structures?.forEach((s, i) => {
    const o = buildStructure(s, { shared: shared as never, detail: 1, seed: p.seed, emissive: null }, i).obj
    o.name = s.type
    root.add(o)
  })
  root.rotation.z = (p.tilt * Math.PI) / 180
  root.updateMatrixWorld(true)
  const glb = (await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 4096 })) as ArrayBuffer

  files = { 'model.glb': new Blob([glb]) }
  for (const [n, c] of Object.entries(cv)) files[`${n}.png`] = await png(c)
  const pic = await (thumbs ??= new ThumbMaker(768)).get(p)
  const shot = document.createElement('canvas')
  shot.width = shot.height = 768
  shot.getContext('2d')!.drawImage(await createImageBitmap(pic), 0, 0)
  files['preview.png'] = await png(shot)
  files['planet.json'] = new Blob([JSON.stringify({ glow: glowPeak(p), planet: p }, null, 2)])
  return { names: Object.keys(files), title: p.name }
}
const file = (name: string) => b64(files[name])

/** Painted maps (served by the script) stacked into the app's one WebP image. */
async function pack(urls: string[], width: number, quality: number) {
  const h = width / 2
  const c = new OffscreenCanvas(width, h * urls.length)
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  for (const [k, u] of urls.entries()) {
    const img = await createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    if (Math.abs(img.width / img.height - 2) > 0.02) throw new Error(`map ${k + 1} (of albedo, normal, orm, emissive, clouds) must be twice as wide as high (it is ${img.width}×${img.height})`)
    x.save()
    x.translate(0, (k + 1) * h)
    x.scale(1, -1)
    x.fillStyle = '#000'
    x.fillRect(0, 0, width, h)
    x.drawImage(img, 0, 0, width, h)
    x.restore()
  }
  return b64(await c.convertToBlob({ type: 'image/webp', quality }))
}

/** The painted surface's main colours: the vivid one, a dark one and a light one. */
async function tones(url: string) {
  const c = new OffscreenCanvas(128, 64)
  const x = c.getContext('2d')!
  x.drawImage(await createImageBitmap(await (await fetch(url)).blob()), 0, 0, 128, 64)
  const d = x.getImageData(0, 0, 128, 64).data
  const px = Array.from({ length: d.length / 4 }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]])
  const lum = (p: number[]) => p[0] * 0.21 + p[1] * 0.72 + p[2] * 0.07
  const mean = (list: number[][], w: (p: number[]) => number = () => 1) => {
    let s = 1e-6
    const m = [0, 0, 0]
    for (const p of list) {
      const k = w(p)
      s += k
      p.forEach((v, j) => (m[j] += v * k))
    }
    return '#' + m.map((v) => Math.round(v / s).toString(16).padStart(2, '0')).join('')
  }
  px.sort((a, b) => lum(a) - lum(b))
  const q = px.length >> 2
  // a grey planet has no vivid colour: the small constant keeps its plain average
  return { atm: mean(px, (p) => (Math.max(...p) - Math.min(...p)) ** 3 + 1), deep: mean(px.slice(0, q)), light: mean(px.slice(-q)) }
}

Object.assign(window, { make, file, pack, tones, ready: true })
