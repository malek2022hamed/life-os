// A small solar system: a star in the middle and one planet per space on tilted elliptical orbits.
// Positions are computed every frame (closer planets move faster); planets behind the star are
// drawn behind it and a little smaller and darker. Motion follows the user's motion setting.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { putSystemFirst } from '../planet3d/warm'
import { usePrefs } from '../state/prefs'
import { diveTo } from './dive'
import { atmOf, type PlanetKind } from './Planet'
import { Fallback, PlanetBadge } from './Planet3D'
import { use3DPlanets } from './use3d'
import type { Route } from './router'
import { motionHeld } from './hold'

export type Body = { key: string; kind: PlanetKind; label: string; stat: string; route: Route; big?: boolean }

const SPEED = { expressive: 1, balanced: 0.7, subtle: 0.4, reduced: 0 }
const GOLDEN = 0.381966

export type Edge = { a: string; b: string; n: number }

const System3D = lazy(() => import('./System3D'))

/**
 * The solar system of spaces: in 3D where the device and settings allow (System3D.tsx), shown at
 * once (each planet grows in as it is ready); the flat one only if 3D can't start.
 */
export function Orbit(props: { bodies: Body[]; label: string; edges?: Edge[] }) {
  const want = use3DPlanets()
  const pixel = usePrefs((p) => p.theme === 'pixel')
  const [failed, setFailed] = useState(false)
  const three = want && !failed
  useLayoutEffect(() => {
    if (!three) return
    putSystemFirst(true)
    return () => putSystemFirst(false)
  }, [three])
  if (!three) return <Orbit2D {...props} />
  return (
    <div className="orbit-switch">
      <Fallback onFail={() => setFailed(true)}>
        <Suspense fallback={<div className="star star-wait" aria-hidden="true" />}>
          <System3D key={pixel ? 'pixel' : 'smooth'} bodies={props.bodies} label={props.label} edges={props.edges ?? []} onFail={() => setFailed(true)} />
        </Suspense>
      </Fallback>
    </div>
  )
}

function Orbit2D({ bodies, label, edges = [] }: { bodies: Body[]; label: string; edges?: Edge[] }) {
  const stage = useRef<HTMLDivElement>(null)
  const els = useRef<(HTMLButtonElement | null)[]>([])
  const lines = useRef<(SVGLineElement | null)[]>([])
  const shown = edges.filter((e) => bodies.some((b) => b.key === e.a) && bodies.some((b) => b.key === e.b))
  const edgeKey = shown.map((e) => `${e.a}|${e.b}`).join(',')
  const [box, setBox] = useState({ w: 0, h: 0 })
  const motion = usePrefs((p) => p.motion)
  const planets = usePrefs((p) => p.planets)
  const theme = usePrefs((p) => p.theme)

  useEffect(() => {
    const el = stage.current!
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const wide = box.w >= 640
  const rings = Math.max(1, Math.min(bodies.length, wide ? 8 : 3))
  const perRing = Math.ceil(bodies.length / rings)
  const star = wide ? 46 : 30
  const aMax = box.w / 2 - (wide ? 70 : 44)
  const aMin = star + (wide ? 100 : 40)
  const tilt = Math.min(wide ? 0.42 : 0.82, (box.h / 2 - (wide ? 70 : 56)) / Math.max(aMax, 1))
  const orbitOf = (i: number) => {
    const ring = i % rings
    const a = rings <= 1 ? (aMin + aMax) / 2 : aMin + ((aMax - aMin) * ring) / (rings - 1)
    return { a, b: a * tilt, phase: ((Math.floor(i / rings) + ring * GOLDEN) * 2 * Math.PI) / perRing, w: 0.32 * Math.pow(aMin / a, 1.5) }
  }

  useEffect(() => {
    if (!box.w) return
    const speed = planets ? SPEED[motion] : 0
    let raf = 0, t0 = 0, paused = false
    const cx = box.w / 2, cy = box.h / 2
    const place = (sec: number) => {
      const pos = new Map<string, [number, number]>()
      bodies.forEach((body, i) => {
        const el = els.current[i]
        if (!el) return
        const o = orbitOf(i)
        const th = o.phase + sec * o.w * speed
        const depth = (Math.sin(th) + 1) / 2 // 0 = far side, 1 = near side
        const x = cx + o.a * Math.cos(th)
        const y = cy + o.b * Math.sin(th)
        pos.set(body.key, [x, y])
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${0.74 + 0.36 * depth})`
        el.style.zIndex = String(Math.sin(th) > 0 ? 30 + Math.round(depth * 20) : 1 + Math.round(depth * 8))
        // in steps of 0.05: a new value restyles the planet, so don't send one every frame
        el.style.setProperty('--dim', (0.55 + 0.45 * Math.round(depth * 20) / 20).toFixed(3))
      })
      shown.forEach((e, i) => {
        const l = lines.current[i], p = pos.get(e.a), q = pos.get(e.b)
        if (!l || !p || !q) return
        l.setAttribute('x1', p[0].toFixed(1))
        l.setAttribute('y1', p[1].toFixed(1))
        l.setAttribute('x2', q[0].toFixed(1))
        l.setAttribute('y2', q[1].toFixed(1))
      })
    }
    const tick = (t: number) => {
      if (!t0) t0 = t
      // While a dive holds motion, wait for it to end: with motion off (speed 0) this first
      // placement is the only one, so skipping it would leave every planet unplaced.
      if (motionHeld()) {
        if (!paused) raf = requestAnimationFrame(tick)
        return
      }
      place((t - t0) / 1000)
      if (speed > 0 && !paused) raf = requestAnimationFrame(tick)
    }
    const onVis = () => {
      paused = document.hidden
      if (!paused && speed > 0) {
        cancelAnimationFrame(raf)
        raf = requestAnimationFrame(tick)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
    }
    // orbitOf only depends on box and bodies.length
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.w, box.h, bodies.length, motion, planets, edgeKey])

  return (
    <div className="system" ref={stage} role="group" aria-label={label}>
      <svg className="system-rings" width={box.w} height={box.h} aria-hidden="true">
        {box.w > 0 &&
          Array.from({ length: rings }, (_, r) => {
            const o = orbitOf(r)
            return <ellipse key={r} cx={box.w / 2} cy={box.h / 2} rx={o.a} ry={o.b} />
          })}
        {shown.map((e, i) => (
          <line key={e.a + e.b} ref={(el) => void (lines.current[i] = el)} className="tether" style={{ strokeWidth: Math.min(4.5, 1.8 + e.n * 0.6) }} />
        ))}
      </svg>
      <div className="star" style={{ width: star * 2, height: star * 2 }} aria-hidden="true" />
      {bodies.map((b, i) => (
        <button
          key={b.key}
          ref={(el) => void (els.current[i] = el)}
          className="body"
          style={{ ['--i' as string]: i }}
          onClick={(e) => diveTo(e.currentTarget.querySelector('.p3d, canvas') ?? e.currentTarget, atmOf(theme, b.kind), b.route)}
        >
          {box.w > 0 && <PlanetBadge kind={b.kind} size={b.big ? (wide ? 92 : 62) : wide ? 70 : 46} />}
          <b>{b.label}</b>
          <span className="small muted">{b.stat}</span>
        </button>
      ))}
    </div>
  )
}
