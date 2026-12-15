// View transitions (where the browser supports them): each theme moves between screens its own
// way — cosmos fades and scales, pixel wipes in steps, neon glitches. Switching theme spreads
// the new look out from where you tapped. Off with reduced motion.
import { usePrefs } from '../state/prefs'

type VT = { finished: Promise<void> }
const can = () =>
  typeof document !== 'undefined' &&
  'startViewTransition' in document &&
  usePrefs.getState().motion !== 'reduced' &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))

function run(kind: string, update: () => void) {
  if (!can()) return update()
  const el = document.documentElement
  el.dataset.vt = kind
  const vt = (document as unknown as { startViewTransition: (cb: () => Promise<void>) => VT }).startViewTransition(async () => {
    update()
    await nextFrame()
  })
  vt.finished.finally(() => {
    if (el.dataset.vt === kind) delete el.dataset.vt
  })
}

/** Change screen from the tab bar with the theme's own transition. */
export function tabTransition(update: () => void) {
  run(`tab-${usePrefs.getState().theme}`, update)
}

/** Change theme with a reveal from the tap point. */
export function themeTransition(e: { clientX: number; clientY: number }, update: () => void) {
  const el = document.documentElement
  el.style.setProperty('--vx', `${e.clientX}px`)
  el.style.setProperty('--vy', `${e.clientY}px`)
  run('theme', update)
}
