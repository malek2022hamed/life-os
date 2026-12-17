// GPU texture generator for the 3D planets. One fragment shader, run once per map, writes an
// equirectangular texture whose texel (u, v) matches three.js SphereGeometry's UV at that point:
// noise is sampled on the sphere itself, so there is no seam at u = 0/1.
//
// Passes (MODE, one program each):
//   0 height  : packed 16-bit height in RG, crack mask in B, storm mask in A. Everything else reads it.
//   1 albedo  : base colour (written to an sRGB target, so linear values go in).
//   2 normal  : tangent-space normal from the height's slope (x east along +u, y north along +v).
//   3 orm     : R cavity, G roughness, B metalness (three.js reads roughness from G).
//   4 emissive: lava veins or city lights (sRGB target).
//   5 clouds  : coverage in every channel (used as alphaMap and bumpMap).
//   6 nebula  : the faint space backdrop (sRGB target).
//   7 masks   : the surface patterns (accents), drawn first: R and G the two masks, B the cell id,
//               A the cell's plate offset. The height and every later pass read it.

export const BAKE_VERT = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

export const BAKE_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

uniform vec2 uSize;
// Always 0. Loop bounds include it so that Direct3D (Windows) keeps them as loops: unrolled,
// these noise loops take its shader compiler minutes.
uniform int uZero;
// The pass is fixed when the program is built (one small program per pass), so each program
// holds only its own code; uMode reads as a constant below.
#ifndef MODE
#define MODE 1
#endif
#define uMode MODE
uniform int uKind;          // 0 terrain, 1 gas
uniform vec3 uSeed;
uniform sampler2D uHeight;

uniform float uScale, uWarp, uRidge, uDetail, uCraters, uSea, uDunes, uRelief;
uniform float uCrackScale, uCrackWidth, uCrackGlow;
uniform int uCrackStyle;    // 0 plates, 1 lines
uniform vec3 uCrackColor, uDeep, uShallow, uIce;
uniform float uIceFrom;
uniform vec3 uRamp[6];
uniform float uRampPos[6];
uniform int uRampN;
uniform vec3 uRough;        // land, sea, ice
uniform vec3 uLights;
uniform float uLightsAmount;
uniform vec3 uDry, uWet;
uniform float uBiome;       // 0 = colour by height only, 1 = climate zones

uniform float uBandCount, uTurb;
uniform vec4 uStormA[4];    // xyz centre on the unit sphere, w size
uniform vec4 uStormB[4];    // rgb colour, a spin
uniform int uStormN;

uniform float uCloudCover, uCloudScale;
uniform vec3 uNebA, uNebB;

uniform sampler2D uMask;
uniform int uAccN;
uniform int uAccType[2];    // 0 veins 1 cells 2 spots 3 rings 4 swirls 5 strata 6 grid 7 cap
uniform vec4 uAccA[2];      // scale, width, amount, relief
uniform vec4 uAccB[2];      // glow (relative to the peak), roughness (<0 keep), metalness (<0 keep), where
uniform vec3 uAccCol[2], uAccCol2[2];
uniform float uPlateTint;
uniform vec2 uMetal;        // land, sea
uniform float uCrackGlowRel, uLightsRel, uGasGlow;

out vec4 fragColor;

const float PI = 3.141592653589793;

// pcg3d integer hash (Jarzynski & Olano 2020): stable on mobile GPUs, unlike sin()-based hashes.
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 rnd3(ivec3 c) { return vec3(pcg3d(uvec3(c + 65536))) * (1.0 / 4294967295.0); }

// Gradient noise with a quintic fade, about -0.7..0.7.
float gn(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n000 = dot(rnd3(i) * 2.0 - 1.0, f);
  float n100 = dot(rnd3(i + ivec3(1, 0, 0)) * 2.0 - 1.0, f - vec3(1, 0, 0));
  float n010 = dot(rnd3(i + ivec3(0, 1, 0)) * 2.0 - 1.0, f - vec3(0, 1, 0));
  float n110 = dot(rnd3(i + ivec3(1, 1, 0)) * 2.0 - 1.0, f - vec3(1, 1, 0));
  float n001 = dot(rnd3(i + ivec3(0, 0, 1)) * 2.0 - 1.0, f - vec3(0, 0, 1));
  float n101 = dot(rnd3(i + ivec3(1, 0, 1)) * 2.0 - 1.0, f - vec3(1, 0, 1));
  float n011 = dot(rnd3(i + ivec3(0, 1, 1)) * 2.0 - 1.0, f - vec3(0, 1, 1));
  float n111 = dot(rnd3(i + ivec3(1, 1, 1)) * 2.0 - 1.0, f - vec3(1, 1, 1));
  return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y), mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}

const mat3 ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);

float fbm(vec3 p, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int k = 0; k < 9 + uZero; k++) {
    if (k >= oct) break;
    s += a * gn(p); n += a;
    p = ROT * p * 2.03 + vec3(0.131, -0.217, 0.173);
    a *= 0.5;
  }
  return s / n;
}

float ridged(vec3 p, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int k = 0; k < 8 + uZero; k++) {
    if (k >= oct) break;
    float r = 1.0 - abs(gn(p) * 1.6);
    s += a * r * r; n += a;
    p = ROT * p * 2.07 + vec3(0.31);
    a *= 0.5;
  }
  return s / n;
}

vec3 sphereAt(vec2 uv) {
  float th = (1.0 - uv.y) * PI, ph = uv.x * 2.0 * PI;
  return vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th));
}

vec3 ramp(float t) {
  vec3 c = uRamp[0];
  for (int k = 1; k < 6 + uZero; k++) {
    if (k >= uRampN) break;
    c = mix(c, uRamp[k], smoothstep(uRampPos[k - 1], uRampPos[k], t));
  }
  return c;
}

vec3 rotAround(vec3 p, vec3 ax, float a) {
  float c = cos(a), s = sin(a);
  return p * c + cross(ax, p) * s + ax * dot(ax, p) * (1.0 - c);
}

// Winds the point around each storm centre, more strongly near the eye: a spiral.
vec3 swirl(vec3 p, out float mask, out int which) {
  mask = 0.0; which = 0;
  for (int k = 0; k < 4 + uZero; k++) {
    if (k >= uStormN) break;
    vec3 c = uStormA[k].xyz; float s = uStormA[k].w;
    float d = distance(p, c);
    if (d > s * 3.0) continue;
    p = normalize(rotAround(p, c, uStormB[k].a * exp(-d / (s * 0.45)) * smoothstep(s * 3.0, s * 1.2, d)));
    float m = 1.0 - smoothstep(s * 0.55, s * 1.05, d);
    if (m > mask) { mask = m; which = k; }
  }
  return p;
}

float craterShape(float x) {
  if (x >= 1.5) return 0.0;
  float bowl = x < 1.0 ? max(x * x - 1.0, -0.7) * 0.9 : 0.0;
  float rim = 0.32 * exp(-pow((x - 1.0) * 3.4, 2.0)) * (1.0 - smoothstep(1.2, 1.5, x));
  return bowl + rim;
}

float craterLayer(vec3 p, float scale, float chance, int salt) {
  vec3 q = p * scale + uSeed * 0.37;
  ivec3 c = ivec3(floor(q));
  vec3 f = fract(q);
  float h = 0.0;
  for (int z = -1; z <= 1 + uZero; z++) for (int y = -1; y <= 1 + uZero; y++) for (int x = -1; x <= 1 + uZero; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 r = rnd3(c + o + ivec3(salt, 17, 53));
    if (r.z > chance) continue;
    vec3 at = vec3(o) + rnd3(c + o + ivec3(7, salt, 3)) * 0.8 + 0.1;
    float rad = mix(0.22, 0.48, r.x * r.x);
    h += craterShape(length(f - at) / rad) * rad;
  }
  return h;
}

// Distance to the nearest edge between cells: a network of plates (lava crust, broken ice).
float cellEdge(vec3 q) {
  ivec3 c = ivec3(floor(q));
  vec3 f = fract(q);
  float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1 + uZero; z++) for (int y = -1; y <= 1 + uZero; y++) for (int x = -1; x <= 1 + uZero; x++) {
    ivec3 o = ivec3(x, y, z);
    float d = length(f - vec3(o) - rnd3(c + o + ivec3(11, 23, 37)));
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}

float crackMask(vec3 p) {
  vec3 q = p * uCrackScale + uSeed * 0.21;
  float m;
  if (uCrackStyle == 0) {
    // bend the cell walls so the plates look torn rather than tiled
    q += 0.7 * vec3(fbm(q * 0.7 + 3.1, 3), fbm(q * 0.7 + 7.7, 3), fbm(q * 0.7 + 1.3, 3));
    q += 0.12 * vec3(gn(q * 4.0), gn(q * 4.0 + 5.0), gn(q * 4.0 + 9.0));
    // plates: wide rifts at low frequency, finer cracks inside the plates
    float big = 1.0 - smoothstep(0.0, uCrackWidth, cellEdge(q));
    float small = 1.0 - smoothstep(0.0, uCrackWidth * 0.55, cellEdge(q * 2.7 + 4.0));
    m = max(big, small * 0.8 * smoothstep(-0.15, 0.2, gn(q * 0.8 + 2.0)));
  } else {
    q += 0.3 * vec3(gn(q * 1.1 + 3.1), gn(q * 1.1 + 7.7), gn(q * 1.1 + 1.3));
    // lineae: long thin lines criss-crossing the globe, each fading in and out along its length
    float a = 1.0 - smoothstep(0.0, uCrackWidth, abs(gn(q * vec3(0.6, 1.4, 0.6))));
    float b = 1.0 - smoothstep(0.0, uCrackWidth * 0.8, abs(gn(q.zxy * vec3(1.3, 0.5, 1.3) + 9.0)));
    float c = 1.0 - smoothstep(0.0, uCrackWidth * 0.6, abs(gn(q * 2.4 + 17.0)));
    m = max(max(a * smoothstep(-0.2, 0.2, gn(q * 1.7 + 5.0)), b * smoothstep(-0.2, 0.2, gn(q * 1.7 + 8.0))), c * 0.5);
  }
  return m * smoothstep(-0.3, 0.1, gn(p * 2.0 + uSeed * 0.3 + 11.0)); // some regions untouched
}

// Nearest and second-nearest feature points: x = d1, y = d2. id is the nearest cell's random
// triple, rel the vector from its centre to p.
vec2 voro(vec3 q, out vec3 id, out vec3 rel) {
  ivec3 c = ivec3(floor(q));
  vec3 f = fract(q);
  float d1 = 8.0, d2 = 8.0;
  id = vec3(0.5); rel = vec3(0.0);
  for (int z = -1; z <= 1 + uZero; z++) for (int y = -1; y <= 1 + uZero; y++) for (int x = -1; x <= 1 + uZero; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 v = vec3(o) + rnd3(c + o + ivec3(11, 23, 37)) - f;
    float d = length(v);
    if (d < d1) { d2 = d1; d1 = d; id = rnd3(c + o + ivec3(5, 91, 29)); rel = -v; }
    else if (d < d2) d2 = d;
  }
  return vec2(d1, d2);
}

// One function per pattern. Each planet's shader is compiled with only its own two patterns
// (ACC0_FN / ACC1_FN, set by the baker): with all eight inlined twice, Direct3D's compiler (which
// unrolls every loop) takes far too long on Windows.
// veins: contour lines of warped noise branch and rejoin like channels, roots or mycelium
float pVeins(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 r = q + 0.7 * vec3(fbm(q * 0.7 + 1.0, 4), fbm(q * 0.7 + 4.0, 4), fbm(q * 0.7 + 8.0, 4));
  float a = 1.0 - smoothstep(0.0, w, abs(fbm(r, 5)));
  float b = 1.0 - smoothstep(0.0, w * 0.6, abs(fbm(r * 2.3 + 5.0, 4)));
  cell = fbm(r * 0.5, 3) + 0.5; plate = 0.5;
  return max(a, b * 0.75 * smoothstep(-0.1, 0.25, fbm(r * 0.9 + 3.0, 3)));
}
// cells: angular plates with fissures between them; each plate gets its own tilted facet
float pCells(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 id, rel;
  vec3 r = q + 0.22 * vec3(fbm(q * 1.3 + 2.0, 3), fbm(q * 1.3 + 6.0, 3), fbm(q * 1.3 + 9.0, 3));
  vec2 d = voro(r, id, rel);
  cell = id.x;
  plate = clamp(0.5 + (id.y - 0.5) * 0.6 + dot(rel, id * 2.0 - 1.0) * 0.45, 0.0, 1.0);
  return 1.0 - smoothstep(0.0, w, d.y - d.x);
}
// spots: scattered round features (windows in the crust, lakes, deposits) with a soft rim
float pSpots(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 id, rel;
  vec2 d = voro(q, id, rel);
  float rad = mix(0.16, 0.42, id.y);
  float edge = d.x + 0.06 * gn(q * 6.0);
  cell = id.x; plate = 1.0 - edge / rad;
  return (1.0 - smoothstep(rad * 0.7, rad, edge)) * step(id.z, 0.6);
}
// rings: concentric bands around basins
float pRings(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 id, rel;
  vec2 d = voro(q, id, rel);
  float s = d.x / mix(0.5, 0.8, id.y) + 0.12 * fbm(q * 3.0, 3);
  float band = 0.5 + 0.5 * sin(s * 26.0 + id.x * 6.28);
  cell = id.x; plate = 0.5;
  return smoothstep(1.0 - w * 8.0, 1.0, band) * (1.0 - smoothstep(0.7, 1.0, s)) * smoothstep(0.08, 0.2, s);
}
// swirls: spiral arms wound around centres, like currents or canopies seen from orbit
float pSwirls(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 id, rel;
  vec2 d = voro(q * 0.8, id, rel);
  vec3 t1 = normalize(cross(p, vec3(0.31, 0.95, 0.12)));
  vec3 t2 = cross(p, t1);
  vec2 l = vec2(dot(rel, t1), dot(rel, t2));
  float rad = length(l);
  float dirn = id.x > 0.5 ? 1.0 : -1.0;
  float arms = sin(atan(l.y, l.x) * 2.0 + dirn * log(rad + 0.02) * 5.0 + 2.0 * fbm(q * 1.5, 3));
  float m = smoothstep(1.0 - w * 6.0, 1.0, 0.5 + 0.5 * arms) * (1.0 - smoothstep(0.3, 0.62, rad)) * smoothstep(0.0, 0.06, rad);
  cell = id.x; plate = 0.5;
  return max(m, (1.0 - smoothstep(0.0, 0.07, rad)) * 0.8);
}
// strata: layered bands of rock, bent by the terrain
float pStrata(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 ax = normalize(vec3(0.2, 1.0, 0.35) + fract(uSeed) * 0.3);
  float s = dot(p, ax) * 9.0 + 2.6 * fbm(q, 4);
  cell = fract(s * 0.159); plate = 0.5;
  return smoothstep(1.0 - w * 6.0, 1.0, 0.5 + 0.5 * sin(s));
}
// grid: straight grooves meeting at angles, an ancient network cut into the crust
float pGrid(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  vec3 r = q + 0.08 * vec3(gn(q * 2.0), gn(q * 2.0 + 3.0), gn(q * 2.0 + 7.0));
  vec3 f = abs(fract(r) - 0.5);
  vec3 k = rnd3(ivec3(floor(r)) + ivec3(3, 7, 1));
  vec3 l = (1.0 - smoothstep(0.0, w, f)) * step(k, vec3(0.6));
  vec3 r2 = r * 2.7 + 5.0;
  vec3 f2 = abs(fract(r2) - 0.5);
  vec3 k2 = rnd3(ivec3(floor(r2)) + ivec3(9, 2, 4));
  vec3 l2 = (1.0 - smoothstep(0.0, w, f2)) * step(k2, vec3(0.35));
  cell = k.x; plate = 0.5;
  return max(max(max(l.x, l.y), l.z), max(max(l2.x, l2.y), l2.z) * 0.7);
}
// cap: one side of the globe, with a ragged edge (amount sets how much)
float pCap(vec3 p, vec3 q, float w, float amt, out float cell, out float plate) {
  cell = 0.5; plate = 0.5;
  return smoothstep(-w, w, dot(p, normalize(vec3(-1.0, 0.15, 0.25))) + 0.35 * fbm(q, 5) - (1.0 - 2.0 * amt));
}

#ifndef CRATERS
#define CRATERS 1
#endif
#ifndef CRACKS
#define CRACKS 1
#endif
#ifndef ACC0_FN
#define ACC0_FN pCap
#endif
#ifndef ACC1_FN
#define ACC1_FN pCap
#endif

vec3 accQ(int i, vec3 p) { return p * uAccA[i].x + uSeed * (0.31 + float(i) * 0.17) + float(i) * 13.0; }

// Most patterns cover only part of the globe; the hemisphere already says how much.
float accentRegion(int i, vec3 p, float m) {
  float amt = uAccA[i].z;
  if (uAccType[i] == 7 || amt >= 0.99) return m;
  return m * smoothstep(1.0 - amt - 0.08, 1.0 - amt + 0.08, fbm(p * 1.3 + uSeed * 0.5 + float(i) * 7.0, 4) + 0.5);
}

// Whether accent i may appear here: 0 anywhere, 1 land, 2 sea, 3 lowlands, 4 highlands.
float accentGate(int i, float h) {
  int on = int(uAccB[i].w);
  bool hasSea = uKind == 0 && uSea > 0.0;
  if (on == 1) return hasSea ? smoothstep(uSea - 0.005, uSea + 0.01, h) : 1.0;
  if (on == 2) return hasSea ? 1.0 - smoothstep(uSea - 0.01, uSea + 0.005, h) : 0.0;
  float k = hasSea ? (h - uSea) / max(1.0 - uSea, 0.001) : h;
  if (on == 3) return 1.0 - smoothstep(0.35, 0.55, k);
  if (on == 4) return smoothstep(0.45, 0.65, k);
  return 1.0;
}

float terrainHeight(vec3 p, ivec2 px, out float crack) {
  vec3 q = p * uScale + uSeed;
  vec3 w = vec3(fbm(q + vec3(1.7, 9.2, 3.1), 4), fbm(q + vec3(8.3, 2.8, 5.4), 4), fbm(q + vec3(4.1, 6.3, 1.9), 4));
  vec3 qw = q + uWarp * w;
  float h = 0.5 + 1.25 * fbm(qw, 7);
  float inland = smoothstep(uSea, uSea + 0.22, h);
  vec3 rq = qw * 1.7 + 4.0 + 0.6 * vec3(fbm(qw * 2.3 + 2.0, 3), fbm(qw * 2.3 + 6.0, 3), fbm(qw * 2.3 + 9.0, 3));
  h += uRidge * 0.3 * (ridged(rq, 5) - 0.5) * mix(0.2, 1.0, inland);
  h += uDetail * 0.07 * fbm(p * uScale * 11.0 + uSeed * 1.3, 5);
#if CRATERS
  if (uCraters > 0.0) {
    float c = craterLayer(p, 4.0, 0.45, 1) * 1.0 + craterLayer(p, 10.0, 0.55, 2) * 0.55 + craterLayer(p, 24.0, 0.65, 3) * 0.3;
    h += uCraters * 0.22 * c;
  }
#endif
  if (uDunes > 0.0) {
    vec3 d = p * 70.0 + 2.0 * vec3(gn(p * 6.0), gn(p * 6.0 + 4.0), gn(p * 6.0 + 9.0));
    float lowland = 1.0 - smoothstep(0.35, 0.6, h);
    h += uDunes * 0.012 * (sin(d.x + d.z * 0.6) * 0.5 + 0.5) * lowland;
  }
  if (uAccN > 0) {
    vec4 mk = texelFetch(uMask, px, 0);
    float base = h;
    for (int i = 0; i < 2 + uZero; i++) {
      if (i >= uAccN) break;
      float m = (i == 0 ? mk.r : mk.g) * accentGate(i, base);
      h += uAccA[i].w * 0.08 * m;
      // crystal plates stand at their own heights, so each facet catches the light differently
      if (i == 0 && uAccType[0] == 1) h += (mk.a - 0.5) * abs(uAccA[0].w) * 0.14 * accentGate(0, base) * (1.0 - m);
    }
  }
#if CRACKS
  crack = uCrackWidth > 0.0 ? crackMask(p) : 0.0;
#else
  crack = 0.0;
#endif
  h -= crack * 0.035;
  return clamp(h, 0.0, 1.0);
}

float gasBand(vec3 p, out float storm, out int which) {
  vec3 q = swirl(p, storm, which);
  vec3 s = q + uSeed * 0.1;
  float lat = q.y;
  float wobble = uTurb * (0.35 * fbm(vec3(s.x * 2.0, s.y * 9.0, s.z * 2.0) + uSeed, 5) + 0.12 * fbm(s * 7.0, 4));
  float v = (lat + wobble) * uBandCount * 0.5;
  float tri = abs(fract(v) * 2.0 - 1.0);
  // fine filaments that run along the bands
  tri += 0.06 * fbm(vec3(s.x * 6.0, s.y * 40.0, s.z * 6.0), 4);
  return clamp(tri, 0.0, 1.0);
}

ivec2 wrapTexel(ivec2 c) {
  int w = int(uSize.x), h = int(uSize.y);
  return ivec2((c.x + w) % w, clamp(c.y, 0, h - 1));
}
vec4 hTex(ivec2 c) { return texelFetch(uHeight, wrapTexel(c), 0); }
float hAt(ivec2 c) { vec4 t = hTex(c); return t.r + t.g / 255.0; }
float surfaceAt(ivec2 c) { float h = hAt(c); return uKind == 0 && uSea > 0.0 ? max(h, uSea) : h; }

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 p = sphereAt(uv);

  if (uMode == 6) {
    float a = fbm(p * 1.6 + uSeed, 6) + 0.5;
    float b = fbm(p * 3.1 + uSeed * 1.7 + 7.0, 6) + 0.5;
    float dust = smoothstep(0.35, 0.75, fbm(p * 5.0 + 3.0, 5) + 0.5);
    vec3 col = vec3(0.0016, 0.0018, 0.004);
    col += uNebA * pow(smoothstep(0.42, 0.95, a), 2.2) * 0.05;
    col += uNebB * pow(smoothstep(0.5, 1.0, b), 2.0) * 0.035;
    fragColor = vec4(col * (1.0 - 0.6 * dust), 1.0);
    return;
  }

  if (uMode == 5) {
    float m; int k;
    vec3 q = swirl(p, m, k);
    vec3 c = q * uCloudScale + uSeed * 2.1;
    c += 0.55 * vec3(fbm(c * 0.6 + 1.0, 3), fbm(c * 0.6 + 5.0, 3), fbm(c * 0.6 + 9.0, 3));
    // cloud belts: the rainy equator and the stormy mid-latitudes, clear skies in the subtropics
    float lc = abs(q.y);
    float zone = 0.16 * exp(-pow(lc / 0.12, 2.0)) + 0.14 * exp(-pow((lc - 0.72) / 0.16, 2.0)) - 0.15 * exp(-pow((lc - 0.4) / 0.11, 2.0));
    float n = fbm(vec3(c.x, c.y * 1.8, c.z), 8) + 0.5 + zone;
    float base = smoothstep(1.0 - uCloudCover - 0.04, 1.0 - uCloudCover + 0.3, n);
    float detail = fbm(c * 7.0 + 3.0, 5) + 0.5;
    float wisps = 1.0 - abs(gn(vec3(c.x * 3.0, c.y * 10.0, c.z * 3.0)) * 1.8); // streaks along the winds
    float cover = base * mix(0.3, 1.05, detail);
    cover *= 0.7 + 0.4 * wisps;
    cover = clamp(cover * 1.2, 0.0, 1.0);
    cover = max(cover, m * 0.85 * smoothstep(0.35, 0.6, n)); // cyclone bodies stay dense
    fragColor = vec4(vec3(clamp(cover, 0.0, 1.0)), 1.0);
    return;
  }

  if (uMode == 7) {
    vec4 o = vec4(0.0, 0.0, 0.5, 0.5);
    float cell, plate;
    if (uAccN > 0) { o.r = accentRegion(0, p, ACC0_FN(p, accQ(0, p), uAccA[0].y, uAccA[0].z, cell, plate)); o.b = cell; o.a = plate; }
    if (uAccN > 1) { o.g = accentRegion(1, p, ACC1_FN(p, accQ(1, p), uAccA[1].y, uAccA[1].z, cell, plate)); if (uAccType[0] != 1) o.b = cell; }
    fragColor = o;
    return;
  }

  if (uMode == 0) {
    float h, crack = 0.0, storm = 0.0; int which = 0;
    if (uKind == 1) h = gasBand(p, storm, which);
    else h = terrainHeight(p, px, crack);
    float hi = floor(h * 255.0) / 255.0;
    fragColor = vec4(hi, fract(h * 255.0), crack, uKind == 1 ? (float(which * 64) + round(storm * 60.0)) / 255.0 : 0.0);
    return;
  }

  vec4 t = hTex(px);
  float h = t.r + t.g / 255.0;
  float crack = t.b;
  float lat = abs(p.y);
  vec4 mk = uAccN > 0 ? texelFetch(uMask, px, 0) : vec4(0.0, 0.0, 0.5, 0.5);
  float acc0 = uAccN > 0 ? mk.r * accentGate(0, h) : 0.0;
  float acc1 = uAccN > 1 ? mk.g * accentGate(1, h) : 0.0;

  if (uMode == 2) {
    float th = (1.0 - (float(px.y) + 0.5) / uSize.y) * PI;
    float du = 2.0 * PI * max(sin(th), 0.12) / uSize.x;
    float dv = PI / uSize.y;
    float relief = uKind == 1 ? uRelief * 0.15 : uRelief;
    float sx = (surfaceAt(px + ivec2(1, 0)) - surfaceAt(px - ivec2(1, 0))) * relief / (2.0 * du);
    float sy = (surfaceAt(px + ivec2(0, 1)) - surfaceAt(px - ivec2(0, 1))) * relief / (2.0 * dv);
    fragColor = vec4(normalize(vec3(-sx, -sy, 1.0)) * 0.5 + 0.5, 1.0);
    return;
  }

  bool sea = uKind == 0 && uSea > 0.0 && h < uSea;
  float var = fbm(p * 3.0 + uSeed * 0.7, 4);
  float iceEdge = uIceFrom + var * 0.1;
  float ice = uKind == 0 && uIceFrom < 1.0 ? smoothstep(iceEdge, iceEdge + 0.035, lat) : 0.0;

  // cavity: how far this texel sits below its neighbourhood (crater floors, valleys)
  float avg = 0.0;
  for (int k = 0; k < 8 + uZero; k++) {
    float a = float(k) * PI * 0.25;
    avg += surfaceAt(px + ivec2(round(cos(a) * 3.0), round(sin(a) * 3.0)));
  }
  avg /= 8.0;
  float cav = clamp(1.0 + (surfaceAt(px) - avg) * 14.0, 0.55, 1.15);

  if (uMode == 3) {
    float rough = sea ? uRough.y : uRough.x;
    rough = mix(rough, uRough.z, ice);
    if (uKind == 1) rough = uRough.x;
    float metal = sea ? uMetal.y : uMetal.x;
    if (uAccB[0].y >= 0.0) rough = mix(rough, uAccB[0].y, acc0);
    if (uAccB[0].z >= 0.0) metal = mix(metal, uAccB[0].z, acc0);
    if (uAccB[1].y >= 0.0) rough = mix(rough, uAccB[1].y, acc1);
    if (uAccB[1].z >= 0.0) metal = mix(metal, uAccB[1].z, acc1);
    rough = clamp(rough + 0.06 * var, 0.04, 1.0);
    fragColor = vec4(cav, rough, metal * (1.0 - ice), 1.0);
    return;
  }

  if (uMode == 4) {
    vec3 e = vec3(0.0);
    if (uCrackGlow > 0.0) {
      float heat = smoothstep(-0.25, 0.35, fbm(p * 3.0 + uSeed * 0.4, 4)); // some rifts have cooled
      float core = pow(crack, 3.0);
      float pools = (1.0 - smoothstep(0.1, 0.18, h)) * smoothstep(0.0, 0.3, fbm(p * 14.0, 3));
      vec3 hotCol = mix(uCrackColor, vec3(1.0, 0.82, 0.45), core * 0.6);
      e = hotCol * max(core, pools * 0.6) * heat * (0.7 + 0.6 * (fbm(p * 40.0, 3) + 0.5)) * uCrackGlowRel;
    }
    for (int i = 0; i < 2 + uZero; i++) {
      if (i >= uAccN || uAccB[i].x <= 0.0) continue;
      float m = i == 0 ? acc0 : acc1;
      // brightest in the middle of a channel or window, uneven along it
      float vary = 0.45 + 0.9 * smoothstep(-0.3, 0.35, fbm(p * 2.6 + uSeed * 0.4 + float(i) * 3.0, 4));
      float fine = 0.75 + 0.5 * (fbm(p * 38.0 + float(i) * 7.0, 3) + 0.5);
      vec3 c = mix(uAccCol[i], uAccCol2[i], smoothstep(0.55, 1.0, m));
      e += c * m * m * uAccB[i].x * vary * fine;
    }
    if (uKind == 1 && uGasGlow > 0.0) {
      int code = int(round(t.a * 255.0));
      int which = min(code / 64, 3);
      float m = float(code - which * 64) / 60.0;
      e += uStormB[which].rgb * m * m * (0.6 + 0.6 * h);
    }
    if (uLightsAmount > 0.0 && !sea) {
      float coast = 1.0 - smoothstep(uSea + 0.015, uSea + 0.16, h);
      float towns = smoothstep(0.08, 0.32, fbm(p * 34.0 + uSeed, 4));
      float grain = step(0.62, rnd3(ivec3(floor(p * 900.0))).x);
      e += uLights * coast * towns * grain * (1.0 - ice) * uLightsAmount * uLightsRel;
    }
    fragColor = vec4(e, 1.0);
    return;
  }

  // uMode == 1: albedo
  vec3 col;
  if (uKind == 1) {
    col = ramp(h);
    col *= 0.93 + 0.14 * (fbm(p * 18.0 + uSeed, 4) + 0.5);
    int code = int(round(t.a * 255.0));
    int which = min(code / 64, 3);
    float m = float(code - which * 64) / 60.0;
    col = mix(col, uStormB[which].rgb * (0.75 + 0.45 * h), m * 0.85);
  } else if (sea) {
    col = mix(uDeep, uShallow, pow(smoothstep(uSea - 0.2, uSea, h), 2.2));
    col *= 0.9 + 0.2 * (var + 0.5);
  } else {
    float k = uSea > 0.0 ? (h - uSea) / max(1.0 - uSea, 0.001) : h;
    col = ramp(clamp(k + var * 0.16, 0.0, 1.0));
    if (uBiome > 0.0) {
      // drier in the subtropics and deep inland, wetter near the equator and the coasts
      float moist = fbm(p * 2.2 + uSeed * 0.5 + 13.0, 5) * 1.6;
      moist += 0.5 * exp(-pow(lat / 0.22, 2.0)) - 0.55 * exp(-pow((lat - 0.45) / 0.14, 2.0));
      moist += 0.35 * (1.0 - smoothstep(0.0, 0.12, k)) - 0.02;
      float dry = smoothstep(0.1, -0.25, moist);
      float wet = smoothstep(0.15, 0.5, moist);
      vec3 zone = mix(mix(col, uDry * (0.85 + 0.3 * (fbm(p * 9.0, 3) + 0.5)), dry), uWet, wet * 0.7);
      float high = smoothstep(0.45, 0.8, k);   // mountains keep their rock and snow
      col = mix(zone, col, high);
    }
    if (uPlateTint > 0.0) col = mix(col, ramp(mk.b) * (0.9 + 0.2 * (var + 0.5)), uPlateTint * (1.0 - acc0));
    col *= 0.88 + 0.24 * (fbm(p * uScale * 16.0 + uSeed, 4) + 0.5);
    col *= cav;
    if (uCrackWidth > 0.0) col = uCrackGlow > 0.0 ? mix(col, col * 0.35 + uCrackColor * 0.08, crack) : mix(col, uCrackColor, crack * 0.8);
  }
  if (uKind == 0) {
    for (int i = 0; i < 2 + uZero; i++) {
      if (i >= uAccN) break;
      float m = i == 0 ? acc0 : acc1;
      // glowing patterns read darker by day (the light is below), the others take their own colour
      vec3 c = uAccB[i].x > 0.0 ? uAccCol[i] * 0.3 : mix(uAccCol[i], uAccCol2[i], mk.b) * (0.85 + 0.3 * (var + 0.5));
      col = mix(col, c * mix(1.0, cav, 0.6), m * 0.9);
    }
  }
  col = mix(col, uIce * (0.92 + 0.08 * cav), ice);
  fragColor = vec4(max(col, 0.0), 1.0);
}
`
