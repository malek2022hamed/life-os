// The Spaces page's solar system in 3D (planet3d/system.ts), with plain HTML on top: a label and a
// tap target for each planet, the links between worlds, and the panel of the planet in focus.
// In its own chunk with three.js; Orbit.tsx shows the 2D system until this one is ready.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { planetIdFor } from '../planet3d/assign'
import { deviceGraphics } from '../planet3d/device'
import { getPlanet } from '../planet3d/registry'
import { drawStyleOf, type DrawStyle } from '../planet3d/style'
import { calm } from '../planet3d/warm'
import { SolarSystem, STAR, type OnScreen, type SystemColors } from '../planet3d/system'
import { useRepo } from '../state/data'
import { PIXEL } from '../planet3d/pixelate'
import { SPACES, usePrefs, type SpaceKey } from '../state/prefs'
import { ConfirmButton } from './kit'
import { diveTo } from './dive'
import { motionHeld } from './hold'
import type { Body, Edge } from './Orbit'
import { go } from './router'

const SPEED = { expressive: 1, balanced: 0.75, subtle: 0.45, reduced: 0 }

/** A CSS colour variable as a colour three.js can read (the canvas normalises any CSS colour). */
function cssColor(name: string, fallback: string) {
  const c = document.createElement('canvas').getContext('2d')!
  c.fillStyle = fallback
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
  return c.fillStyle
}
const themeColors = (): SystemColors => ({ star: cssColor('--glow', '#ffd27a'), orbit: cssColor('--ink', '#ffffff') })

// Leaving Spaces keeps the finished system for a while, so coming back shows it at once instead of
// making everything again. A phone keeps it for less time, and lets it go when the app is left: its
// memory is worth more. The weakest devices never keep it.
const KEEP_MS = { high: 3 * 60_000, mobile: 90_000, low: 0 }
type Style = DrawStyle | 'pixel'
let kept: { s: SolarSystem; style: Style; timer: ReturnType<typeof setTimeout> } | null = null
function takeKept(style: Style | null) {
  const k = kept
  kept = null
  if (!k) return null
  clearTimeout(k.timer)
  if (k.style === style && k.s.usable) return k.s
  k.s.dispose()
  return null
}
function putAway(s: SolarSystem, style: Style) {
  const q = deviceGraphics().quality, ms = KEEP_MS[q]
  if (!ms || !s.usable) return s.dispose()
  s.detach()
  kept?.s.dispose()
  if (kept) clearTimeout(kept.timer)
  kept = { s, style, timer: setTimeout(() => takeKept(null), ms) }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && deviceGraphics().quality !== 'high') takeKept(null)
})

export default function System3D({ bodies, label, edges, onFail }: { bodies: Body[]; label: string; edges: Edge[]; onFail: () => void }) {
  const t = useT()
  const { motion, planets, planetOf, lang, theme, mode, name, spaces, set } = usePrefs()
  const repo = useRepo()
  const host = useRef<HTMLDivElement>(null)
  const sys = useRef<SolarSystem | null>(null)
  const tags = useRef(new Map<string, HTMLButtonElement>())
  const widths = useRef(new WeakMap<Element, number>())
  const starTag = useRef<HTMLDivElement>(null)
  const lines = useRef<(SVGLineElement | null)[]>([])
  const [focused, setFocused] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const live = useRef({ focused, onFail, speed: 1 })
  useLayoutEffect(() => {
    live.current = { focused, onFail, speed: planets ? SPEED[motion] : 0 }
  })

  const items = useMemo(() => bodies.map((b) => ({ key: b.key, preset: getPlanet(planetIdFor(String(b.kind), planetOf, theme)), big: b.big })), [bodies, planetOf, theme])
  const itemsKey = items.map((i) => `${i.key}=${i.preset.id}${i.big ? '*' : ''}`).join(',')
  const shown = edges.filter((e) => bodies.some((b) => b.key === e.a) && bodies.some((b) => b.key === e.b))

  const itemsRef = useRef(items)
  useLayoutEffect(() => {
    itemsRef.current = items
  })
  useEffect(() => {
    const th = document.documentElement.dataset.theme
    const style: Style = th === 'pixel' ? th : drawStyleOf(th ?? '')
    let gone = false
    const show = (make: () => SolarSystem) => {
      if (gone) return
      try {
        const s = (sys.current = make())
        s.speed = () => live.current.speed
        s.held = motionHeld
        s.onLost = () => live.current.onFail()
        s.onFrame = (where) => place(where)
        s.setItems(itemsRef.current)
      } catch (e) {
        console.warn('3D solar system unavailable', e)
        live.current.onFail()
      }
    }
    const old = takeKept(style)
    if (old) show(() => (old.attach(host.current!, themeColors()), old))
    // starting WebGL takes a moment: after the page has moved in
    else void calm(motionHeld).then(() => show(() => new SolarSystem(host.current!, deviceGraphics().quality, themeColors(), style === 'pixel' ? PIXEL.system : 0, style === 'pixel' ? 'plain' : style)))
    return () => {
      gone = true
      if (sys.current) putAway(sys.current, style)
      sys.current = null
    }
    // place() only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // positions labels, tap targets and link lines over the planets, every drawn frame
  const edgesRef = useRef(shown)
  useLayoutEffect(() => {
    edgesRef.current = shown
  })
  function place(where: Map<string, OnScreen>) {
    const f = live.current.focused
    // Before the canvas has a size the projection can come out as NaN: an invalid transform is
    // ignored, which would leave every label piled in the corner. Treat those as not on screen.
    const ok = (p: OnScreen) => p.shown && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.r)
    const star = where.get(STAR), st = starTag.current
    if (star && st) {
      st.style.visibility = ok(star) && !f ? '' : 'hidden'
      st.style.transform = `translate(${star.x.toFixed(1)}px, ${star.y.toFixed(1)}px)`
      st.style.setProperty('--r', `${star.r.toFixed(1)}px`)
    }
    for (const [k, p] of where) {
      const el = tags.current.get(k)
      if (!el) continue
      const hide = !ok(p) || (f !== null && k !== f)
      el.style.visibility = hide ? 'hidden' : ''
      if (hide) continue
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
      el.style.setProperty('--r', `${Math.max(p.r, 20).toFixed(1)}px`)
      // a name near the edge slides inwards (staying by its planet) instead of being cut off
      const half = widths.current.get(el.lastElementChild!) ?? 0, w = widths.current.get(el.parentElement!) ?? 0
      const in_ = half && w > half * 4 ? Math.min(Math.max(p.x, half + 6), w - half - 6) - p.x : 0
      el.style.setProperty('--tx', `${Math.min(Math.max(in_, -p.r - 12), p.r + 12).toFixed(1)}px`)
      el.style.zIndex = String(Math.round((1 - p.depth) * 1000))
      el.classList.toggle('focused', k === f)
    }
    edgesRef.current.forEach((e, i) => {
      const l = lines.current[i], a = where.get(e.a), b = where.get(e.b)
      if (!l || !a || !b) return
      l.style.visibility = f || !ok(a) || !ok(b) ? 'hidden' : ''
      l.setAttribute('x1', a.x.toFixed(1))
      l.setAttribute('y1', a.y.toFixed(1))
      l.setAttribute('x2', b.x.toFixed(1))
      l.setAttribute('y2', b.y.toFixed(1))
    })
  }

  // the stage's width and half of each name's, kept without measuring in the frame loop
  useEffect(() => {
    const ro = new ResizeObserver((es) => {
      for (const e of es) widths.current.set(e.target, e.target.classList.contains('sys-tag') ? e.contentRect.width / 2 : e.contentRect.width)
      sys.current?.wake()
    })
    const els = [...tags.current.values()]
    if (els[0]?.parentElement) ro.observe(els[0].parentElement)
    for (const el of els) if (el.lastElementChild) ro.observe(el.lastElementChild)
    return () => ro.disconnect()
  }, [itemsKey])

  useEffect(() => {
    sys.current?.setItems(items)
    // itemsKey stands for items
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey])

  // new theme colours land in the stylesheet after this render
  useEffect(() => {
    const id = requestAnimationFrame(() => sys.current?.setColors(themeColors()))
    return () => cancelAnimationFrame(id)
  }, [theme, mode])

  useEffect(() => {
    sys.current?.wake()
  }, [motion, planets])

  useEffect(() => {
    sys.current?.setPaused(paused)
  }, [paused])

  useEffect(() => {
    if (!focused) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  function open(key: string) {
    const s = sys.current
    if (!s || s.dragged) return
    s.focus(key)
    setFocused(key)
  }
  function close() {
    sys.current?.focus(null)
    setFocused(null)
    setPaused(false)
  }

  const fb = focused ? bodies.find((b) => b.key === focused) : undefined
  const fp = fb ? getPlanet(planetIdFor(String(fb.kind), planetOf, theme)) : undefined
  const tr = (x?: { en: string; ar: string }) => (x ? x[lang] : '')

  return (
    <div className={`system3d ${focused ? 'in-focus' : ''}`} ref={host} role="group" aria-label={label}>
      <svg className="system3d-links" aria-hidden="true">
        {shown.map((e, i) => (
          <line key={e.a + e.b} ref={(el) => void (lines.current[i] = el)} className="tether" style={{ strokeWidth: Math.min(4.5, 1.8 + e.n * 0.6) }} />
        ))}
      </svg>
      <div className="sys-ctrls">
        <button className="icon-btn" aria-label={t('zoomIn')} onClick={() => sys.current?.zoomBy(0.8)}>
          +
        </button>
        <button className="icon-btn" aria-label={t('zoomOut')} onClick={() => sys.current?.zoomBy(1.25)}>
          −
        </button>
        <button className="icon-btn" aria-label={t('resetView')} onClick={() => sys.current?.resetView()}>
          ⟲
        </button>
      </div>
      <div className="sys-body sys-star" ref={starTag} style={{ visibility: 'hidden' }} aria-hidden="true">
        <span className="sys-tag">
          <b>{name.trim() || t('you')}</b>
        </span>
      </div>
      {bodies.map((b) => (
        <button
          key={b.key}
          ref={(el) => void (el ? tags.current.set(b.key, el) : tags.current.delete(b.key))}
          className="sys-body"
          style={{ visibility: 'hidden' }}
          aria-label={`${b.label} · ${b.stat}`}
          onClick={() => (focused === b.key ? undefined : open(b.key))}
        >
          <i className="sys-hit" aria-hidden="true" />
          <span className="sys-tag" aria-hidden="true">
            <b>{b.label}</b>
            <span className="small muted">{b.stat}</span>
          </span>
        </button>
      ))}
      {fb && fp && (
        <div className="card sys-panel" role="dialog" aria-label={fb.label}>
          <div className="row between" style={{ alignItems: 'flex-start', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <b className="sys-panel-title">{fb.label}</b>
              <div className="muted small">{fb.stat}</div>
              <div className="sys-planet-name">
                {tr(fp.name)}
                {(fp.epithet || fp.tagline) && <span className="muted"> · {tr(fp.epithet ?? fp.tagline)}</span>}
              </div>
            </div>
            <button
              className="btn pri"
              onClick={() => {
                const hit = tags.current.get(fb.key)?.querySelector('.sys-hit')
                if (hit) diveTo(hit, fp.atmosphere.color, fb.route)
                else go(fb.route)
              }}
            >
              {t('openWorld')}
            </button>
          </div>
          <div className="row sys-panel-actions">
            <button className="btn sm" onClick={close}>
              {t('backToSystem')}
            </button>
            {planets && motion !== 'reduced' && (
              <button className="btn sm" aria-pressed={paused} onClick={() => setPaused(!paused)}>
                {paused ? t('resumeMotion') : t('pauseMotion')}
              </button>
            )}
            <button className="btn sm" onClick={() => go({ name: 'planets', for: fb.route.name === 'world' ? `world:${fb.route.id}` : String(fb.kind) })}>
              {t('changePlanet')}
            </button>
            {fb.route.name === 'world' && (
              <ConfirmButton
                className="sm"
                onConfirm={async () => {
                  const id = fb.route.name === 'world' ? fb.route.id : ''
                  close()
                  await repo.deleteWorld(id)
                }}
              >
                {t('deleteWorld')}
              </ConfirmButton>
            )}
          </div>
          {fb.route.name === 'world' ? (
            <p className="muted small sys-delete-hint">{t('deleteWorldHint')}</p>
          ) : (
            SPACES.includes(fb.key as SpaceKey) && (
              <button
                className="btn sm ghost"
                onClick={() => {
                  close()
                  set({ spaces: { ...spaces, [fb.key]: false } })
                }}
              >
                {t('hideSpace')}
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}
