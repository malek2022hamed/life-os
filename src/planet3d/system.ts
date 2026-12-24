// The Spaces page as a real solar system: a star, and one Planet Lab planet per space and world on
// slightly inclined orbits, seen through a perspective camera. One WebGL canvas for all of it.
//
// - Universe view: the planets circle the star (the inner ones faster) and turn on their axes. Drag
//   sideways to turn the system, pinch or Ctrl+wheel to zoom. Far planets use fewer triangles.
// - Planet focus: the camera flies to one planet and follows it; the system slows down, the planet
//   gets sharper textures, and a drag turns the view around it. focus(null) flies back.
//
// Planets are baked one at a time, so a phone stays responsive; the page shows its 2D orbit until
// every planet is ready. Labels and taps are plain HTML over the canvas (see System3D.tsx): this
// class reports where each planet is on screen every frame.
import {
  AdditiveBlending, ACESFilmicToneMapping, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group,
  HemisphereLight, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight, SRGBColorSpace,
  Scene, SphereGeometry, Sprite, SpriteMaterial, Vector3, WebGLRenderer,
} from 'three'
import { PlanetBaker, type PlanetMaps } from './bake'
import { DEFAULT_LOOK, PlanetBody, Shapes } from './body'
import { EnvSky } from './env'
import { Pace } from './pace'
import { QUALITY, type PlanetPreset, type Quality } from './presets'
import { HD_WIDTH } from './prebaked'
import { neonOf, type DrawStyle } from './style'
import { calm, putSystemFirst, quietShaders, warm } from './warm'

/** The key of the star in onFrame's map. */
export const STAR = '@star'

export type SystemItem = { key: string; preset: PlanetPreset; big?: boolean }
export type SystemColors = { star: string; orbit: string }
/** Where a planet is on screen, in CSS pixels from the canvas's top left. */
export type OnScreen = { x: number; y: number; r: number; depth: number; shown: boolean }

type Planet = {
  item: SystemItem
  body?: PlanetBody
  maps?: PlanetMaps
  /** Sharper maps while the planet is in focus; the usual ones wait in `maps`. */
  sharp?: PlanetMaps
  state: 'waiting' | 'baking' | 'ready' | 'failed'
  ring: number
  radius: number
  phase: number
  /** Radians per second at speed 1. */
  w: number
  incline: number
  node: number
  scale: number
  angle: number
  pos: Vector3
  /** A soft glow in the atmosphere's colour behind the planet. */
  halo?: Sprite
  /** When it was ready: it grows in from then. */
  born: number
}

/** How far each ring is turned against the one inside it, in steps between its planets: no two rings line up. */
const GOLDEN = 0.381966
const ORBIT_OPACITY = 0.08
const UP = new Vector3(0, 1, 0)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// How far the drawing had to step down on this device: kept while the app is open, so coming back to
// the page starts at the level that worked.
const EASE = [
  { dpr: 9, fps: 30 },
  { dpr: 1, fps: 30 },
  { dpr: 0.75, fps: 24 },
  { dpr: 0.6, fps: 15 },
]
// The next start begins one level better than it ended: the phone may just have been hot or busy.
const EASE_KEY = 'lifeos-3d-ease'
let eased = 0
try {
  eased = Math.min(EASE.length - 1, Math.max(0, Number(localStorage.getItem(EASE_KEY) ?? 0) - 1)) || 0
} catch {
  /* no storage: start at the top */
}

export class SolarSystem {
  readonly canvas: HTMLCanvasElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(36, 1, 0.05, 400)
  private light = new PointLight(0xffffff, 3.4, 0, 0)
  private baker: PlanetBaker
  private env: EnvSky | null = null
  private star = new Group()
  private starCore: Mesh<SphereGeometry, MeshBasicMaterial>
  private starGlow: Sprite
  private glowMap!: CanvasTexture
  private orbits = new Group()
  private planets = new Map<string, Planet>()
  private order: string[] = []
  private queue: Planet[] = []
  private baking = false
  private quality: Quality
  private dpr: number
  private style: DrawStyle
  private shapes = new Shapes()
  private starEdge = new Color()
  private w = 1
  private h = 1
  private ro: ResizeObserver
  private io: IntersectionObserver
  private visible = true
  private raf = 0
  private last = 0
  private lastDraw = 0
  private time = 0
  private dirty = true
  private disposed = false
  /** The page's box it is shown in; null while it is put away (see detach). */
  private host: HTMLElement | null = null
  private started = false
  // the system view: turned by `yaw`, seen from `pitch` above the plane, `zoom` times the fitted distance
  private yaw = 0.5
  private pitch = 0.42
  private zoom = 1
  // focus
  private focusKey: string | null = null
  private focusT = 0
  private focusFrom = 0
  private focusTo = 0
  private focusYaw = 0
  private focusPitch = 0
  private paused = false
  // pointer
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private moved = 0
  private appearing = 0
  private spinVel = 0
  private lastMove = 0
  private camPos = new Vector3()
  private target = new Vector3()

  /** Orbit and spin speed (0 = still, e.g. reduced motion). */
  speed = () => 1
  /** True while the app holds motion (a page transition). */
  held = () => false
  /** Every drawn frame: where each planet is on screen. */
  onFrame?: (where: Map<string, OnScreen>) => void
  /** A planet finished baking (or failed); `done` once every planet has. */
  onProgress?: (ready: number, total: number) => void
  onLost?: () => void

  constructor(host: HTMLElement, quality: Quality, colors: SystemColors, pixel = 0, style: DrawStyle = 'plain') {
    this.quality = quality
    this.style = style
    // pixel art (the Pixel theme): one canvas pixel per art pixel, shown with hard square pixels
    // on an ordinary computer screen, drawn finer than the screen and shown smaller: smooth edges
    this.dpr = pixel ? 1 / pixel : Math.min(Math.max(devicePixelRatio || 1, quality === 'high' ? 1.5 : 1), QUALITY[quality].dpr, EASE[eased].dpr)
    this.canvas = document.createElement('canvas')
    this.canvas.className = pixel ? 'system3d-canvas pixelated' : 'system3d-canvas'
    const r = (this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: !pixel, alpha: true, powerPreference: 'high-performance' }))
    if (!r.capabilities.isWebGL2) {
      r.dispose()
      throw new Error('WebGL 2 is not available')
    }
    quietShaders(r)
    r.setPixelRatio(this.dpr)
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = ACESFilmicToneMapping
    r.setClearColor(0x000000, 0)
    this.baker = new PlanetBaker(r, Math.min(4, QUALITY[quality].anisotropy))
    this.baker.held = () => this.held()

    // the star: a bright core, a soft glow around it, and the light every planet gets
    this.starCore = new Mesh(new SphereGeometry(1, 48, 24), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
    if (style !== 'plain') {
      // a glowing bead: white in the middle, the star's own colour at the edge
      this.starCore.material.onBeforeCompile = (sh) => {
        sh.uniforms.uEdge = { value: this.starEdge }
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvN = normalMatrix * normal;')
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vN;\nuniform vec3 uEdge;')
          .replace('#include <opaque_fragment>', 'vec3 n = normalize(vN);\noutgoingLight = mix(uEdge, vec3(1.0), smoothstep(0.35, 1.0, n.z + 0.12 * (n.y - n.x)));\n#include <opaque_fragment>')
      }
    }
    this.glowMap = glowTexture()
    this.starGlow = new Sprite(new SpriteMaterial({ map: this.glowMap, blending: AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }))
    this.starGlow.scale.setScalar(9)
    this.starCore.scale.setScalar(0.8)
    this.star.add(this.starGlow, this.starCore, this.light)
    this.scene.add(this.star, this.orbits, new HemisphereLight(0x8aa4ff, 0x000000, 0.17))
    this.canvas.addEventListener('webglcontextlost', this.lost)
    this.ro = new ResizeObserver(() => this.resize())
    this.io = new IntersectionObserver(([e]) => ((this.visible = e.isIntersecting), this.wake()))
    this.attach(host, colors)
    void this.start()
  }

  /** Lets the driver build the star's programs in the background, then starts drawing. */
  private async start() {
    await calm(() => this.held())
    if (this.disposed) return
    await warm(this.renderer, this.scene, this.camera)
    if (this.disposed) return
    this.started = true
    performance.mark('system started')
    this.wake()
    void this.pump()
  }

  /** Shows the system in `host`, from the starting view. */
  attach(host: HTMLElement, colors: SystemColors) {
    this.host = host
    host.appendChild(this.canvas)
    host.addEventListener('pointerdown', this.down)
    host.addEventListener('pointermove', this.move)
    host.addEventListener('pointerup', this.up)
    host.addEventListener('pointercancel', this.up)
    host.addEventListener('wheel', this.wheel, { passive: false })
    this.ro.observe(host)
    this.io.observe(this.canvas)
    document.addEventListener('visibilitychange', this.wake)
    this.visible = true
    this.setColors(colors)
    this.resize()
    this.resetView()
    void this.pump()
  }

  /** Takes the system off the page but keeps it ready, so coming back shows it at once. */
  detach() {
    const host = this.host
    if (!host) return
    putSystemFirst(false)
    cancelAnimationFrame(this.raf)
    this.raf = 0
    host.removeEventListener('pointerdown', this.down)
    host.removeEventListener('pointermove', this.move)
    host.removeEventListener('pointerup', this.up)
    host.removeEventListener('pointercancel', this.up)
    host.removeEventListener('wheel', this.wheel)
    this.ro.disconnect()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.wake)
    this.host = null
    this.visible = false
    this.pointers.clear()
    const f = this.focusKey ? this.planets.get(this.focusKey) : undefined
    if (f) this.unsharpen(f)
    this.focusKey = null
    this.focusT = this.focusFrom = this.focusTo = 0
    this.paused = false
    this.onFrame = undefined
    this.canvas.remove()
  }

  get usable() {
    return !this.disposed
  }

  setColors(c: SystemColors) {
    const star = new Color(c.star)
    this.starCore.material.color.copy(star).lerp(new Color('#ffffff'), 0.35).multiplyScalar(1.15)
    this.starGlow.material.color.copy(star)
    this.starEdge.copy(star)
    // the planets get a light only slightly tinted by the star, so their own colours stay true
    this.light.color.copy(star).lerp(new Color('#ffffff'), 0.8)
    for (const l of this.orbits.children as LineLoop<BufferGeometry, LineBasicMaterial>[]) l.material.color.set(c.orbit)
    this.orbitColor = c.orbit
    this.wake()
  }
  private orbitColor = '#ffffff'

  /** The planets to show, in order (the first ones get the inner orbits). */
  setItems(items: SystemItem[]) {
    const keys = new Set(items.map((i) => i.key))
    for (const [k, p] of this.planets) if (!keys.has(k) || p.item.preset.id !== items.find((i) => i.key === k)!.preset.id) this.drop(k)
    for (const it of items) {
      const p = this.planets.get(it.key)
      if (p) p.item = it
      else this.planets.set(it.key, { item: it, state: 'waiting', born: 0, ring: 0, radius: 0, phase: 0, w: 0, incline: 0, node: 0, scale: 1, angle: 0, pos: new Vector3() })
    }
    this.order = items.map((i) => i.key)
    this.layout()
    // bake the big and inner planets first
    for (const k of this.order) {
      const p = this.planets.get(k)!
      if (p.state === 'waiting') {
        p.state = 'baking'
        this.queue.push(p)
        this.baker.preload(p.item.preset, this.texSize)
      }
    }
    this.report()
    void this.pump()
  }

  private drop(key: string) {
    const p = this.planets.get(key)
    if (!p) return
    if (p.body) {
      this.scene.remove(p.body.group)
      p.body.dispose()
    }
    p.maps?.dispose()
    p.sharp?.dispose()
    if (p.halo) {
      this.scene.remove(p.halo)
      p.halo.material.dispose()
    }
    this.planets.delete(key)
    if (this.focusKey === key) this.focus(null)
  }

  /** Orbits: a few rings (more on wide screens), several planets spread around each. */
  private layout() {
    const n = this.order.length
    const wide = this.w / this.h > 1.15
    // tall screens: two wide rings seen from high up fill the height; wide screens: more rings
    const rings = Math.max(1, Math.min(n, wide ? 5 : n > 10 ? 3 : 2))
    const perRing = Math.ceil(n / rings)
    // packed close: big planets, orbits just wider than a planet, so they pass in front of each other
    const r0 = wide ? 3.4 : 3.2, gap = wide ? 2.7 : 3
    this.order.forEach((k, i) => {
      const p = this.planets.get(k)!
      const ring = i % rings
      p.ring = ring
      p.radius = r0 + ring * gap
      p.phase = ((Math.floor(i / rings) + ring * GOLDEN) * 2 * Math.PI) / perRing
      p.w = 0.2 * Math.pow(r0 / p.radius, 1.5)
      // each ring a little inclined, so the system doesn't look flat
      p.incline = (((ring * 37) % 7) - 3) * 0.022
      p.node = ring * 1.7
      p.scale = (p.item.big ? 1.6 : 1.25) * (wide ? 1 : 0.92)
    })
    // orbit lines
    for (const l of [...this.orbits.children] as LineLoop<BufferGeometry, LineBasicMaterial>[]) {
      l.geometry.dispose()
      l.material.dispose()
      this.orbits.remove(l)
    }
    for (let ring = 0; ring < rings && ring < n; ring++) {
      const p = this.planets.get(this.order[ring])!
      const pts: number[] = []
      for (let s = 0; s < 160; s++) {
        const v = this.orbitPoint(p, (s / 160) * Math.PI * 2, new Vector3())
        pts.push(v.x, v.y, v.z)
      }
      const g = new BufferGeometry()
      g.setAttribute('position', new Float32BufferAttribute(pts, 3))
      this.orbits.add(new LineLoop(g, new LineBasicMaterial({ color: this.orbitColor, transparent: true, opacity: ORBIT_OPACITY, depthWrite: false })))
    }
    this.outer = r0 + (rings - 1) * gap
    this.wake()
  }
  private outer = 5

  private orbitPoint(p: Planet, a: number, out: Vector3) {
    out.set(Math.cos(a) * p.radius, 0, Math.sin(a) * p.radius)
    // incline the orbit about its line of nodes
    const c = Math.cos(p.node), s = Math.sin(p.node)
    const along = out.x * c + out.z * s
    const across = -out.x * s + out.z * c
    out.set(along * c - across * Math.cos(p.incline) * s, across * Math.sin(p.incline), along * s + across * Math.cos(p.incline) * c)
    return out
  }

  /** The planets' texture width (both are shipped ready-made, see prebaked.ts). */
  private get texSize() {
    // up to about 260 device pixels across, 512 is as sharp as the disc can show
    return this.quality === 'high' && this.dpr > 1.25 && devicePixelRatio > 1.25 ? 1024 : 512
  }

  /** What metal and mirror surfaces reflect. */
  private sky = () => (this.env ??= new EnvSky(this.renderer)).update(new Vector3(0, 0.3, 1).normalize(), new Color('#fff4e0'), new Color('#7a8ab0'))

  /** Bakes the planets one at a time. */
  private async pump() {
    if (this.baking || !this.started) return
    this.baking = true
    putSystemFirst(true)
    const q = QUALITY[this.quality]
    // put away: the rest waits until the page is opened again
    while (this.queue.length && !this.disposed && this.host) {
      const p = this.queue.shift()!
      if (this.planets.get(p.item.key) !== p) continue
      try {
        const maps = await this.baker.bake(p.item.preset, this.texSize)
        if (this.disposed || this.planets.get(p.item.key) !== p) {
          maps.dispose()
          continue
        }
        // small discs: this many triangles still give a round edge when one fills the screen
        const body = new PlanetBody(p.item.preset, this.quality === 'high' ? [128, 64, 32] : q.segments, q.detail * 0.7, this.style, this.shapes)
        body.setMaps(maps)
        body.setLook(DEFAULT_LOOK)
        body.setDpr(Math.max(this.dpr, 1))
        body.group.scale.setScalar(p.scale)
        body.setLodScale(p.scale)
        body.reflect(this.sky)
        await warm(this.renderer, body.group, this.camera, this.scene)
        if (this.disposed || this.planets.get(p.item.key) !== p) {
          body.dispose()
          maps.dispose()
          continue
        }
        this.scene.add(body.group)
        const glow = this.style === 'neon' ? neonOf(p.item.preset).a : p.item.preset.atmosphere.color
        const halo = new Sprite(new SpriteMaterial({ map: this.glowMap, color: new Color(glow), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7, toneMapped: false }))
        halo.scale.setScalar(p.scale * 3.6)
        this.scene.add(halo)
        p.halo = halo
        p.body = body
        p.maps = maps
        p.state = 'ready'
        performance.mark(`system ${p.item.preset.id}`) // for measuring how fast planets appear
        p.born = performance.now()
        this.appearing = p.born + 900
      } catch (e) {
        console.warn('solar system: could not make', p.item.preset.id, e)
        p.state = 'failed'
      }
      this.report()
      this.wake()
    }
    this.baking = false
    putSystemFirst(false)
  }

  private report() {
    const all = [...this.planets.values()]
    this.onProgress?.(all.filter((p) => p.state === 'ready' || p.state === 'failed').length, all.length)
  }

  /** Flies to a planet (or back to the whole system with null). */
  focus(key: string | null) {
    if (key === this.focusKey) return
    if (key && !this.planets.get(key)?.body) return
    const prev = this.focusKey ? this.planets.get(this.focusKey) : undefined
    if (prev) this.unsharpen(prev)
    this.focusKey = key
    this.focusFrom = this.focusT
    this.focusTo = key ? 1 : 0
    this.focusStart = performance.now()
    this.focusYaw = 0
    this.focusPitch = 0
    if (key) void this.sharpen(this.planets.get(key)!)
    else this.paused = false
    this.wake()
  }
  private focusStart = 0

  get focused() {
    return this.focusKey
  }

  /** Stops (or restarts) all motion while a planet is in focus. */
  setPaused(paused: boolean) {
    this.paused = paused
    this.wake()
  }

  /** In focus, the planet gets the big ready-made textures; the usual ones come back after. */
  private async sharpen(p: Planet) {
    if (this.quality === 'low' || this.texSize >= HD_WIDTH || p.sharp || p.item.preset.art) return
    try {
      const maps = await this.baker.bake(p.item.preset, HD_WIDTH)
      if (this.disposed || this.focusKey !== p.item.key || !p.body) return maps.dispose()
      p.sharp = maps
      p.body.swapMaps(maps)
      this.wake()
    } catch (e) {
      console.warn('solar system: sharper textures failed', e)
    }
  }

  private unsharpen(p: Planet) {
    if (!p.sharp || !p.body || !p.maps) return
    p.body.swapMaps(p.maps)
    p.sharp.dispose()
    p.sharp = undefined
  }

  /** True when the last pointer gesture was a drag (so a tap on a planet label should be ignored). */
  get dragged() {
    return this.moved > 8
  }

  private down = (e: PointerEvent) => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointers.size === 1) this.moved = 0
    if (this.pointers.size === 2) this.pinch = this.spread()
  }

  private move = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    this.moved += Math.abs(dx) + Math.abs(dy)
    if (this.pointers.size === 2) {
      const d = this.spread()
      if (this.pinch) this.setZoom(this.zoom * (this.pinch / d))
      this.pinch = d
      return
    }
    if (this.moved < 6) return
    // drag to move the camera around: sideways turns, up and down tilts
    const now = performance.now()
    if (this.focusKey) {
      this.focusYaw -= dx * 0.006
      this.focusPitch = clamp(this.focusPitch + dy * 0.004, -1.2, 1.2)
    } else {
      this.yaw -= dx * 0.005
      this.pitch = clamp(this.pitch + dy * 0.004, 0.06, 1.45)
      // the system keeps turning a moment after a flick
      const dt = Math.max(8, now - this.lastMove) / 1000
      this.spinVel = this.spinVel * 0.5 + ((-dx * 0.005) / dt) * 0.5
    }
    this.lastMove = now
    this.wake()
  }

  private up = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId)
    if (this.pointers.size < 2) this.pinch = 0
    // a drag that stopped before letting go doesn't fling
    if (performance.now() - this.lastMove > 80) this.spinVel = 0
    this.spinVel = clamp(this.spinVel, -3, 3)
    this.wake()
  }

  /** Zoom in (< 1) or out (> 1), e.g. from buttons. */
  zoomBy(f: number) {
    this.setZoom(this.zoom * f)
  }

  /** Back to the starting view. */
  resetView() {
    this.yaw = 0.5
    this.pitch = this.w / this.h < 1 ? 0.98 : 0.52
    this.zoom = 1
    this.spinVel = 0
    this.focusYaw = 0
    this.focusPitch = 0
    this.wake()
  }

  private spread() {
    const [a, b] = [...this.pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y) || 1
  }

  /** Ctrl+wheel (and trackpad pinch) zooms; a plain wheel scrolls the page as usual. */
  private wheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    this.setZoom(this.zoom * Math.exp(e.deltaY * 0.004))
  }

  private setZoom(z: number) {
    this.zoom = clamp(z, this.focusKey ? 0.6 : 0.45, this.focusKey ? 1.8 : 1.5)
    this.wake()
  }

  private resize() {
    const host = this.host
    if (!host) return
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h) return
    const wasWide = this.w / this.h > 1.15
    // tall screens see the system from higher up, so the orbits open out and the planets spread
    if (this.w === 1 && this.h === 1) this.pitch = w / h < 1 ? 0.98 : 0.52
    this.w = w
    this.h = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (wasWide !== w / h > 1.15 && this.order.length) this.layout()
    this.wake()
  }

  /** Distance at which the outer orbit about fills the width (a little past it: zoomed in). */
  private fitDistance() {
    const t = Math.tan(((this.camera.fov / 2) * Math.PI) / 180)
    const byWidth = (this.outer + 1.1) / (t * this.camera.aspect)
    const byHeight = (this.outer * Math.sin(this.pitch) + 2) / t
    // wide screens: a little past the edges (zoomed in); phones: the whole cluster on screen
    return Math.max(byWidth * (this.camera.aspect > 1.15 ? 0.86 : 1.09), byHeight)
  }

  /** Where the system view looks: at the star, or lower on wide screens, where the nearest planets reach further down than the far ones reach up. */
  private aimY(cam: Vector3, d: number) {
    const low = -this.outer * 0.06
    if (this.camera.aspect <= 1.15) return low
    const h = this.outer * Math.sin(this.pitch), z = this.outer * Math.cos(this.pitch)
    const turn = (Math.atan(h / Math.max(d - z, 1)) - Math.atan(h / (d + z))) / 2
    return Math.min(low, cam.y - Math.hypot(cam.x, cam.z) * Math.tan(Math.min(this.pitch + turn, 1.5)))
  }

  private pace = new Pace()
  /** Seconds drawn without trouble at this level; enough of them, and the next visit may start sharper. */
  private steady = 0
  private ease() {
    eased++
    this.steady = 0
    this.remember()
    this.dpr = Math.min(this.dpr, EASE[eased].dpr)
    this.renderer.setPixelRatio(this.dpr)
    this.resize()
  }
  private remember() {
    try {
      localStorage.setItem(EASE_KEY, String(eased))
    } catch {
      /* only for this visit then */
    }
  }

  wake = () => {
    this.dirty = true
    if (this.raf || this.disposed || !this.started || !this.visible || document.hidden) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  private loop = (now: number) => {
    this.raf = 0
    if (this.disposed || !this.visible || document.hidden) return
    const speed = this.paused ? 0 : this.speed()
    const flying = this.focusT !== this.focusTo
    const growing = now < this.appearing
    const coasting = Math.abs(this.spinVel) > 0.01
    const moving = speed > 0 || flying || growing || coasting || this.pointers.size > 0
    if (moving || this.dirty) this.raf = requestAnimationFrame(this.loop)
    // turning slowly by itself, 30 frames a second is plenty and halves the GPU's work (a laptop drew
    // this page with most of its GPU); under a finger or the mouse, and in flight, it gets them all
    const fps = EASE[eased].fps
    if (this.held() || growing || this.queue.length) this.pace.reset()
    if (this.held() || (!flying && !coasting && !this.pointers.size && fps < 60 && now - this.lastDraw < 1000 / fps - 2)) return
    const dt = Math.min((now - this.last) / 1000, 0.1)
    if (coasting && !this.pointers.size) {
      this.yaw += this.spinVel * dt
      this.spinVel *= Math.exp(-dt * 3)
    }
    this.last = now
    this.lastDraw = now
    // a device that can't draw this fast gets fewer pixels, then fewer frames (a computer only when
    // it falls under 24 a second)
    if (moving && eased < EASE.length - 1 && this.pace.tooSlow(now, Math.max(this.quality === 'high' ? 42 : 0, 1500 / fps))) this.ease()
    // one busy moment must not leave the planets blurred for ever
    const before = this.steady
    if (moving) this.steady += dt
    if (before < 20 && this.steady >= 20) this.remember()
    this.dirty = false

    // the system slows right down while a planet is in focus
    const orbitSpeed = speed * (1 - 0.88 * this.focusT)
    this.time += dt * orbitSpeed
    const reduced = this.speed() === 0
    if (flying) {
      const d = reduced ? 1 : Math.min(1, (now - this.focusStart) / 1300)
      this.focusT = this.focusFrom + (this.focusTo - this.focusFrom) * ease(d)
      if (d >= 1) this.focusT = this.focusTo
    }
    for (const p of this.planets.values()) {
      p.angle = p.phase + this.time * p.w
      this.orbitPoint(p, p.angle, p.pos)
      if (p.body) {
        // grows in when it is ready (at once with reduced motion)
        const g = reduced ? 1 : Math.min(1, (now - p.born) / 900)
        const k = 1 - (1 - g) ** 3
        p.body.group.scale.setScalar(p.scale * (0.35 + 0.65 * k))
        if (p.halo) p.halo.material.opacity = 0.7 * k
        p.body.group.position.copy(p.pos)
        p.halo?.position.copy(p.pos)
        p.body.tick(dt, speed * 0.6)
      }
    }

    // camera: the system view, blended into the focus view
    const fit = this.fitDistance()
    const sys = fit * this.zoom
    const sysPos = new Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(sys)
    const sysTarget = new Vector3(0, this.aimY(sysPos, fit), 0)
    const f = this.focusKey ? this.planets.get(this.focusKey) : undefined
    if (f?.body && this.focusT > 0) {
      const t = Math.tan(((this.camera.fov / 2) * Math.PI) / 180) * Math.min(1, this.camera.aspect)
      const reach = f.scale * Math.max(f.body.extent, 1.05)
      const dist = (reach / Math.sin(Math.atan((this.camera.aspect < 1 ? 0.58 : 0.72) * t))) * this.zoomFocus()
      // three-quarter light: from the star's side, a little ahead along the orbit, a little above
      const toStar = f.pos.clone().multiplyScalar(-1).normalize()
      const ahead = new Vector3().crossVectors(UP, toStar).normalize()
      const dir = ahead.multiplyScalar(0.85).add(toStar.multiplyScalar(0.5)).add(UP.clone().multiplyScalar(0.28)).normalize()
      dir.applyAxisAngle(UP, this.focusYaw)
      const side = new Vector3().crossVectors(UP, dir).normalize()
      dir.applyAxisAngle(side, -this.focusPitch).normalize()
      const focusPos = f.pos.clone().addScaledVector(dir, dist)
      // on tall screens the info panel covers the bottom: aim below the planet so it sits higher
      const focusTarget = f.pos.clone().addScaledVector(UP, this.camera.aspect < 1 ? -reach * 0.55 : 0)
      const e = this.focusT
      this.camPos.lerpVectors(sysPos, focusPos, e)
      this.target.lerpVectors(sysTarget, focusTarget, e)
      // fly in an arc, not a straight line through the planets
      this.camPos.addScaledVector(UP, Math.sin(e * Math.PI) * sys * 0.12)
    } else {
      this.camPos.copy(sysPos)
      this.target.copy(sysTarget)
    }
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.target)
    this.camera.updateMatrixWorld()

    // the star's glow breathes slowly
    this.starGlow.scale.setScalar(9 * (1 + 0.025 * Math.sin(now / 900)))
    this.orbits.visible = this.focusT < 0.98
    for (const l of this.orbits.children as LineLoop<BufferGeometry, LineBasicMaterial>[]) l.material.opacity = ORBIT_OPACITY * (1 - this.focusT)

    const toStar = new Vector3()
    for (const p of this.planets.values()) {
      if (!p.body) continue
      toStar.copy(p.pos).multiplyScalar(-1).normalize()
      p.body.frame(this.camera, toStar, this.light.intensity)
    }
    this.renderer.render(this.scene, this.camera)
    this.emit()
  }

  private zoomFocus() {
    return this.focusKey ? this.zoom : 1
  }

  private emit() {
    if (!this.onFrame) return
    const out = new Map<string, OnScreen>()
    const v = new Vector3()
    const t = Math.tan(((this.camera.fov / 2) * Math.PI) / 180)
    v.set(0, 0, 0).project(this.camera)
    const sd = this.camera.position.length()
    out.set(STAR, { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h, r: (0.8 / (sd * t)) * (this.h / 2), depth: v.z, shown: v.z < 1 && this.focusT < 0.5 })
    for (const [k, p] of this.planets) {
      v.copy(p.pos).project(this.camera)
      const dist = this.camera.position.distanceTo(p.pos)
      const r = (p.scale / (dist * t)) * (this.h / 2)
      out.set(k, {
        x: ((v.x + 1) / 2) * this.w,
        y: ((1 - v.y) / 2) * this.h,
        r,
        depth: v.z,
        shown: v.z < 1 && p.state === 'ready',
      })
    }
    this.onFrame(out)
  }

  private lost = (e: Event) => {
    e.preventDefault()
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.onLost?.()
  }

  dispose() {
    this.detach()
    this.disposed = true
    for (const k of [...this.planets.keys()]) this.drop(k)
    for (const l of this.orbits.children as LineLoop<BufferGeometry, LineBasicMaterial>[]) {
      l.geometry.dispose()
      l.material.dispose()
    }
    this.starCore.geometry.dispose()
    this.starCore.material.dispose()
    this.glowMap.dispose()
    this.starGlow.material.dispose()
    this.env?.dispose()
    this.shapes.dispose()
    this.baker.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** A soft round glow, white in the middle (tinted by the sprite's colour). */
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.1, 'rgba(255,255,255,0.85)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.32)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.08)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
