// What the person tapped on a reminder. Heard from the app's first moment: the tap may be what opened
// the app, and then the first page drawn should already be the reminder's.
import { deliverer, type Act } from './deliver'

const early: Act[] = []
let handle: ((a: Act) => void) | null = null

/** Opening its page needs nothing else; "Done" and "In 10 minutes" wait for the data (`onAct`). */
export function hear(a: Act) {
  if (a.action === 'open') {
    if (a.notice.href?.startsWith('#/')) location.hash = a.notice.href
  } else if (handle) handle(a)
  else early.push(a)
}

export const listenForActs = () => void deliverer().then((d) => d.onAct(hear)).catch((e) => console.warn('reminders', e))

export function onAct(fn: (a: Act) => void): () => void {
  handle = fn
  early.splice(0).forEach(fn)
  return () => {
    if (handle === fn) handle = null
  }
}

const LAST = 'nous-last-act'
/** False for a tap that was already dealt with: Android repeats the last one when the app is opened again from Recents. */
export function firstTime({ action, notice }: Act): boolean {
  const it = `${action} ${notice.key} ${notice.at}`
  if (localStorage.getItem(LAST) === it) return false
  localStorage.setItem(LAST, it)
  return true
}
