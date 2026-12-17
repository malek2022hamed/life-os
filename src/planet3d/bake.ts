// Runs the bake shader into render targets: the planet's textures are made on the device's GPU,
// so nothing is downloaded and every look works offline. The heavy height pass is drawn in strips
// over several frames, so a slow phone GPU never stalls long enough to lose the WebGL context.
import {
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
import { latLonToVec, type PlanetPreset, type Stop, type Storm } from './presets'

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

function seedVec(seed: number) {
  // a fixed far-away offset per seed, so each seed samples a different part of the noise
  return new Vector3(((seed * 127.1) % 211) - 105, ((seed * 311.7) % 197) - 98, ((seed * 74.7) % 223) - 111)
}

export class PlanetBaker {
  private scene = new Scene()
  private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private mat: RawShaderMaterial
  private renderer: WebGLRenderer
  private anisotropy: number

  constructor(renderer: WebGLRenderer, anisotropy = 4) {
    this.renderer = renderer
    this.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy())
    this.mat = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: BAKE_VERT,
      fragmentShader: BAKE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uSize: { value: new Vector2() },
        uMode: { value: 0 },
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
      },
    })
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.mat))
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
    const u = this.mat.uniforms
    u.uMode.value = mode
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
    const u = this.mat.uniforms
    u.uSeed.value.copy(seedVec(p.seed))
    u.uKind.value = p.kind === 'gas' ? 1 : 0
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

  /** Bakes every map the preset needs, at `width` x `width/2`. */
  async bake(p: PlanetPreset, width: number, seed = p.seed): Promise<PlanetMaps> {
    const t0 = performance.now()
    const w = width, h = width / 2
    this.load({ ...p, seed })
    const height = this.target(w, h, false, false)
    // strips of rows, one strip per frame
    const rows = w >= 2048 ? 128 : w >= 1024 ? 128 : 256
    for (let y = 0; y < h; y += rows) {
      this.draw(height, 0, [y, Math.min(rows, h - y)])
      if (y + rows < h) await nextFrame()
    }
    this.mat.uniforms.uHeight.value = height.texture
    const albedo = this.target(w, h, true, true)
    const normal = this.target(w, h, false, true)
    const orm = this.target(w, h, false, true)
    this.draw(albedo, 1)
    await nextFrame()
    this.draw(normal, 2)
    this.draw(orm, 3)
    let emissive: WebGLRenderTarget | null = null
    if (p.kind === 'terrain' && ((p.cracks?.glow ?? 0) > 0 || (p.lights?.amount ?? 0) > 0)) {
      emissive = this.target(w, h, true, true)
      this.draw(emissive, 4)
    }
    let clouds: WebGLRenderTarget | null = null
    if (p.kind === 'terrain' && p.clouds) {
      const u = this.mat.uniforms
      u.uCloudCover.value = p.clouds.coverage
      u.uCloudScale.value = p.clouds.scale
      await nextFrame()
      clouds = this.target(w, h, false, true)
      // cloud strips too: the cloud noise is nearly as heavy as the terrain
      for (let y = 0; y < h; y += rows * 2) {
        this.draw(clouds, 5, [y, Math.min(rows * 2, h - y)])
        if (y + rows * 2 < h) await nextFrame()
      }
    }
    height.dispose()
    this.mat.uniforms.uHeight.value = null
    const targets = [albedo, normal, orm, emissive, clouds].filter((t): t is WebGLRenderTarget => !!t)
    return {
      albedo: albedo.texture,
      normal: normal.texture,
      orm: orm.texture,
      emissive: emissive?.texture ?? null,
      clouds: clouds?.texture ?? null,
      size: [w, h],
      bytes: Math.round(targets.length * w * h * 4 * (4 / 3)),
      ms: Math.round(performance.now() - t0),
      dispose: () => targets.forEach((t) => t.dispose()),
    }
  }

  /** The faint nebula behind the stars. */
  bakeNebula(width = 1024, seed = 4): WebGLRenderTarget {
    const rt = this.target(width, width / 2, true, true)
    this.mat.uniforms.uSeed.value.copy(seedVec(seed))
    this.draw(rt, 6)
    return rt
  }

  dispose() {
    this.mat.dispose()
    this.scene.traverse((o) => (o as Mesh).geometry?.dispose())
  }
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
