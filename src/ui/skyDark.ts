// Backdrops for the two dark-fantasy themes, all procedural (no artwork is copied or bundled):
//  • Eclipse: a black sun whose corona breathes over a crimson mist and jagged crags; ash falls,
//    embers rise. By day the same scene is an ink engraving on bone paper.
//  • Sanctum: a cathedral nave — pointed arches receding to a glowing rose window, shafts of light
//    full of dust, candles and incense. By day it is drawn in sepia and gold on parchment.
// Colours come from the theme tokens, so a world's palette repaints the scene too.
// Respects the motion setting; still frames when motion is reduced; pauses when hidden.
import { motionHeld } from './hold'

type RGB = [number, number, number]
function parse(c: string): RGB {
  c = c.trim()
  if (c.startsWith('#')) {
    const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7)
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const m = c.match(/[\d.]+/g)
  return m ? [+m[0], +m[1], +m[2]] : [0, 0, 0]
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const css = (c: RGB, a = 1) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${a})`
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0]

let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const TABLE = Array.from({ length: 256 }, rnd)
/** Smooth 1-D value noise in 0..1. */
function noise1(x: number) {
  const i = Math.floor(x), f = x - i, t = (1 - Math.cos(f * Math.PI)) / 2
  return TABLE[i & 255] * (1 - t) + TABLE[(i + 1) & 255] * t
}

export type SkyOpts = { dark: boolean; speed: number; scale: number }

/** Starts the backdrop on `cv`; returns a cleanup function. */
export function startDarkSky(cv: HTMLCanvasElement, theme: 'eclipse' | 'sanctum', o: SkyOpts) {
  return theme === 'eclipse' ? eclipse(cv, o) : sanctum(cv, o)
}

function loop(o: SkyOpts, frame: (dt: number, t: number) => void, onResize: () => void) {
  let raf = 0, last = 0, T = 0
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick)
    if (t - last < 1000 / 30 || (last && motionHeld())) return
    const dt = Math.min(0.1, (t - (last || t)) / 1000) * o.speed
    last = t
    T += dt
    frame(dt, T)
  }
  const run = () => {
    cancelAnimationFrame(raf)
    last = 0
    if (o.speed > 0 && !document.hidden) raf = requestAnimationFrame(tick)
  }
  const resize = () => {
    onResize()
    frame(0, T)
  }
  resize()
  run()
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', run)
  return () => {
    cancelAnimationFrame(raf)
    removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', run)
  }
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** A tile of fine stipple, like the dots of an engraving. */
function grain(col: RGB, max: number) {
  const c = canvas(160, 160), x = c.getContext('2d')!, img = x.createImageData(160, 160)
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]
    img.data[i + 3] = rnd() < 0.45 ? rnd() * max : 0
  }
  x.putImageData(img, 0, 0)
  return c
}

/** A soft round sprite in one colour, for smoke, mist and glows. */
function puff(col: RGB, size = 64) {
  const c = canvas(size, size), x = c.getContext('2d')!
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, css(col, 1))
  g.addColorStop(0.4, css(col, 0.45))
  g.addColorStop(1, css(col, 0))
  x.fillStyle = g
  x.fillRect(0, 0, size, size)
  return c
}

function tokens() {
  const st = getComputedStyle(document.documentElement)
  const v = (n: string) => parse(st.getPropertyValue(n))
  return { bg: v('--bg'), bg2: v('--bg2'), pri: v('--pri'), glow: v('--glow'), ink: v('--ink') }
}

// ================================================================ Eclipse
function eclipse(cv: HTMLCanvasElement, o: SkyOpts) {
  const ctx = cv.getContext('2d')!
  const { bg, bg2, pri, glow, ink } = tokens()
  const D = o.dark
  const S = o.scale
  let w = 0, h = 0, u = 1
  let sky: HTMLCanvasElement, front: HTMLCanvasElement, fog: HTMLCanvasElement
  type P = { x: number; y: number; z: number; ph: number; ember: boolean }
  let ps: P[] = []
  const rays = Array.from({ length: 150 }, () => ({ a: rnd() * Math.PI * 2, len: rnd() ** 2, w: 0.4 + rnd() * 1.4, ph: rnd() * 6.28 }))
  const sun = () => ({ x: w * 0.68, y: h * 0.2, r: Math.min(w, h) * 0.105 })

  const crag = (c: CanvasRenderingContext2D, baseY: number, amp: number, off: number) => {
    const pts: [number, number][] = []
    for (let x = -4; x <= w + 8; x += 3 * S) {
      const n = 0.55 * noise1(x / (260 * u) + off) + 0.3 * noise1(x / (70 * u) + off * 3) + 0.15 * noise1(x / (18 * u) + off * 7)
      // now and then a spire, like a broken tower
      const sp = Math.max(0, noise1(x / (22 * u) + off * 11) - 0.78) * 4.5
      pts.push([x, baseY - amp * n - amp * sp])
    }
    c.beginPath()
    c.moveTo(-4, h + 4)
    for (const [x, y] of pts) c.lineTo(x, y)
    c.lineTo(w + 8, h + 4)
    c.closePath()
    return pts
  }

  const build = () => {
    // the sky itself
    sky = canvas(w, h)
    const s = sky.getContext('2d')!
    const g = s.createLinearGradient(0, 0, 0, h)
    if (D) {
      g.addColorStop(0, css(mix(bg, BLACK, 0.3)))
      g.addColorStop(0.35, css(mix(bg, pri, 0.14)))
      g.addColorStop(0.62, css(mix(bg, pri, 0.42)))
      g.addColorStop(1, css(mix(bg2, BLACK, 0.4)))
    } else {
      g.addColorStop(0, css(mix(bg, WHITE, 0.35)))
      g.addColorStop(0.5, css(bg))
      g.addColorStop(1, css(mix(bg, ink, 0.1)))
    }
    s.fillStyle = g
    s.fillRect(0, 0, w, h)

    // the land: two rows of crags, rim-lit by the corona
    front = canvas(w, h)
    const f = front.getContext('2d')!
    const far = crag(f, h * 0.8, h * 0.16, 3.1)
    f.fillStyle = D ? css(mix(bg, pri, 0.2)) : css(mix(bg, ink, 0.22))
    f.fill()
    if (!D) hatch(f, h * 0.55, 5 * u, 0.18)
    rim(f, far, D ? css(pri, 0.55) : css(ink, 0.5), 1.2 * u)
    const near = crag(f, h * 0.93, h * 0.11, 9.7)
    f.fillStyle = D ? css(mix(bg, BLACK, 0.55)) : css(mix(bg, ink, 0.5))
    f.fill()
    if (!D) hatch(f, h * 0.7, 3.5 * u, 0.3)
    rim(f, near, D ? css(mix(pri, WHITE, 0.25), 0.35) : css(ink, 0.8), 1.4 * u)
    // vignette and stipple
    const vg = f.createRadialGradient(w * 0.6, h * 0.35, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.85)
    vg.addColorStop(0, css(BLACK, 0))
    vg.addColorStop(1, D ? css(BLACK, 0.6) : css(mix(bg, ink, 0.4), 0.35))
    f.fillStyle = vg
    f.fillRect(0, 0, w, h)
    f.fillStyle = f.createPattern(grain(D ? [235, 225, 215] : ink, D ? 26 : 40), 'repeat')!
    f.fillRect(0, 0, w, h)

    // a band of mist, twice as wide as the screen so it can drift and wrap
    fog = canvas(w * 2, h * 0.5)
    const m = fog.getContext('2d')!
    const sprite = puff(D ? mix(pri, bg, 0.2) : mix(bg, ink, 0.45))
    for (let i = 0; i < 70; i++) {
      const r = (60 + rnd() * 200) * u
      const x = rnd() * w * 2
      m.globalAlpha = (D ? 0.16 : 0.1) * (0.4 + rnd() * 0.6)
      for (const dx of [0, -w * 2, w * 2]) m.drawImage(sprite, x + dx - r, h * 0.25 - r * 0.5 + (rnd() - 0.5) * h * 0.3, r * 2, r)
    }
  }
  function hatch(c: CanvasRenderingContext2D, top: number, gap: number, a: number) {
    c.save()
    c.clip()
    c.strokeStyle = css(ink, a)
    c.lineWidth = 0.8 * S
    c.beginPath()
    for (let x = -h; x < w; x += gap) {
      c.moveTo(x, top)
      c.lineTo(x + h, top + h)
    }
    c.stroke()
    c.restore()
  }
  function rim(c: CanvasRenderingContext2D, pts: [number, number][], col: string, lw: number) {
    c.strokeStyle = col
    c.lineWidth = lw
    c.beginPath()
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.stroke()
  }

  const drawSun = (T: number) => {
    const { x, y, r } = sun()
    const br = 0.5 + 0.5 * Math.sin(T * 0.7)
    ctx.save()
    if (D) {
      let g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * (3 + br * 0.4))
      g.addColorStop(0, css(mix(pri, WHITE, 0.25), 0.6))
      g.addColorStop(0.3, css(pri, 0.22))
      g.addColorStop(1, css(pri, 0))
      ctx.fillStyle = g
      ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8)
      ctx.globalCompositeOperation = 'lighter'
      // streamers of the corona, flickering
      for (const ry of rays) {
        const a = ry.a + T * 0.015
        const len = r * (0.12 + ry.len * (0.55 + 0.45 * Math.sin(T * 1.4 + ry.ph)))
        ctx.strokeStyle = css(mix(WHITE, pri, 0.25 + ry.len * 0.5), 0.16 + 0.22 * (1 - ry.len))
        ctx.lineWidth = ry.w * u
        ctx.beginPath()
        ctx.moveTo(x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98)
        ctx.lineTo(x + Math.cos(a) * (r + len), y + Math.sin(a) * (r + len))
        ctx.stroke()
      }
      g = ctx.createRadialGradient(x, y, r * 0.96, x, y, r * (1.3 + br * 0.08))
      g.addColorStop(0, 'rgb(255 250 244 / 0.95)')
      g.addColorStop(0.25, css(mix(WHITE, pri, 0.35), 0.55))
      g.addColorStop(1, css(pri, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r * 1.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = '#020203'
    } else {
      // engraved: rays of ink, rings, a thin crimson halo
      ctx.strokeStyle = css(ink, 1)
      for (const ry of rays) {
        const a = ry.a - T * 0.01
        const len = r * (0.5 + ry.len * 2.6) * (0.85 + 0.15 * Math.sin(T + ry.ph))
        ctx.globalAlpha = 0.12 + 0.3 * (1 - ry.len)
        ctx.lineWidth = ry.w * 0.6 * u
        ctx.beginPath()
        ctx.moveTo(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12)
        ctx.lineTo(x + Math.cos(a) * (r * 1.12 + len), y + Math.sin(a) * (r * 1.12 + len))
        ctx.stroke()
      }
      ctx.globalAlpha = 0.22
      ctx.lineWidth = 0.8 * u
      ctx.setLineDash([2 * u, 4 * u])
      for (const k of [1.32, 1.6, 2.05]) {
        ctx.beginPath()
        ctx.arc(x, y, r * k, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.globalAlpha = 0.6 + 0.3 * br
      ctx.strokeStyle = css(pri)
      ctx.lineWidth = 2.2 * u
      ctx.beginPath()
      ctx.arc(x, y, r * 1.06, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.fillStyle = css(mix(ink, BLACK, 0.3))
    }
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const resize = () => {
    w = Math.ceil(innerWidth * S)
    h = Math.ceil(innerHeight * S)
    cv.width = w
    cv.height = h
    u = Math.min(w, h) / 700
    build()
    const n = Math.round((innerWidth * innerHeight) / 7000)
    ps = Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, z: rnd(), ph: rnd() * 6.28, ember: rnd() < 0.3 }))
  }

  let fx = 0
  const frame = (dt: number, T: number) => {
    fx = (fx + dt * 9 * u) % (w * 2)
    ctx.drawImage(sky, 0, 0)
    drawSun(T)
    ctx.drawImage(fog, -fx, h * 0.42)
    ctx.drawImage(fog, w * 2 - fx, h * 0.42)
    ctx.drawImage(front, 0, 0)
    for (const p of ps) {
      if (p.ember) {
        p.y -= dt * (18 + 30 * p.z) * u
        p.x += Math.sin(T * 1.5 + p.ph) * dt * 10 * u
        if (p.y < h * 0.25) {
          p.y = h + 4
          p.x = rnd() * w
        }
        const fl = 0.5 + 0.5 * Math.sin(T * 8 + p.ph * 5)
        ctx.globalAlpha = Math.min(1, ((p.y - h * 0.25) / (h * 0.5)) * (0.4 + 0.6 * fl)) * (D ? 1 : 0.7)
        ctx.fillStyle = css(D ? mix(pri, glow, 0.35 * fl) : pri)
        ctx.fillRect(p.x, p.y, (1 + p.z * 1.6) * u, (1 + p.z * 1.6) * u)
      } else {
        p.y += dt * (6 + 14 * p.z) * u
        p.x += dt * (5 + Math.sin(T * 0.6 + p.ph) * 9) * u
        if (p.y > h) {
          p.y = -4
          p.x = rnd() * w
        }
        if (p.x > w) p.x -= w
        ctx.globalAlpha = 0.15 + 0.45 * p.z
        ctx.fillStyle = D ? 'rgb(214 206 194)' : css(ink)
        const s = (1 + p.z * 2.2) * u
        ctx.fillRect(p.x, p.y, s, s * (0.5 + 0.5 * Math.abs(Math.sin(T * 2 + p.ph))))
      }
    }
    ctx.globalAlpha = 1
  }
  return loop(o, frame, resize)
}

// ================================================================ Sanctum
function sanctum(cv: HTMLCanvasElement, o: SkyOpts) {
  const ctx = cv.getContext('2d')!
  const { bg, bg2, pri, glow, ink } = tokens()
  const D = o.dark
  const S = o.scale
  const VIOLET: RGB = [60, 34, 66], LAPIS: RGB = [30, 44, 110]
  let w = 0, h = 0, u = 1
  let base: HTMLCanvasElement, tracery: HTMLCanvasElement
  let smoke: HTMLCanvasElement, halo: HTMLCanvasElement
  let rose = { x: 0, y: 0, r: 1 }
  let candles: { x: number; y: number; s: number; ph: number }[] = []
  type P = { x: number; y: number; z: number; ph: number; life: number }
  let dust: P[] = [], puffs: P[] = []
  const glass: RGB[] = [pri, glow, VIOLET, mix(pri, BLACK, 0.3), LAPIS, glow]
  const vp = () => ({ x: w / 2, y: h * 0.56 })

  /** A pointed (equilateral) arch from (l, spring) to (r, spring). */
  const arch = (c: CanvasRenderingContext2D, l: number, r: number, spring: number, foot: number) => {
    const span = r - l
    c.moveTo(l, foot)
    c.lineTo(l, spring)
    c.arc(r, spring, span, Math.PI, Math.PI + Math.PI / 3)
    c.arc(l, spring, span, -Math.PI / 3, 0)
    c.lineTo(r, foot)
  }

  const build = () => {
    base = canvas(w, h)
    const b = base.getContext('2d')!
    const g = b.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, css(D ? mix(bg, BLACK, 0.2) : mix(bg, WHITE, 0.3)))
    g.addColorStop(0.55, css(bg))
    g.addColorStop(1, css(D ? bg2 : mix(bg2, bg, 0.3)))
    b.fillStyle = g
    b.fillRect(0, 0, w, h)

    const { x: vx, y: vy } = vp()
    // the floor: tiles in perspective
    b.save()
    b.strokeStyle = D ? css(glow, 0.07) : css(ink, 0.1)
    b.lineWidth = 0.8 * S
    b.beginPath()
    for (let i = -14; i <= 14; i++) {
      b.moveTo(vx, vy)
      b.lineTo(vx + i * w * 0.12, h * 1.4)
    }
    for (let k = 1; k < 16; k++) {
      const y = vy + (h - vy) * ((k / 15) ** 2.2)
      b.moveTo(0, y)
      b.lineTo(w, y)
    }
    b.stroke()
    b.restore()

    // arches receding towards the rose window, far to near: each one a frame of stone
    const N = 7
    const span0 = Math.min(w * 0.96, h * 0.95)
    for (let k = N - 1; k >= 0; k--) {
      const f = 0.68 ** k
      const span = span0 * f
      const l = vx - span / 2, r = vx + span / 2
      const spring = vy - (vy - h * 0.36) * f
      const foot = vy + (h - vy) * f
      const t = k / (N - 1)
      const thick = Math.max(3 * S, span * 0.07)
      b.beginPath()
      b.rect(-10, -10, w + 20, h + 20)
      arch(b, l, r, spring, foot + 2)
      b.closePath()
      b.save()
      b.beginPath()
      arch(b, l - thick, r + thick, spring, foot + 2)
      b.closePath()
      b.clip()
      b.beginPath()
      b.rect(-10, -10, w + 20, h + 20)
      arch(b, l, r, spring, foot + 2)
      b.closePath()
      b.fillStyle = D ? css(mix(mix(bg, BLACK, 0.35), mix(bg2, glow, 0.08), t)) : css(mix(mix(bg, ink, 0.16), bg, t * 0.8))
      b.fill('evenodd')
      b.restore()
      // inner edge catches the light
      b.beginPath()
      arch(b, l, r, spring, foot)
      b.strokeStyle = D ? css(glow, 0.12 + 0.3 * t) : css(ink, 0.35 + 0.35 * (1 - t))
      b.lineWidth = (D ? 1.2 : 1) * S * (1.3 - t * 0.6)
      b.stroke()
      if (!D) {
        b.beginPath()
        arch(b, l - thick, r + thick, spring, foot)
        b.strokeStyle = css(ink, 0.25 * (1 - t) + 0.1)
        b.lineWidth = 0.8 * S
        b.stroke()
      }
    }
    // the wall around the nearest arch
    b.save()
    b.beginPath()
    b.rect(-10, -10, w + 20, h + 20)
    arch(b, vx - span0 / 2 - span0 * 0.07, vx + span0 / 2 + span0 * 0.07, vy - (vy - h * 0.36), h + 4)
    b.closePath()
    b.fillStyle = D ? css(mix(bg, BLACK, 0.5)) : css(mix(bg, ink, 0.12))
    b.fill('evenodd')
    b.clip('evenodd')
    // masonry courses
    b.strokeStyle = D ? css(glow, 0.04) : css(ink, 0.12)
    b.lineWidth = 0.8 * S
    b.beginPath()
    const course = 22 * u
    for (let y = 0, row = 0; y < h; y += course, row++) {
      b.moveTo(0, y)
      b.lineTo(w, y)
      for (let x = (row % 2) * course; x < w; x += course * 2) {
        b.moveTo(x, y)
        b.lineTo(x, y + course)
      }
    }
    b.stroke()
    b.restore()

    // the rose window's stone tracery; the glass behind it is painted each frame
    rose = { x: vx, y: h * 0.16, r: Math.min(w * 0.19, h * 0.085) }
    tracery = canvas(rose.r * 2.4, rose.r * 2.4)
    const t = tracery.getContext('2d')!
    const c = rose.r * 1.2, R = rose.r
    t.translate(c, c)
    const stone = D ? css(mix(bg, BLACK, 0.45)) : css(mix(bg, ink, 0.55))
    const gold = D ? css(glow, 0.55) : css(mix(glow, ink, 0.3), 0.7)
    const pass = (col: string, lw: number) => {
      t.strokeStyle = col
      t.lineWidth = lw
      t.beginPath()
      for (const k of [1, 0.64, 0.3]) {
        t.moveTo(R * k, 0)
        t.arc(0, 0, R * k, 0, Math.PI * 2)
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        t.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3)
        t.lineTo(Math.cos(a) * R, Math.sin(a) * R)
        const m = a + Math.PI / 12
        t.moveTo(Math.cos(m) * R * 0.82 + R * 0.17, Math.sin(m) * R * 0.82)
        t.arc(Math.cos(m) * R * 0.82, Math.sin(m) * R * 0.82, R * 0.17, 0, Math.PI * 2)
      }
      t.stroke()
    }
    pass(stone, Math.max(2, R * 0.07))
    pass(gold, Math.max(0.8, R * 0.012))
    t.beginPath()
    t.arc(0, 0, R * 1.08, 0, Math.PI * 2)
    t.strokeStyle = stone
    t.lineWidth = R * 0.12
    t.stroke()

    smoke = puff(D ? [200, 190, 182] : mix(ink, bg, 0.3))
    halo = puff(mix(glow, WHITE, 0.2))
    // candles stand at the feet of the nearer arches
    candles = []
    for (let k = 0; k < 3; k++) {
      const f = 0.68 ** k
      const span = span0 * f
      const foot = vy + (h - vy) * f
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          candles.push({ x: vx + side * (span / 2 - span * (0.04 + j * 0.035)), y: foot - (2 + j * 5) * u * f, s: (0.8 + rnd() * 0.5) * f, ph: rnd() * 6.28 })
        }
      }
    }
  }

  const shafts = (T: number) => {
    const { x, y, r } = rose
    ctx.save()
    ctx.globalCompositeOperation = D ? 'lighter' : 'source-over'
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(T * 0.15 + i * 1.7) * 0.04
      const a = Math.PI / 2 + (i - 1.5) * 0.18 + sway + 0.12
      const len = h * 0.95
      const spread = 0.07 + i * 0.012
      const bre = 0.6 + 0.4 * Math.sin(T * 0.35 + i * 2.1)
      const g = ctx.createLinearGradient(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len)
      const col = D ? mix(glow, glass[i % glass.length], 0.35) : WHITE
      g.addColorStop(0, css(col, (D ? 0.11 : 0.28) * bre))
      g.addColorStop(1, css(col, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x + Math.cos(a + Math.PI / 2) * r * 0.5, y + Math.sin(a + Math.PI / 2) * r * 0.5)
      ctx.lineTo(x + Math.cos(a - spread) * len, y + Math.sin(a - spread) * len)
      ctx.lineTo(x + Math.cos(a + spread) * len, y + Math.sin(a + spread) * len)
      ctx.lineTo(x + Math.cos(a - Math.PI / 2) * r * 0.5, y + Math.sin(a - Math.PI / 2) * r * 0.5)
      ctx.fill()
    }
    ctx.restore()
    if (!D) {
      // by day the glass throws coloured light onto the floor
      const { x: vx, y: vy } = vp()
      for (let i = 0; i < 5; i++) {
        const px = vx + (i - 2) * w * 0.11 + Math.sin(T * 0.2 + i) * 6 * u
        const py = vy + (h - vy) * (0.45 + 0.1 * Math.sin(i * 3.1))
        ctx.globalAlpha = 0.1 + 0.05 * Math.sin(T * 0.5 + i * 2)
        ctx.fillStyle = css(glass[i % glass.length])
        ctx.beginPath()
        ctx.ellipse(px, py, w * 0.05, h * 0.012, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }

  const window_ = (T: number) => {
    const { x, y, r } = rose
    if (D) {
      const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.6)
      g.addColorStop(0, css(mix(pri, glow, 0.3), 0.35 + 0.08 * Math.sin(T * 0.6)))
      g.addColorStop(1, css(pri, 0))
      ctx.fillStyle = g
      ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6)
    }
    // the glass: petals and rings, each pane flickering on its own
    for (let ring = 0; ring < 3; ring++) {
      const r0 = [0, 0.3, 0.64][ring] * r, r1 = [0.3, 0.64, 1][ring] * r
      const n = [6, 12, 24][ring]
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2
        const col = glass[(i + ring * 2) % glass.length]
        const fl = 0.75 + 0.25 * Math.sin(T * (1.1 + ring * 0.3) + i * 1.9 + ring)
        ctx.fillStyle = D ? css(mix(col, WHITE, 0.1 * fl), 0.5 * fl) : css(col, 0.3 * fl)
        ctx.beginPath()
        ctx.arc(x, y, r1, a0, a1)
        ctx.arc(x, y, r0, a1, a0, true)
        ctx.fill()
      }
    }
    ctx.drawImage(tracery, x - r * 1.2, y - r * 1.2)
  }

  const resize = () => {
    w = Math.ceil(innerWidth * S)
    h = Math.ceil(innerHeight * S)
    cv.width = w
    cv.height = h
    u = Math.min(w, h) / 700
    build()
    const n = Math.round((innerWidth * innerHeight) / 9000)
    dust = Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, z: rnd(), ph: rnd() * 6.28, life: 0 }))
    puffs = Array.from({ length: 22 }, () => ({ x: 0, y: 0, z: rnd(), ph: rnd() * 6.28, life: rnd() }))
  }

  const frame = (dt: number, T: number) => {
    ctx.drawImage(base, 0, 0)
    shafts(T)
    window_(T)
    // incense: puffs rise from the altar at the end of the nave, swell and fade
    const { x: vx, y: vy } = vp()
    for (const p of puffs) {
      p.life += dt * (0.05 + 0.03 * p.z)
      if (p.life > 1) p.life -= 1
      const L = p.life
      const px = vx + (p.z - 0.5) * 30 * u + Math.sin(L * 5 + p.ph) * 40 * u * L
      const py = vy + 30 * u - L * h * 0.55
      const s = (20 + 140 * L) * u
      ctx.globalAlpha = Math.sin(L * Math.PI) * (D ? 0.16 : 0.12)
      ctx.drawImage(smoke, px - s / 2, py - s / 2, s, s)
    }
    // candles: a warm halo and a flame that never quite holds still
    for (const c of candles) {
      const fl = 0.75 + 0.25 * Math.sin(T * 9 + c.ph) * Math.sin(T * 5.3 + c.ph * 2)
      const hs = 46 * u * c.s * fl
      ctx.globalAlpha = D ? 0.5 : 0.35
      ctx.drawImage(halo, c.x - hs / 2, c.y - 10 * u * c.s - hs / 2, hs, hs)
      ctx.globalAlpha = 1
      ctx.fillStyle = D ? 'rgb(228 216 193)' : css(mix(bg, WHITE, 0.4))
      ctx.fillRect(c.x - 2 * u * c.s, c.y - 8 * u * c.s, 4 * u * c.s, 12 * u * c.s)
      ctx.fillStyle = css(mix(glow, WHITE, 0.45))
      ctx.beginPath()
      ctx.ellipse(c.x + Math.sin(T * 7 + c.ph) * 0.6 * u, c.y - 12 * u * c.s, 1.8 * u * c.s, 4.2 * u * c.s * fl, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // dust turning in the light, brightest in the shafts
    for (const p of dust) {
      p.y -= dt * (2 + 4 * p.z) * u
      p.x += Math.sin(T * 0.4 + p.ph) * dt * 4 * u
      if (p.y < 0) {
          p.y = h
          p.x = rnd() * w
        }
      const inShaft = Math.max(0, 1 - Math.abs(p.x - rose.x) / (w * 0.22)) * (p.y > rose.y ? 1 : 0)
      ctx.globalAlpha = (0.08 + 0.6 * inShaft) * (0.5 + 0.5 * Math.sin(T * 2 + p.ph * 3)) * (0.4 + p.z)
      ctx.fillStyle = D ? css(mix(glow, WHITE, 0.4)) : css(mix(glow, ink, 0.2))
      ctx.fillRect(p.x, p.y, (0.8 + p.z * 1.4) * u, (0.8 + p.z * 1.4) * u)
    }
    ctx.globalAlpha = 1
  }
  return loop(o, frame, resize)
}
