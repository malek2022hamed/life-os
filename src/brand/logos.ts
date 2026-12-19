// NOUS logos: twelve marks drawn in code (no image files), so they stay sharp at any size, cost
// nothing to load and can be swapped at runtime. Each returns a full-bleed 512×512 SVG; the
// rounded corners come from whoever shows it (CSS radius in the app, the OS mask on a phone).
//
// `mark: true` drops the NOUS wordmark and enlarges the symbol, for small places such as the
// browser tab icon, where letters would be a blur.

export type LogoId =
  | 'eclipse' | 'orbit' | 'monogram' | 'violet'
  | 'portal' | 'atom' | 'compass' | 'ringed'
  | 'crescent' | 'binary' | 'horizon' | 'wordmark'

export const LOGOS: LogoId[] = [
  'eclipse', 'orbit', 'monogram', 'violet',
  'portal', 'atom', 'compass', 'ringed',
  'crescent', 'binary', 'horizon', 'wordmark',
]
export const DEFAULT_LOGO: LogoId = 'orbit'

/** Each logo's main background colour, for the browser chrome and splash screens. */
export const LOGO_BG: Record<LogoId, string> = {
  eclipse: '#07081a', orbit: '#0b0b1c', monogram: '#0a0a18', violet: '#120c2c',
  portal: '#160f33', atom: '#0a1030', compass: '#0d0d28', ringed: '#15100d',
  crescent: '#0a0a16', binary: '#140e2e', horizon: '#090a1d', wordmark: '#14100e',
}

const GOLD = '#ecd3a3'
const GOLD_HI = '#fff3da'
const INK = '#f2efff'

/** A four-point sparkle: long arms, pinched waist. */
const star = (cx: number, cy: number, lx: number, ly = lx, fill = GOLD_HI) => {
  const w = Math.min(lx, ly) * 0.13
  return `<path d="M${cx} ${cy - ly}Q${cx + w} ${cy - w} ${cx + lx} ${cy}Q${cx + w} ${cy + w} ${cx} ${cy + ly}Q${cx - w} ${cy + w} ${cx - lx} ${cy}Q${cx - w} ${cy - w} ${cx} ${cy - ly}Z" fill="${fill}"/>`
}

/** The NOUS letters as strokes, so no font is needed. Centred on x=256, baseline at y. */
function letters(y: number, color: string, scale = 1, weight = 5) {
  const h = 52, T = y - h, B = y
  const x0 = 256 - 131
  const n = x0, o = x0 + 70, u = o + 82, s = u + 74
  const d = [
    `M${n} ${B}V${T}L${n + 40} ${B}V${T}`,
    `M${o + 52} ${T + 26}A26 26 0 1 1 ${o} ${T + 26}A26 26 0 1 1 ${o + 52} ${T + 26}`,
    `M${u} ${T}V${B - 22}A22 22 0 0 0 ${u + 44} ${B - 22}V${T}`,
    `M${s + 34} ${T + 6.5}A16 13 0 1 0 ${s + 20} ${T + 26}A16 13 0 1 1 ${s + 6} ${B - 6.5}`,
  ].join('')
  const tf = scale === 1 ? '' : ` transform="translate(256 ${y - h / 2}) scale(${scale}) translate(-256 ${-(y - h / 2)})"`
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"${tf}/>`
}
const wordmark = (color = INK) => letters(402, color)

type Draw = (p: string) => { defs: string; bg: string; art: string; word: string; center?: number }

const glow = (p: string, id: string, color: string) =>
  `<radialGradient id="${p}${id}"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset=".35" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

const linear = (p: string, id: string, a: string, b: string) =>
  `<linearGradient id="${p}${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`

/** A lit sphere: light from the upper right, a soft terminator and a faint rim. */
const sphere = (p: string, id: string, hi: string, mid: string, dark: string, fx = '68%', fy = '30%') =>
  `<radialGradient id="${p}${id}" cx="${fx}" cy="${fy}" r="80%"><stop offset="0" stop-color="${hi}"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`

const ball = (cx: number, cy: number, r: number, fill: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`

const DRAW: Record<LogoId, Draw> = {
  eclipse: (p) => ({
    defs: linear(p, 'bg', '#0b0d26', '#04050f') + sphere(p, 'pl', '#4c5fa8', '#1a2350', '#05060f', '80%', '20%') + glow(p, 'gl', '#ffd9a0')
      + `<linearGradient id="${p}rim" x1="0" y1="1" x2="1" y2="0"><stop offset=".45" stop-color="#b9c8ff" stop-opacity="0"/><stop offset=".85" stop-color="#d6e0ff" stop-opacity=".9"/></linearGradient>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<circle cx="190" cy="330" r="250" fill="url(#${p}pl)"/><circle cx="190" cy="330" r="249" fill="none" stroke="url(#${p}rim)" stroke-width="3"/>`
      + `<circle cx="366" cy="132" r="110" fill="url(#${p}gl)"/>` + star(366, 132, 62, 62),
    word: wordmark(),
    center: 230,
  }),
  orbit: (p) => ({
    defs: linear(p, 'bg', '#12122a', '#07070f') + glow(p, 'gl', '#ffe2b0') + sphere(p, 'b', '#fff1d6', '#e2c08a', '#9c7a4a', '35%', '30%'),
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<ellipse cx="256" cy="200" rx="148" ry="108" transform="rotate(-24 256 200)" fill="none" stroke="${GOLD}" stroke-width="3" opacity=".9"/>`
      + `<circle cx="256" cy="200" r="90" fill="url(#${p}gl)"/>` + star(256, 200, 56)
      + ball(370, 104, 20, `url(#${p}b)`) + ball(152, 282, 11, `url(#${p}b)`) + ball(188, 302, 6, GOLD),
    word: wordmark(GOLD),
  }),
  monogram: (p) => ({
    defs: linear(p, 'bg', '#11112a', '#06060f') + sphere(p, 'b', '#fff1d6', '#e2c08a', '#9c7a4a', '35%', '30%')
      + `<linearGradient id="${p}n" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${GOLD_HI}"/><stop offset="1" stop-color="#c9a46b"/></linearGradient>`
      + `<clipPath id="${p}front"><rect x="0" y="200" width="512" height="312"/></clipPath>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<g transform="rotate(-20 256 200)"><ellipse cx="256" cy="200" rx="160" ry="46" fill="none" stroke="${GOLD}" stroke-width="5" opacity=".75"/></g>`
      + `<path d="M196 104h8v186h-8zM196 104h30l94 186h-30zM312 104h8v186h-8z" fill="url(#${p}n)"/>`
      + `<g transform="rotate(-20 256 200)" clip-path="url(#${p}front)"><ellipse cx="256" cy="200" rx="160" ry="46" fill="none" stroke="${GOLD}" stroke-width="5"/></g>`
      + ball(352, 186, 18, `url(#${p}b)`) + star(322, 74, 12)
      + `<circle cx="160" cy="120" r="1.6" fill="${INK}" opacity=".6"/><circle cx="392" cy="96" r="1.4" fill="${INK}" opacity=".5"/>`,
    word: wordmark(),
  }),
  violet: (p) => ({
    defs: linear(p, 'bg', '#0c0a22', '#1d1048') + sphere(p, 'pl', '#c9a8ff', '#6a43c2', '#1b0f3f') + glow(p, 'gl', '#ffe2b0')
      + `<radialGradient id="${p}halo" cy="100%" r="80%"><stop offset="0" stop-color="#7b55e0" stop-opacity=".55"/><stop offset="1" stop-color="#7b55e0" stop-opacity="0"/></radialGradient>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/><rect width="512" height="512" fill="url(#${p}halo)"/>`,
    art: `<circle cx="256" cy="226" r="116" fill="url(#${p}pl)"/>`
      + `<path d="M190 200q30-18 64-6t62 2M176 252q40 14 84 0t74 6" fill="none" stroke="#e4d4ff" stroke-width="7" opacity=".14" stroke-linecap="round"/>`
      + `<circle cx="256" cy="80" r="60" fill="url(#${p}gl)"/>` + star(256, 80, 34),
    word: wordmark(),
  }),
  portal: (p) => ({
    defs: linear(p, 'bg', '#120d2c', '#2a1a5a') + glow(p, 'gl', '#ffe2b0')
      + `<clipPath id="${p}arch"><path d="M198 300V164a58 58 0 0 1 116 0v136z"/></clipPath>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<g clip-path="url(#${p}arch)"><rect x="190" y="100" width="132" height="210" fill="#0d0a22" opacity=".6"/>`
      + `<path d="M180 262q40-26 80-6t80-4v60H180z" fill="#5b3fb0" opacity=".75"/><path d="M180 280q46-20 86-2t74-8v40H180z" fill="#8a6ae0" opacity=".6"/></g>`
      + `<path d="M198 300V164a58 58 0 0 1 116 0v136" fill="none" stroke="${GOLD}" stroke-width="4"/>`
      + `<circle cx="256" cy="190" r="50" fill="url(#${p}gl)"/>` + star(256, 190, 30)
      + `<circle cx="226" cy="150" r="1.6" fill="${INK}" opacity=".7"/><circle cx="290" cy="222" r="1.3" fill="${INK}" opacity=".6"/>`,
    word: wordmark(),
  }),
  atom: (p) => ({
    defs: linear(p, 'bg', '#0f1a4a', '#070b22') + sphere(p, 'pl', '#9cc4ff', '#3767c8', '#0b1a4a', '36%', '32%')
      + `<radialGradient id="${p}halo" r="60%"><stop offset="0" stop-color="#5d8bff" stop-opacity=".35"/><stop offset="1" stop-color="#5d8bff" stop-opacity="0"/></radialGradient>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<circle cx="256" cy="206" r="150" fill="url(#${p}halo)"/>`
      + `<circle cx="256" cy="206" r="122" fill="none" stroke="#cfd9ff" stroke-width="2" opacity=".45"/><circle cx="256" cy="206" r="90" fill="none" stroke="#cfd9ff" stroke-width="2" opacity=".6"/>`
      + `<circle cx="256" cy="206" r="54" fill="url(#${p}pl)"/>` + ball(362, 145, 10, '#eef2ff') + ball(171, 237, 8, '#c7d2ff'),
    word: wordmark(),
  }),
  compass: (p) => ({
    defs: linear(p, 'bg', '#0e0d2a', '#1c1650') + glow(p, 'gl', '#fff0d0'),
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<path d="M246.6 98.4A108 108 0 0 0 148.4 195.4M148.4 214.6A108 108 0 0 0 363.6 214.6M363.6 195.4A108 108 0 0 0 265.4 98.4" fill="none" stroke="#efe6d2" stroke-width="3" opacity=".85"/>`
      + `<circle cx="256" cy="205" r="96" fill="url(#${p}gl)"/>` + star(256, 205, 128, 104),
    word: wordmark(),
  }),
  ringed: (p) => ({
    defs: linear(p, 'bg', '#1d1612', '#0d0a09') + sphere(p, 'pl', '#f4dfb8', '#c59f6c', '#4f3721', '40%', '30%')
      + `<clipPath id="${p}disc"><circle cx="256" cy="200" r="80"/></clipPath><clipPath id="${p}front"><rect x="0" y="200" width="512" height="312"/></clipPath>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<g transform="rotate(-16 256 200)"><ellipse cx="256" cy="200" rx="160" ry="38" fill="none" stroke="${GOLD}" stroke-width="7" opacity=".55"/></g>`
      + `<circle cx="256" cy="200" r="80" fill="url(#${p}pl)"/>`
      + `<g clip-path="url(#${p}disc)" fill="#6b4c2e" opacity=".22"><rect x="150" y="160" width="220" height="9"/><rect x="150" y="190" width="220" height="14"/><rect x="150" y="226" width="220" height="7"/></g>`
      + `<g transform="rotate(-16 256 200)" clip-path="url(#${p}front)"><ellipse cx="256" cy="200" rx="160" ry="38" fill="none" stroke="${GOLD}" stroke-width="7"/></g>`
      + ball(410, 226, 9, GOLD),
    word: wordmark(GOLD),
  }),
  crescent: (p) => ({
    defs: linear(p, 'bg', '#0f0f22', '#06060d') + glow(p, 'gl', '#ffe2b0')
      + `<mask id="${p}moon"><rect width="512" height="512" fill="#fff"/><circle cx="256" cy="186" r="70" fill="#000"/></mask>`
      + `<linearGradient id="${p}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${GOLD_HI}"/><stop offset="1" stop-color="#b8925a"/></linearGradient>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<circle cx="222" cy="206" r="80" fill="url(#${p}c)" mask="url(#${p}moon)"/>`
      + `<circle cx="282" cy="172" r="56" fill="url(#${p}gl)"/>` + star(282, 172, 30, 96) + ball(330, 252, 8, GOLD),
    word: wordmark(),
  }),
  binary: (p) => ({
    defs: linear(p, 'bg', '#1a1240', '#0b0820') + glow(p, 'gl', '#fff0d0') + sphere(p, 'b', '#f3eeff', '#b7a6f2', '#5c4aa8', '35%', '30%'),
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<ellipse cx="256" cy="204" rx="160" ry="62" transform="rotate(-24 256 204)" fill="none" stroke="#d9d0ff" stroke-width="2" opacity=".55"/>`
      + `<ellipse cx="256" cy="204" rx="150" ry="70" transform="rotate(-8 256 204)" fill="none" stroke="#d9d0ff" stroke-width="2" opacity=".45"/>`
      + `<circle cx="256" cy="204" r="48" fill="url(#${p}gl)"/>` + star(256, 204, 26, 30)
      + ball(388, 132, 18, `url(#${p}b)`) + ball(152, 268, 17, `url(#${p}b)`) + ball(164, 220, 7, '#e8e2ff'),
    word: wordmark(),
  }),
  horizon: (p) => ({
    defs: linear(p, 'bg', '#0d0e2a', '#05060f') + glow(p, 'gl', '#ffe2b0')
      + `<radialGradient id="${p}pl" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#3a3f86"/><stop offset=".6" stop-color="#15173d"/><stop offset="1" stop-color="#090a1d"/></radialGradient>`
      + `<linearGradient id="${p}rim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c9a8ff" stop-opacity="0"/><stop offset=".5" stop-color="#e0ccff"/><stop offset="1" stop-color="#c9a8ff" stop-opacity="0"/></linearGradient>`,
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<ellipse cx="256" cy="512" rx="300" ry="250" fill="#9b6cff" opacity=".12"/><circle cx="256" cy="560" r="310" fill="url(#${p}pl)"/><circle cx="256" cy="560" r="309" fill="none" stroke="url(#${p}rim)" stroke-width="3"/>`
      + `<circle cx="256" cy="140" r="100" fill="url(#${p}gl)"/>` + star(256, 140, 56),
    word: wordmark(),
    center: 180,
  }),
  wordmark: (p) => ({
    defs: linear(p, 'bg', '#1c1613', '#0e0b0a') + sphere(p, 'b', '#fff1d6', '#e2c08a', '#9c7a4a', '35%', '30%'),
    bg: `<rect width="512" height="512" fill="url(#${p}bg)"/>`,
    art: `<path d="M132 330C190 382 330 370 378 300M150 196C200 140 300 118 366 150" fill="none" stroke="${GOLD}" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>`
      + ball(370, 152, 13, `url(#${p}b)`) + ball(134, 328, 4, GOLD),
    word: letters(282, GOLD, 1.25, 4.4),
    center: 256,
  }),
}

let seq = 0

/** One logo as an SVG string. Gradient ids are made unique so several can sit on one page. */
export function logoSvg(id: LogoId, opts: { mark?: boolean; prefix?: string } = {}): string {
  const p = opts.prefix ?? `n${(seq++).toString(36)}`
  const d = (DRAW[id] ?? DRAW[DEFAULT_LOGO])(p)
  // Without the wordmark the symbol is centred and enlarged to fill the square.
  const mark = opts.mark && id !== 'wordmark'
  const c = d.center ?? 200
  const body = mark ? `<g transform="translate(256 256) scale(1.32) translate(-256 ${-c})">${d.art}</g>` : d.art + d.word
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="NOUS"><defs>${d.defs}</defs>${d.bg}${body}</svg>`
}

export const logoDataUrl = (id: LogoId, mark = false) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoSvg(id, { mark, prefix: 'f' }))}`
