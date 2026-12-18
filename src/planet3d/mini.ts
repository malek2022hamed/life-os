// One small 3D planet for the app's pages: a transparent canvas, a fixed camera, light from the
// upper left (like the 2D planets), no stars and no controls. It draws only while on screen and
// visible, at most 30 times a second, and not at all while motion is held or turned off.
import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three'
import { PlanetBaker, type PlanetMaps } from './bake'
import { DEFAULT_LOOK, PlanetBody } from './body'
import { EnvSky } from './env'
import { QUALITY, type PlanetPreset, type Quality } from './presets'

export type MiniOptions = {
  /** Diameter of the planet's disc in CSS pixels. */
  size: number
  /** The canvas is this many times the disc, to leave room for rings and glow. */
  pad: number
  quality: Quality
  /** Rotation speed (0 = still), read every frame so a preference change applies at once. */
  speed: () => number
  /** True while decorative motion should skip frames (a page transition). */
  held: () => boolean
}

export class MiniPlanet {
  readonly canvas = document.createElement('canvas')
  /** Settles when the planet is drawn for the first time; rejects if it cannot be. */
  readonly ready: Promise<void>
  onLost?: () => void
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.05, 100)
  private sun = new DirectionalLight(0xffffff, 3.2)
  private sunDir = new Vector3(-0.62, 0.48, 0.62).normalize()
  private body: PlanetBody | null = null
  private maps: PlanetMaps | null = null
  private env: EnvSky | null = null
  private baker: PlanetBaker
  private raf = 0
  private last = 0
  private visible = true
  private dead = false
  private io: IntersectionObserver
  private o: MiniOptions

  constructor(preset: PlanetPreset, o: MiniOptions) {
    this.o = o
    const box = Math.round(o.size * o.pad)
    this.canvas.style.width = this.canvas.style.height = `${box}px`
    const r = (this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' }))
    if (!r.capabilities.isWebGL2) {
      r.dispose()
      throw new Error('WebGL 2 is not available')
    }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[o.quality].dpr))
    r.setSize(box, box, false)
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = ACESFilmicToneMapping
    r.setClearColor(0x000000, 0)
    this.sun.position.copy(this.sunDir).multiplyScalar(10)
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0x8aa4ff, 0x000000, 0.05))
    // the disc fills `size` of the `box`: distance for that apparent radius
    const k = (o.size / box) * Math.tan(((this.camera.fov / 2) * Math.PI) / 180)
    this.camera.position.set(0, 0.12, 1).normalize().multiplyScalar(1 / Math.sin(Math.atan(k)))
    this.camera.lookAt(0, 0, 0)
    this.baker = new PlanetBaker(r, Math.min(4, QUALITY[o.quality].anisotropy))
    this.canvas.addEventListener('webglcontextlost', this.lost)
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting
      this.wake()
    })
    this.io.observe(this.canvas)
    document.addEventListener('visibilitychange', this.wake)
    this.ready = this.build(preset)
  }

  private async build(p: PlanetPreset) {
    const px = this.o.size * this.renderer.getPixelRatio()
    // the texture wraps the whole globe; half of it faces the viewer across the disc
    const tex = this.o.quality === 'low' || px < 120 ? 512 : 1024
    const maps = await this.baker.bake(p, tex)
    if (this.dead) return maps.dispose()
    const detail = QUALITY[this.o.quality].detail
    const body = new PlanetBody(p, px > 200 ? [96, 48, 24] : [64, 32, 16], detail)
    body.setMaps(maps)
    body.setLook(DEFAULT_LOOK)
    body.setDpr(this.renderer.getPixelRatio())
    if ((p.material?.reflections ?? 0) > 0 || (p.structures?.length ?? 0) > 0) {
      this.env = new EnvSky(this.renderer)
      this.scene.environment = this.env.update(this.sunDir, this.sun.color, new Color(p.atmosphere.color))
    }
    this.body = body
    this.maps = maps
    this.scene.add(body.group)
    this.draw(0)
  }

  private lost = (e: Event) => {
    e.preventDefault()
    this.stop()
    this.onLost?.()
  }

  private wake = () => {
    if (this.dead || this.raf || !this.body) return
    if (!this.visible || document.hidden) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  private stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private loop = (now: number) => {
    this.raf = 0
    if (!this.visible || document.hidden || this.dead) return
    const speed = this.o.speed()
    if (speed <= 0) return this.draw(0) // still: one frame, then nothing until something changes
    this.raf = requestAnimationFrame(this.loop)
    if (this.o.held() || now - this.last < 1000 / 30 - 2) return
    this.draw(Math.min((now - this.last) / 1000, 0.1) * speed)
    this.last = now
  }

  private draw(dt: number) {
    if (!this.body) return
    this.body.tick(dt, 1)
    this.body.frame(this.camera, this.sunDir, this.sun.intensity)
    this.renderer.render(this.scene, this.camera)
  }

  /** Call after the speed changes from 0, so a still planet starts turning. */
  refresh() {
    this.wake()
  }

  dispose() {
    this.dead = true
    this.stop()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.wake)
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    if (this.body) {
      this.scene.remove(this.body.group)
      this.body.dispose()
    }
    this.maps?.dispose()
    this.env?.dispose()
    this.baker.dispose()
    this.renderer.dispose()
    // let the browser take the context back now rather than at garbage collection
    this.renderer.forceContextLoss()
  }
}
