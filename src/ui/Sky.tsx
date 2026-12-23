// Animated background per theme. Decorative only; respects the motion setting
// and pauses when the tab is hidden.
import { useEffect, useRef } from 'react'
import { isBlack, usePrefs } from '../state/prefs'
import { useSkin } from '../state/skin'
import { useSmooth } from './fx'
import { motionHeld } from './hold'

type Star = { x: number; y: number; r: number; tw: number; hue: number }

// Smooth mode: the sky is one still picture, and these few stars twinkle over it by opacity alone,
// which the phone's GPU does without drawing anything again.
const TWINKLES = Array.from({ length: 9 }, (_, i) => ({ x: (i * 61 + 13) % 97, y: (i * 37 + 7) % 89, s: 2 + (i % 3), d: 3 + (i % 4) * 0.9, w: i * 0.7 }))

/** Soft lights behind the glass: where, how big (of the longer side), colour, strength, drift. */
const LIGHTS = {
  dark: [[0.02, 0.36, 0.5, '#7b2ff2', 0.6, 0.05], [1, 0.24, 0.55, '#1469ff', 0.62, 0.04], [0.04, 1, 0.46, '#ff6a2c', 0.5, 0.06], [0.9, 0.98, 0.42, '#a32bff', 0.42, 0.045], [0.48, 0.55, 0.4, '#12b5e6', 0.16, 0.07]],
  light: [[0.08, 0.12, 0.6, '#ffffff', 0.95, 0.04], [0.95, 0.3, 0.5, '#7fb6ea', 0.55, 0.05], [0.1, 0.85, 0.5, '#a9c4f2', 0.6, 0.06], [0.85, 0.95, 0.42, '#c9b8f5', 0.5, 0.05], [0.5, 0.6, 0.35, '#ffd9c2', 0.4, 0.07]],
} as const
/** Long threads of light: height, swing, waves across, speed, colour from, colour to. */
const THREADS = [[0.34, 0.12, 0.8, 0.1, '#8b5cff', '#2f8bff'], [0.62, 0.09, 1.1, -0.08, '#ff5d6c', '#8b5cff'], [0.82, 0.07, 0.9, 0.12, '#ff8a3d', '#3fd0ff']] as const

export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)
  const { theme, mode, motion, worldLook } = usePrefs()
  const black = usePrefs(isBlack)
  // Re-read the colours when a world's palette is put on or taken off.
  const skin = useSkin((s) => (worldLook ? s.kind : null))
  const smooth = useSmooth()

  useEffect(() => {
    const cv = ref.current!
    const speed = smooth ? 0 : { expressive: 1, balanced: 0.8, subtle: 0.5, reduced: 0 }[motion]
    const ctx = cv.getContext('2d')!
    const pixel = theme === 'pixel'
    const glass = theme === 'glass'
    // a soft background: 1.5x pixels is plenty, and it is redrawn at most 30 times a second
    const scale = pixel ? 0.25 : Math.min(devicePixelRatio || 1, 1.5)
    let w = 0, h = 0, raf = 0, last = -1
    let stars: Star[] = []

    const resize = () => {
      w = Math.ceil(innerWidth * scale)
      h = Math.ceil(innerHeight * scale)
      cv.width = w
      cv.height = h
      const n = Math.round((innerWidth * innerHeight) / (pixel ? 5000 : glass ? 9000 : 2600))
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h * (theme === 'neon' ? 0.62 : 1),
        r: pixel ? 1 : Math.random() * 1.3 + 0.3, tw: Math.random() * 6.28, hue: [210, 190, 280, 40][Math.floor(Math.random() * 4)],
      }))
    }

    const css = getComputedStyle(document.documentElement)
    // as #rrggbb, whatever form the variable is in (a world's palette writes rgb(...)), since the
    // nebulas below append a hex alpha to it; the canvas normalises colours it is given
    const col = (v: string) => {
      ctx.fillStyle = '#000'
      ctx.fillStyle = css.getPropertyValue(v).trim() || '#000'
      return ctx.fillStyle
    }
    const bg = col('--bg'), bg2 = col('--bg2'), pri = col('--pri'), glow = col('--glow')
    const dark = mode === 'dark'

    // Glass: each light is painted once, small, and only moved and stretched after that. A world's
    // page wears its planet's colours, so its lights do too.
    const spots = glass
      ? LIGHTS[dark ? 'dark' : 'light'].map(([x, y, r, c, a, v], i) => {
          const sp = document.createElement('canvas')
          sp.width = sp.height = 128
          const g = sp.getContext('2d')!
          const hue = skin && !(i === 0 && !dark) ? [pri, bg2, glow, bg2, pri][i] : c
          const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64)
          for (let k = 0; k <= 8; k++) rg.addColorStop(k / 8, hue + Math.round(255 * a * Math.cos((k / 8) * Math.PI * 0.5) ** 2 * (skin && dark ? 0.3 : 1)).toString(16).padStart(2, '0'))
          g.fillStyle = rg
          g.fillRect(0, 0, 128, 128)
          return { sp, x, y, r, v, i }
        })
      : []

    const draw = (t: number) => {
      if (last >= 0 && (t - last < 32 || motionHeld())) {
        if (speed > 0 && !document.hidden) raf = requestAnimationFrame(draw)
        return
      }
      last = t
      const s = (t / 1000) * speed
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, bg)
      g.addColorStop(1, bg2)
      ctx.fillStyle = black ? '#000' : g
      ctx.fillRect(0, 0, w, h)

      // pure black keeps only the stars: no nebula glow
      if (theme === 'cosmos' && !black) {
        const neb = (cx: number, cy: number, r: number, c: string, a: number) => {
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
          rg.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0'))
          rg.addColorStop(1, c + '00')
          ctx.fillStyle = rg
          ctx.fillRect(0, 0, w, h)
        }
        neb(w * (0.8 + Math.sin(s * 0.05) * 0.03), h * 0.15, w * 0.8, pri, dark ? 0.22 : 0.16)
        neb(w * 0.1, h * (0.75 + Math.cos(s * 0.04) * 0.03), w * 0.7, glow, dark ? 0.12 : 0.1)
      }
      if (glass) {
        // on pure black only the threads stay, thin
        const side = Math.max(w, h)
        for (const { sp, x, y, r, v, i } of black ? [] : spots) {
          const R = r * side * (1 + 0.06 * Math.sin(s * v * 1.7 + i))
          ctx.drawImage(sp, (x + 0.05 * Math.sin(s * v + i * 2)) * w - R, (y + 0.05 * Math.cos(s * v * 0.8 + i)) * h - R, R * 2, R * 2)
        }
        THREADS.forEach(([y, swing, n, v, a, b], i) => {
          const lg = ctx.createLinearGradient(0, 0, w, 0)
          lg.addColorStop(0, skin ? pri : a)
          lg.addColorStop(0.5, (skin ? glow : b) + '30')
          lg.addColorStop(1, skin ? glow : b)
          const path = new Path2D()
          for (let k = 0; k <= 48; k++) {
            const u = k / 48
            const yy = (y + swing * Math.sin(u * 6.283 * n + s * v + i * 1.9) + 0.03 * Math.sin(u * 15 - s * v * 1.6)) * h
            if (k) path.lineTo(u * w, yy)
            else path.moveTo(0, yy)
          }
          ctx.strokeStyle = lg
          // a wide faint pass under a thin bright one: a glow without a blur filter
          for (const [lw, al] of black ? ([[5, 0.07], [1.2, 0.6]] as const) : ([[14, 0.05], [5, 0.1], [1.2, 0.75]] as const)) {
            ctx.lineWidth = lw * scale
            ctx.globalAlpha = al * (dark ? 1 : 0.6)
            ctx.stroke(path)
          }
          if (black) return
          // below each thread the glass is a touch lighter
          path.lineTo(w, h)
          path.lineTo(0, h)
          ctx.globalAlpha = dark ? 0.035 : 0.14
          ctx.fillStyle = dark ? (skin ? pri : a) : '#fff'
          ctx.fill(path)
        })
        ctx.globalAlpha = 1
      }
      if (theme === 'neon') {
        const hz = h * 0.66
        const sun = ctx.createLinearGradient(0, hz - w * 0.42, 0, hz)
        sun.addColorStop(0, glow)
        sun.addColorStop(1, pri)
        ctx.save()
        ctx.beginPath()
        ctx.arc(w / 2, hz, w * 0.26, Math.PI, 0)
        if (black) {
          // on pure black the sun is only drawn in lines, closer together toward its top
          const R = w * 0.26
          ctx.globalAlpha = 0.6
          ctx.strokeStyle = sun
          ctx.lineWidth = 1.5 * scale
          for (let y = 14 * scale, gap = 15 * scale; y < R; y += gap, gap = Math.max(5 * scale, gap * 0.9)) {
            const half = Math.sqrt(R * R - y * y)
            ctx.moveTo(w / 2 - half, hz - y)
            ctx.lineTo(w / 2 + half, hz - y)
          }
          ctx.stroke()
        } else {
          ctx.globalAlpha = dark ? 0.55 : 0.35
          ctx.fillStyle = sun
          ctx.fill()
          ctx.globalCompositeOperation = 'destination-out'
          for (let i = 0; i < 6; i++) ctx.fillRect(0, hz - 8 * scale - i * 12 * scale, w, (6 - i) * 0.9 * scale)
        }
        ctx.restore()
        ctx.strokeStyle = pri
        ctx.globalAlpha = dark ? 0.5 : 0.35
        ctx.lineWidth = scale
        const off = (s * 20 * scale) % (22 * scale)
        for (let y = hz + off; y < h; y += 22 * scale * ((y - hz) / (h - hz) + 0.35)) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
        }
        for (let i = -12; i <= 12; i++) {
          ctx.beginPath(); ctx.moveTo(w / 2 + i * w * 0.02, hz); ctx.lineTo(w / 2 + i * w * 0.16, h); ctx.stroke()
        }
        ctx.globalAlpha = 1
      }

      if (dark || theme === 'pixel') {
        for (const st of stars) {
          const a = 0.35 + 0.65 * Math.abs(Math.sin(st.tw + s * 1.4))
          ctx.globalAlpha = dark ? a : a * 0.6
          if (pixel) {
            ctx.fillStyle = dark ? '#fff' : '#ffffff'
            ctx.fillRect(Math.round(st.x), Math.round(st.y), 1, 1)
          } else {
            ctx.fillStyle = `hsl(${st.hue} 80% 88%)`
            ctx.beginPath(); ctx.arc(st.x, st.y, st.r * scale, 0, 6.283); ctx.fill()
          }
        }
        ctx.globalAlpha = 1
      }
      if (speed > 0 && !document.hidden) raf = requestAnimationFrame(draw)
    }

    const onVis = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) raf = requestAnimationFrame(draw)
    }
    resize()
    raf = requestAnimationFrame(draw)
    let seenW = innerWidth, seenH = innerHeight
    const onResize = () => {
      // the keyboard opening only makes the page shorter: keep the same picture (and the same stars)
      if (speed === 0 && innerWidth === seenW && innerHeight <= seenH) return
      seenW = innerWidth
      seenH = innerHeight
      resize()
      last = -1
      if (speed === 0) draw(0)
    }
    addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [theme, mode, motion, skin, black, smooth])

  const twinkle = smooth && mode === 'dark' && motion !== 'reduced' && theme !== 'pixel'
  return (
    <>
      <canvas ref={ref} className="sky" aria-hidden="true" style={{ width: '100%', height: '100%' }} />
      {twinkle && (
        <div className="sky twinkles" aria-hidden="true">
          {TWINKLES.map((s, i) => (
            <i key={i} style={{ left: `${s.x}%`, top: `${theme === 'neon' ? s.y * 0.6 : s.y}%`, width: s.s, height: s.s, animationDuration: `${s.d}s`, animationDelay: `-${s.w}s` }} />
          ))}
        </div>
      )}
    </>
  )
}
