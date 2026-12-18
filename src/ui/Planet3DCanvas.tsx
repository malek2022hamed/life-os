// The 3D half of PlanetBadge, in its own chunk with three.js: see Planet3D.tsx.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { deviceGraphics } from '../planet3d/device'
import { presetFromLook } from '../planet3d/looks'
import { MiniPlanet } from '../planet3d/mini'
import { usePrefs } from '../state/prefs'
import { motionHeld } from './hold'
import { styleOf, type PlanetKind } from './Planet'

const SPEED = { expressive: 1, balanced: 0.8, subtle: 0.5, reduced: 0 }

export default function Planet3DCanvas({ kind, size, onReady, onFail }: { kind: PlanetKind; size: number; onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLSpanElement>(null)
  const mini = useRef<MiniPlanet | null>(null)
  const { theme, motion, planets } = usePrefs()
  const speed = useRef(0)
  const cb = useRef({ onReady, onFail })
  // the latest speed and callbacks, read by the renderer without rebuilding it
  useLayoutEffect(() => {
    speed.current = planets ? SPEED[motion] : 0
    cb.current = { onReady, onFail }
  })

  useEffect(() => {
    const look = styleOf(theme, kind)
    // room around the disc for a ring, thorns or shards, and the atmosphere's glow
    const pad = look.ring ? 1.95 : look.thorns ? 1.7 : look.spikes ? 1.4 : 1.2
    let m: MiniPlanet
    try {
      m = new MiniPlanet(presetFromLook(String(kind), look), {
        size,
        pad,
        quality: deviceGraphics().quality,
        speed: () => speed.current,
        held: motionHeld,
      })
    } catch (e) {
      console.warn('3D planet unavailable', e)
      cb.current.onFail()
      return
    }
    mini.current = m
    host.current!.append(m.canvas)
    m.onLost = () => cb.current.onFail()
    m.ready.then(
      () => cb.current.onReady(),
      (e) => {
        console.warn('3D planet unavailable', e)
        cb.current.onFail()
      },
    )
    return () => {
      mini.current = null
      m.canvas.remove()
      m.dispose()
    }
  }, [theme, kind, size])

  // a still planet starts turning again when motion comes back
  useEffect(() => mini.current?.refresh(), [motion, planets])

  return <span ref={host} className="p3d-canvas" />
}
