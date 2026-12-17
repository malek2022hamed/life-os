// What shiny surfaces reflect: a dim sky with a soft glow toward the sun and a faint tint, made
// into a prefiltered environment map (PMREM). Only planets with metal, glass or mirror-like seas ask
// for it; it is rebuilt when the sun moves. Nothing is downloaded.
import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, type WebGLRenderTarget, type WebGLRenderer } from 'three'

const VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const FRAG = /* glsl */ `
uniform vec3 uSun, uSunCol, uTint;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float s = max(dot(d, uSun), 0.0);
  vec3 c = vec3(0.004, 0.005, 0.009) + uTint * (0.02 + 0.02 * d.y);
  c += uSunCol * (pow(s, 600.0) * 40.0 + pow(s, 24.0) * 0.6 + pow(s, 3.0) * 0.05);
  gl_FragColor = vec4(c, 1.0);
}
`

export class EnvSky {
  private pmrem: PMREMGenerator
  private scene = new Scene()
  private mat: ShaderMaterial
  private rt: WebGLRenderTarget | null = null
  private key = ''

  constructor(renderer: WebGLRenderer) {
    this.pmrem = new PMREMGenerator(renderer)
    this.mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: BackSide,
      depthWrite: false,
      uniforms: { uSun: { value: new Vector3() }, uSunCol: { value: new Color() }, uTint: { value: new Color() } },
    })
    this.scene.add(new Mesh(new SphereGeometry(10, 48, 24), this.mat))
  }

  /** The environment map for this sun; rebuilt only when something changed. */
  update(sunDir: Vector3, sunColor: Color, tint: Color) {
    const key = [...sunDir.toArray(), sunColor.getHex(), tint.getHex()].map((v) => v.toFixed?.(3) ?? v).join()
    if (key === this.key && this.rt) return this.rt.texture
    this.key = key
    const u = this.mat.uniforms
    u.uSun.value.copy(sunDir).normalize()
    u.uSunCol.value.copy(sunColor)
    u.uTint.value.copy(tint)
    this.rt?.dispose()
    this.rt = this.pmrem.fromScene(this.scene, 0.02)
    return this.rt.texture
  }

  dispose() {
    this.rt?.dispose()
    this.pmrem.dispose()
    this.mat.dispose()
    this.scene.traverse((o) => (o as Mesh).geometry?.dispose())
  }
}
