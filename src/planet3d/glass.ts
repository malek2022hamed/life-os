// The Liquid Glass theme's planets: each planet becomes a coloured core inside a thick ball of clear
// glass. The view ray is bent at the glass (Snell's law), then meets the core, so the surface bulges
// and slides like a marble's; red, green and blue bend by slightly different amounts at the edge.
// Around the core the glass is really see-through. On top: a soft window of light, a thin strip low
// on the other side, the sun's own glint, and light gathered on the side away from the sun.
// It works on any planet's maps; nothing extra is baked or downloaded.

/** Core radius in planet radii. Bent light makes it look IOR times bigger, about 0.94. */
const CORE = 0.644

/** What both drawn styles (glass, neon) need to know: the point on the sphere, the eye, the size. */
export const SPHERE_PARS = /* glsl */ `
varying float vSphereR;
varying vec3 vSphereP;
varying vec3 vSphereEye;`

export const SPHERE_VERT = /* glsl */ `
vSphereP = position;
vSphereR = length(modelViewMatrix[0].xyz);
vSphereEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;`

export const GLASS_FRAG_PARS = /* glsl */ `
uniform float uCloudAmount;
uniform float uGlassTurn;
uniform vec3 uCloudColor;
uniform mat3 normalMatrix;${SPHERE_PARS}
const float CORE = ${CORE};
/** Where the bent ray meets the core (object space). */
vec3 coreHit(vec3 P, vec3 I, float ior) {
  vec3 d = refract(I, P, 1.0 / ior);
  float m = dot(P, d);
  return normalize(P + d * (-m - sqrt(max(m * m - 1.0 + CORE * CORE, 0.0))));
}
vec2 coreUv(vec3 q) {
  return vec2(atan(q.z, -q.x) / 6.2831853, 1.0 - acos(clamp(q.y, -1.0, 1.0)) / 3.14159265);
}
float glassBox(vec2 p, vec2 b, float r, float soft) {
  vec2 q = abs(p) - b + r;
  return 1.0 - smoothstep(-soft, soft, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r);
}`

/** Goes last, after the ordinary lighting. `core` is off for planets with an opening in their crust. */
export const glassFrag = (core: boolean) => /* glsl */ `
{
  vec3 V = normalize(vViewPosition), N = normalize(vNormal);
  float cosV = clamp(dot(V, N), 0.0, 1.0), edge = 1.0 - cosV;
  // how far inside the outline, in pixels: a small planet's bright rim fades out instead of breaking into dots
  float disc = sqrt(1.0 - cosV * cosV), px = max(length(dFdx(vViewPosition.xy)), length(dFdy(vViewPosition.xy))) / vSphereR;
  float inside = smoothstep(0.0, 1.6, (1.0 - disc) / px), fine = 1.0 - smoothstep(0.012, 0.05, px);
  vec3 tint = uAtmColor / max(max(uAtmColor.r, max(uAtmColor.g, uAtmColor.b)), 0.05);
  vec3 body = outgoingLight;
  float inCore = 1.0;
  ${core ? `
  vec3 P = normalize(vSphereP), I = normalize(vSphereP - vSphereEye);
  float sinV = sqrt(max(1.0 - dot(P, I) * dot(P, I), 0.0));
  float rim = CORE * 1.46, aa = max(fwidth(sinV), 0.004);
  inCore = 1.0 - smoothstep(rim - aa * 1.5, rim + aa * 0.5, sinV);
  vec3 q = coreHit(P, I, 1.46);
  vec2 uv = coreUv(q);
  // the map's seam and the rays that miss would otherwise pick the blurriest mip level
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);
  // a touch softer than the sharpest level: polished glass, not rock
  gx = clamp(gx * 1.5, -0.02, 0.02); gy = clamp(gy * 1.5, -0.02, 0.02);
  vec3 alb = vec3(0.5);
  float relief = 0.0;
  #ifdef USE_MAP
    alb = textureGrad(map, uv, gx, gy).rgb;
    float split = 0.05 * smoothstep(0.35, 0.95, sinV);
    alb.r = textureGrad(map, coreUv(coreHit(P, I, 1.46 - split)), gx, gy).r;
    alb.b = textureGrad(map, coreUv(coreHit(P, I, 1.46 + split)), gx, gy).b;
  #endif
  vec3 nq = normalize(normalMatrix * q);
  #ifdef USE_NORMALMAP
    vec2 bump = textureGrad(normalMap, uv, gx, gy).xy * 2.0 - 1.0;
    relief = dot(bump, vec2(-0.6, 0.6));
  #endif
  // richer colour, as if light passes through it rather than bouncing off
  float grey = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  alb = max(mix(vec3(grey), alb, 1.5), 0.0);
  alb = mix(alb, tint * (0.1 + grey), 0.16);
  float day = smoothstep(-0.75, 0.95, dot(nq, uSun));
  float front = clamp(dot(nq, V), 0.0, 1.0);
  body = alb * (0.26 + 1.1 * day) * (1.0 + 0.24 * relief) * (0.42 + 0.58 * front);
  float air = textureGrad(uCloudMap, uv + vec2(uCloudShift, 0.0), gx, gy).g * uCloudAmount;
  body = mix(body, uCloudColor * (0.3 + 0.75 * day), air * 0.9);
  #ifdef USE_EMISSIVEMAP
    vec3 lamp = textureGrad(emissiveMap, uv, gx, gy).rgb * emissive;
    body += lamp * mix(1.0, smoothstep(0.55, 0.1, day), uNightOnly) * 0.8;
  #endif
  // the core's own lit edge, and depth where the glass gets thick in front of it
  body += tint * tint * 0.2 * pow(1.0 - front, 3.0) * (0.35 + day);
  ` : ''}

  // light gathered on the far side: bright and full of the planet's colour
  vec3 away = normalize(vec3(-uSun.xy * 1.1 + vec2(0.12, -0.3), 0.42));
  float pool = smoothstep(0.55, 1.0, dot(N, away));
  float crescent = smoothstep(0.5, 0.98, dot(N.xy / max(length(N.xy), 0.001), normalize(away.xy))) * smoothstep(0.30, 0.72, edge) * (1.0 - smoothstep(0.80, 1.0, edge));
  vec3 gather = tint * (0.2 * tint + 0.12) * pool + mix(tint * tint, vec3(1.0), 0.14) * 1.15 * crescent;

  // clear glass around the core: faintly tinted, then a bright rim with a trace of rainbow
  vec3 bow = 0.5 + 0.5 * cos(6.2831853 * (vec3(0.0, 0.33, 0.67) + edge * 1.1 + N.x * 0.22 - N.y * 0.3 + uGlassTurn));
  float fres = pow(edge, 3.2);
  vec3 rimCol = mix(mix(tint, bow, 0.42), vec3(1.0), 0.34);
  vec3 col = mix(tint * 0.13, body, inCore) + gather;
  col += rimCol * (0.62 * fres + 0.55 * smoothstep(0.80, 0.97, edge) * mix(0.4, 1.0, fine));
  // a thin dark line between the core and the rim makes the wall of glass read as thick
  col *= 1.0 - 0.34 * smoothstep(0.50, 0.66, edge) * (1.0 - smoothstep(0.66, 0.84, edge));

  // reflections: a soft window up and to the left, a long strip low on the right
  vec3 R = reflect(-V, N);
  float cs = cos(uGlassTurn), sn = sin(uGlassTurn);
  R.xy = mat2(cs, sn, -sn, cs) * R.xy;
  vec3 A = normalize(vec3(-0.62, 0.66, 0.30)), X = normalize(cross(vec3(0.0, 1.0, 0.0), A)), Y = cross(A, X);
  float f = dot(R, A);
  vec2 w = vec2(dot(R, X), dot(R, Y)) / max(f, 0.05);
  float win = f > 0.05 ? glassBox(w, vec2(0.62, 0.25), 0.2, 0.13) * mix(0.16, 1.0, smoothstep(-0.26, 0.24, w.y)) * (0.8 + 0.2 * smoothstep(0.5, -0.5, w.x)) : 0.0;
  float bloom = pow(max(f, 0.0), 5.0);
  vec3 A2 = normalize(vec3(0.70, -0.60, -0.10)), X2 = normalize(cross(A2, vec3(0.0, 0.0, 1.0))), Y2 = cross(A2, X2);
  float f2 = dot(R, A2);
  vec2 w2 = vec2(dot(R, X2), dot(R, Y2)) / max(f2, 0.05);
  float strip = f2 > 0.05 ? glassBox(w2, vec2(0.80, 0.04), 0.04, 0.08) : 0.0;
  // the light's edge, a fine crescent just inside the rim
  vec2 round = N.xy / max(length(N.xy), 0.001);
  float arc = smoothstep(0.62, 0.99, dot(round, normalize(vec2(-0.66, 0.75)))) * smoothstep(0.60, 0.74, edge) * (1.0 - smoothstep(0.76, 0.88, edge));
  float glint = pow(max(dot(reflect(-V, N), uSun), 0.0), 700.0);
  float shine = 0.95 * win + 0.12 * bloom + 0.5 * strip + 0.62 * arc + 2.0 * glint;
  col += mix(vec3(0.86, 0.93, 1.0), tint, 0.12) * shine;

  outgoingLight = col;
  // see-through between the core and the rim; light itself is never see-through
  diffuseColor.a = clamp(max(mix(0.20, 0.965, inCore), max(0.95 * fres + 0.5 * crescent, shine)), 0.0, 1.0) * inside;
}`
