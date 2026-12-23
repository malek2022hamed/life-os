// "Dive into a planet": a circle in the planet's colour grows from the planet to fill the screen,
// the app navigates underneath, then the circle fades to reveal the new page.
import { useEffect, useState } from 'react'
import { usePrefs } from '../state/prefs'
import { holdMotion } from './hold'
import { go, type Route } from './router'

type Dive = { x: number; y: number; r: number; color: string; route: Route; phase: 'in' | 'out' }
let set: ((d: Dive | null) => void) | null = null
let dived = false
/** True once, on the page that a dive just landed on (it plays its arrival animation). */
export const consumeDive = () => {
  const d = dived
  dived = false
  return d
}

export function diveTo(el: Element, color: string, route: Route) {
  const { motion } = usePrefs.getState()
  if (motion === 'reduced' || !set) return go(route)
  // the whole dive, plus a moment for the new page's first render
  holdMotion(IN[motion] * 1.85 + 300)
  const b = el.getBoundingClientRect()
  const main = document.querySelector<HTMLElement>('.main')
  if (main) {
    const theme = usePrefs.getState().theme
    const m = main.getBoundingClientRect()
    // Frosted cards re-blur what is behind them on every frame while the page scales; switch that
    // off for the moment of the dive (this page is replaced right after).
    main.classList.add('diving')
    main.style.transformOrigin = `${b.left + b.width / 2 - m.left}px ${b.top + b.height / 2 - m.top + main.scrollTop}px`
    main.animate(
      // Only transform and opacity: the phone's GPU moves the page without repainting it.
      // (A blur here cost several hundred milliseconds a frame on phones.)
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(1.15)', opacity: 0 },
      ],
      { duration: IN[motion] * 1.1, easing: theme === 'pixel' ? 'steps(7)' : 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' },
    )
  }
  set({ x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2, color, route, phase: 'in' })
}

// How long the circle grows before the new page opens; kept short so a tap feels immediate.
const IN = { expressive: 280, balanced: 240, subtle: 190, reduced: 0 }
const DISC = 256

export function DiveLayer() {
  const [d, setD] = useState<Dive | null>(null)
  const motion = usePrefs((p) => p.motion)
  useEffect(() => {
    set = setD
    return () => void (set = null)
  }, [])
  useEffect(() => {
    if (!d) return
    if (d.phase === 'in') {
      const id = setTimeout(() => {
        dived = true
        go(d.route)
        setD({ ...d, phase: 'out' })
      }, IN[motion])
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => setD(null), IN[motion] * 0.75)
    return () => clearTimeout(id)
  }, [d, motion])
  if (!d) return null
  // A small round disc (drawn once, 256px) that the GPU scales from the planet's size to past the
  // screen's corners. Scaling is free for the GPU; a screen-sized disc took a phone hundreds of
  // milliseconds to draw before the dive could even start, and an animated clip-path repaints
  // every frame.
  const R = Math.hypot(Math.max(d.x, innerWidth - d.x), Math.max(d.y, innerHeight - d.y)) + 40
  return (
    <div
      className={`dive dive-${d.phase}`}
      aria-hidden="true"
      style={{
        left: d.x - DISC / 2,
        top: d.y - DISC / 2,
        width: DISC,
        height: DISC,
        ['--s0' as string]: ((d.r * 2) / DISC).toFixed(4),
        ['--s1' as string]: ((R * 2) / DISC).toFixed(4),
        ['--c' as string]: d.color,
        ['--t' as string]: `${IN[motion]}ms`,
      }}
    />
  )
}
