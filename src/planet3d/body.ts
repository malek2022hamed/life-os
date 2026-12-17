// One planet: a physically based surface (three.js MeshStandardMaterial with the baked maps), a
// cloud shell, and an atmosphere shell whose glow comes from the light's angle, so it brightens on
// the day side and fades through the terminator instead of ringing the whole disc evenly.
import {
  AdditiveBlending,
  BackSide,
  Color,
  Group,
  LOD,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type Camera,
} from 'three'
import type { PlanetMaps } from './bake'
import type { PlanetPreset } from './presets'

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
  vec3 warm = uColor * vec3(1.6, 0.75, 0.45);
  vec3 col = mix(warm, uColor, smoothstep(-0.1, 0.45, mu));
  gl_FragColor = vec4(col * density * lit * uStrength * uSunPower, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export class PlanetBody {
  readonly group = new Group()
  readonly spin = new Group()
  readonly surface: MeshStandardMaterial
  private lod = new LOD()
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
  }
  private preset: PlanetPreset
  private look: Look = { ...DEFAULT_LOOK }
  private turn = 0
  private cloudTurn = 0

  constructor(preset: PlanetPreset, segments: [number, number, number]) {
    this.preset = preset
    this.surface = new MeshStandardMaterial({ metalness: 0, roughness: 1 })
    this.surface.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.shared)
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uSun; uniform vec3 uAtmColor; uniform float uHaze; uniform float uSunPower; uniform float uNightOnly;
uniform sampler2D uCloudMap; uniform float uCloudShadow; uniform float uCloudShift;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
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
#include <opaque_fragment>`,
        )
    }
    segments.forEach((seg, i) => {
      const m = new Mesh(new SphereGeometry(1, seg, Math.round(seg / 2)), this.surface)
      this.lod.addLevel(m, [0, 6, 12][i])
    })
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
    this.shared.uAtmColor.value.set(a.color)
    this.shared.uNightOnly.value = p.kind === 'terrain' && p.lights ? 1 : 0
    this.atm.visible = a.strength > 0.01
  }

  setMaps(maps: PlanetMaps) {
    const m = this.surface
    m.map = maps.albedo
    m.normalMap = maps.normal
    m.roughnessMap = maps.orm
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
    this.setLook(this.look)
  }

  setLook(l: Look) {
    this.look = l
    const p = this.preset
    const m = this.surface
    m.normalScale = new Vector2(l.normalScale, l.normalScale)
    m.roughness = l.roughness
    m.emissiveIntensity = l.emissive * (p.kind === 'terrain' ? (p.cracks?.glow || 1.6) : 0)
    this.atm.material.uniforms.uStrength.value = p.atmosphere.strength * l.atmosphere
    this.shared.uHaze.value = p.atmosphere.strength * l.haze
    const c = p.kind === 'terrain' ? p.clouds : undefined
    if (this.cloudMesh && c) {
      this.cloudMesh.material.opacity = c.opacity * l.clouds
      this.cloudMesh.visible = l.clouds > 0.01
    }
    this.shared.uCloudShadow.value = this.cloudMesh?.visible && c ? l.cloudShadow * c.opacity * l.clouds : 0
  }

  /** Advances the rotation by `dt` seconds at `speed` times the preset's own rate. */
  tick(dt: number, speed: number) {
    const rate = (this.preset.spin / 60) * Math.PI * 2 * speed
    this.turn += dt * rate
    this.spin.rotation.y = this.turn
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
  }

  /** Triangles drawn at the current level of detail. */
  get levelIndex() {
    return this.lod.getCurrentLevel()
  }

  dispose() {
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
