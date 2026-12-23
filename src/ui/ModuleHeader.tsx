// The top of every world page: the planet's surface as a slowly drifting backdrop, ambient
// particles in the planet's colour, and the title. While a world page is open, the whole app
// wears that planet's palette (see palette.ts), like stepping onto the planet.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import { useSkin } from '../state/skin'
import { isBlack, usePrefs } from '../state/prefs'
import { consumeDive } from './dive'
import { smoothNow, useSmooth } from './fx'
import { motionHeld } from './hold'
import { IcBack } from './icons'
import { labTones, paletteFor, paletteFrom } from './palette'
import { loadLabData, useLabPlanet } from './labData'
import { use3DPlanets } from './use3d'
import { paintSurface, styleOf, type PlanetKind } from './Planet'
import { Fallback, PlanetBadge } from './Planet3D'

const SurfaceView = lazy(() => import('./Planet3DCanvas').then((m) => ({ default: m.SurfaceView })))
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
  const black = usePrefs(isBlack)
  const three = use3DPlanets()
  // with 3D planets, a world wears its 3D planet's colours (the catalogue loads in the background)
  const lab = useLabPlanet(kind ? String(kind) : null, three && worldLook)
  useEffect(() => {
    if (three) void loadLabData()
  }, [three])
  useLayoutEffect(() => {
    if (!kind || !worldLook) return
    const el = document.documentElement
    const vars = { ...(lab ? paletteFrom(labTones(lab), theme, mode) : paletteFor(theme, kind, mode)) }
    // pure black stays black inside a world too; the world still brings its colours
    if (black) Object.assign(vars, { '--bg': '#000', '--bg2': '#000' })
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v)
    el.dataset.skin = String(kind)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', vars['--bg'])
    return () => {
      for (const k of Object.keys(vars)) el.style.removeProperty(k)
      delete el.dataset.skin
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(el).getPropertyValue('--bg').trim())
    }
  }, [kind, theme, mode, worldLook, lab, black])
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
  const three = use3DPlanets()
  // with 3D planets the page is inside its 3D planet: its colours, and its own surface as backdrop
  const lab = useLabPlanet(String(space), three && worldLook)
  const atm = lab ? labTones(lab).atm : styleOf(theme, space).atm
  const [surf, setSurf] = useState<{ key: string; s: 'loading' | 'ready' | 'failed' }>({ key: '', s: 'loading' })
  const surfKey = String(space)
  const surfState = surf.key === surfKey ? surf.s : 'loading'
  const surface = useRef<HTMLCanvasElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const hero = useRef<HTMLElement>(null)

  const flatSurface = !three || surfState === 'failed'
  useEffect(() => {
    if (surface.current && flatSurface) paintSurface(surface.current, theme, space)
  }, [theme, space, flatSurface])

  // Parallax: the backdrop scrolls slower than the page.
  useEffect(() => {
    const main = document.querySelector('.main')
    const b = bg.current
    // following the finger from script lags behind it on a phone
    if (!main || !b || smoothNow()) return
    const on = () => void (b.style.transform = `translateY(${(main.scrollTop * 0.35).toFixed(1)}px)`)
    main.addEventListener('scroll', on, { passive: true })
    return () => main.removeEventListener('scroll', on)
  }, [])

  // Arriving from a planet dive: the surface grows out of the planet.
  useEffect(() => {
    if (consumeDive() && hero.current) hero.current.classList.add('arrived')
  }, [])

  return (
    <header className={`whero ${worldLook ? '' : 'plain'}`} ref={hero} style={{ ['--atm' as string]: atm }}>
      {worldLook && (
        <div className={`wbg ${surfState === 'ready' ? 'surf-ready' : ''}`} ref={bg} aria-hidden="true">
          {flatSurface && <canvas ref={surface} className="wsurf" />}
          {three && surfState !== 'failed' && (
            <Fallback onFail={() => setSurf({ key: surfKey, s: 'failed' })}>
              <Suspense fallback={null}>
                <SurfaceView kind={space} onReady={() => setSurf({ key: surfKey, s: 'ready' })} onFail={() => setSurf({ key: surfKey, s: 'failed' })} />
              </Suspense>
            </Fallback>
          )}
          <Particles kind={space} color={atm} />
          <div className="wshade" />
        </div>
      )}
      <div className="row between whead-bar">
        <BackBtn to={to} />
        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>{children}</div>
      </div>
      <div className="wtitle">
        <PlanetBadge kind={space} size={64} className="wbadge" />
        <div className="grow" style={{ minWidth: 0 }}>
          {eyebrow && <small className="muted">{eyebrow}</small>}
          <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>{title}</h1>
          {sub && <p className="muted" style={{ margin: 0 }}>{sub}</p>}
        </div>
      </div>
    </header>
  )
}

type Family = 'embers' | 'streaks' | 'orbit' | 'twinkle' | 'snow' | 'spores' | 'ash' | 'incense'
const FAMILY: Record<string, Family> = {
  ember: 'embers', coral: 'embers', hobbies: 'embers', fitness: 'embers',
  storm: 'streaks', learning: 'streaks', focus: 'streaks', sand: 'streaks',
  violet: 'orbit', projects: 'orbit', night: 'orbit',
  rose: 'twinkle', gold: 'twinkle', insights: 'twinkle', library: 'twinkle', calendar: 'twinkle',
  ice: 'snow', settings: 'snow', marble: 'snow', notes: 'snow', tasks: 'orbit',
  eclipse: 'ash', iron: 'ash', ovum: 'ash', paradise: 'ash', sigil: 'ash', abyss: 'ash', bone: 'ash', astral: 'ash', wrath: 'ash', styx: 'ash',
  penance: 'incense', guilt: 'incense', ossuary: 'incense', bell: 'incense', cathedral: 'incense', altar: 'snow', miracle: 'incense', ink: 'incense', grief: 'incense', twinmoon: 'incense',
  starry: 'twinkle', gilded: 'twinkle', lapis: 'twinkle', nebula: 'orbit', obsidian: 'orbit', crimson: 'embers', fresco: 'spores', sepia: 'streaks', jade: 'spores',
}
const SPEED = { expressive: 1, balanced: 0.7, subtle: 0.4, reduced: 0 }

/** Ambient particles in the planet's atmosphere colour; each family moves differently. */
function Particles({ kind, color }: { kind: PlanetKind; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { theme, mode, motion, planets } = usePrefs()
  const smooth = useSmooth()
  useEffect(() => {
    const cv = ref.current!
    const pixel = theme === 'pixel'
    const q = pixel ? 1 / 3 : Math.min(devicePixelRatio || 1, smooth ? 1 : 1.5)
    const W = (cv.width = Math.max(1, Math.round(cv.clientWidth * q)))
    const H = (cv.height = Math.max(1, Math.round(cv.clientHeight * q)))
    const c = cv.getContext('2d')!
    // The dark themes keep their own weather in every world: ash and embers, or incense and dust.
    const fam: Family = theme === 'eclipse' ? 'ash' : theme === 'sanctum' ? 'incense' : FAMILY[kind] ?? 'spores'
    const col = color
    let seed = String(kind).length * 977 + 13
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const ps = Array.from({ length: Math.round((fam === 'twinkle' ? 46 : 60) * (smooth ? 0.5 : 1)) }, () => ({ x: r() * W, y: r() * H, z: r(), p: r() * 6.28 }))
    const speed = planets ? SPEED[motion] : 0
    let raf = 0, last = 0, T = 0, seen = true
    // scrolled out of view: nothing to draw
    const io = new IntersectionObserver(([e]) => {
      const was = seen
      seen = e.isIntersecting
      if (seen && !was && speed > 0) raf = requestAnimationFrame(loop)
    })
    io.observe(cv)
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
        } else if (fam === 'ash') {
          if (p.z > 0.7) {
            // embers rise and flicker in the world's colour
            const y = H - ((p.y + T * 30 * sp) % H)
            c.fillStyle = col
            dot(p.x + Math.sin(T * 2 + p.p) * 8 * q, y, (0.8 + p.z) * q, (0.5 + 0.5 * Math.sin(T * 9 + p.p * 5)) * (y / H) * 1.3)
          } else {
            // flakes of ash tumble down
            const x = (p.x + Math.sin(T * 0.5 + p.p) * 18 * q + T * 6 * q + W) % W, y = (p.y + T * 11 * sp) % H
            c.fillStyle = mode === 'dark' ? '#cfc6b8' : '#3a3438'
            c.globalAlpha = 0.18 + 0.4 * p.z
            c.fillRect(x, y, (1.5 + p.z * 2.5) * q, (0.8 + p.z) * q)
          }
          c.fillStyle = col
        } else if (fam === 'incense') {
          if (p.z < 0.35) {
            // slow curls of smoke rising
            const y = H - ((p.y + T * 8 * sp) % H), x = p.x + Math.sin(T * 0.4 + p.p + y / (40 * q)) * 26 * q
            const g = c.createRadialGradient(x, y, 0, x, y, (18 + p.z * 50) * q)
            g.addColorStop(0, mode === 'dark' ? 'rgb(220 210 200 / 0.07)' : 'rgb(90 70 50 / 0.06)')
            g.addColorStop(1, 'rgb(0 0 0 / 0)')
            c.globalAlpha = Math.min(1, (y / H) * 1.6)
            c.fillStyle = g
            c.fillRect(x - 80 * q, y - 80 * q, 160 * q, 160 * q)
            c.fillStyle = col
          } else {
            // gold dust turning in the light
            const tw = 0.5 + 0.5 * Math.sin(T * 3 + p.p * 4)
            dot((p.x + Math.sin(T * 0.3 + p.p) * 14 * q + W) % W, (((p.y - T * 4 * sp) % H) + H) % H, (0.6 + p.z) * q, (0.2 + 0.6 * tw) * p.z)
          }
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
      if (!seen) return
      raf = requestAnimationFrame(loop)
      if (document.hidden || motionHeld() || t - last < 1000 / (pixel ? 12 : smooth ? 20 : 30)) return
      T += (Math.min(100, t - (last || t)) / 1000) * speed
      last = t
      draw()
    }
    draw()
    if (speed > 0) raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [kind, color, theme, mode, motion, planets, smooth])
  return <canvas ref={ref} className="wfx" aria-hidden="true" />
}
