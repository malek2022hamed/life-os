// The top of every world page: the planet's surface as a slowly drifting backdrop, ambient
// particles in the planet's colour, and the title. While a world page is open, the whole app
// wears that planet's palette (see palette.ts), like stepping onto the planet.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import { useSkin } from '../state/skin'
import { usePrefs } from '../state/prefs'
import { consumeDive } from './dive'
import { IcBack } from './icons'
import { paletteFor } from './palette'
import { Planet, paintSurface, styleOf, type PlanetKind } from './Planet'
import { back, type Route } from './router'

export function BackBtn({ to }: { to: Route }) {
  const t = useT()
  return (
    <button className="icon-btn" aria-label={t('back')} onClick={() => back(to)}>
      <span className="flip" style={{ display: 'grid' }}><IcBack /></span>
    </button>
  )
}

/** Applies the current skin's palette to <html>. Mounted once, before the sky. */
export function SkinApplier() {
  const kind = useSkin((s) => s.kind)
  const { theme, mode, worldLook } = usePrefs()
  useLayoutEffect(() => {
    if (!kind || !worldLook) return
    const el = document.documentElement
    const vars = paletteFor(theme, kind, mode)
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v)
    el.dataset.skin = String(kind)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', vars['--bg'])
    return () => {
      for (const k of Object.keys(vars)) el.style.removeProperty(k)
      delete el.dataset.skin
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(el).getPropertyValue('--bg').trim())
    }
  }, [kind, theme, mode, worldLook])
  return null
}

/** Wear a planet's look while this component is mounted. */
export function useWorldSkin(kind: PlanetKind | null) {
  const set = useSkin((s) => s.set)
  useLayoutEffect(() => {
    set(kind)
    return () => set(null)
  }, [kind, set])
}

/** Page header for a space or item: backdrop, particles, planet, title and actions. */
export function ModuleHeader({
  space,
  title,
  sub,
  eyebrow,
  back: to,
  children,
}: {
  space: PlanetKind
  title: string
  sub?: string
  eyebrow?: string
  back: Route
  children?: ReactNode
}) {
  useWorldSkin(space)
  const theme = usePrefs((p) => p.theme)
  const worldLook = usePrefs((p) => p.worldLook)
  const surface = useRef<HTMLCanvasElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const hero = useRef<HTMLElement>(null)

  useEffect(() => {
    if (surface.current) paintSurface(surface.current, theme, space)
  }, [theme, space])

  // Parallax: the backdrop scrolls slower than the page.
  useEffect(() => {
    const main = document.querySelector('.main')
    const b = bg.current
    if (!main || !b) return
    const on = () => void (b.style.transform = `translateY(${(main.scrollTop * 0.35).toFixed(1)}px)`)
    main.addEventListener('scroll', on, { passive: true })
    return () => main.removeEventListener('scroll', on)
  }, [])

  // Arriving from a planet dive: the surface grows out of the planet.
  useEffect(() => {
    if (consumeDive() && hero.current) hero.current.classList.add('arrived')
  }, [])

  return (
    <header className={`whero ${worldLook ? '' : 'plain'}`} ref={hero} style={{ ['--atm' as string]: styleOf(theme, space).atm }}>
      {worldLook && (
        <div className="wbg" ref={bg} aria-hidden="true">
          <canvas ref={surface} className="wsurf" />
          <Particles kind={space} />
          <div className="wshade" />
        </div>
      )}
      <div className="row between whead-bar">
        <BackBtn to={to} />
        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>{children}</div>
      </div>
      <div className="wtitle">
        <Planet kind={space} size={64} className="wbadge" />
        <div className="grow" style={{ minWidth: 0 }}>
          {eyebrow && <small className="muted">{eyebrow}</small>}
          <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>{title}</h1>
          {sub && <p className="muted" style={{ margin: 0 }}>{sub}</p>}
        </div>
      </div>
    </header>
  )
}

type Family = 'embers' | 'streaks' | 'orbit' | 'twinkle' | 'snow' | 'spores' | 'leaf'
const FAMILY: Record<string, Family> = {
  ember: 'embers', coral: 'embers', hobbies: 'embers', fitness: 'embers',
  storm: 'streaks', learning: 'streaks', focus: 'streaks', sand: 'streaks',
  violet: 'orbit', projects: 'orbit', night: 'orbit',
  rose: 'twinkle', gold: 'twinkle', insights: 'twinkle', library: 'twinkle', calendar: 'twinkle',
  ice: 'snow', settings: 'snow', marble: 'snow',
  starry: 'twinkle', gilded: 'twinkle', lapis: 'twinkle', nebula: 'orbit', obsidian: 'orbit', crimson: 'embers', fresco: 'spores', sepia: 'streaks', jade: 'spores',
}
const SPEED = { expressive: 1, balanced: 0.7, subtle: 0.4, reduced: 0 }

/** Ambient particles in the planet's atmosphere colour; each family moves differently. */
function Particles({ kind }: { kind: PlanetKind }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { theme, mode, motion, planets } = usePrefs()
  useEffect(() => {
    const cv = ref.current!
    const pixel = theme === 'pixel'
    const q = pixel ? 1 / 3 : Math.min(devicePixelRatio || 1, 1.5)
    const W = (cv.width = Math.max(1, Math.round(cv.clientWidth * q)))
    const H = (cv.height = Math.max(1, Math.round(cv.clientHeight * q)))
    const c = cv.getContext('2d')!
    // Renaissance: flakes of gold leaf drift down in every world.
    const fam: Family = theme === 'renaissance' ? 'leaf' : FAMILY[kind] ?? 'spores'
    const col = styleOf(theme, kind).atm
    let seed = String(kind).length * 977 + 13
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const ps = Array.from({ length: fam === 'twinkle' ? 46 : 60 }, () => ({ x: r() * W, y: r() * H, z: r(), p: r() * 6.28 }))
    const speed = planets ? SPEED[motion] : 0
    let raf = 0, last = 0, T = 0
    const dot = (x: number, y: number, s: number, a: number) => {
      c.globalAlpha = Math.max(0, Math.min(1, a))
      if (pixel) c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)))
      else {
        c.beginPath()
        c.arc(x, y, s, 0, 6.283)
        c.fill()
      }
    }
    const draw = () => {
      c.clearRect(0, 0, W, H)
      c.fillStyle = col
      c.strokeStyle = col
      if (mode === 'dark' && !pixel) c.globalCompositeOperation = 'lighter'
      for (const p of ps) {
        const sp = (0.4 + p.z) * q, a = 0.25 + 0.45 * p.z
        if (fam === 'embers') {
          const y = H - ((p.y + T * 26 * sp) % H)
          dot(p.x + Math.sin(T * 1.3 + p.p) * 10 * q, y, (1 + p.z * 1.8) * q, a * (y / H) * 1.4)
        } else if (fam === 'streaks') {
          const x = ((p.x + T * 40 * sp) % (W + 60)) - 30, y = p.y + Math.sin(T + p.p) * 6 * q
          c.globalAlpha = a * 0.7
          c.lineWidth = Math.max(1, q)
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x - (14 + 30 * p.z) * q, y)
          c.stroke()
        } else if (fam === 'orbit') {
          const an = p.p + T * (0.05 + 0.12 * p.z), rx = W * (0.25 + 0.6 * p.z)
          dot(W / 2 + Math.cos(an) * rx, H * 0.25 + Math.sin(an) * rx * 0.22, (1 + p.z * 1.6) * q, a)
        } else if (fam === 'twinkle') {
          const tw = Math.abs(Math.sin(T * 2.2 + p.p * 3))
          dot(p.x + Math.sin(T * 0.3 + p.p) * 10 * q, p.y, (0.8 + p.z * 1.5) * q, 0.12 + 0.75 * tw)
        } else if (fam === 'leaf') {
          const x = (p.x + Math.sin(T * 0.7 + p.p) * 22 * q + W) % W, y = (p.y + T * 9 * sp) % H
          const flip = Math.cos(T * (1.2 + p.z) + p.p), s = (3 + p.z * 5) * q
          c.globalAlpha = (0.35 + 0.5 * p.z) * (0.45 + 0.55 * Math.abs(flip))
          c.fillStyle = p.z > 0.55 ? '#f2d27a' : col
          c.save()
          c.translate(x, y)
          c.rotate(p.p + T * 0.5 * (p.z - 0.5))
          c.scale(1, Math.max(0.15, Math.abs(flip)))
          c.beginPath()
          c.moveTo(-s, -s * 0.4); c.lineTo(s * 0.7, -s * 0.6); c.lineTo(s, s * 0.5); c.lineTo(-s * 0.6, s * 0.6)
          c.closePath()
          c.fill()
          c.restore()
          c.fillStyle = col
        } else if (fam === 'snow') {
          dot((p.x + Math.sin(T * 0.6 + p.p) * 14 * q + W) % W, (p.y + T * 14 * sp) % H, (1 + p.z * 1.6) * q, a + 0.2)
        } else {
          const an = T * 0.4 * (0.5 + p.z) + p.p
          dot((p.x + Math.cos(an) * 26 * q + W) % W, (((p.y - T * 10 * sp + Math.sin(an) * 18 * q) % H) + H) % H, (1 + p.z * 1.4) * q, a)
        }
      }
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
    }
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (document.hidden || t - last < 1000 / (pixel ? 12 : 30)) return
      T += (Math.min(100, t - (last || t)) / 1000) * speed
      last = t
      draw()
    }
    draw()
    if (speed > 0) raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [kind, theme, mode, motion, planets])
  return <canvas ref={ref} className="wfx" aria-hidden="true" />
}
