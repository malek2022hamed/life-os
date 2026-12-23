// Every 3D planet in the app comes from this one renderer. Browsers allow only about 16 WebGL
// contexts per page (and phones run short of memory well before that), while the Spaces page
// shows a planet per space and world. So there is one hidden WebGL canvas: each frame it draws the
// planets that are on screen one after another, each in the corner of that canvas, and copies each
// picture into the planet's own small canvas on the page. The page keeps plain elements to lay
// out, animate and tap; the planet dive works as before.
//
// A look is baked once and shared by every place that shows it (the same world in the orbit and
// in the list). Looks nobody shows any more are kept for a while, then freed.
import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three'
import { PlanetBaker, type PlanetMaps } from './bake'
import { DEFAULT_LOOK, PlanetBody, Shapes } from './body'
import { EnvSky } from './env'
import { Pace } from './pace'
import { QUALITY, type PlanetPreset, type Quality } from './presets'
import { pixelate } from './pixelate'
import type { DrawStyle } from './style'
import { calm, quietShaders, systemFirst, warm } from './warm'

export type ViewOptions = {
  /** Diameter of the planet's disc in CSS pixels. */
  size: number
  /** The canvas is this many times the disc, to leave room for rings and glow. */
  pad: number
  /** Called once, when the planet has been drawn for the first time. */
  onReady: () => void
  /** Called if this planet can't be drawn in 3D after all. */
  onFail: () => void
  /**
   * Instead of the whole disc: a wide view from just above the planet, its surface curving
   * away under an atmosphere (a world page's backdrop). Size in CSS pixels.
   */
  surface?: { width: number; height: number }
  /** Pixel art: one art pixel is this many CSS pixels, with few colours (the Pixel theme). */
  pixel?: number
  /** The theme's way of drawing planets (style.ts). */
  style?: DrawStyle
}

type Entry = {
  key: string
  preset: PlanetPreset
  style: DrawStyle
  state: 'waiting' | 'baking' | 'ready' | 'failed'
  body?: PlanetBody
  maps?: PlanetMaps
  /** The largest disc it is shown at, in device pixels: decides the texture size. */
  px: number
  users: number
  unused: number
  ticked: number
}

type View = ViewOptions & {
  entry: Entry
  out: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  /** Canvas pixels per CSS pixel. */
  unit: number
  visible: boolean
  drawn: boolean
  announced: boolean
}

const CAP = 512 // the largest picture drawn, in device pixels

class Pool {
  private renderer: WebGLRenderer
  private gl: HTMLCanvasElement
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.05, 100)
  private sun = new DirectionalLight(0xffffff, 3.2)
  private sunDir = new Vector3(-0.62, 0.48, 0.62).normalize()
  private baker: PlanetBaker
  private shapes = new Shapes()
  private env: EnvSky | null = null
  private looks = new Map<string, Entry>()
  private views = new Set<View>()
  private queue: Entry[] = []
  private baking = false
  private io: IntersectionObserver
  private raf = 0
  private last = 0
  private frameNo = 0
  private sideW = 0
  private sideH = 0
  private shrink = false
  private keep: number
  broken = false
  readonly quality: Quality
  readonly dpr: number
  speed = () => 1
  held = () => false
  /** Phones: fewer frames for the small planets, and the wide surface backdrops stay still. */
  light = () => false
  private pace = new Pace()
  /** Frames a second in light mode: lowered when the phone can't keep up; 0 leaves the planets still. */
  private lightFps = 20

  constructor(quality: Quality) {
    this.quality = quality
    // on an ordinary computer screen, drawn finer than the screen and shown smaller: smooth edges
    this.dpr = Math.min(Math.max(devicePixelRatio || 1, quality === 'high' ? 1.5 : 1), QUALITY[quality].dpr)
    this.keep = quality === 'high' ? 10 : 5
    this.gl = document.createElement('canvas')
    const r = (this.renderer = new WebGLRenderer({ canvas: this.gl, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }))
    if (!r.capabilities.isWebGL2) {
      r.dispose()
      throw new Error('WebGL 2 is not available')
    }
    quietShaders(r)
    r.setPixelRatio(1)
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = ACESFilmicToneMapping
    r.setClearColor(0x000000, 0)
    r.autoClear = false
    this.sun.position.copy(this.sunDir).multiplyScalar(10)
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0x8aa4ff, 0x000000, 0.07))
    this.baker = new PlanetBaker(r, Math.min(4, QUALITY[quality].anisotropy))
    this.baker.held = () => this.held()
    this.gl.addEventListener('webglcontextlost', this.lost)
    this.io = new IntersectionObserver((es) => {
      for (const e of es) for (const v of this.views) if (v.out === e.target) v.visible = e.isIntersecting
      this.wake()
    })
    document.addEventListener('visibilitychange', this.wake)
  }

  /** Shows `preset` in a canvas of its own; returns the canvas and a function to stop. */
  add(name: string, preset: PlanetPreset, o: ViewOptions) {
    // the wide backdrop looks out from the surface: from there the glass ball isn't seen
    const style = o.style === 'glass' && o.surface ? 'plain' : (o.style ?? 'plain')
    const key = style === 'plain' ? name : `${name}#${style}`
    if (this.broken) throw new Error('3D planets stopped (the GPU context was lost)')
    let entry = this.looks.get(key)
    if (!entry) {
      entry = { key, preset, style, state: 'waiting', px: 0, users: 0, unused: 0, ticked: -1 }
      this.looks.set(key, entry)
    }
    entry.users++
    entry.unused = 0
    const out = document.createElement('canvas')
    let w: number, h: number
    // canvas pixels per CSS pixel: the screen's density, or one per art pixel for pixel art
    const unit = o.pixel ? 1 / o.pixel : this.dpr
    if (o.pixel) out.classList.add('pixelated')
    if (o.surface) {
      // a backdrop: sharp enough, but not drawn at the full pixel density of the screen
      const k = o.pixel ? unit : Math.min(this.dpr, 1.25, 1600 / Math.max(o.surface.width, 1))
      w = Math.max(8, Math.round(o.surface.width * k))
      h = Math.max(8, Math.round(o.surface.height * k))
      // seen from up close, the planet fills several screens: it needs its sharpest maps
      entry.px = Math.max(entry.px, o.pixel ? 1000 : 4000)
    } else {
      w = h = Math.max(8, Math.min(CAP, Math.round(o.size * o.pad * unit)))
      out.style.width = out.style.height = `${(w / unit).toFixed(1)}px`
      entry.px = Math.max(entry.px, o.size * unit)
    }
    out.width = w
    out.height = h
    const ctx = out.getContext('2d', { willReadFrequently: !!o.pixel })!
    const view: View = { ...o, entry, out, ctx, w, h, unit, visible: false, drawn: false, announced: false }
    this.views.add(view)
    this.io.observe(out)
    if (entry.state === 'waiting') {
      entry.state = 'baking'
      this.queue.push(entry)
      this.baker.preload(entry.preset, this.texFor(entry))
      void this.pump()
    } else if (entry.state === 'failed') queueMicrotask(o.onFail)
    else if (entry.state === 'ready') this.wake()
    return {
      canvas: out,
      remove: () => {
        this.views.delete(view)
        this.io.unobserve(out)
        entry.users--
        this.collect()
      },
    }
  }

  /**
   * Texture width for a look, both ready-made (prebaked.ts). Half the texture faces the viewer across
   * the disc: 512 is sharp enough up to a disc about 260 device pixels wide.
   */
  private texFor(e: Entry) {
    return this.quality === 'low' || e.px < 260 ? 512 : 1024
  }

  /** One neutral sky for reflections on metal and shards, shared by all looks. */
  private sky = () => (this.env ??= new EnvSky(this.renderer)).update(this.sunDir, this.sun.color, new Color('#8a9ac0'))

  /** Bakes looks one at a time, so a page full of new planets doesn't stall the phone. */
  private async pump() {
    if (this.baking) return
    this.baking = true
    while (this.queue.length && !this.broken) {
      const e = this.queue.shift()!
      // making textures is heavy: not while the page is still moving in
      // ...and after the solar system, when the page has one: those planets are what the page is about
      await calm(() => this.held() || systemFirst())
      if (!e.users) {
        // nobody waits for it any more
        e.state = 'waiting'
        this.looks.delete(e.key)
        continue
      }
      try {
        const maps = await this.baker.bake(e.preset, this.texFor(e))
        const body = new PlanetBody(e.preset, e.px >= 4000 ? QUALITY[this.quality].segments : e.px > 200 ? [96, 48, 24] : [64, 32, 16], QUALITY[this.quality].detail, e.style, this.shapes)
        body.setMaps(maps)
        body.setLook(DEFAULT_LOOK)
        body.setDpr(this.dpr)
        body.reflect(this.sky)
        await warm(this.renderer, body.group, this.camera, this.scene)
        body.group.visible = false
        this.scene.add(body.group)
        Object.assign(e, { maps, body, state: 'ready' })
        performance.mark(`disc ${e.key}`) // for measuring how fast planets appear
      } catch (err) {
        console.warn('3D planet: could not make', e.key, err)
        e.state = 'failed'
        for (const v of this.views) if (v.entry === e) v.onFail()
      }
      this.wake(true)
    }
    this.baking = false
  }

  /** Frees the looks nobody has shown for the longest, beyond the few kept for coming back. */
  private collect() {
    const idle = [...this.looks.values()].filter((e) => e.users <= 0 && e.state === 'ready')
    for (const e of idle) e.unused ||= performance.now()
    idle.sort((a, b) => a.unused - b.unused)
    while (idle.length > this.keep) {
      const e = idle.shift()!
      this.scene.remove(e.body!.group)
      e.body!.dispose()
      e.maps!.dispose()
      this.looks.delete(e.key)
    }
  }

  private lost = (ev: Event) => {
    ev.preventDefault()
    this.broken = true
    cancelAnimationFrame(this.raf)
    for (const v of this.views) v.onFail()
  }

  /** Draws again soon; `force` draws even planets that are still (a new look, a resize). */
  wake = (force: boolean | Event = false) => {
    if (force === true) for (const v of this.views) v.drawn = false
    if (this.raf || this.broken || document.hidden) return
    this.raf = requestAnimationFrame(this.loop)
  }

  private loop = (now: number) => {
    this.raf = 0
    if (document.hidden || this.broken) return
    const light = this.light()
    const speed = light && !this.lightFps ? 0 : this.speed()
    const moving = speed > 0
    // a still scene: draw what hasn't been drawn, then stop
    if (moving) {
      this.raf = requestAnimationFrame(this.loop)
      const held = this.held()
      if (held || this.baking) this.pace.reset()
      else if (light && this.pace.tooSlow(now, 34)) this.lightFps = this.lightFps > 10 ? 10 : 0
      if (held || now - this.last < 1000 / (light ? this.lightFps || 1 : 30) - 2) return
    }
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) * speed : 0
    this.last = moving ? now : 0
    this.frameNo++
    for (const v of this.views) {
      const e = v.entry
      if (e.state !== 'ready' || !v.visible || (v.drawn && (!moving || (v.surface && light)))) continue
      if (e.ticked !== this.frameNo) {
        e.body!.tick(dt, 1)
        e.ticked = this.frameNo
      }
      this.draw(v)
    }
  }

  private draw(v: View) {
    const body = v.entry.body!
    // Copying a picture out costs as much as the whole hidden canvas is big. In light mode a wide
    // backdrop is drawn once, so go back to a small canvas for the planets after it.
    if (this.shrink && !v.surface) this.sideW = this.sideH = 0
    this.shrink = !!v.surface && this.light()
    if (v.w > this.sideW || v.h > this.sideH) {
      this.sideW = Math.max(this.sideW, v.w)
      this.sideH = Math.max(this.sideH, v.h)
      this.renderer.setSize(this.sideW, this.sideH, false)
    }
    const t = Math.tan(((this.camera.fov / 2) * Math.PI) / 180)
    if (v.surface) {
      // just above the planet, looking out over the curve of its surface: the horizon about a
      // third of the way down, space above it, the ground filling the rest
      this.camera.aspect = v.w / v.h
      this.camera.position.set(0, 0.62, 1.12)
      this.camera.lookAt(0, 1.18, -0.8)
    } else {
      // the disc fills `size` of the box, or less when rings or structures reach further out
      const k = Math.min((v.size * v.unit) / v.w, 0.98 / body.extent) * t
      this.camera.aspect = 1
      this.camera.position.set(0, 0.12, 1).normalize().multiplyScalar(1 / Math.sin(Math.atan(k)))
      this.camera.lookAt(0, 0, 0)
    }
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    const r = this.renderer
    r.setViewport(0, 0, v.w, v.h)
    r.setScissor(0, 0, v.w, v.h)
    r.setScissorTest(true)
    r.clear()
    body.group.visible = true
    body.frame(this.camera, this.sunDir, this.sun.intensity)
    r.render(this.scene, this.camera)
    body.group.visible = false
    // the corner drawn is the bottom-left in WebGL, which is the bottom of the canvas picture
    v.ctx.clearRect(0, 0, v.w, v.h)
    v.ctx.drawImage(this.gl, 0, this.sideH - v.h, v.w, v.h, 0, 0, v.w, v.h)
    if (v.pixel) pixelate(v.ctx, v.w, v.h)
    v.drawn = true
    if (!v.announced) {
      v.announced = true
      v.onReady()
    }
  }
}

let pool: Pool | null = null

/** The renderer if there is one already (making it takes a moment: see Planet3DCanvas). */
export const livePool = () => (pool && !pool.broken ? pool : null)

/** The app's one 3D planet renderer, made on first use. */
export function planetPool(quality: Quality) {
  if (!pool || pool.broken) pool = new Pool(quality)
  return pool
}
