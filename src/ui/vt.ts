// View transitions (where the browser supports them): each theme moves between screens its own
// way — cosmos fades and scales, pixel wipes in steps, neon glitches. Switching theme spreads
// the new look out from where you tapped. Off with reduced motion.
import { usePrefs } from '../state/prefs'
import { smoothNow } from './fx'
import { holdMotion } from './hold'

type VT = { finished: Promise<void> }
const can = () =>
  typeof document !== 'undefined' &&
  'startViewTransition' in document &&
  usePrefs.getState().motion !== 'reduced' &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches

// Waits until React has drawn the new screen. Never wait for an animation frame here: the browser
// draws no frames while a view transition is updating, so the wait would only end at its
// 4-second timeout (that froze every tab change). A route change lands with its hashchange event,
// after which React renders synchronously; a theme change renders in a microtask.
function settled(update: () => void) {
  return new Promise<void>((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      removeEventListener('hashchange', onHash)
      resolve()
    }
    const onHash = () => setTimeout(finish, 0)
    addEventListener('hashchange', onHash)
    const before = location.hash
    update()
    if (location.hash === before) setTimeout(finish, 0)
    setTimeout(finish, 150) // safety net
  })
}

function run(kind: string, update: () => void) {
  if (!can()) return update()
  const el = document.documentElement
  el.dataset.vt = kind
  const vt = (document as unknown as { startViewTransition: (cb: () => Promise<void>) => VT }).startViewTransition(() => settled(update))
  vt.finished.finally(() => {
    if (el.dataset.vt === kind) delete el.dataset.vt
  })
}

/** Change screen from the tab bar with the theme's own transition. */
export function tabTransition(update: () => void) {
  // taking pictures of both screens delays the new one on a phone: go straight there
  if (smoothNow()) return update()
  // the sky and planets rest from the tap on, so the GPU has only this to do
  holdMotion(300)
  run(`tab-${usePrefs.getState().theme}`, update)
}

/** Change theme with a reveal from the tap point. */
export function themeTransition(e: { clientX: number; clientY: number }, update: () => void) {
  const el = document.documentElement
  el.style.setProperty('--vx', `${e.clientX}px`)
  el.style.setProperty('--vy', `${e.clientY}px`)
  run('theme', update)
}
