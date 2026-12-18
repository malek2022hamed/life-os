// The 3D half of PlanetBadge, in its own chunk with three.js: see Planet3D.tsx. The planet is drawn
// by the app's one shared renderer (planet3d/pool.ts) into a canvas of its own.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { deviceGraphics } from '../planet3d/device'
import { planetIdFor } from '../planet3d/assign'
import { planetPool } from '../planet3d/pool'
import { getPlanet } from '../planet3d/registry'
import { usePrefs } from '../state/prefs'
import { motionHeld } from './hold'
import type { PlanetKind } from './Planet'

const SPEED = { expressive: 1, balanced: 0.8, subtle: 0.5, reduced: 0 }
let speedNow = 1

export default function Planet3DCanvas({ kind, size, onReady, onFail }: { kind: PlanetKind; size: number; onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLSpanElement>(null)
  const { motion, planets, planetOf } = usePrefs()
  const id = planetIdFor(String(kind), planetOf)
  const cb = useRef({ onReady, onFail })
  useLayoutEffect(() => {
    cb.current = { onReady, onFail }
  })

  useEffect(() => {
    const preset = getPlanet(id)
    // room around the disc for rings, crowns, shards and the atmosphere's glow
    const pad = preset.structures?.length ? 2 : 1.25
    let view: { canvas: HTMLCanvasElement; remove: () => void }
    try {
      const pool = planetPool(deviceGraphics().quality)
      pool.speed = () => speedNow
      pool.held = motionHeld
      view = pool.add(id, preset, {
        size,
        pad,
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
  }, [id, size])

  // one speed for every planet, from the motion settings; a still scene starts again when it changes
  useEffect(() => {
    speedNow = planets ? SPEED[motion] : 0
    try {
      planetPool(deviceGraphics().quality).wake(true)
    } catch {
      /* no 3D: nothing to wake */
    }
  }, [motion, planets])

  return <span ref={host} className="p3d-canvas" />
}
