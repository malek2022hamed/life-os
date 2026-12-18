// A planet that is drawn in 3D where the device and the settings allow it, and in 2D otherwise.
// The 2D planet shows first and stays until the 3D one has drawn, so nothing pops or flashes;
// if the 3D code can't load (offline before it was ever cached) or WebGL fails, the 2D planet
// simply stays. three.js is in its own chunk, loaded only when a 3D planet is shown.
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { deviceGraphics } from '../planet3d/device'
import { usePrefs } from '../state/prefs'
import { Planet, styleOf, type PlanetKind } from './Planet'

const Canvas3D = lazy(() => import('./Planet3DCanvas'))

/** Whether 3D planets should be drawn: the setting, then (on Auto) the device and theme. */
function use3DPlanets() {
  const mode = usePrefs((p) => p.planets3d)
  const theme = usePrefs((p) => p.theme)
  if (mode === 'off') return false
  const d = deviceGraphics()
  if (!d.webgl2) return false
  if (mode === 'on') return true
  // Auto: not on weak devices, and not in Pixel, whose planets are pixel art on purpose
  return theme !== 'pixel' && d.quality !== 'low'
}

class Fallback extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.warn('3D planet unavailable', e)
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function PlanetBadge({ kind, size, className = '' }: { kind: PlanetKind; size: number; className?: string }) {
  const want = use3DPlanets()
  const theme = usePrefs((p) => p.theme)
  // per look: a new world starts over (2D first, then 3D)
  const key = `${theme}:${kind}:${size}`
  const [state, setState] = useState<{ key: string; s: 'loading' | 'ready' | 'settled' | 'failed' }>({ key, s: 'loading' })
  const s = state.key === key ? state.s : 'loading'
  // once the 3D planet has faded in, the 2D one underneath stops (it would keep animating)
  useEffect(() => {
    if (s !== 'ready') return
    const t = setTimeout(() => setState({ key, s: 'settled' }), 900)
    return () => clearTimeout(t)
  }, [s, key])
  if (!want || s === 'failed') return <Planet kind={kind} size={size} className={className} />
  return (
    <span
      className={`p3d ${s === 'ready' || s === 'settled' ? 'ready' : ''} ${className}`}
      style={{ width: size, height: size, ['--atm' as string]: styleOf(theme, kind).atm }}
      aria-hidden="true"
    >
      {s !== 'settled' && <Planet kind={kind} size={size} />}
      <Fallback key={key} onFail={() => setState({ key, s: 'failed' })}>
        <Suspense fallback={null}>
          <Canvas3D kind={kind} size={size} onReady={() => setState({ key, s: 'ready' })} onFail={() => setState({ key, s: 'failed' })} />
        </Suspense>
      </Fallback>
    </span>
  )
}
