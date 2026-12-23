// Animated background per theme. Decorative only; respects the motion setting
// and pauses when the tab is hidden.
import { useEffect, useRef } from 'react'
import { isBlack, usePrefs } from '../state/prefs'
import { useSkin } from '../state/skin'
import { useSmooth } from './fx'
import { motionHeld } from './hold'
import { startDarkSky } from './skyDark'

type Star = { x: number; y: number; r: number; tw: number; hue: number }

// Smooth mode: the sky is one still picture, and these few stars twinkle over it by opacity alone,
// which the phone's GPU does without drawing anything again.
const TWINKLES = Array.from({ length: 9 }, (_, i) => ({ x: (i * 61 + 13) % 97, y: (i * 37 + 7) % 89, s: 2 + (i % 3), d: 3 + (i % 4) * 0.9, w: i * 0.7 }))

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
    if (theme === 'eclipse' || theme === 'sanctum')
      return startDarkSky(cv, theme, { dark: mode === 'dark', speed, scale: Math.min(devicePixelRatio || 1, 1.5) })
    const ctx = cv.getContext('2d')!
    const pixel = theme === 'pixel'
    // a soft background: 1.5x pixels is plenty, and it is redrawn at most 30 times a second
    const scale = pixel ? 0.25 : Math.min(devicePixelRatio || 1, 1.5)
    let w = 0, h = 0, raf = 0, last = -1
    let stars: Star[] = []

    const resize = () => {
      w = Math.ceil(innerWidth * scale)
      h = Math.ceil(innerHeight * scale)
      cv.width = w
      cv.height = h
      const n = Math.round((innerWidth * innerHeight) / (pixel ? 5000 : 2600))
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
      if (theme === 'neon') {
        const hz = h * 0.66
        const sun = ctx.createLinearGradient(0, hz - w * 0.42, 0, hz)
        sun.addColorStop(0, glow)
        sun.addColorStop(1, pri)
        ctx.save()
        ctx.globalAlpha = dark ? 0.55 : 0.35
        ctx.beginPath()
        ctx.arc(w / 2, hz, w * 0.26, Math.PI, 0)
        ctx.fillStyle = sun
        ctx.fill()
        ctx.globalCompositeOperation = 'destination-out'
        for (let i = 0; i < 6; i++) ctx.fillRect(0, hz - 8 * scale - i * 12 * scale, w, (6 - i) * 0.9 * scale)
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

  const twinkle = smooth && mode === 'dark' && motion !== 'reduced' && theme !== 'pixel' && theme !== 'eclipse' && theme !== 'sanctum'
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
