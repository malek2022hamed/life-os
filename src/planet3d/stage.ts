// The 3D scene around one planet: renderer, camera with orbit controls, the sun, stars and a faint
// nebula. It draws only when something changes or moves: with rotation off and nobody touching
// it, it stops drawing altogether; off screen or in a background tab it stops too.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { PlanetBaker, type PlanetMaps } from './bake'
import { DEFAULT_LOOK, PlanetBody, type Look } from './body'
import { EnvSky } from './env'
import { PRESETS, QUALITY, type PlanetPreset, type PresetId, type Quality } from './presets'
import type { DrawStyle } from './style'
import { quietShaders } from './warm'
import { getPlanet } from './registry'

export type StageSettings = Look & {
  preset: PresetId
  seed: number
  quality: Quality
  /** Texture width; 0 = the quality's own. */
  tex: 0 | 512 | 1024 | 2048
  sunAzimuth: number
  sunElevation: number
  sunIntensity: number
  exposure: number
  nightFill: number
  rotation: number
  stars: boolean
  fpsCap: 0 | 30 | 60
}

export type StageStats = {
  fps: number
  /** CPU time spent issuing a frame, ms (the GPU work runs after it). */
  cpuMs: number
  bakeMs: number
  drawCalls: number
  triangles: number
  textureMB: number
  texSize: string
  dpr: number
  lod: number
  drawing: boolean
}

const STAR_VERT = /* glsl */ `
attribute float size;
attribute vec3 tint;
attribute float phase;
uniform float uTime;
uniform float uDpr;
varying vec3 vTint;
void main() {
  vTint = tint * (0.82 + 0.18 * sin(uTime * (0.6 + phase) + phase * 40.0));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uDpr;
  gl_Position = projectionMatrix * mv;
}
`
const STAR_FRAG = /* glsl */ `
varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  gl_FragColor = vec4(vTint * a * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

export class WebGLUnavailable extends Error {}

export class PlanetStage {
  readonly renderer: WebGLRenderer
  readonly canvas: HTMLCanvasElement
  private scene = new Scene()
  private camera = new PerspectiveCamera(32, 1, 0.05, 400)
  private controls: OrbitControls
  private sun = new DirectionalLight(0xffffff, 3)
  private fill = new HemisphereLight(0x8aa4ff, 0x000000, 0.02)
  private baker: PlanetBaker
  private body: PlanetBody | null = null
  private maps: PlanetMaps | null = null
  private stars: Points<BufferGeometry, ShaderMaterial> | null = null
  private nebula: WebGLRenderTarget | null = null
  private env: EnvSky | null = null
  private preset: PlanetPreset = PRESETS.earthlike
  private sunDir = new Vector3()
  private s: StageSettings
  private running = false
  private visible = true
  private interacting = false
  private dirty = true
  private last = 0
  private lastDraw = 0
  private frames: number[] = []
  private cpu = 0
  private bakeMs = 0
  private bakeId = 0
  private ro: ResizeObserver
  private io: IntersectionObserver
  private reduced: boolean
  private framed = true
  private paused = false
  /** Screen space covered by panels on the right (positive) or left (negative), in CSS pixels. */
  private inset = 0
  onStats?: (s: StageStats) => void
  onBake?: (state: 'start' | 'done', ms?: number) => void
  onLost?: () => void

  private readonly pixel: number
  private readonly style: DrawStyle

  constructor(host: HTMLElement, settings: StageSettings, opts: { reducedMotion: boolean; pixel?: number; style?: DrawStyle }) {
    this.style = opts.style ?? 'plain'
    this.s = { ...settings }
    this.reduced = opts.reducedMotion
    this.pixel = opts.pixel ?? 0
    this.canvas = document.createElement('canvas')
    this.canvas.className = this.pixel ? 'planet-canvas pixelated' : 'planet-canvas'
    host.appendChild(this.canvas)
    try {
      this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    } catch (e) {
      this.canvas.remove()
      throw new WebGLUnavailable(String(e))
    }
    if (!this.renderer.capabilities.isWebGL2) {
      this.renderer.dispose()
      this.canvas.remove()
      throw new WebGLUnavailable('WebGL 2 is not available')
    }
    const r = this.renderer
    quietShaders(r)
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = ACESFilmicToneMapping
    r.setClearColor(0x000000)
    // shadows only from the structures (rings, monoliths, islands…) onto the surface and each other;
    // the planet's own shadow on them is worked out exactly in their shaders
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.012

    this.controls = new OrbitControls(this.camera, this.canvas)
    Object.assign(this.controls, {
      enableDamping: !this.reduced,
      dampingFactor: 0.08,
      enablePan: false,
      minDistance: 1.32,
      maxDistance: 10,
      rotateSpeed: 0.55,
      zoomSpeed: 0.7,
    })
    this.controls.addEventListener('start', () => ((this.interacting = true), (this.framed = false), this.wake()))
    this.controls.addEventListener('end', () => ((this.interacting = false), this.wake()))
    this.controls.addEventListener('change', () => this.wake())

    this.scene.add(this.sun, this.sun.target, this.fill)
    this.baker = new PlanetBaker(r, QUALITY[this.s.quality].anisotropy)

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.io = new IntersectionObserver(([e]) => ((this.visible = e.isIntersecting), this.wake()))
    this.io.observe(this.canvas)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.canvas.addEventListener('webglcontextlost', this.onLost_)
    this.resize()
    this.buildBackdrop()
    this.apply(this.s, true)
  }

  private onVisibility = () => this.wake()
  private onLost_ = (e: Event) => {
    e.preventDefault()
    this.stop()
    this.onLost?.()
  }

  get settings() {
    return { ...this.s }
  }

  private resize() {
    const host = this.canvas.parentElement!
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h) return
    // pixel art (the Pixel theme): one canvas pixel per art pixel, shown with hard square pixels
    this.renderer.setPixelRatio(this.pixel ? 1 / this.pixel : Math.min(devicePixelRatio || 1, QUALITY[this.s.quality].dpr))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // keep the planet centred in the part of the screen the panels leave free
    const side = Math.abs(this.inset) < w * 0.5 ? this.inset : 0
    if (side) this.camera.setViewOffset(w, h, side / 2, 0, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
    if (this.framed) this.frameView()
    if (this.stars) this.stars.material.uniforms.uDpr.value = this.renderer.getPixelRatio()
    this.body?.setDpr(Math.max(this.renderer.getPixelRatio(), this.pixel ? 1 : 0))
    this.wake()
  }

  private buildBackdrop() {
    const q = QUALITY[this.s.quality]
    if (this.stars) {
      this.scene.remove(this.stars)
      this.stars.geometry.dispose()
      this.stars.material.dispose()
    }
    const rand = rng(42)
    const n = q.stars
    const pos: number[] = [], size: number[] = [], tint: number[] = [], phase: number[] = []
    const temps = ['#9db4ff', '#cad7ff', '#f8f7ff', '#fff4e8', '#ffd2a1', '#ffb56c']
    for (let i = 0; i < n; i++) {
      const z = rand() * 2 - 1, a = rand() * Math.PI * 2, rr = Math.sqrt(1 - z * z)
      pos.push(rr * Math.cos(a) * 150, z * 150, rr * Math.sin(a) * 150)
      const big = rand() ** 9
      size.push(1.1 + big * 3.2)
      const c = new Color(temps[Math.floor(rand() ** 1.6 * temps.length)])
      const b = 0.25 + 1.6 * rand() ** 3 + big * 1.5
      tint.push(c.r * b, c.g * b, c.b * b)
      phase.push(rand())
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('size', new Float32BufferAttribute(size, 1))
    g.setAttribute('tint', new Float32BufferAttribute(tint, 3))
    g.setAttribute('phase', new Float32BufferAttribute(phase, 1))
    this.stars = new Points(
      g,
      new ShaderMaterial({
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        uniforms: { uTime: { value: 0 }, uDpr: { value: this.renderer.getPixelRatio() } },
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    )
    this.stars.renderOrder = -1
    this.scene.add(this.stars)
    if (!this.nebula) {
      this.nebula = this.baker.bakeNebula(q.tex >= 2048 ? 2048 : 1024)
      const sky = new Mesh(new SphereGeometry(200, 48, 24), new MeshBasicMaterial({ map: this.nebula.texture, side: BackSide, depthWrite: false }))
      sky.renderOrder = -2
      this.scene.add(sky)
    }
  }

  /** Applies new settings; rebakes only when the planet itself changed. */
  apply(next: Partial<StageSettings>, force = false) {
    const prev = this.s
    this.s = { ...this.s, ...next }
    const s = this.s
    const rebake = force || s.preset !== prev.preset || s.seed !== prev.seed || s.tex !== prev.tex || s.quality !== prev.quality
    if (s.quality !== prev.quality) {
      this.resize()
      this.buildBackdrop()
    }
    const el = (s.sunElevation * Math.PI) / 180, az = (s.sunAzimuth * Math.PI) / 180
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize()
    this.sun.position.copy(this.sunDir).multiplyScalar(10)
    this.sun.intensity = s.sunIntensity
    this.fill.intensity = s.nightFill
    this.renderer.toneMappingExposure = s.exposure
    if (this.stars) this.stars.visible = s.stars
    if (rebake) void this.rebake()
    else {
      this.body?.setLook(s)
      this.updateEnv()
    }
    this.wake()
  }

  /** Reflections for metal, glass and mirror surfaces: a dim sky with the sun in it. */
  private updateEnv() {
    const p = this.preset
    const wants = (p.material?.reflections ?? 0) > 0 || (p.structures?.length ?? 0) > 0
    if (!wants) {
      this.scene.environment = null
      return
    }
    this.env ??= new EnvSky(this.renderer)
    this.scene.environment = this.env.update(this.sunDir, this.sun.color, new Color(p.atmosphere.color))
  }

  private async rebake() {
    const id = ++this.bakeId
    const s = this.s
    const q = QUALITY[s.quality]
    const preset = getPlanet(s.preset)
    this.onBake?.('start')
    const maps = await this.baker.bake(preset, s.tex || q.tex, s.seed, !!s.tex)
    if (id !== this.bakeId) return maps.dispose()
    const body = new PlanetBody(preset, q.segments, q.detail, this.style)
    body.setMaps(maps)
    body.setLook(s)
    body.setDpr(this.renderer.getPixelRatio())
    this.preset = preset
    this.sun.color.set(preset.sun?.color ?? '#ffffff')
    this.updateEnv()
    // a shadow map just big enough for everything around the planet
    const ext = body.extent
    this.sun.castShadow = body.castsShadows && q.shadow > 0
    if (this.sun.castShadow) {
      const c = this.sun.shadow.camera
      c.left = c.bottom = -ext * 1.05
      c.right = c.top = ext * 1.05
      c.near = 10 - ext * 1.2
      c.far = 10 + ext * 1.2
      c.updateProjectionMatrix()
      if (this.sun.shadow.mapSize.x !== q.shadow) {
        this.sun.shadow.mapSize.set(q.shadow, q.shadow)
        this.sun.shadow.map?.dispose()
        this.sun.shadow.map = null
      }
    }
    if (this.body) {
      this.scene.remove(this.body.group)
      this.body.dispose()
    }
    this.maps?.dispose()
    this.body = body
    this.maps = maps
    this.bakeMs = maps.ms
    this.scene.add(body.group)
    if (this.framed) this.frameView()
    this.onBake?.('done', maps.ms)
    this.wake()
  }

  /**
   * Distance at which the planet fills about three quarters of the free screen; with rings, crowns
   * or arches around it, the whole system fits instead.
   */
  private fitDistance() {
    const w = this.canvas.clientWidth - Math.abs(this.inset), h = this.canvas.clientHeight
    const v = ((this.camera.fov / 2) * Math.PI) / 180
    const hh = Math.atan(Math.tan(v) * (w / Math.max(h, 1)))
    const ext = this.body?.extent ?? 1.04
    const big = ext > 1.25
    const a = Math.atan((big ? 0.9 : w < h ? 0.74 : 0.7) * Math.tan(Math.min(v, hh)))
    return (big ? ext : 1) / Math.sin(a)
  }

  private frameView() {
    const d = this.fitDistance()
    this.camera.position.set(0, 0.095, 1).normalize().multiplyScalar(d)
    this.controls.target.set(0, 0, 0)
    this.controls.maxDistance = Math.max(10, d * 2.5)
    this.controls.update()
  }

  setInset(px: number) {
    this.inset = px
    this.resize()
  }

  resetView() {
    this.framed = true
    this.frameView()
    this.wake()
  }

  /** Something changed: draw again, and keep drawing while anything moves. */
  wake() {
    this.dirty = true
    if (!this.running) {
      this.running = true
      this.last = performance.now()
      this.renderer.setAnimationLoop(this.loop)
    }
  }

  private stop() {
    this.running = false
    this.renderer.setAnimationLoop(null)
  }

  private get moving() {
    return (!this.reduced && this.s.rotation > 0) || this.interacting
  }

  /** Stops drawing while something covers the scene (a gallery), and resumes after. */
  setPaused(paused: boolean) {
    this.paused = paused
    if (!paused) this.wake()
  }

  private loop = (now: number) => {
    if (!this.visible || document.hidden || this.paused) return this.stop()
    const cap = this.s.fpsCap || QUALITY[this.s.quality].fps
    // a frame budget with 2 ms of slack, so a 60 Hz screen is not halved by timer jitter
    if (!this.interacting && cap < 60 && now - this.lastDraw < 1000 / cap - 2) return
    const dt = Math.min((now - this.last) / 1000, 0.1)
    this.last = now
    const damping = this.controls.update()
    if (this.body && !this.reduced) this.body.tick(dt, this.s.rotation)
    if (this.stars && !this.reduced) this.stars.material.uniforms.uTime.value = now / 1000
    const t0 = performance.now()
    if (this.body) this.body.frame(this.camera, this.sunDir, this.s.sunIntensity)
    this.renderer.render(this.scene, this.camera)
    this.cpu = this.cpu * 0.9 + (performance.now() - t0) * 0.1
    this.frames.push(now)
    this.lastDraw = now
    while (this.frames.length && now - this.frames[0] > 1000) this.frames.shift()
    this.dirty = false
    if (this.frames.length % 15 === 0) this.emitStats()
    if (!this.moving && !damping && !this.dirty) {
      this.emitStats(false)
      this.stop()
    }
  }

  private emitStats(drawing = true) {
    const info = this.renderer.info
    this.onStats?.({
      fps: drawing ? this.frames.length : 0,
      cpuMs: Math.round(this.cpu * 100) / 100,
      bakeMs: this.bakeMs,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      textureMB: Math.round(((this.maps?.bytes ?? 0) + (this.nebula ? this.nebula.width * this.nebula.height * 4 * (4 / 3) : 0)) / 1e5) / 10,
      texSize: this.maps ? `${this.maps.size[0]}×${this.maps.size[1]}` : '…',
      dpr: this.renderer.getPixelRatio(),
      lod: this.body?.levelIndex ?? 0,
      drawing,
    })
  }

  /**
   * Draws as fast as allowed for `ms` and reports frame times. Each frame waits for the GPU
   * (readPixels of one pixel), so the numbers include the GPU's work, not just the CPU's.
   */
  async benchmark(ms = 4000): Promise<{ frames: number; avg: number; p95: number; fps: number }> {
    this.stop()
    const gl = this.renderer.getContext()
    const px = new Uint8Array(4)
    const times: number[] = []
    const end = performance.now() + ms
    let prev = performance.now()
    while (performance.now() < end) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()))
      const now = performance.now()
      if (this.body) {
        this.body.tick((now - prev) / 1000, Math.max(this.s.rotation, 1))
        this.body.frame(this.camera, this.sunDir, this.s.sunIntensity)
      }
      const t0 = performance.now()
      this.renderer.render(this.scene, this.camera)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      times.push(performance.now() - t0)
      prev = now
    }
    times.sort((a, b) => a - b)
    const avg = times.reduce((a, b) => a + b, 0) / times.length
    this.wake()
    return {
      frames: times.length,
      avg: Math.round(avg * 100) / 100,
      p95: Math.round(times[Math.floor(times.length * 0.95)] * 100) / 100,
      fps: Math.round((times.length / ms) * 1000),
    }
  }

  dispose() {
    this.stop()
    this.ro.disconnect()
    this.io.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.canvas.removeEventListener('webglcontextlost', this.onLost_)
    this.controls.dispose()
    this.body?.dispose()
    this.maps?.dispose()
    this.nebula?.dispose()
    this.env?.dispose()
    this.baker.dispose()
    this.renderer.dispose()
    this.canvas.remove()
  }
}

export const DEFAULT_SETTINGS: StageSettings = {
  ...DEFAULT_LOOK,
  preset: 'earthlike',
  seed: PRESETS.earthlike.seed,
  quality: 'high',
  tex: 0,
  sunAzimuth: -72,
  sunElevation: 10,
  sunIntensity: 3.2,
  exposure: 1,
  nightFill: 0.02,
  rotation: 1,
  stars: true,
  fpsCap: 0,
}
