// Builds the objects around and on a planet from their plain descriptions (structures.types.ts):
// rings, debris belts, crystals and monoliths, architectural hoops, magnetic loops, a world tree,
// glowing motes, petals, frozen waves, aurorae and a cavity through the crust. They share the
// planet's light: every lit material learns where the planet's shadow falls (worked out exactly in
// the shader from the sun's direction, so a ring or a belt goes dark where it passes behind the
// planet), and the pieces cast shadow-map shadows on the surface and on each other.
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  Object3D,
  OctahedronGeometry,
  Points,
  Quaternion,
  RGBADepthPacking,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type Texture,
  BoxGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { AuroraSpec, CavitySpec, DebrisSpec, Look, ParticleSpec, RingSpec, SheetSpec, SpikeSpec, Structure, TubeSpec } from './structures.types'

/** Uniforms the planet keeps current every frame, shared by all structure materials. */
export type Shared = {
  uSun: { value: Vector3 } // direction to the sun, view space
  uSunPower: { value: number }
  uPlanetC: { value: Vector3 } // planet centre, view space
  uHoleV: { value: Vector4 } // cavity opening: direction (view space), cos of its half-angle
  uTime: { value: number }
  uDpr: { value: number }
  /** 1 in the Neon Drive theme: rings and crystals are drawn in the planet's neon colours. */
  uNeonOn: { value: number }
  uNeonB: { value: Color }
  uNeonDeep: { value: Color }
}

export type Built = {
  obj: Object3D
  /** 'spin' turns with the surface; 'tilt' keeps to the equator's plane without turning. */
  parent: 'spin' | 'tilt'
  /** Farthest reach from the centre, for framing the camera. */
  extent: number
  tick?: (dt: number) => void
  dispose: () => void
}

/** The cavity's opening in the planet's own frame, for cutting the surface. */
export type Hole = { dir: Vector3; cos: number }

export type BuildCtx = {
  shared: Shared
  /** 1 on high quality, less on weaker devices: scales how many pieces are made. */
  detail: number
  seed: number
  /** The planet's own emissive map (cavity walls reuse it). */
  emissive: Texture | null
}

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const DEG = Math.PI / 180

function dirFromLatLon(lat: number, lon: number) {
  const th = (90 - lat) * DEG, ph = lon * DEG
  return new Vector3(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th))
}
function randomDir(r: () => number) {
  const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z)
  return new Vector3(s * Math.cos(a), z, s * Math.sin(a))
}
function perpendicular(v: Vector3) {
  const a = Math.abs(v.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
  return new Vector3().crossVectors(v, a).normalize()
}
function srgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

// ---------------------------------------------------------------------------------------------
// Materials

type PatchOpts = {
  /** Lit only through the cavity's opening (inside the crust). */
  interior?: boolean
  /** Light passing through thin material (rings, petals), 0..1. */
  trans?: number
  /** A luminous edge along the sheet's border (needs uv). */
  edge?: { color: Color; amount: number }
  /** Cut away where the surface faces this direction (the cavity), in the object's own frame. */
  cut?: Hole
}

/**
 * Teaches a lit material about the planet: its shadow, the cavity, translucency and glowing edges.
 * Everything is worked out per pixel in view space from uniforms the planet updates each frame.
 */
export function patchMaterial(mat: Material, sh: Shared, o: PatchOpts = {}) {
  const key = `pm${o.interior ? 'i' : ''}${o.trans ? 't' : ''}${o.edge ? 'e' : ''}${o.cut ? 'c' : ''}`
  const local = {
    uTrans: { value: o.trans ?? 0 },
    uEdgeCol: { value: o.edge?.color ?? new Color() },
    uEdge: { value: o.edge?.amount ?? 0 },
    uCut: { value: o.cut ? new Vector4(o.cut.dir.x, o.cut.dir.y, o.cut.dir.z, o.cut.cos) : new Vector4(0, 1, 0, 2) },
  }
  if (o.edge) (mat as Material & { defines: Record<string, string> }).defines = { ...((mat as { defines?: Record<string, string> }).defines ?? {}), USE_UV: '' }
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sh, local)
    if (o.cut) {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;')
    }
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uSun; uniform float uSunPower; uniform vec3 uPlanetC; uniform vec4 uHoleV;
uniform float uTrans; uniform vec3 uEdgeCol; uniform float uEdge; uniform vec4 uCut;
uniform float uNeonOn; uniform vec3 uNeonB; uniform vec3 uNeonDeep;
${o.cut ? 'varying vec3 vObjP;' : ''}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
${o.cut ? 'if (dot(normalize(vObjP), uCut.xyz) > uCut.w) discard;' : ''}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  {
    vec3 P = -vViewPosition;
    float lit = 1.0;
    ${o.interior
      ? `// inside the crust: sunlight gets in only through the opening
    vec3 rp = P - uPlanetC;
    float b = dot(rp, uSun), c = dot(rp, rp) - 1.0;
    vec3 ex = normalize(rp + uSun * (-b + sqrt(max(b * b - c, 0.0))));
    lit = smoothstep(uHoleV.w - 0.015, uHoleV.w + 0.03, dot(ex, uHoleV.xyz));`
      : `// behind the planet, as seen from the sun: in its shadow, with a soft penumbra
    vec3 oc = uPlanetC - P;
    float tca = dot(oc, uSun);
    if (tca > 0.0) lit = smoothstep(0.985, 1.035, length(oc - uSun * tca));`}
    reflectedLight.directDiffuse *= lit;
    reflectedLight.directSpecular *= lit;
    totalEmissiveRadiance += diffuseColor.rgb * uTrans * lit * uSunPower * 0.12;
    ${o.edge ? 'totalEmissiveRadiance += uEdgeCol * uEdge * smoothstep(0.8, 1.0, abs(vUv.y * 2.0 - 1.0));' : ''}
  }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uNeonOn > 0.5) {
    float l = sqrt(clamp(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0));
    float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(normal))), 2.0);
    outgoingLight = mix(uNeonDeep, uNeonB, smoothstep(0.0, 0.55, l)) + uNeonB * 0.6 * rim + vec3(0.5) * smoothstep(0.6, 1.0, l);
  }
#include <opaque_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => key
  return mat
}

function solid(look: Look, sh: Shared, o: PatchOpts & { flat?: boolean; vertexColors?: boolean; side?: typeof DoubleSide } = {}) {
  const op = look.opacity ?? 1
  const m = new MeshPhysicalMaterial({
    color: new Color(look.color),
    roughness: look.roughness ?? 0.85,
    metalness: look.metalness ?? 0,
    transparent: op < 1,
    opacity: op,
    depthWrite: op >= 0.6,
    flatShading: !!o.flat,
    vertexColors: !!o.vertexColors,
    side: o.side ?? 0,
    iridescence: look.iridescence ?? 0,
    iridescenceIOR: 1.5,
    iridescenceThicknessMinimum: 150,
    iridescenceThicknessMaximum: 650,
    emissive: new Color(look.glowColor ?? look.color),
    emissiveIntensity: look.glow ?? 0,
  })
  return patchMaterial(m, sh, o)
}

const GLOW_VERT = /* glsl */ `
varying vec2 vUv;
varying float vFacing;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}
`
const GLOW_FRAG = /* glsl */ `
uniform vec3 uA, uB;
uniform float uI, uTime, uSeedF;
varying vec2 vUv;
varying float vFacing;
void main() {
  float core = pow(vFacing, 1.6);
  float pulse = 0.6 + 0.4 * sin(vUv.x * 46.0 - uTime * 1.6 + uSeedF * 6.0);
  float ends = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
  vec3 c = mix(uA, uB, 0.5 + 0.5 * sin(vUv.x * 9.0 + uSeedF * 3.0));
  gl_FragColor = vec4(c * core * pulse * ends * uI, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
function glowMat(look: Look, sh: Shared, seedF: number) {
  return new ShaderMaterial({
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uA: { value: new Color(look.color) },
      uB: { value: new Color(look.color2 ?? look.color) },
      uI: { value: look.glow ?? 1.5 },
      uTime: sh.uTime,
      uSeedF: { value: seedF },
    },
  })
}

function disposeTree(o: Object3D) {
  o.traverse((c) => {
    const m = c as Mesh
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const mt of mats) {
      // the planet's own maps belong to the planet; only textures made here are freed
      for (const v of Object.values(mt)) if (v && typeof v === 'object' && 'isTexture' in v && !('isRenderTargetTexture' in v && v.isRenderTargetTexture)) (v as Texture).dispose()
      mt.dispose()
    }
    const cd = (m as Mesh & { customDepthMaterial?: Material }).customDepthMaterial
    cd?.dispose()
  })
}

// ---------------------------------------------------------------------------------------------
// Geometry helpers

/** A tube along points, its radius going from r0 to r1, with uv.x along it and uv.y around it. */
function tube(path: Vector3[], r0: number, r1: number, radial: number, closed = false, perPoint = 4) {
  const curve = new CatmullRomCurve3(path, closed, 'centripetal')
  const n = Math.max(6, Math.round(path.length * perPoint))
  const fr = curve.computeFrenetFrames(n, closed)
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  const P = new Vector3(), d = new Vector3()
  for (let i = 0; i <= n; i++) {
    const u = i / n
    curve.getPointAt(u, P)
    const r = lerp(r0, r1, u)
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      d.copy(fr.normals[i]).multiplyScalar(-Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)).normalize()
      pos.push(P.x + d.x * r, P.y + d.y * r, P.z + d.z * r)
      nor.push(d.x, d.y, d.z)
      uv.push(u, j / radial)
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** Points on a great-circle arc from a to b, lifted by `lift(t)` above the unit sphere. */
function arch(a: Vector3, b: Vector3, steps: number, lift: (t: number) => number) {
  const pts: Vector3[] = []
  const ang = a.angleTo(b)
  const axis = new Vector3().crossVectors(a, b).normalize()
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push(a.clone().applyAxisAngle(axis, ang * t).multiplyScalar(1 + lift(t)))
  }
  return pts
}

function rockGeometry(r: () => number, detail = 1) {
  const g = new IcosahedronGeometry(1, detail)
  const p = g.attributes.position as Float32BufferAttribute
  const v = new Vector3()
  const bumps = Array.from({ length: 5 }, () => [randomDir(r), 0.15 + r() * 0.25] as const)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let k = 1
    for (const [d, s] of bumps) k += s * (v.dot(d) > 0.5 ? (v.dot(d) - 0.5) * 2 : 0) * (r() > 0.5 ? 1 : -0.6)
    v.multiplyScalar(Math.max(0.55, k * (0.88 + 0.12 * Math.sin(v.x * 7 + v.y * 5))))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function islandGeometry(top: string, side: string) {
  // a flat-topped mass tapering to a rough point underneath, its top coloured like land
  const g = new CylinderGeometry(1, 0.18, 1, 10, 4)
  g.translate(0, -0.5, 0)
  const p = g.attributes.position as Float32BufferAttribute
  const col: number[] = []
  const r = rng(77)
  const ct = new Color(top), cs = new Color(side)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const j = 1 + (r() - 0.5) * 0.35
    p.setX(i, p.getX(i) * j)
    p.setZ(i, p.getZ(i) * j)
    if (y < -0.05) p.setY(i, y * (0.8 + r() * 0.5))
    const c = y > -0.03 ? ct : cs.clone().multiplyScalar(0.75 + 0.35 * (1 + y))
    col.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  const ng = g.toNonIndexed()
  ng.computeVertexNormals()
  g.dispose()
  return ng
}

// ---------------------------------------------------------------------------------------------
// Rings

function ringTextures(s: RingSpec, r: () => number) {
  const W = 512
  const data = new Uint8Array(W * 4)
  const [r1, g1, b1] = srgb(s.color)
  const [r2, g2, b2] = srgb(s.color2 ?? s.color)
  const waves = Array.from({ length: 9 }, () => [4 + r() * 90, r() * 6.28, r() * r()] as const)
  const gaps = Array.from({ length: s.gaps ?? 0 }, () => [0.15 + r() * 0.75, 0.008 + r() * 0.03] as const)
  const glow = new Uint8Array(W * 4)
  for (let i = 0; i < W; i++) {
    const u = i / (W - 1)
    let d = 1
    if (s.style !== 'disc') {
      d = Math.min(1, u / 0.06) * Math.min(1, (1 - u) / 0.1)
      let w = 0
      for (const [f, ph, a] of waves) w += a * Math.sin(u * f + ph)
      d *= Math.max(0, 0.62 + (s.bands ?? 0.5) * 0.55 * w)
      for (const [at, wd] of gaps) d *= Math.min(1, Math.abs(u - at) / wd) ** 2
      if (s.style === 'ice') d = Math.min(1, d ** 0.7 * 1.15)
    }
    const t = s.style === 'disc' ? u ** 3 : 0.5 + 0.5 * Math.sin(u * 13 + waves[0][1])
    data[i * 4] = 255 * lerp(r1, r2, t)
    data[i * 4 + 1] = 255 * lerp(g1, g2, t)
    data[i * 4 + 2] = 255 * lerp(b1, b2, t)
    data[i * 4 + 3] = 255 * Math.max(0, Math.min(1, d * s.opacity))
    // a disc's luminous edge
    const e = s.style === 'disc' ? Math.max(0, 1 - Math.abs(u - 0.985) / 0.02) ** 2 : 0
    const [er, eg, eb] = srgb(s.rim ?? s.color2 ?? s.color)
    glow[i * 4] = 255 * er * e; glow[i * 4 + 1] = 255 * eg * e; glow[i * 4 + 2] = 255 * eb * e; glow[i * 4 + 3] = 255
  }
  const tex = new DataTexture(data, W, 1)
  tex.colorSpace = SRGBColorSpace
  const em = new DataTexture(glow, W, 1)
  em.colorSpace = SRGBColorSpace
  for (const t of [tex, em]) {
    t.magFilter = LinearFilter
    t.minFilter = LinearFilter
    t.needsUpdate = true
  }
  return { tex, em }
}

/** Smooth value noise on a periodic 2D grid, for the cloud ring. */
function cloudTexture(s: RingSpec, r: () => number) {
  const W = 256, H = 128
  const grid = Array.from({ length: 16 * 32 }, () => r())
  const at = (x: number, y: number) => grid[((y % 16) + 16) % 16 * 32 + (((x % 32) + 32) % 32)]
  const noise = (u: number, v: number) => {
    const x = u, y = v
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf)
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy)
  }
  const data = new Uint8Array(W * H * 4)
  const [r1, g1, b1] = srgb(s.color)
  const [r2, g2, b2] = srgb(s.color2 ?? s.color)
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const u = i / (W - 1), v = j / H
      let n = 0, a = 0.5, f = 1
      for (let o = 0; o < 4; o++) {
        n += a * noise(v * 32 * f, u * 6 * f + o * 3.7)
        a *= 0.5
        f *= 2
      }
      const env = Math.sin(Math.PI * u) ** 1.5
      const d = Math.max(0, Math.min(1, (n - 0.3) * 2.2)) * env * s.opacity
      const t = Math.min(1, Math.max(0, u * 0.8 + (n - 0.5) * 0.9))
      const k = (j * W + i) * 4
      data[k] = 255 * lerp(r1, r2, t)
      data[k + 1] = 255 * lerp(g1, g2, t)
      data[k + 2] = 255 * lerp(b1, b2, t)
      data[k + 3] = 255 * d
    }
  const tex = new DataTexture(data, W, H)
  tex.colorSpace = SRGBColorSpace
  tex.wrapT = RepeatWrapping
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

function buildRing(s: RingSpec, ctx: BuildCtx, r: () => number): Built {
  const group = new Group()
  const layers = s.style === 'cloud' ? 3 : 1
  const arc = (s.arc ?? 360) * DEG
  for (let l = 0; l < layers; l++) {
    const inner = s.inner * (1 + l * 0.04), outer = s.outer * (1 - l * 0.03)
    const g = new RingGeometry(inner, outer, s.style === 'disc' ? 128 : 256, s.style === 'cloud' ? 6 : 1, r() * 6.28, arc)
    const p = g.attributes.position as Float32BufferAttribute
    const uv = g.attributes.uv as Float32BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i)
      uv.setXY(i, (Math.hypot(x, y) - inner) / (outer - inner), Math.atan2(y, x) / (Math.PI * 2) + 0.5)
    }
    g.rotateX(-Math.PI / 2)
    let mat: MeshPhysicalMaterial
    if (s.style === 'cloud') {
      const tex = cloudTexture(s, r)
      mat = new MeshPhysicalMaterial({ map: tex, transparent: true, depthWrite: false, side: DoubleSide, roughness: 1, emissive: new Color('#ffffff'), emissiveMap: tex, emissiveIntensity: (s.glow ?? 0.3) * (1 - l * 0.25) })
      patchMaterial(mat, ctx.shared, { trans: 0.6 })
    } else {
      const { tex, em } = ringTextures(s, r)
      const disc = s.style === 'disc'
      mat = new MeshPhysicalMaterial({
        map: tex,
        transparent: !disc,
        depthWrite: disc,
        side: DoubleSide,
        roughness: disc ? 0.55 : 0.92,
        metalness: disc ? 0.6 : 0,
        emissive: new Color('#ffffff'),
        emissiveMap: disc ? em : tex,
        emissiveIntensity: disc ? (s.glow ?? 3) : (s.glow ?? 0),
      })
      patchMaterial(mat, ctx.shared, { trans: disc ? 0 : s.style === 'ice' ? 0.35 : 0.5 })
    }
    const mesh = new Mesh(g, mat)
    mesh.castShadow = s.style !== 'cloud'
    mesh.receiveShadow = true
    if (mesh.castShadow) mesh.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: mat.map, alphaTest: 0.35 })
    mesh.rotation.y = l * 0.7
    if (s.style === 'cloud') mesh.rotation.x = (l - 1) * 0.05
    group.add(mesh)
  }
  if (s.tilt) group.rotation.set(s.tilt[0] * DEG, 0, s.tilt[1] * DEG)
  let ext = s.outer
  if (s.offset) {
    group.position.set(...s.offset)
    // a disc far behind or in front: frame the planet with a margin for the disc's rim
    ext = 1.3
  }
  const spinRate = s.style === 'cloud' ? 0.05 : 0.01
  return {
    obj: group,
    parent: 'tilt',
    extent: ext,
    tick: (dt) => (group.children.forEach((c, i) => (c.rotation.y += dt * spinRate * (1 + i * 0.3)))),
    dispose: () => disposeTree(group),
  }
}

// ---------------------------------------------------------------------------------------------
// Debris

function buildDebris(s: DebrisSpec, ctx: BuildCtx, r: () => number): Built {
  const count = Math.max(3, Math.round(s.count * (s.count > 40 ? ctx.detail : 1)))
  let geo: BufferGeometry
  if (s.shape === 'shard') {
    geo = new OctahedronGeometry(1, 0)
    geo.scale(0.32, 1.5, 0.22)
  } else if (s.shape === 'block') {
    geo = new BoxGeometry(1, 1, 1)
  } else if (s.shape === 'island') {
    geo = islandGeometry(s.top ?? '#5b7a3a', s.look.color)
  } else {
    geo = rockGeometry(r, s.shape === 'slab' ? 2 : 1)
    if (s.shape === 'slab') geo.scale(1, 0.3, 1)
  }
  const island = s.shape === 'island'
  const mat = solid(island ? { ...s.look, color: '#ffffff' } : s.look, ctx.shared, { flat: s.shape !== 'island', vertexColors: island })
  const mesh = new InstancedMesh(geo, mat, count)
  const arc = (s.arc ?? 360) * DEG
  const arcStart = r() * Math.PI * 2
  const clumps = Array.from({ length: 5 }, () => [arcStart + r() * arc, lerp(s.radius[0], s.radius[1], r())] as const)
  const m = new Matrix4(), q = new Quaternion(), pos = new Vector3(), sc = new Vector3(), up = new Vector3(0, 1, 0)
  const c1 = new Color(s.look.color), c2 = new Color(s.look.color2 ?? s.look.color)
  let ext = 0
  for (let i = 0; i < count; i++) {
    let ang: number, rad: number
    if (r() < (s.clump ?? 0)) {
      const [ca, cr] = clumps[Math.floor(r() * clumps.length)]
      ang = ca + (r() - 0.5) * 0.35
      rad = cr + (r() - 0.5) * 0.12
    } else {
      ang = arcStart + r() * arc
      rad = lerp(s.radius[0], s.radius[1], r())
    }
    if (s.spread >= 0.99) pos.copy(randomDir(r)).multiplyScalar(rad)
    else pos.set(Math.cos(ang) * rad, (r() + r() - 1) * s.spread * rad * 0.5, Math.sin(ang) * rad)
    const size = lerp(s.size[0], s.size[1], r() ** 2.2)
    if (s.shape === 'slab' || island) {
      q.setFromUnitVectors(up, pos.clone().normalize())
      q.multiply(new Quaternion().setFromAxisAngle(up, r() * 6.28))
      sc.set(size, size * (island ? 0.9 : 1), size * (0.7 + r() * 0.5))
    } else {
      q.setFromUnitVectors(up, randomDir(r))
      const e = s.shape === 'block' ? [0.4 + r() * 0.5, 1.4 + r(), 0.4 + r() * 0.4] : [0.8 + r() * 0.4, 0.7 + r() * 0.5, 0.8 + r() * 0.4]
      sc.set(size * e[0], size * e[1], size * e[2])
    }
    m.compose(pos, q, sc)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, island ? new Color('#ffffff') : c1.clone().lerp(c2, r()).multiplyScalar(0.8 + r() * 0.35))
    ext = Math.max(ext, pos.length() + size)
  }
  mesh.instanceMatrix.needsUpdate = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  const group = new Group()
  group.add(mesh)
  if (s.tilt) group.rotation.set(s.tilt[0] * DEG, 0, s.tilt[1] * DEG)
  const near = s.radius[1] < 1.4 && (s.shape === 'slab' || island)
  const rate = ((s.orbit ?? (near ? 0 : 0.02)) / 60) * Math.PI * 2
  return {
    obj: group,
    parent: near ? 'spin' : 'tilt',
    extent: ext,
    tick: (dt) => (mesh.rotation.y += dt * rate),
    dispose: () => disposeTree(group),
  }
}

// ---------------------------------------------------------------------------------------------
// Spikes on the surface

function spikeGeometry(shape: SpikeSpec['shape']) {
  if (shape === 'block') {
    const g = new BoxGeometry(1, 1, 1)
    g.translate(0, 0.5, 0)
    return g
  }
  const prof =
    shape === 'crystal'
      ? [[0, -0.05], [0.5, -0.05], [0.5, 0.72], [0.05, 1], [0, 1]]
      : shape === 'obelisk'
        ? [[0, -0.05], [0.5, -0.05], [0.33, 0.9], [0, 1]]
        : [[0, -0.05], [0.16, -0.05], [0.1, 0.55], [0.13, 0.86], [0, 0.88]]
  const g = new LatheGeometry(prof.map(([x, y]) => new Vector2(x, y)), shape === 'crystal' ? 6 : shape === 'obelisk' ? 4 : 10)
  if (shape === 'obelisk') g.rotateY(Math.PI / 4)
  return g
}

function capGeometry() {
  const g = new SphereGeometry(0.55, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.55)
  g.scale(1, 0.5, 1)
  g.translate(0, 0.78, 0)
  return g
}

function buildSpikes(s: SpikeSpec, ctx: BuildCtx, r: () => number): Built {
  const count = Math.max(3, Math.round(s.count * (s.count > 30 ? ctx.detail : 1)))
  const geo = spikeGeometry(s.shape)
  const glassy = (s.look.opacity ?? 1) < 1
  const mat = solid(s.look, ctx.shared, { flat: s.shape !== 'mushroom', trans: glassy ? 0.5 : 0 })
  const mesh = new InstancedMesh(geo, mat, count)
  const caps = s.shape === 'mushroom' ? new InstancedMesh(capGeometry(), solid(s.cap ?? s.look, ctx.shared, { trans: 0.6 }), count) : null
  const centres = Array.from({ length: 7 }, () => randomDir(r))
  const m = new Matrix4(), q = new Quaternion(), lean = new Quaternion(), sc = new Vector3(), up = new Vector3(0, 1, 0)
  const c1 = new Color(s.look.color), c2 = new Color(s.look.color2 ?? s.look.color)
  const k1 = new Color(s.cap?.color ?? '#ffffff'), k2 = new Color(s.cap?.color2 ?? s.cap?.color ?? '#ffffff')
  let ext = 1
  for (let i = 0; i < count; i++) {
    let d: Vector3
    if (s.where === 'poles') {
      const lat = 62 + 28 * r() ** 0.7
      d = dirFromLatLon(r() < 0.5 ? lat : -lat, r() * 360)
    } else if (s.where === 'band') d = dirFromLatLon((r() - 0.5) * 50, r() * 360)
    else if (s.where === 'clusters') {
      const c = centres[Math.floor(r() * centres.length)]
      const t = perpendicular(c)
      d = c.clone().applyAxisAngle(t, r() * 0.28).applyAxisAngle(c, r() * 6.28).normalize()
    } else d = randomDir(r)
    // taller near the centre of a cluster or a pole
    const h = lerp(s.height[0], s.height[1], r() ** 1.8)
    const w = lerp(s.width[0], s.width[1], r())
    q.setFromUnitVectors(up, d)
    lean.setFromAxisAngle(perpendicular(d).applyAxisAngle(d, r() * 6.28), (s.lean ?? 8) * DEG * r())
    q.premultiply(lean)
    sc.set(w, h, w * (s.shape === 'block' ? 0.4 + r() * 0.6 : 1))
    m.compose(d.clone().multiplyScalar(0.996), q, sc)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, c1.clone().lerp(c2, r()))
    if (caps) {
      caps.setMatrixAt(i, m)
      caps.setColorAt(i, k1.clone().lerp(k2, r()))
    }
    ext = Math.max(ext, 1 + h)
  }
  const group = new Group()
  for (const im of [mesh, caps]) {
    if (!im) continue
    im.instanceMatrix.needsUpdate = true
    im.castShadow = true
    im.receiveShadow = true
    group.add(im)
  }
  return { obj: group, parent: 'spin', extent: ext, dispose: () => disposeTree(group) }
}

// ---------------------------------------------------------------------------------------------
// Tubes: hoops, magnetic field loops, arches, emerging structures, a world tree

function buildTubes(s: TubeSpec, ctx: BuildCtx, r: () => number): Built {
  const group = new Group()
  const geos: BufferGeometry[] = []
  const lights: Vector3[] = []
  const tips: Vector3[] = []
  let ext = 1
  const radial = s.segmented ? 4 : s.style === 'glow' ? 8 : 10
  const W = s.width
  if (s.form === 'hoops') {
    for (let i = 0; i < s.count; i++) {
      const R = lerp(s.size[0], s.size[1], s.count > 1 ? i / (s.count - 1) : 0.5) * (0.97 + r() * 0.06)
      const axis = randomDir(r)
      if (i === 0) axis.set(0, 1, 0).applyAxisAngle(new Vector3(1, 0, 0), 0.12)
      const t1 = perpendicular(axis), t2 = new Vector3().crossVectors(axis, t1)
      const pieces = Math.max(1, s.breaks ?? 1)
      const gap = s.breaks ? 0.18 + r() * 0.25 : 0
      const start = r() * Math.PI * 2
      for (let k = 0; k < pieces; k++) {
        const a0 = start + (k / pieces) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / pieces - (s.breaks ? gap * (0.5 + r()) : 0)
        const steps = Math.max(8, Math.round(((a1 - a0) / (Math.PI * 2)) * 72))
        const pts: Vector3[] = []
        for (let j = 0; j <= steps; j++) {
          const a = lerp(a0, a1, j / steps)
          pts.push(t1.clone().multiplyScalar(Math.cos(a) * R).addScaledVector(t2, Math.sin(a) * R))
          if (s.segmented && j % 3 === 1) lights.push(pts[pts.length - 1].clone())
        }
        const closed = !s.breaks
        geos.push(tube(closed ? pts.slice(0, -1) : pts, W * (0.8 + r() * 0.4), W * (0.8 + r() * 0.4), radial, closed, 2))
      }
      ext = Math.max(ext, R + W)
    }
  } else if (s.form === 'field') {
    // dipole field lines: r = L sin²θ, rising out of one hemisphere and back into the other
    for (let i = 0; i < s.count; i++) {
      const L = lerp(s.size[0], s.size[1], r())
      const th0 = Math.asin(Math.sqrt(1.03 / L))
      const ph = (i / s.count) * Math.PI * 2 + r() * 0.4
      const pts: Vector3[] = []
      for (let j = 0; j <= 48; j++) {
        const th = lerp(th0, Math.PI - th0, j / 48)
        const rr = L * Math.sin(th) ** 2
        pts.push(new Vector3(rr * Math.sin(th) * Math.cos(ph), rr * Math.cos(th), rr * Math.sin(th) * Math.sin(ph)))
      }
      geos.push(tube(pts, W * (0.5 + r()), W * (0.5 + r()), radial, false, 2))
      ext = Math.max(ext, L)
    }
  } else if (s.form === 'arcs' || s.form === 'emerge') {
    const base = s.at ? dirFromLatLon(s.at.lat, s.at.lon) : null
    for (let i = 0; i < s.count; i++) {
      const c = base ? base.clone().applyAxisAngle(perpendicular(base), r() * 0.6).applyAxisAngle(base, r() * 6.28).normalize() : randomDir(r)
      const t = perpendicular(c).applyAxisAngle(c, r() * 6.28)
      const span = s.form === 'emerge' ? 0.6 + r() * 0.7 : 0.12 + r() * 0.2
      const a = c.clone().applyAxisAngle(t, span).normalize(), b = c.clone().applyAxisAngle(t, -span).normalize()
      const H = lerp(s.size[0], s.size[1], r())
      const pts = arch(a, b, s.form === 'emerge' ? 40 : 24, (u) => -0.02 + (H + 0.02) * Math.sin(Math.PI * u) ** (s.form === 'emerge' ? 0.8 : 1))
      geos.push(tube(pts, W, W * (s.form === 'emerge' ? 0.7 : 1), radial, false, 2))
      ext = Math.max(ext, 1 + H)
    }
  } else {
    // a world tree: a trunk rising from one point, forking again and again, with roots across the ground
    const base = dirFromLatLon(s.at?.lat ?? 20, s.at?.lon ?? 0)
    const H = s.size[1]
    const branch = (start: Vector3, dir: Vector3, len: number, rad: number, depth: number) => {
      const side = perpendicular(dir).applyAxisAngle(dir, r() * 6.28)
      const pts: Vector3[] = []
      for (let k = 0; k <= 5; k++) pts.push(start.clone().addScaledVector(dir, (len * k) / 5).addScaledVector(side, Math.sin((k / 5) * Math.PI) * len * 0.07))
      geos.push(tube(pts, rad, rad * 0.62, 7, false, 2))
      const end = pts[5]
      ext = Math.max(ext, end.length() + rad)
      if (depth === 0) {
        tips.push(end)
        return
      }
      const kids = depth > 2 ? 2 + Math.round(r()) : 2 + Math.round(r() * 1.4)
      for (let k = 0; k < kids; k++) {
        const ax = perpendicular(dir).applyAxisAngle(dir, (k / kids) * 6.28 + r())
        const nd = dir.clone().applyAxisAngle(ax, (24 + r() * 26) * DEG).lerp(end.clone().normalize(), 0.18).normalize()
        branch(end, nd, len * (0.62 + r() * 0.12), rad * 0.6, depth - 1)
      }
    }
    branch(base.clone().multiplyScalar(0.99), base.clone(), H * 0.42, W, ctx.detail < 0.5 ? 3 : 4)
    for (let k = 0; k < 9; k++) {
      const t = perpendicular(base).applyAxisAngle(base, (k / 9) * 6.28 + r() * 0.4)
      const far = base.clone().applyAxisAngle(t, 0.3 + r() * 0.45).normalize()
      geos.push(tube(arch(base, far, 14, (u) => 0.012 * Math.sin(Math.PI * u) - 0.004 * u), W * 0.5, W * 0.12, 6, false, 2))
    }
  }
  const geo = mergeGeometries(geos)
  geos.forEach((g) => g.dispose())
  const mat =
    s.style === 'glow'
      ? glowMat(s.look, ctx.shared, r())
      : s.style === 'glass'
        ? solid({ ...s.look, opacity: s.look.opacity ?? 0.4, roughness: s.look.roughness ?? 0.08 }, ctx.shared, { trans: 0.8 })
        : solid(s.look, ctx.shared, { flat: !!s.segmented })
  const mesh = new Mesh(geo, mat)
  mesh.castShadow = s.style !== 'glow'
  mesh.receiveShadow = s.style !== 'glow'
  group.add(mesh)
  if (lights.length) {
    // the lit segments along architectural rings
    const box = new BoxGeometry(W * 2.6, W * 2.6, W * 2.6)
    const lm = new InstancedMesh(box, solid({ color: s.look.color2 ?? s.look.color, roughness: 0.4, metalness: 0.7, glow: 2.2, glowColor: s.look.glowColor ?? s.look.color2 }, ctx.shared), lights.length)
    const mm = new Matrix4()
    lights.forEach((p, i) => lm.setMatrixAt(i, mm.makeTranslation(p.x, p.y, p.z)))
    lm.castShadow = true
    group.add(lm)
  }
  if (tips.length) {
    // canopies at the branch tips: a few soft clumps of leaves around each tip
    const per = 5
    const leaf = new IcosahedronGeometry(1, 2)
    const lm = new InstancedMesh(leaf, solid({ color: '#ffffff', roughness: 0.85 }, ctx.shared), tips.length * per)
    const mm = new Matrix4(), q = new Quaternion()
    const a = new Color(s.look.color2 ?? '#4f7a3a'), b = new Color(s.look.glowColor ?? '#d6c27a')
    let n = 0
    tips.forEach((p) => {
      const tone = r() * r()
      for (let j = 0; j < per; j++) {
        const k = W * (1.1 + r() * 1.3)
        const at = p.clone().addScaledVector(randomDir(r), W * (j === 0 ? 0 : 1.2 + r() * 0.8))
        lm.setMatrixAt(n, mm.compose(at, q.setFromUnitVectors(new Vector3(0, 1, 0), randomDir(r)), new Vector3(k, k * 0.75, k)))
        lm.setColorAt(n++, a.clone().lerp(b, Math.min(1, tone + r() * 0.15)).multiplyScalar(0.8 + r() * 0.35))
      }
    })
    lm.castShadow = true
    lm.receiveShadow = true
    group.add(lm)
  }
  const turns = s.form === 'hoops'
  const rate = turns ? 0.012 : 0
  return {
    obj: group,
    parent: turns ? 'tilt' : 'spin',
    extent: ext,
    tick: (dt) => (group.rotation.y += dt * rate),
    dispose: () => disposeTree(group),
  }
}

// ---------------------------------------------------------------------------------------------
// Particles

const PT_VERT = /* glsl */ `
attribute float size;
attribute vec3 tint;
attribute float phase;
uniform float uTime, uDpr;
varying vec3 vTint;
void main() {
  vTint = tint * (0.6 + 0.4 * sin(uTime * (0.7 + phase) + phase * 30.0));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(size * uDpr * 6.0 / -mv.z, 0.0, 12.0);
  gl_Position = projectionMatrix * mv;
}
`
const PT_FRAG = /* glsl */ `
varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  gl_FragColor = vec4(vTint * a * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
function buildParticles(s: ParticleSpec, ctx: BuildCtx, r: () => number): Built {
  const n = Math.round(s.count * ctx.detail)
  const pos: number[] = [], size: number[] = [], tint: number[] = [], phase: number[] = []
  const a = new Color(s.color), b = new Color(s.color2 ?? s.color)
  let ext = 1
  for (let i = 0; i < n; i++) {
    let p: Vector3
    const rad = lerp(s.radius[0], s.radius[1], r() ** 1.5)
    if (s.form === 'shell') p = randomDir(r).multiplyScalar(rad)
    else if (s.form === 'ring') {
      const ang = r() * Math.PI * 2
      p = new Vector3(Math.cos(ang) * rad, (r() + r() - 1) * 0.03 * rad, Math.sin(ang) * rad)
    } else {
      // jets from fissures near the south pole, fanning out as they rise
      const vent = dirFromLatLon(-80 + r() * 10, Math.floor(r() * 4) * 90 + r() * 15)
      const up = (r() ** 2) * (s.radius[1] - 1)
      p = vent.clone().multiplyScalar(1 + up).add(randomDir(r).multiplyScalar(up * 0.35))
    }
    pos.push(p.x, p.y, p.z)
    size.push(s.size * (0.5 + r()))
    const c = a.clone().lerp(b, r()).multiplyScalar(0.5 + r())
    tint.push(c.r, c.g, c.b)
    phase.push(r())
    ext = Math.max(ext, p.length())
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('size', new Float32BufferAttribute(size, 1))
  g.setAttribute('tint', new Float32BufferAttribute(tint, 3))
  g.setAttribute('phase', new Float32BufferAttribute(phase, 1))
  const pts = new Points(g, new ShaderMaterial({ vertexShader: PT_VERT, fragmentShader: PT_FRAG, uniforms: { uTime: ctx.shared.uTime, uDpr: ctx.shared.uDpr }, blending: AdditiveBlending, transparent: true, depthWrite: false }))
  const group = new Group()
  group.add(pts)
  if (s.tilt) group.rotation.set(s.tilt[0] * DEG, 0, s.tilt[1] * DEG)
  const plume = s.form === 'plume'
  return {
    obj: group,
    parent: plume ? 'spin' : 'tilt',
    extent: plume ? 1.2 : ext,
    tick: (dt) => (pts.rotation.y += dt * (plume ? 0 : 0.03)),
    dispose: () => disposeTree(group),
  }
}

// ---------------------------------------------------------------------------------------------
// Sheets: petals around the planet, frozen waves on it

function sheet(rows: number, cols: number, at: (u: number, v: number) => Vector3) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const p = at(i / rows, j / cols)
      pos.push(p.x, p.y, p.z)
      uv.push(i / rows, j / cols)
    }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = a + cols + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function buildSheets(s: SheetSpec, ctx: BuildCtx, r: () => number): Built {
  const geos: BufferGeometry[] = []
  let ext = 1
  if (s.form === 'petals') {
    for (let i = 0; i < s.count; i++) {
      // each petal sweeps up from below the equator and out, cupped, pointed at both ends
      const ph = (i / s.count) * Math.PI * 2 + (r() - 0.5) * 0.5
      const lat0 = (-30 - r() * 15) * DEG, lat1 = (45 + r() * 25) * DEG
      const R0 = 1.18 + r() * 0.08, R1 = 1.2 + s.size * (0.8 + r() * 0.35)
      const wide = 0.42 + r() * 0.18
      geos.push(
        sheet(40, 12, (u, v) => {
          const lat = lerp(lat0, lat1, u)
          const R = lerp(R0, R1, u ** 1.4)
          const w = Math.sin(Math.PI * u) ** 0.75 * wide
          const across = (v * 2 - 1) * w
          const p = ph + across / Math.max(Math.cos(lat), 0.3)
          const cup = 1 - 0.12 * (1 - (v * 2 - 1) ** 2) * Math.sin(Math.PI * u)
          return new Vector3(-Math.cos(p) * Math.cos(lat), Math.sin(lat), Math.sin(p) * Math.cos(lat)).multiplyScalar(R * cup)
        }),
      )
      ext = Math.max(ext, R1)
    }
  } else {
    for (let i = 0; i < s.count; i++) {
      // a wave rising from the sea and curling over, frozen; tapered at both ends
      const c = randomDir(r)
      const fwd = perpendicular(c).applyAxisAngle(c, r() * 6.28)
      const side = new Vector3().crossVectors(c, fwd)
      const H = s.size * (0.6 + r() * 0.6), half = H * (1.6 + r())
      geos.push(
        sheet(24, 16, (u, v) => {
          const a = u * Math.PI * 1.15
          const lift = H * Math.sin(a) * (0.6 + 0.4 * u)
          const ahead = H * 0.8 * (1 - Math.cos(a))
          const across = (v * 2 - 1) * half
          const taper = Math.sin(Math.PI * v) ** 0.6
          return c.clone().multiplyScalar(0.995 + lift * taper).addScaledVector(fwd, ahead * taper).addScaledVector(side, across)
        }),
      )
      ext = Math.max(ext, 1 + H)
    }
  }
  const geo = mergeGeometries(geos)
  geos.forEach((g) => g.dispose())
  const mat = solid(s.look, ctx.shared, { side: DoubleSide, trans: 0.7, edge: s.edge ? { color: new Color(s.edge), amount: 1.6 } : undefined })
  const mesh = new Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  const group = new Group()
  group.add(mesh)
  const petals = s.form === 'petals'
  return {
    obj: group,
    parent: petals ? 'tilt' : 'spin',
    extent: ext,
    tick: (dt) => (group.rotation.y += dt * (petals ? 0.02 : 0)),
    dispose: () => disposeTree(group),
  }
}

// ---------------------------------------------------------------------------------------------
// Aurora

const AUR_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const AUR_FRAG = /* glsl */ `
uniform vec3 uA, uB;
uniform float uI, uTime;
varying vec2 vUv;
void main() {
  float x = vUv.x * 6.2831;
  float curtain = 0.5 + 0.5 * sin(x * 7.0 + sin(x * 3.0 + uTime * 0.25) * 2.0 + uTime * 0.1);
  curtain *= 0.55 + 0.45 * sin(x * 23.0 - uTime * 0.4);
  float h = vUv.y;
  float fade = smoothstep(0.0, 0.12, h) * pow(1.0 - h, 1.6);
  vec3 c = mix(uA, uB, smoothstep(0.2, 0.9, h));
  gl_FragColor = vec4(c * curtain * fade * uI, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
function buildAurora(s: AuroraSpec, ctx: BuildCtx): Built {
  const group = new Group()
  const mat = new ShaderMaterial({
    vertexShader: AUR_VERT,
    fragmentShader: AUR_FRAG,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { uA: { value: new Color(s.color) }, uB: { value: new Color(s.color2 ?? s.color) }, uI: { value: s.strength }, uTime: ctx.shared.uTime },
  })
  for (const sign of [1, -1]) {
    const lat = s.lat * DEG
    const r0 = 1.012, r1 = 1.1
    const g = new CylinderGeometry(Math.cos(lat) * r1, Math.cos(lat) * r0, Math.sin(lat) * (r1 - r0), 96, 1, true)
    if (sign < 0) g.rotateX(Math.PI)
    g.translate(0, sign * Math.sin(lat) * (r0 + r1) * 0.5, 0)
    group.add(new Mesh(g, mat))
  }
  return { obj: group, parent: 'tilt', extent: 1.1, dispose: () => disposeTree(group) }
}

// ---------------------------------------------------------------------------------------------
// Cavity

export function cavityHole(s: CavitySpec): Hole {
  return { dir: dirFromLatLon(s.lat, s.lon), cos: Math.cos(s.angle * DEG) }
}

function buildCavity(s: CavitySpec, ctx: BuildCtx, r: () => number): Built {
  const group = new Group()
  const hole = cavityHole(s)
  // the underside of the crust, seen through the opening
  const wall = new Mesh(
    new SphereGeometry(0.985, 96, 48),
    patchMaterial(new MeshPhysicalMaterial({ color: new Color(s.wall), roughness: 0.9, side: BackSide, emissive: new Color(s.vein), emissiveMap: ctx.emissive, emissiveIntensity: ctx.emissive ? 1.2 : 0 }), ctx.shared, { interior: true }),
  )
  group.add(wall)
  // terraced inner shells, each opening a little narrower, down to a glowing core
  const shells: [number, number, string][] = [[0.82, 0.78, s.wall], [0.64, 0.55, s.core], [0.46, 0.34, s.wall]]
  shells.forEach(([rad, k, col], i) => {
    const cut = { dir: hole.dir, cos: Math.cos(Math.acos(hole.cos) * k) }
    const m = patchMaterial(
      new MeshPhysicalMaterial({ color: new Color(col), roughness: i === 1 ? 0.45 : 0.85, metalness: i === 1 ? 0.75 : 0.1, side: DoubleSide, emissive: new Color(s.vein), emissiveMap: ctx.emissive, emissiveIntensity: ctx.emissive ? 0.8 : 0 }),
      ctx.shared,
      { interior: true, cut },
    )
    const mesh = new Mesh(new SphereGeometry(rad, 96, 48), m)
    mesh.receiveShadow = true
    mesh.castShadow = true
    group.add(mesh)
  })
  const core = new Mesh(new IcosahedronGeometry(0.22, 3), new MeshPhysicalMaterial({ color: new Color(s.core), emissive: new Color(s.vein), emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 }))
  group.add(core)
  // struts bracing the shells
  const struts: BufferGeometry[] = []
  for (let i = 0; i < 10; i++) {
    const d = hole.dir.clone().applyAxisAngle(perpendicular(hole.dir), r() * Math.acos(hole.cos) * 0.9).applyAxisAngle(hole.dir, r() * 6.28).normalize()
    struts.push(tube([d.clone().multiplyScalar(0.25), d.clone().multiplyScalar(0.6), d.clone().multiplyScalar(0.97)], 0.012, 0.02, 6))
  }
  const sm = new Mesh(mergeGeometries(struts), patchMaterial(new MeshPhysicalMaterial({ color: new Color(s.core), roughness: 0.5, metalness: 0.8 }), ctx.shared, { interior: true }))
  struts.forEach((g) => g.dispose())
  sm.castShadow = true
  group.add(sm)
  return { obj: group, parent: 'spin', extent: 1, dispose: () => disposeTree(group) }
}

// ---------------------------------------------------------------------------------------------

export function buildStructure(s: Structure, ctx: BuildCtx, index: number): Built {
  const r = rng(ctx.seed * 131 + index * 977 + 7)
  switch (s.type) {
    case 'ring': return buildRing(s, ctx, r)
    case 'debris': return buildDebris(s, ctx, r)
    case 'spikes': return buildSpikes(s, ctx, r)
    case 'tubes': return buildTubes(s, ctx, r)
    case 'particles': return buildParticles(s, ctx, r)
    case 'sheets': return buildSheets(s, ctx, r)
    case 'aurora': return buildAurora(s, ctx)
    case 'cavity': return buildCavity(s, ctx, r)
  }
}
