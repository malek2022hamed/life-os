// The 3D half of PlanetBadge, in its own chunk with three.js: see Planet3D.tsx. The planet is drawn
// by the app's one shared renderer (planet3d/pool.ts) into a canvas of its own.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { deviceGraphics } from '../planet3d/device'
import { planetIdFor } from '../planet3d/assign'
import { livePool, planetPool } from '../planet3d/pool'
import { PIXEL } from '../planet3d/pixelate'
import { getPlanet } from '../planet3d/registry'
import { drawStyleOf } from '../planet3d/style'
import { calm, systemFirst } from '../planet3d/warm'
import { usePrefs } from '../state/prefs'
import { smoothNow } from './fx'
import { motionHeld } from './hold'
import type { PlanetKind } from './Planet'

const SPEED = { expressive: 1, balanced: 0.8, subtle: 0.5, reduced: 0 }
let speedNow = 1

/** Runs `show` now, or (for the first planet) when the page change is over and the solar system is up: starting WebGL takes a moment. */
function whenReady(show: () => (() => void) | undefined) {
  let stop: (() => void) | undefined
  let gone = false
  if (livePool()) stop = show()
  else void calm(() => motionHeld() || systemFirst()).then(() => void (gone || (stop = show())))
  return () => {
    gone = true
    stop?.()
  }
}

export default function Planet3DCanvas({ kind, size, room, onReady, onFail }: { kind: PlanetKind; size: number; room?: number; onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLSpanElement>(null)
  const { motion, planets, planetOf, theme } = usePrefs()
  const id = planetIdFor(String(kind), planetOf, theme)
  const pixel = theme === 'pixel' ? PIXEL.disc : 0
  const cb = useRef({ onReady, onFail })
  useLayoutEffect(() => {
    cb.current = { onReady, onFail }
  })

  useEffect(() => whenReady(() => {
    const preset = getPlanet(id)
    // room around the disc for rings, crowns, shards and the atmosphere's glow
    const full = preset.structures?.length ? 2 : 1.25
    // next to a name there is less of it: the pool then draws the whole planet, rings included, a little smaller
    const pad = room === undefined ? full : Math.min(full, 1 + (2 * room) / size)
    let view: { canvas: HTMLCanvasElement; remove: () => void }
    try {
      const pool = planetPool(deviceGraphics().quality)
      pool.speed = () => speedNow
      pool.held = motionHeld
      pool.light = smoothNow
      view = pool.add(id, preset, {
        size,
        pad,
        pixel,
        style: drawStyleOf(theme),
        onReady: () => cb.current.onReady(),
        onFail: () => cb.current.onFail(),
      })
    } catch (e) {
      console.warn('3D planet unavailable', e)
      cb.current.onFail()
      return
    }
    host.current!.append(view.canvas)
    return () => {
      view.canvas.remove()
      view.remove()
    }
  }), [id, size, room, pixel, theme])

  // one speed for every planet, from the motion settings; a still scene starts again when it changes
  useEffect(() => {
    speedNow = planets ? SPEED[motion] : 0
    livePool()?.wake(true)
  }, [motion, planets])

  return <span ref={host} className="p3d-canvas" />
}

/** A world page's backdrop: the planet's own surface seen from just above it (see pool.ts). */
export function SurfaceView({ kind, onReady, onFail }: { kind: PlanetKind; onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLSpanElement>(null)
  const planetOf = usePrefs((p) => p.planetOf)
  const theme = usePrefs((p) => p.theme)
  const pixel = theme === 'pixel' ? PIXEL.surface : 0
  const id = planetIdFor(String(kind), planetOf, theme)
  const cb = useRef({ onReady, onFail })
  useLayoutEffect(() => {
    cb.current = { onReady, onFail }
  })
  const [box, setBox] = useState<[number, number] | null>(null)
  useEffect(() => {
    const el = host.current!
    // a new picture size only for a real change (the header is a little taller on some pages)
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width / 40) * 40, h = Math.round(e.contentRect.height / 40) * 40
      if (w > 0 && h > 0) setBox((b) => (b && b[0] === w && b[1] === h ? b : [w, h]))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => whenReady(() => {
    if (!box) return
    let view: { canvas: HTMLCanvasElement; remove: () => void }
    try {
      const pool = planetPool(deviceGraphics().quality)
      pool.speed = () => speedNow
      pool.held = motionHeld
      pool.light = smoothNow
      view = pool.add(`${id}#surface`, getPlanet(id), {
        size: 0,
        pad: 1,
        surface: { width: box[0], height: box[1] },
        pixel,
        style: drawStyleOf(theme),
        onReady: () => cb.current.onReady(),
        onFail: () => cb.current.onFail(),
      })
    } catch (e) {
      console.warn('3D surface unavailable', e)
      cb.current.onFail()
      return
    }
    host.current!.append(view.canvas)
    return () => {
      view.canvas.remove()
      view.remove()
    }
  }), [id, box, pixel, theme])
  return <span ref={host} className="wsurf3d" />
}
