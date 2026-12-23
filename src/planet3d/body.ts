// One planet: a physically based surface (three.js MeshPhysicalMaterial with the baked maps), a
// cloud shell, an atmosphere shell whose glow comes from the light's angle, so it brightens on the
// day side and fades through the terminator instead of ringing the whole disc evenly, and whatever
// stands on it or circles it (structures.ts).
import {
  AdditiveBlending,
  BackSide,
  Color,
  Group,
  LOD,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  type Camera,
} from 'three'
import type { PlanetMaps } from './bake'
import { GLASS_FRAG_PARS, GLASS_VERT, GLASS_VERT_PARS, glassFrag } from './glass'
import { glowPeak, type PlanetPreset } from './presets'
import { buildStructure, cavityHole, type Built, type Shared } from './structures'

export type Look = {
  normalScale: number
  roughness: number
  emissive: number
  atmosphere: number
  haze: number
  clouds: number
  cloudShadow: number
}

export const DEFAULT_LOOK: Look = { normalScale: 1, roughness: 1, emissive: 1, atmosphere: 1, haze: 1, clouds: 1, cloudShadow: 0.45 }

const ATM_VERT = /* glsl */ `
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`

// For each pixel of the shell: where the view ray passes closest to the planet's centre, how far
// above the surface that is (b), and whether that point is in sunlight. Density falls off
// exponentially with height, as a real atmosphere's does.
const ATM_FRAG = /* glsl */ `
uniform vec3 uCenter;      // planet centre, view space
uniform float uRadius;
uniform float uTop;        // shell radius / planet radius
uniform vec3 uSun;         // direction to the sun, view space
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uStrength;
uniform float uSunPower;
varying vec3 vView;
void main() {
  vec3 d = normalize(vView);
  float t = dot(uCenter, d);
  vec3 q = d * t - uCenter;
  float b = length(q) / uRadius;               // 1 at the surface, uTop at the shell edge
  float alt = clamp((b - 1.0) / (uTop - 1.0), 0.0, 1.0);
  float density = exp(-alt * 4.2) * (1.0 - smoothstep(0.85, 1.0, alt));
  float mu = dot(normalize(q), uSun);
  float lit = smoothstep(-0.32, 0.45, mu);
  vec3 base = mix(uColor, uColor2, smoothstep(0.05, 0.8, alt));  // layered haze: one colour low, another high
  vec3 warm = base * vec3(1.6, 0.75, 0.45);
  vec3 col = mix(warm, base, smoothstep(-0.1, 0.45, mu));
  gl_FragColor = vec4(col * density * lit * uStrength * uSunPower, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export class PlanetBody {
  readonly group = new Group()
  readonly spin = new Group()
  readonly surface: MeshPhysicalMaterial
  private lod = new LOD()
  private built: Built[] = []
  private detail: number
  private cloudMesh: Mesh<SphereGeometry, MeshStandardMaterial> | null = null
  private atm: Mesh<SphereGeometry, ShaderMaterial>
  private shared = {
    uSun: { value: new Vector3(1, 0, 0) },
    uAtmColor: { value: new Color() },
    uHaze: { value: 0.6 },
    uSunPower: { value: 3 },
    uNightOnly: { value: 0 },
    uCloudMap: { value: null as PlanetMaps['clouds'] },
    uCloudShadow: { value: 0 },
    uCloudShift: { value: 0 },
    uPlanetC: { value: new Vector3() },
    uHoleV: { value: new Vector4(0, 1, 0, 2) },
    uHoleObj: { value: new Vector4(0, 1, 0, 2) },
    uTime: { value: 0 },
    uDpr: { value: 1 },
    uCloudAmount: { value: 0 },
    uCloudColor: { value: new Color('#ffffff') },
    uGlassTurn: { value: 0 },
  }
  private preset: PlanetPreset
  private glass: boolean
  private look: Look = { ...DEFAULT_LOOK }
  private turn = 0
  private cloudTurn = 0

  /** `detail` scales how many pieces the structures get: 1 on high quality, less on weaker devices.
   *  `glass` puts the planet inside a ball of clear glass (the Liquid Glass theme, see glass.ts). */
  constructor(preset: PlanetPreset, segments: [number, number, number], detail = 1, glass = false) {
    this.preset = preset
    this.glass = glass
    // the window of light sits a little differently on each planet
    this.shared.uGlassTurn.value = (((preset.seed * 37) % 100) / 100 - 0.5) * 0.5
    this.detail = detail
    const ms = preset.material ?? {}
    this.surface = new MeshPhysicalMaterial({
      transparent: glass,
      metalness: 0,
      roughness: 1,
      iridescence: ms.iridescence ?? 0,
      iridescenceIOR: 1.45,
      iridescenceThicknessMinimum: 180,
      iridescenceThicknessMaximum: 720,
      sheen: ms.sheen ?? 0,
      sheenColor: new Color(ms.sheenColor ?? '#ffffff'),
      sheenRoughness: 0.55,
      envMapIntensity: ms.reflections ?? 0,
    })
    const hole = preset.structures?.some((x) => x.type === 'cavity')
    this.surface.customProgramCacheKey = () => (hole ? 'planet-hole' : 'planet') + (glass ? '-glass' : '')
    this.surface.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.shared)
      if (hole)
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;')
      if (glass)
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>${GLASS_VERT_PARS}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>${GLASS_VERT}`)
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uSun; uniform vec3 uAtmColor; uniform float uHaze; uniform float uSunPower; uniform float uNightOnly;
uniform sampler2D uCloudMap; uniform float uCloudShadow; uniform float uCloudShift; uniform vec4 uHoleObj;
${hole ? 'varying vec3 vObjP;' : ''}${glass ? GLASS_FRAG_PARS : ''}`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
${hole ? `// the cavity: no crust where the surface faces the opening; a ragged rim from the terrain
  if (dot(normalize(vObjP), uHoleObj.xyz) > uHoleObj.w + 0.012 * (diffuseColor.g - 0.2)) discard;` : ''}
#ifdef USE_MAP
  // shadows of the clouds, which turn a little faster than the ground
  diffuseColor.rgb *= 1.0 - uCloudShadow * texture2D(uCloudMap, vMapUv + vec2(uCloudShift, 0.0)).g;
#endif`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  {
    float sd = dot(normalize(vNormal), uSun);
    totalEmissiveRadiance *= mix(1.0, smoothstep(0.08, -0.22, sd), uNightOnly);
  }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
    // the air seen edge-on over the lit limb, warmer near the terminator
    vec3 nG = normalize(vNormal);
    float sd = dot(nG, uSun);
    float rim = pow(1.0 - max(dot(nG, normalize(vViewPosition)), 0.0), 4.5);
    vec3 col = mix(uAtmColor * vec3(1.5, 0.7, 0.45), uAtmColor, smoothstep(-0.05, 0.4, sd));
    // twilight: light scattered past the terminator, softening the line between day and night
    outgoingLight += diffuseColor.rgb * col * uSunPower * uHaze * 0.09 * smoothstep(-0.28, 0.0, sd) * (1.0 - smoothstep(0.0, 0.3, sd));
    outgoingLight = mix(outgoingLight, col * uSunPower * 0.32, clamp(rim * smoothstep(-0.25, 0.5, sd) * uHaze * 0.85, 0.0, 0.85));
  }
${glass ? glassFrag(!hole) : ''}
#include <opaque_fragment>`,
        )
    }
    segments.forEach((seg, i) => {
      const m = new Mesh(new SphereGeometry(1, seg, Math.round(seg / 2)), this.surface)
      m.receiveShadow = true
      this.lod.addLevel(m, [0, 6, 12][i])
    })
    if (preset.stretch) this.lod.scale.set(...preset.stretch)
    this.spin.add(this.lod)
    this.group.add(this.spin)

    this.atm = new Mesh(
      new SphereGeometry(1, 96, 48),
      new ShaderMaterial({
        vertexShader: ATM_VERT,
        fragmentShader: ATM_FRAG,
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uCenter: { value: new Vector3() },
          uRadius: { value: 1 },
          uTop: { value: 1.04 },
          uSun: this.shared.uSun,
          uColor: { value: new Color() },
          uColor2: { value: new Color() },
          uStrength: { value: 1 },
          uSunPower: this.shared.uSunPower,
        },
      }),
    )
    this.group.add(this.atm)
    this.applyPreset()
  }

  private applyPreset() {
    const p = this.preset
    this.group.rotation.z = (p.tilt * Math.PI) / 180
    const a = p.atmosphere
    this.atm.scale.setScalar(1 + a.thickness)
    this.atm.material.uniforms.uTop.value = 1 + a.thickness
    this.atm.material.uniforms.uColor.value.set(a.color)
    this.atm.material.uniforms.uColor2.value.set(a.color2 ?? a.color)
    this.shared.uAtmColor.value.set(a.color)
    this.shared.uNightOnly.value = p.kind === 'terrain' && p.lights ? 1 : 0
    this.atm.visible = a.strength > 0.01 && !p.stretch && !this.glass // the glass has a rim of its own
    const cav = p.structures?.find((x) => x.type === 'cavity')
    if (cav && cav.type === 'cavity') {
      const h = cavityHole(cav)
      this.shared.uHoleObj.value.set(h.dir.x, h.dir.y, h.dir.z, h.cos)
    }
  }

  /** Builds the structures; they need the maps (a cavity's walls reuse the glow map). */
  private buildStructures(maps: PlanetMaps) {
    this.built.forEach((b) => (b.obj.removeFromParent(), b.dispose()))
    this.built = (this.preset.structures ?? []).map((spec, i) =>
      buildStructure(spec, { shared: this.shared as unknown as Shared, detail: this.detail, seed: this.preset.seed, emissive: maps.emissive }, i),
    )
    for (const b of this.built) (b.parent === 'spin' ? this.spin : this.group).add(b.obj)
  }

  /** How far from the centre anything reaches (rings, crowns, arches), in planet radii. */
  get extent() {
    const s = this.preset.stretch ? Math.max(...this.preset.stretch) : 1
    return Math.max(s + this.preset.atmosphere.thickness, ...this.built.map((b) => b.extent))
  }

  /** Whether anything here should cast shadow-map shadows. */
  get castsShadows() {
    return this.built.length > 0
  }

  setMaps(maps: PlanetMaps) {
    const m = this.surface
    m.map = maps.albedo
    m.normalMap = maps.normal
    m.roughnessMap = maps.orm
    m.metalnessMap = maps.orm
    m.metalness = 1 // the map's blue channel holds the real value
    m.emissiveMap = maps.emissive
    m.emissive = new Color(maps.emissive ? 0xffffff : 0x000000)
    m.needsUpdate = true
    this.shared.uCloudMap.value = maps.clouds
    if (this.cloudMesh) {
      this.group.remove(this.cloudMesh)
      this.cloudMesh.geometry.dispose()
      this.cloudMesh.material.dispose()
      this.cloudMesh = null
    }
    const c = this.preset.kind === 'terrain' ? this.preset.clouds : undefined
    if (maps.clouds && c) {
      const mat = new MeshStandardMaterial({
        color: new Color(c.color ?? '#ffffff'),
        alphaMap: maps.clouds,
        bumpMap: maps.clouds,
        bumpScale: 1.2,
        transparent: true,
        depthWrite: false,
        roughness: 0.95,
        metalness: 0,
      })
      this.cloudMesh = new Mesh(new SphereGeometry(1.008, 128, 64), mat)
      this.group.add(this.cloudMesh)
    }
    this.buildStructures(maps)
    this.setLook(this.look)
  }

  setLook(l: Look) {
    this.look = l
    const p = this.preset
    const m = this.surface
    m.normalScale = new Vector2(l.normalScale, l.normalScale)
    m.roughness = l.roughness
    m.emissiveIntensity = l.emissive * glowPeak(p)
    this.atm.material.uniforms.uStrength.value = p.atmosphere.strength * l.atmosphere
    this.shared.uHaze.value = p.atmosphere.strength * l.haze
    const c = p.kind === 'terrain' ? p.clouds : undefined
    if (this.cloudMesh && c) {
      this.cloudMesh.material.opacity = c.opacity * l.clouds
      this.cloudMesh.visible = l.clouds > 0.01 && !this.glass // inside the glass the core wears its clouds
      this.shared.uCloudAmount.value = c.opacity * l.clouds
      this.shared.uCloudColor.value.set(c.color ?? '#ffffff')
    }
    this.shared.uCloudShadow.value = this.cloudMesh?.visible && c ? l.cloudShadow * c.opacity * l.clouds : 0
  }

  /** Advances the rotation by `dt` seconds at `speed` times the preset's own rate. */
  tick(dt: number, speed: number) {
    const rate = (this.preset.spin / 60) * Math.PI * 2 * speed
    this.turn += dt * rate
    this.spin.rotation.y = this.turn
    this.shared.uTime.value += dt * Math.min(speed, 1)
    for (const b of this.built) b.tick?.(dt * speed)
    const c = this.preset.kind === 'terrain' ? this.preset.clouds : undefined
    if (this.cloudMesh && c) {
      this.cloudTurn += dt * rate * c.drift
      this.cloudMesh.rotation.y = this.cloudTurn
      this.shared.uCloudShift.value = -(this.cloudTurn - this.turn) / (Math.PI * 2)
    }
  }

  /** Light and camera dependent uniforms; call before each render. */
  frame(camera: Camera, sunWorld: Vector3, sunPower: number) {
    this.group.updateWorldMatrix(true, true)
    this.lod.update(camera)
    this.shared.uSun.value.copy(sunWorld).transformDirection(camera.matrixWorldInverse)
    this.shared.uSunPower.value = sunPower
    const u = this.atm.material.uniforms
    u.uCenter.value.setFromMatrixPosition(this.group.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    u.uRadius.value = this.group.scale.x
    this.shared.uPlanetC.value.copy(u.uCenter.value)
    const h = this.shared.uHoleObj.value
    if (h.w < 1.5) {
      const d = new Vector3(h.x, h.y, h.z).transformDirection(this.spin.matrixWorld).transformDirection(camera.matrixWorldInverse)
      this.shared.uHoleV.value.set(d.x, d.y, d.z, h.w)
    }
  }

  /**
   * Scales the distances at which the sphere switches to fewer triangles, for a planet drawn at
   * `k` times its usual size (a solar system shows many small planets from far away).
   */
  setLodScale(k: number) {
    this.lod.levels.forEach((l, i) => (l.distance = [0, 6, 12][i] * k))
  }

  /** Device pixel ratio, for the size of glowing motes. */
  setDpr(dpr: number) {
    this.shared.uDpr.value = dpr
  }

  /** Triangles drawn at the current level of detail. */
  get levelIndex() {
    return this.lod.getCurrentLevel()
  }

  dispose() {
    this.built.forEach((b) => b.dispose())
    this.built = []
    this.lod.levels.forEach((l) => (l.object as Mesh).geometry.dispose())
    this.surface.dispose()
    this.atm.geometry.dispose()
    this.atm.material.dispose()
    if (this.cloudMesh) {
      this.cloudMesh.geometry.dispose()
      this.cloudMesh.material.dispose()
    }
  }
}
