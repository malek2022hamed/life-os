// The Renaissance theme's backdrop, all procedural (no artwork is copied or bundled):
//  • dark: an oil-paint night — short brushstrokes flowing around slow vortices, glowing stars
//    ringed with strokes, dark earth at the bottom. Strokes build up on a canvas that slowly
//    fades, so the painting keeps moving without ever repeating exactly.
//  • light: a sketchbook page — parchment grain, stains, and sepia construction drawings
//    (golden spiral, circle-and-square, an orbit diagram, lines of notes) drawing themselves.
// Respects the motion setting; still frames when motion is reduced; pauses when hidden.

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

let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

export type ArtOpts = { dark: boolean; speed: number; skinned: boolean; scale: number }

/** Starts the backdrop on `cv`; returns a cleanup function. */
export function startRenaissanceSky(cv: HTMLCanvasElement, o: ArtOpts) {
  return o.dark ? starryNight(cv, o) : sketchbook(cv, o)
}

function loop(o: ArtOpts, frame: (dt: number, t: number) => void, still: () => void, onResize: () => void) {
  let raf = 0, last = 0, T = 0
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick)
    if (t - last < 1000 / 30) return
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
    if (o.speed === 0) still()
  }
  resize()
  if (o.speed === 0) still()
  run()
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', run)
  return () => {
    cancelAnimationFrame(raf)
    removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', run)
  }
}

// ---------------------------------------------------------------- night
function starryNight(cv: HTMLCanvasElement, o: ArtOpts) {
  const ctx = cv.getContext('2d')!
  const paint = document.createElement('canvas')
  const pc = paint.getContext('2d')!
  const st = getComputedStyle(document.documentElement)
  const v = (n: string) => parse(st.getPropertyValue(n))
  const bg = v('--bg'), bg2 = v('--bg2'), glow = v('--glow'), pri = v('--pri')
  // Sky strokes: ultramarine family, or the current world's colours when its skin is on.
  const blues: RGB[] = o.skinned
    ? [mix(bg, pri, 0.35), mix(bg, pri, 0.55), mix(bg2, glow, 0.35), mix(pri, glow, 0.4), mix(glow, [255, 255, 255], 0.3)]
    : [[22, 36, 86], [30, 54, 124], [40, 72, 152], [60, 96, 176], [98, 128, 190], [146, 168, 212]]
  const golds: RGB[] = [mix(glow, [255, 255, 255], 0.25), glow, mix(glow, [230, 140, 40], 0.35)]
  const earth: RGB[] = [mix(bg2, [20, 30, 22], 0.5), mix(bg2, [40, 52, 30], 0.5), mix(bg2, [60, 46, 26], 0.4), [16, 22, 18]]
  const palette = [...blues, ...golds, ...earth]
  const S = o.scale
  let w = 0, h = 0, unit = 1
  type Vx = { x: number; y: number; r: number; s: number }
  type Star = { x: number; y: number; r: number; ph: number }
  type P = { x: number; y: number; life: number; c: number; lw: number }
  let vort: Vx[] = [], stars: Star[] = [], ps: P[] = []

  const field = (x: number, y: number, t: number) => {
    const X = x / unit, Y = y / unit
    let vx = 0.7 + 0.35 * Math.sin(Y * 5 + t * 0.15), vy = 0.22 * Math.cos(X * 4 - t * 0.12)
    if (y > h * 0.8) { vx *= 0.5; vy = 0.6 * Math.sin(X * 9 + t * 0.2) } // rolling hills
    for (const q of vort) {
      const dx = x - q.x, dy = y - q.y, d = Math.sqrt(dx * dx + dy * dy) + 1
      const f = (q.s * q.r * q.r) / (d * d + q.r * q.r * 0.4) * 1.7
      vx += (-dy / d) * f
      vy += (dx / d) * f
    }
    return Math.atan2(vy, vx)
  }
  const spawn = (p: P) => {
    p.x = rnd() * w
    p.y = rnd() * h
    p.life = 40 + rnd() * 140
    p.lw = (1.6 + rnd() * 2.2) * S
    let near = 0
    for (const s of stars) {
      const d = Math.hypot(p.x - s.x, p.y - s.y)
      if (d < s.r * 2.6) near = Math.max(near, 1 - d / (s.r * 2.6))
    }
    if (p.y > h * 0.8) p.c = blues.length + golds.length + Math.floor(rnd() * earth.length)
    else if (near > 0.25 && rnd() < near + 0.2) p.c = blues.length + Math.floor(rnd() * golds.length)
    else p.c = rnd() < 0.04 ? blues.length : Math.floor(Math.pow(rnd(), 0.8) * blues.length)
  }
  const wash = (a: number) => {
    const g = pc.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, css(bg, a))
    g.addColorStop(0.78, css(mix(bg, bg2, 0.5), a))
    g.addColorStop(1, css(bg2, a))
    pc.fillStyle = g
    pc.fillRect(0, 0, w, h)
  }
  const strokes = (t: number, step: number) => {
    pc.lineCap = 'round'
    pc.globalAlpha = 0.55
    for (let ci = 0; ci < palette.length; ci++) {
      pc.strokeStyle = css(palette[ci])
      pc.beginPath()
      let any = false
      for (const p of ps) {
        if (p.c !== ci) continue
        const a = field(p.x, p.y, t)
        const nx = p.x + Math.cos(a) * step * S, ny = p.y + Math.sin(a) * step * S
        pc.lineWidth = p.lw
        pc.moveTo(p.x, p.y)
        pc.lineTo(nx, ny)
        any = true
        p.x = nx
        p.y = ny
        p.life -= 1
        if (p.life < 0 || nx < -10 || ny < -10 || nx > w + 10 || ny > h + 10) spawn(p)
      }
      if (any) pc.stroke()
    }
    pc.globalAlpha = 1
  }
  const compose = (t: number) => {
    ctx.drawImage(paint, 0, 0)
    // a thin glaze so text on top stays readable
    ctx.fillStyle = css(bg, 0.3)
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const s of stars) {
      const pulse = 1 + 0.08 * Math.sin(t * 1.3 + s.ph)
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 2.4 * pulse)
      g.addColorStop(0, css(golds[0], 0.85))
      g.addColorStop(0.28, css(golds[1], 0.4))
      g.addColorStop(1, css(golds[2], 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.r * 2.4 * pulse, 0, 6.283)
      ctx.fill()
    }
    ctx.restore()
    ctx.lineCap = 'round'
    for (const s of stars) {
      for (let k = 1; k <= 3; k++) {
        ctx.setLineDash([s.r * 0.35, s.r * 0.22])
        ctx.lineDashOffset = (k % 2 ? 1 : -1) * t * 6 * S + s.ph * 10
        ctx.lineWidth = 2.2 * S
        ctx.strokeStyle = css(k === 1 ? golds[0] : blues[Math.min(blues.length - 1, 3 + k - 2)], 0.55 / k + 0.15)
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.r * (0.55 + k * 0.42), 0, 6.283)
        ctx.stroke()
      }
    }
    ctx.setLineDash([])
  }

  return loop(
    o,
    (dt, t) => {
      wash(0.035)
      strokes(t, 1.1 + dt * 8)
      compose(t)
    },
    () => {
      for (let i = 0; i < 260; i++) {
        wash(0.02)
        strokes(i * 0.05, 1.4)
      }
      compose(0)
    },
    () => {
      w = cv.width = paint.width = Math.ceil(innerWidth * S)
      h = cv.height = paint.height = Math.ceil(innerHeight * S)
      unit = Math.min(w, h)
      seed = 11
      vort = [
        { x: w * 0.32, y: h * 0.3, r: unit * 0.2, s: 1 },
        { x: w * 0.78, y: h * 0.16, r: unit * 0.13, s: -1 },
        { x: w * 0.6, y: h * 0.55, r: unit * 0.24, s: 1 },
        { x: w * 0.14, y: h * 0.68, r: unit * 0.15, s: -1 },
      ]
      stars = [
        { x: w * 0.82, y: h * 0.1, r: unit * 0.075, ph: 0 },
        { x: w * 0.2, y: h * 0.14, r: unit * 0.03, ph: 1 },
        { x: w * 0.48, y: h * 0.24, r: unit * 0.035, ph: 2 },
        { x: w * 0.9, y: h * 0.4, r: unit * 0.028, ph: 3 },
        { x: w * 0.1, y: h * 0.42, r: unit * 0.026, ph: 4 },
        { x: w * 0.38, y: h * 0.62, r: unit * 0.03, ph: 5 },
        { x: w * 0.72, y: h * 0.74, r: unit * 0.024, ph: 6 },
      ]
      const n = Math.round((innerWidth * innerHeight) / 650)
      ps = Array.from({ length: n }, () => ({ x: 0, y: 0, life: 0, c: 0, lw: 1 }))
      ps.forEach(spawn)
      wash(1)
    },
  )
}

// ---------------------------------------------------------------- day
type Pt = [number, number]
type Path = { pts: Pt[]; len: number; chalk?: boolean; faint?: boolean }
const mkPath = (pts: Pt[], chalk = false): Path => {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return { pts, len, chalk }
}
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 48): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
const jitter = (pts: Pt[], j: number): Pt[] => pts.map(([x, y]) => [x + (rnd() - 0.5) * j, y + (rnd() - 0.5) * j])

/** A golden spiral inside its rectangles. */
function spiral(cx: number, cy: number, size: number): Path[] {
  const out: Path[] = []
  const phi = 1.618
  let x = cx - size / 2, y = cy - size / phi / 2, W = size, H = size / phi
  out.push(mkPath([[x, y], [x + W, y], [x + W, y + H], [x, y + H], [x, y]]))
  const spiralPts: Pt[] = []
  for (let i = 0; i < 9; i++) {
    const s = Math.min(W, H)
    // square on the left/top/right/bottom in turn; quarter arc inside it
    let sq: [number, number], c: Pt, a0: number
    switch (i % 4) {
      case 0: sq = [x, y]; c = [x + s, y + s]; a0 = Math.PI; x += s; W -= s; break
      case 1: sq = [x, y]; c = [x, y + s]; a0 = -Math.PI / 2; y += s; H -= s; break
      case 2: sq = [x + W - s, y]; c = [x + W - s, y]; a0 = 0; W -= s; break
      default: sq = [x, y + H - s]; c = [x + s, y + H - s]; a0 = Math.PI / 2; H -= s
    }
    out.push(mkPath([[sq[0], sq[1]], [sq[0] + s, sq[1]], [sq[0] + s, sq[1] + s], [sq[0], sq[1] + s], [sq[0], sq[1]]]))
    spiralPts.push(...arc(c[0], c[1], s, a0, a0 + Math.PI / 2, 16))
  }
  out.push(mkPath(spiralPts, true))
  return out
}
/** Circle and square sharing a base, with diagonals and compass marks — the proportion study. */
function circleSquare(cx: number, cy: number, size: number): Path[] {
  const r = size / 2, sq = size * 0.84
  const base = cy + sq / 2
  const out = [
    mkPath(jitter(arc(cx, cy - (r - sq / 2) * 0.2, r, 0, Math.PI * 2, 90), 0.6)),
    mkPath([[cx - sq / 2, base - sq], [cx + sq / 2, base - sq], [cx + sq / 2, base], [cx - sq / 2, base], [cx - sq / 2, base - sq]]),
    mkPath([[cx - sq / 2, base - sq], [cx + sq / 2, base]], true),
    mkPath([[cx + sq / 2, base - sq], [cx - sq / 2, base]], true),
    mkPath([[cx, base - sq - r * 0.25], [cx, base + r * 0.15]]),
    mkPath([[cx - r * 1.1, base - sq / 2], [cx + r * 1.1, base - sq / 2]]),
  ]
  for (let i = 0; i <= 8; i++) {
    const tx = cx - sq / 2 + (sq * i) / 8
    out.push(mkPath([[tx, base + 4], [tx, base + (i % 4 === 0 ? 14 : 8)]]))
  }
  return out
}
/** An astronomer's orbit diagram: nested circles, a sun with rays, small planets on their paths. */
function orbits(cx: number, cy: number, size: number): Path[] {
  const out: Path[] = []
  for (let k = 1; k <= 4; k++) out.push(mkPath(jitter(arc(cx, cy, (size / 2) * (k / 4), 0, Math.PI * 2, 70), 0.5)))
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r0 = size * 0.06, r1 = size * (i % 2 ? 0.09 : 0.12)
    out.push(mkPath([[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]], true))
  }
  for (let k = 1; k <= 4; k++) {
    const a = k * 1.9, rr = (size / 2) * (k / 4)
    out.push(mkPath(arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, size * 0.025, 0, Math.PI * 2, 20), true))
  }
  return out
}
/** Lines of quick notes: pen squiggles with word gaps (not real writing). */
function notes(x: number, y: number, width: number, lines: number, lh: number): Path[] {
  const out: Path[] = []
  for (let l = 0; l < lines; l++) {
    let px = x
    const end = x + width * (l === lines - 1 ? 0.55 : 0.85 + rnd() * 0.15)
    while (px < end) {
      const wl = lh * (1 + rnd() * 2.6)
      const pts: Pt[] = []
      const f = 0.9 + rnd() * 0.5, ph = rnd() * 6
      for (let s = 0; s <= wl; s += 1.2) pts.push([px + s, y + l * lh + Math.sin(s * f + ph) * lh * 0.18 + Math.sin(s * 0.31 + ph) * lh * 0.08])
      out.push({ ...mkPath(pts), faint: true })
      px += wl + lh * 0.6
    }
  }
  return out
}

function sketchbook(cv: HTMLCanvasElement, o: ArtOpts) {
  const ctx = cv.getContext('2d')!
  const base = document.createElement('canvas')
  const bc = base.getContext('2d')!
  const st = getComputedStyle(document.documentElement)
  const v = (n: string) => parse(st.getPropertyValue(n))
  const bg = v('--bg'), bg2 = v('--bg2'), ink = v('--muted'), chalk = v('--pri')
  const S = o.scale
  let w = 0, h = 0
  type Plate = { paths: Path[]; total: number; draw: number; hold: number }
  let plates: Plate[] = []
  let cycle = 0

  const build = () => {
    seed = 23 + cycle * 7
    const u = Math.min(w, h)
    const big = [spiral, circleSquare, orbits][cycle % 3]
    const left = cycle % 2 === 0
    const a = big(w * (left ? 0.3 : 0.7), h * (cycle % 3 === 1 ? 0.3 : 0.62), u * 0.62)
    const b = notes(w * (left ? 0.5 : 0.08), h * (cycle % 3 === 1 ? 0.7 : 0.14), w * 0.42, 5, 15 * S)
    const small = [orbits, spiral, circleSquare][cycle % 3](w * (left ? 0.82 : 0.18), h * (cycle % 3 === 1 ? 0.88 : 0.3), u * 0.22)
    plates = [a, b, small].map((paths, i) => ({ paths, total: paths.reduce((s, p) => s + p.len, 0), draw: 14 + i * 3, hold: 8 }))
  }
  const paper = () => {
    const g = bc.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62)
    g.addColorStop(0, css(mix(bg, [255, 255, 255], 0.25)))
    g.addColorStop(0.6, css(bg))
    g.addColorStop(1, css(bg2))
    bc.fillStyle = g
    bc.fillRect(0, 0, w, h)
    seed = 5
    for (let i = 0; i < 9; i++) {
      const x = rnd() * w, y = rnd() * h, r = (40 + rnd() * 140) * S
      const sg = bc.createRadialGradient(x, y, 0, x, y, r)
      sg.addColorStop(0, css(mix(bg2, [120, 80, 30], 0.4), 0.09))
      sg.addColorStop(0.7, css(mix(bg2, [120, 80, 30], 0.4), 0.04))
      sg.addColorStop(1, css(bg2, 0))
      bc.fillStyle = sg
      bc.fillRect(x - r, y - r, r * 2, r * 2)
    }
    const n = Math.round((w * h) / (60 * S * S))
    for (let i = 0; i < n; i++) {
      bc.fillStyle = css(rnd() < 0.5 ? mix(bg2, [90, 60, 25], 0.5) : [255, 252, 240], 0.05 + rnd() * 0.07)
      bc.fillRect(rnd() * w, rnd() * h, S, S)
    }
    for (let i = 0; i < 70; i++) {
      // laid-paper fibres
      const y = rnd() * h
      bc.strokeStyle = css(mix(bg2, [90, 60, 25], 0.3), 0.05)
      bc.lineWidth = S
      bc.beginPath()
      bc.moveTo(0, y)
      bc.lineTo(w, y + (rnd() - 0.5) * 20 * S)
      bc.stroke()
    }
  }
  const drawPlate = (p: Plate, upto: number, alpha: number) => {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    let left = upto
    for (const path of p.paths) {
      if (left <= 0) break
      ctx.strokeStyle = css(path.chalk ? chalk : ink, (path.chalk ? 0.4 : path.faint ? 0.18 : 0.34) * alpha)
      ctx.lineWidth = (path.chalk ? 1.5 : 1.1) * S
      ctx.beginPath()
      ctx.moveTo(path.pts[0][0], path.pts[0][1])
      for (let i = 1; i < path.pts.length && left > 0; i++) {
        const [x0, y0] = path.pts[i - 1], [x1, y1] = path.pts[i]
        const seg = Math.hypot(x1 - x0, y1 - y0)
        if (seg <= left) ctx.lineTo(x1, y1)
        else ctx.lineTo(x0 + ((x1 - x0) * left) / seg, y0 + ((y1 - y0) * left) / seg)
        left -= seg
      }
      ctx.stroke()
    }
  }
  let T0 = 0
  return loop(
    o,
    (_dt, t) => {
      ctx.drawImage(base, 0, 0)
      const span = Math.max(...plates.map((p) => p.draw)) + 8 + 3
      let local = t - T0
      if (local > span) {
        T0 = t
        local = 0
        cycle++
        build()
      }
      for (const p of plates) {
        const prog = Math.min(1, local / p.draw)
        const fade = local > span - 3 ? Math.max(0, (span - local) / 3) : 1
        drawPlate(p, p.total * prog, fade)
      }
    },
    () => {
      ctx.drawImage(base, 0, 0)
      for (const p of plates) drawPlate(p, p.total, 1)
    },
    () => {
      w = cv.width = base.width = Math.ceil(innerWidth * S)
      h = cv.height = base.height = Math.ceil(innerHeight * S)
      paper()
      build()
    },
  )
}
