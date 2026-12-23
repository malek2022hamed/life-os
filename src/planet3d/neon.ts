// The Neon Drive theme's planets: dark worlds drawn in light. The ground keeps its shapes but wears
// three neon tones, a glowing grid runs over it like the theme's road, dark bars cut across the lower
// half like its striped sun, and each side has a rim of its own colour. Drawn from the planet's
// ordinary maps; no lights are worked out, so it is also cheaper than the plain planet.
import { SPHERE_PARS } from './glass'

export const NEON_FRAG_PARS = /* glsl */ `
uniform vec3 uNeonA;
uniform vec3 uNeonB;
uniform vec3 uNeonDeep;
uniform float uCloudAmount;
${SPHERE_PARS}
/** A line of light every 1 unit of x: a thin bright core in a soft glow, as wide on any screen. */
float tube(float x, float glow) {
  float d = abs(fract(x - 0.5) - 0.5), px = max(fwidth(x), 1e-5);
  return (1.0 - smoothstep(px * 0.5, px * 1.5, d)) * clamp(0.16 / px, 0.0, 1.0) + glow * exp(-d * 26.0);
}`

export const neonFrag = (whole: boolean) => /* glsl */ `
{
  vec3 V = normalize(vViewPosition), N = normalize(vNormal);
  float cosV = clamp(dot(V, N), 0.0, 1.0), edge = 1.0 - cosV;
  float px = max(length(dFdx(vViewPosition.xy)), length(dFdy(vViewPosition.xy))) / vSphereR;
  float day = smoothstep(-0.55, 0.9, dot(N, uSun));
  vec3 col = outgoingLight;
  ${whole ? `
  float h = 0.5;
  #ifdef USE_MAP
    vec3 alb = texture2D(map, vMapUv).rgb;
    h = sqrt(dot(alb, vec3(0.2126, 0.7152, 0.0722)));
    h = max(h, texture2D(uCloudMap, vMapUv + vec2(uCloudShift, 0.0)).g * uCloudAmount * 0.95);
  #endif
  #ifdef USE_NORMALMAP
    vec2 bump = texture2D(normalMap, vMapUv).xy * 2.0 - 1.0;
    h += dot(bump, vec2(-0.45, 0.45));
  #endif
  h = clamp(h, 0.0, 1.0);
  // ground: deep, then the planet's own neon, then nearly white where it is brightest
  col = mix(uNeonDeep * 0.55, uNeonA * uNeonA, smoothstep(0.18, 0.74, h));
  col = mix(col, mix(uNeonA, vec3(1.0), 0.3), smoothstep(0.78, 1.0, h) * 0.85);
  // top to bottom it slides toward the partner colour, like the theme's sun
  col = mix(col, col * 0.35 + uNeonB * uNeonB * (0.15 + 0.75 * h), 0.55 * smoothstep(0.35, -0.75, N.y));
  col *= 0.2 + 1.05 * day;
  #ifdef USE_EMISSIVEMAP
    col += mix(uNeonB, vec3(1.0), 0.3) * dot(texture2D(emissiveMap, vMapUv).rgb * emissive, vec3(0.4)) * 0.8;
  #endif
  // the grid: every 15 degrees, thinning out toward the poles, brighter on the night side
  vec3 P = normalize(vSphereP);
  float lat = asin(clamp(P.y, -1.0, 1.0)) / 3.14159265 * 12.0;
  float lon = atan(P.z, -P.x) / 6.2831853 * 24.0;
  float grid = max(tube(lat, 0.10), tube(lon, 0.10) * smoothstep(0.985, 0.9, abs(P.y)));
  float fine = 1.0 - smoothstep(0.02, 0.06, px); // a small planet's grid would only be noise
  col += mix(uNeonA, uNeonB, smoothstep(0.5, -0.5, N.y)) * grid * mix(0.95, 0.45, day) * mix(0.25, 1.0, fine) * (0.35 + 0.65 * cosV);
  // the striped sun: bars that widen toward the bottom
  float low = -N.y;
  float bar = fract(low * 7.0), wide = clamp((low - 0.12) * 0.62, 0.0, 0.55), soft = max(px * 7.0, 0.02);
  float cut = smoothstep(0.0, soft, bar) * (1.0 - smoothstep(wide, wide + soft, bar)) * step(0.14, low);
  col *= 1.0 - 0.72 * cut;
  ` : ''}
  // two tubes light the edge: the planet's colour from above, its partner from below
  float up = smoothstep(-0.7, 0.7, N.y * 0.8 - N.x * 0.6);
  vec3 rim = mix(uNeonB, uNeonA, up);
  col += rim * (0.85 * pow(edge, 2.6) + 1.1 * smoothstep(0.72, 0.96, edge));
  col += vec3(1.0) * 0.55 * smoothstep(0.86, 0.99, edge);
  outgoingLight = col;
}`
