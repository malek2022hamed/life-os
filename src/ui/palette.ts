// Builds a full colour palette (the same tokens the themes define) from a planet's own colours,
// so entering a world repaints the whole app in that planet's look. Contrast is checked:
// primary buttons keep at least 4.5:1 against their text.
import type { PlanetPreset } from '../planet3d/presets'
import { neonOf } from '../planet3d/style'
import type { Mode, Theme } from '../state/prefs'
import { styleOf, type PlanetKind } from './Planet'

type RGB = [number, number, number]
const hex = (h: string): RGB => {
  if (h.length === 4) h = '#' + [...h.slice(1)].map((c) => c + c).join('')
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v)).join(' ')})`
const rgba = (c: RGB, a: number) => `rgb(${c.map((v) => Math.round(v)).join(' ')} / ${a})`
const lum = (c: RGB) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0]

/** The three colours a palette is built from: the atmosphere, a deep surface colour and a light one. */
export type Tones = { atm: string; deep: string; light: string }

export function paletteFor(theme: Theme, kind: PlanetKind, mode: Mode): Record<string, string> {
  const st = styleOf(theme, kind)
  return paletteFrom({ atm: st.atm, deep: st.stops[1][1], light: st.stops[Math.max(0, st.stops.length - 2)][1] }, theme, mode)
}

/**
 * A 3D planet's tones: its atmosphere (or, when that is faint, its most colourful surface
 * colour), its darkest broad colour (the sea when it has one) and its brightest one. Neon Drive
 * draws planets in neon light, so there it is the planet's neon colours.
 */
export function labTones(p: PlanetPreset, theme?: Theme): Tones {
  if (p.art) return p.art.tones
  if (theme === 'neon') {
    const n = neonOf(p)
    return { atm: n.a, deep: n.deep, light: n.b }
  }
  const cols = p.kind === 'gas' ? p.bands.map((s) => s[1]) : [...p.land.map((s) => s[1]), ...(p.sea > 0.2 && p.deep ? [p.deep] : [])]
  const byLum = [...cols].sort((a, b) => lum(hex(a)) - lum(hex(b)))
  const sat = (c: string) => {
    const [r, g, b] = hex(c)
    return Math.max(r, g, b) - Math.min(r, g, b)
  }
  const vivid = [...cols].sort((a, b) => sat(b) - sat(a))[0]
  const deep = p.kind === 'terrain' && p.sea >= 0.45 && p.deep ? p.deep : byLum[Math.min(1, byLum.length - 1)]
  // a white-hot or near-white top colour says little about the planet: one step below it
  const top = byLum[byLum.length - 1]
  const light = lum(hex(top)) > 0.8 && byLum.length > 2 ? byLum[byLum.length - 2] : top
  return { atm: p.atmosphere.strength >= 0.3 ? p.atmosphere.color : vivid, deep, light }
}

export function paletteFrom(t: Tones, theme: Theme, mode: Mode): Record<string, string> {
  const st = { atm: t.atm }
  const atm = hex(t.atm)
  const deep = hex(t.deep)
  const light = hex(t.light)
  const pixel = theme === 'pixel'
  const glass = theme === 'glass'

  if (mode === 'dark') {
    const bg = glass ? mix([5, 7, 30], deep, 0.13) : mix([5, 6, 13], deep, 0.2)
    let pri = atm
    while (lum(pri) < 0.28) pri = mix(pri, WHITE, 0.15)
    const priInk = contrast(pri, bg) >= contrast(pri, WHITE) ? mix(bg, BLACK, 0.4) : WHITE
    return {
      '--bg': css(bg),
      '--bg2': css(mix(bg, deep, glass ? 0.26 : 0.45)),
      '--surface': pixel ? css(mix(bg, deep, 0.5)) : rgba(mix(bg, deep, 0.4), glass ? 0.56 : 0.7),
      '--surface2': pixel ? css(mix(bg, deep, 0.75)) : rgba(atm, 0.1),
      ...(pixel ? {} : { '--line': rgba(glass ? mix(atm, WHITE, 0.5) : atm, 0.22) }),
      '--ink': css(mix([246, 246, 250], light, 0.08)),
      '--muted': css(mix([170, 172, 190], atm, 0.32)),
      '--pri': css(pri),
      '--pri-ink': css(priInk),
      '--glow': css(mix(light, WHITE, 0.15)),
      '--atm': st.atm,
    }
  }
  const bg = mix(WHITE, atm, 0.13)
  let pri = atm
  while (contrast(pri, WHITE) < 4.5) pri = mix(pri, BLACK, 0.12)
  let ink = mix([20, 20, 30], deep, 0.35)
  while (contrast(ink, bg) < 7) ink = mix(ink, BLACK, 0.2)
  let muted = mix([95, 95, 115], deep, 0.35)
  while (contrast(muted, bg) < 4.5) muted = mix(muted, BLACK, 0.15)
  let glow = mix(deep, BLACK, 0.05)
  while (contrast(glow, bg) < 3) glow = mix(glow, BLACK, 0.15)
  return {
    '--bg': css(bg),
    '--bg2': css(mix(WHITE, atm, 0.28)),
    '--surface': pixel ? css(mix([255, 252, 240], atm, 0.08)) : rgba(WHITE, glass ? 0.6 : 0.86),
    '--surface2': pixel ? css(mix([255, 248, 230], atm, 0.2)) : rgba(deep, 0.08),
    ...(pixel ? { '--line': css(mix(deep, BLACK, 0.55)) } : { '--line': rgba(deep, 0.18) }),
    '--ink': css(ink),
    '--muted': css(muted),
    '--pri': css(pri),
    '--pri-ink': '#fff',
    '--glow': css(glow),
    '--atm': st.atm,
  }
}
