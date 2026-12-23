// Runs the bake shader into render targets: the planet's textures are made on the device's GPU,
// so nothing is downloaded and every look works offline. The heavy height pass is drawn in strips
// over several frames, so a slow phone GPU never stalls long enough to lose the WebGL context.
import {
  type IUniform,
  ClampToEdgeWrapping,
  Color,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three'
import { BAKE_FRAG, BAKE_VERT } from './bake.glsl'
import { glowPeak, latLonToVec, type Accent, type PlanetPreset, type Stop, type Storm } from './presets'
import { loadPrebaked, preloadPrebaked, type MapName } from './prebaked'
import { calm, warm } from './warm'

export type PlanetMaps = {
  albedo: Texture
  normal: Texture
  orm: Texture
  emissive: Texture | null
  clouds: Texture | null
  /** Width x height of each map. */
  size: [number, number]
  /** GPU memory used by the maps, mip levels included, in bytes. */
  bytes: number
  /** How long the bake took, in milliseconds. */
  ms: number
  dispose(): void
}

const lin = (hex: string) => new Color(hex) // three converts sRGB hex to linear working space

function rampUniforms(stops: Stop[]) {
  const cols = Array.from({ length: 6 }, (_, i) => lin(stops[Math.min(i, stops.length - 1)][1]))
  const pos = Array.from({ length: 6 }, (_, i) => stops[Math.min(i, stops.length - 1)][0])
  return { cols, pos, n: Math.min(stops.length, 6) }
}

function stormUniforms(storms: Storm[] = []) {
  const a = Array.from({ length: 4 }, () => new Vector4())
  const b = Array.from({ length: 4 }, () => new Vector4(1, 1, 1, 0))
  storms.slice(0, 4).forEach((s, i) => {
    a[i].set(...latLonToVec(s.lat, s.lon), s.size)
    const c = lin(s.color ?? '#ffffff')
    b[i].set(c.r, c.g, c.b, s.spin)
  })
  return { a, b, n: Math.min(storms.length, 4) }
}

const PATTERNS: Accent['pattern'][] = ['veins', 'cells', 'spots', 'rings', 'swirls', 'strata', 'grid', 'cap']
const WHERE = ['all', 'land', 'sea', 'low', 'high'] as const

/** True when the preset's surface gives off light anywhere. */
export function hasEmissive(p: PlanetPreset) {
  return glowPeak(p) > 0
}

function seedVec(seed: number) {
  // a fixed far-away offset per seed, so each seed samples a different part of the noise
  return new Vector3(((seed * 127.1) % 211) - 105, ((seed * 311.7) % 197) - 98, ((seed * 74.7) % 223) - 111)
}

/** Compile in only what this planet uses (see the note in bake.glsl.ts). */
function featuresOf(p: PlanetPreset): Record<string, string | number> {
  const acc = p.kind === 'terrain' ? (p.accents ?? []) : []
  const fn = (a?: Accent) => 'p' + (a ? a.pattern[0].toUpperCase() + a.pattern.slice(1) : 'Cap')
  return {
    ACC0_FN: fn(acc[0]),
    ACC1_FN: fn(acc[1]),
    CRATERS: p.kind === 'terrain' && p.craters > 0 ? 1 : 0,
    CRACKS: p.kind === 'terrain' && (p.cracks?.width ?? 0) > 0 ? 1 : 0,
  }
}

export class PlanetBaker {
  private scene = new Scene()
  private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  /** One program per pass and, for the passes that differ, per planet's features: see matFor. */
  private mats = new Map<string, RawShaderMaterial>()
  private uniforms: Record<string, IUniform>
  private mesh: Mesh
  private features: Record<string, string | number> = {}
  private renderer: WebGLRenderer
  private anisotropy: number

  constructor(renderer: WebGLRenderer, anisotropy = 4) {
    this.renderer = renderer
    this.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy())
    this.uniforms = {
        uSize: { value: new Vector2() },
        uZero: { value: 0 },
        uKind: { value: 0 },
        uSeed: { value: new Vector3() },
        uHeight: { value: null },
        uScale: { value: 1 }, uWarp: { value: 0 }, uRidge: { value: 0 }, uDetail: { value: 0 }, uCraters: { value: 0 },
        uSea: { value: 0 }, uDunes: { value: 0 }, uRelief: { value: 0.02 },
        uCrackScale: { value: 1 }, uCrackWidth: { value: 0 }, uCrackGlow: { value: 0 }, uCrackStyle: { value: 0 },
        uCrackColor: { value: new Color() }, uDeep: { value: new Color() }, uShallow: { value: new Color() }, uIce: { value: new Color() },
        uIceFrom: { value: 2 },
        uRamp: { value: Array.from({ length: 6 }, () => new Color()) }, uRampPos: { value: [0, 0, 0, 0, 0, 0] }, uRampN: { value: 1 },
        uRough: { value: new Vector3(0.9, 0.3, 0.5) },
        uLights: { value: new Color() }, uLightsAmount: { value: 0 },
        uDry: { value: new Color() }, uWet: { value: new Color() }, uBiome: { value: 0 },
        uBandCount: { value: 8 }, uTurb: { value: 0.5 },
        uStormA: { value: Array.from({ length: 4 }, () => new Vector4()) }, uStormB: { value: Array.from({ length: 4 }, () => new Vector4()) }, uStormN: { value: 0 },
        uCloudCover: { value: 0.5 }, uCloudScale: { value: 2 },
        uNebA: { value: lin('#3b4fb0') }, uNebB: { value: lin('#7a3c8c') },
        uMask: { value: null },
        uAccN: { value: 0 },
        uAccType: { value: [0, 0] },
        uAccA: { value: [new Vector4(), new Vector4()] },
        uAccB: { value: [new Vector4(0, -1, -1, 0), new Vector4(0, -1, -1, 0)] },
        uAccCol: { value: [new Color(), new Color()] },
        uAccCol2: { value: [new Color(), new Color()] },
        uPlateTint: { value: 0 },
        uMetal: { value: new Vector2() },
        uCrackGlowRel: { value: 1 }, uLightsRel: { value: 1 }, uGasGlow: { value: 0 },
    }
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.matFor(1))
    this.scene.add(this.mesh)
  }

  /**
   * The program for one pass. Direct3D (Windows) inlines every function call and takes many
   * seconds over one big shader, so each pass gets a program with only its own code; only the
   * mask and height passes depend on the planet's features, the others are built once.
   */
  private matFor(mode: number, f = this.features) {
    const defines: Record<string, string | number> =
      mode === 7 ? { MODE: mode, ACC0_FN: f.ACC0_FN ?? 'pCap', ACC1_FN: f.ACC1_FN ?? 'pCap' }
      : mode === 0 ? { MODE: mode, CRATERS: f.CRATERS ?? 1, CRACKS: f.CRACKS ?? 1 }
      : { MODE: mode }
    const key = JSON.stringify(defines)
    let m = this.mats.get(key)
    if (!m) {
      m = new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: BAKE_VERT,
        fragmentShader: BAKE_FRAG,
        depthTest: false,
        depthWrite: false,
        uniforms: this.uniforms,
        defines,
      })
      this.mats.set(key, m)
    }
    return m
  }

  private target(w: number, h: number, color: boolean, mips: boolean) {
    const rt = new WebGLRenderTarget(w, h, {
      depthBuffer: false,
      generateMipmaps: mips,
      minFilter: mips ? LinearMipmapLinearFilter : NearestFilter,
      magFilter: mips ? LinearFilter : NearestFilter,
      colorSpace: color ? SRGBColorSpace : NoColorSpace,
      wrapS: RepeatWrapping,
      wrapT: ClampToEdgeWrapping,
    })
    rt.texture.anisotropy = mips ? this.anisotropy : 1
    return rt
  }

  private draw(rt: WebGLRenderTarget, mode: number, rows?: [number, number]) {
    const u = this.uniforms
    this.mesh.material = this.matFor(mode)
    u.uSize.value.set(rt.width, rt.height)
    rt.scissorTest = !!rows
    if (rows) rt.scissor.set(0, rows[0], rt.width, rows[1])
    const prev = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(rt)
    this.renderer.render(this.scene, this.cam)
    this.renderer.setRenderTarget(prev)
    rt.scissorTest = false
  }

  private load(p: PlanetPreset) {
    const u = this.uniforms
    u.uSeed.value.copy(seedVec(p.seed))
    u.uKind.value = p.kind === 'gas' ? 1 : 0
    const peak = glowPeak(p) || 1
    const acc = p.kind === 'terrain' ? (p.accents ?? []).slice(0, 2) : []
    u.uAccN.value = acc.length
    u.uAccType.value = [0, 1].map((i) => (acc[i] ? PATTERNS.indexOf(acc[i].pattern) : 0))
    acc.forEach((a, i) => {
      u.uAccA.value[i].set(a.scale, a.width, a.amount, a.relief ?? 0)
      u.uAccB.value[i].set((a.glow ?? 0) / peak, a.roughness ?? -1, a.metalness ?? -1, WHERE.indexOf(a.on ?? 'all'))
      u.uAccCol.value[i] = lin(a.color)
      u.uAccCol2.value[i] = lin(a.color2 ?? a.color)
    })
    u.uPlateTint.value = acc[0]?.pattern === 'cells' ? (acc[0].plateTint ?? 0) : 0
    this.features = featuresOf(p)
    const metal = p.material?.metalness
    u.uMetal.value.set(metal?.land ?? 0, metal?.sea ?? 0)
    u.uCrackGlowRel.value = p.kind === 'terrain' ? (p.cracks?.glow ?? 0) / peak : 0
    u.uLightsRel.value = 1.6 / peak
    u.uGasGlow.value = p.kind === 'gas' && p.glow ? 1 : 0
    if (p.kind === 'gas') {
      const r = rampUniforms(p.bands)
      u.uRamp.value = r.cols; u.uRampPos.value = r.pos; u.uRampN.value = r.n
      u.uBandCount.value = p.bandCount
      u.uTurb.value = p.turbulence
      const s = stormUniforms(p.storms)
      u.uStormA.value = s.a; u.uStormB.value = s.b; u.uStormN.value = s.n
      u.uRough.value.set(p.roughness, p.roughness, p.roughness)
      u.uSea.value = 0; u.uIceFrom.value = 2; u.uCrackWidth.value = 0; u.uCrackGlow.value = 0; u.uLightsAmount.value = 0; u.uBiome.value = 0
      u.uRelief.value = 0.02
      return
    }
    const r = rampUniforms(p.land)
    u.uRamp.value = r.cols; u.uRampPos.value = r.pos; u.uRampN.value = r.n
    u.uScale.value = p.scale; u.uWarp.value = p.warp; u.uRidge.value = p.ridge; u.uDetail.value = p.detail
    u.uCraters.value = p.craters; u.uSea.value = p.sea; u.uDunes.value = p.dunes ?? 0; u.uRelief.value = p.relief
    u.uDeep.value = lin(p.deep ?? '#000000'); u.uShallow.value = lin(p.shallow ?? '#000000')
    u.uIce.value = lin(p.ice?.color ?? '#ffffff'); u.uIceFrom.value = p.ice?.from ?? 2
    u.uCrackWidth.value = p.cracks?.width ?? 0; u.uCrackScale.value = p.cracks?.scale ?? 1
    u.uCrackGlow.value = p.cracks?.glow ?? 0; u.uCrackColor.value = lin(p.cracks?.color ?? '#000000')
    u.uCrackStyle.value = p.cracks?.style === 'lines' ? 1 : 0
    u.uRough.value.set(p.roughness.land, p.roughness.sea, p.roughness.ice)
    u.uLights.value = lin(p.lights?.color ?? '#000000'); u.uLightsAmount.value = p.lights?.amount ?? 0
    u.uBiome.value = p.biomes ? 1 : 0
    u.uDry.value = lin(p.biomes?.dry ?? '#000000'); u.uWet.value = lin(p.biomes?.wet ?? '#000000')
    const s = stormUniforms(p.clouds?.storms)
    u.uStormA.value = s.a; u.uStormB.value = s.b; u.uStormN.value = s.n
  }

  /** Starts getting the shipped maps of a planet that will be baked soon at this size. */
  preload(p: PlanetPreset, width: number) {
    preloadPrebaked(p, width)
  }

  /**
   * Every map the preset needs, at `width` x `width/2`: the shipped ones when the app has them for
   * this look and size (see prebaked.ts), else baked here on the GPU.
   */
  async bake(p: PlanetPreset, width: number, seed = p.seed, exact = false): Promise<PlanetMaps> {
    const t0 = performance.now()
    if (!exact && seed === p.seed) {
      const m = await loadPrebaked(p, width, this.anisotropy)
      if (m) {
        const list = Object.values(m)
        const ready = (m.albedo!.image as ImageBitmap).width
        for (const t of list) {
          if (this.held()) await calm(() => this.held())
          this.renderer.initTexture(t)
          // big ones one a frame: each takes the GPU a few milliseconds
          if (ready > 512) await nextFrame()
        }
        return {
          albedo: m.albedo!,
          normal: m.normal!,
          orm: m.orm!,
          emissive: m.emissive ?? null,
          clouds: m.clouds ?? null,
          size: [ready, ready / 2],
          bytes: Math.round(list.length * ready * (ready / 2) * 4 * (4 / 3)),
          ms: Math.round(performance.now() - t0),
          dispose: () => list.forEach((t) => t.dispose()),
        }
      }
    }
    const { targets, ms } = await this.bakeTargets(p, width, seed)
    const all = Object.values(targets).filter((t): t is WebGLRenderTarget => !!t)
    return {
      albedo: targets.albedo!.texture,
      normal: targets.normal!.texture,
      orm: targets.orm!.texture,
      emissive: targets.emissive?.texture ?? null,
      clouds: targets.clouds?.texture ?? null,
      size: [width, width / 2],
      bytes: Math.round(all.length * width * (width / 2) * 4 * (4 / 3)),
      ms,
      dispose: () => all.forEach((t) => t.dispose()),
    }
  }

  /** Has the driver build this planet's bake programs in the background (see warm.ts). */
  private async warmUp(p: PlanetPreset) {
    const f = featuresOf(p)
    const modes = [0, 1, 2, 3]
    if (p.kind === 'terrain' && p.accents?.length) modes.push(7)
    if (hasEmissive(p)) modes.push(4)
    if (p.kind === 'terrain' && p.clouds) modes.push(5)
    const all = new Scene()
    for (const m of modes) all.add(new Mesh(this.mesh.geometry, this.matFor(m, f)))
    await warm(this.renderer, all, this.cam)
  }

  /** True while a page change is moving: baking rests, so the GPU draws only that. */
  held = () => false
  private async next() {
    await nextFrame()
    if (this.held()) await calm(() => this.held())
  }

  /** One finished map. The largest ones in four parts, a frame each; the mip levels come with the last. */
  private async paint(rt: WebGLRenderTarget, mode: number) {
    const parts = rt.width >= 2048 ? 4 : 1
    const rows = rt.height / parts
    for (let i = 0; i < parts; i++) {
      rt.texture.generateMipmaps = i === parts - 1
      this.draw(rt, mode, parts > 1 ? [i * rows, rows] : undefined)
      if (i < parts - 1) await this.next()
    }
  }

  /** The last bake asked for: they share one set of uniforms, so they take turns. */
  private turn: Promise<unknown> = Promise.resolve()

  /** Bakes the maps on the GPU into render targets (which the caller then owns). */
  bakeTargets(p: PlanetPreset, width: number, seed = p.seed): Promise<{ targets: Partial<Record<MapName, WebGLRenderTarget>>; ms: number }> {
    const mine = this.turn.then(() => this.makeTargets(p, width, seed))
    this.turn = mine.catch(() => {})
    return mine
  }

  private async makeTargets(p: PlanetPreset, width: number, seed: number) {
    const t0 = performance.now()
    const w = width, h = width / 2
    await this.warmUp(p)
    this.load({ ...p, seed })
    // strips of rows, one strip per frame
    const rows = w >= 2048 ? 64 : w >= 1024 ? 128 : 256
    let mask: WebGLRenderTarget | null = null
    if (this.uniforms.uAccN.value > 0) {
      mask = this.target(w, h, false, false)
      for (let y = 0; y < h; y += rows) {
        this.draw(mask, 7, [y, Math.min(rows, h - y)])
        await this.next()
      }
      this.uniforms.uMask.value = mask.texture
    }
    const height = this.target(w, h, false, false)
    for (let y = 0; y < h; y += rows) {
      this.draw(height, 0, [y, Math.min(rows, h - y)])
      if (y + rows < h) await this.next()
    }
    this.uniforms.uHeight.value = height.texture
    const albedo = this.target(w, h, true, true)
    const normal = this.target(w, h, false, true)
    const orm = this.target(w, h, false, true)
    await this.paint(albedo, 1)
    await this.next()
    await this.paint(normal, 2)
    await this.paint(orm, 3)
    let emissive: WebGLRenderTarget | null = null
    if (hasEmissive(p)) {
      emissive = this.target(w, h, true, true)
      await this.paint(emissive, 4)
    }
    let clouds: WebGLRenderTarget | null = null
    if (p.kind === 'terrain' && p.clouds) {
      const u = this.uniforms
      u.uCloudCover.value = p.clouds.coverage
      u.uCloudScale.value = p.clouds.scale
      await this.next()
      clouds = this.target(w, h, false, true)
      // cloud strips too: the cloud noise is nearly as heavy as the terrain
      for (let y = 0; y < h; y += rows * 2) {
        this.draw(clouds, 5, [y, Math.min(rows * 2, h - y)])
        if (y + rows * 2 < h) await this.next()
      }
    }
    height.dispose()
    mask?.dispose()
    this.uniforms.uHeight.value = null
    this.uniforms.uMask.value = null
    const targets: Partial<Record<MapName, WebGLRenderTarget>> = { albedo, normal, orm }
    if (emissive) targets.emissive = emissive
    if (clouds) targets.clouds = clouds
    return { targets, ms: Math.round(performance.now() - t0) }
  }

  /** The faint nebula behind the stars. */
  bakeNebula(width = 1024, seed = 4): WebGLRenderTarget {
    const rt = this.target(width, width / 2, true, true)
    this.uniforms.uSeed.value.copy(seedVec(seed))
    this.draw(rt, 6)
    return rt
  }

  dispose() {
    for (const m of this.mats.values()) m.dispose()
    this.mats.clear()
    this.mesh.geometry.dispose()
    this.scene.traverse((o) => (o as Mesh).geometry?.dispose())
  }
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
