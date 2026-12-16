// "Dive into a planet": a circle in the planet's colour grows from the planet to fill the screen,
// the app navigates underneath, then the circle fades to reveal the new page.
import { useEffect, useState } from 'react'
import { usePrefs } from '../state/prefs'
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
  const b = el.getBoundingClientRect()
  const main = document.querySelector<HTMLElement>('.main')
  if (main) {
    const theme = usePrefs.getState().theme
    const m = main.getBoundingClientRect()
    main.style.transformOrigin = `${b.left + b.width / 2 - m.left}px ${b.top + b.height / 2 - m.top + main.scrollTop}px`
    main.animate(
      [
        { transform: 'scale(1)', opacity: 1, filter: 'blur(0)' },
        { transform: 'scale(2.6)', opacity: 0, filter: 'blur(8px)' },
      ],
      { duration: IN[motion] * 1.1, easing: theme === 'pixel' ? 'steps(7)' : 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' },
    )
  }
  set({ x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2, color, route, phase: 'in' })
}

// How long the circle grows before the new page opens; kept short so a tap feels immediate.
const IN = { expressive: 380, balanced: 320, subtle: 240, reduced: 0 }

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
  const far = Math.hypot(Math.max(d.x, innerWidth - d.x), Math.max(d.y, innerHeight - d.y))
  return (
    <div
      className={`dive dive-${d.phase}`}
      aria-hidden="true"
      style={{
        ['--x' as string]: `${d.x}px`,
        ['--y' as string]: `${d.y}px`,
        ['--r0' as string]: `${d.r}px`,
        ['--r1' as string]: `${far + 40}px`,
        ['--c' as string]: d.color,
        ['--t' as string]: `${IN[motion]}ms`,
      }}
    />
  )
}
