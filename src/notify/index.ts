// Turning reminders on, from wherever it is offered (Settings, a task, the card on Today).
import { create } from 'zustand'
import { translate } from '../lib/i18n'
import { usePrefs } from '../state/prefs'
import { toast } from '../ui/kit'
import { deliverer, type Words } from './deliver'
import type { Notice } from './plan'

export const words = (): Words => {
  const l = usePrefs.getState().lang
  return { done: translate(l, 'ntDone'), snooze: translate(l, 'ntSnooze'), timed: translate(l, 'chTimed'), daily: translate(l, 'chDaily'), focus: translate(l, 'chFocus') }
}

/** True right after turning reminders on, on an Android that may still hold them back (ui/Reminders.tsx asks). */
export const useExactAsk = create<{ open: boolean }>()(() => ({ open: false }))

/** Call from a tap: the system may show its question. Returns whether reminders are on now. */
export async function turnOn(): Promise<boolean> {
  const { set, notify, lang } = usePrefs.getState()
  const d = await deliverer()
  const p = await d.ask()
  set({ notifyAsked: true, notify: { ...notify, on: p === 'granted' } })
  if (p === 'denied') toast(translate(lang, 'notifyBlockedShort'))
  if (p === 'none') toast(translate(lang, 'notifyNone'))
  if (p === 'granted' && d.exact && !(await d.exact())) useExactAsk.setState({ open: true })
  return p === 'granted'
}

/** One reminder in five seconds, to see and hear that they arrive. */
export async function tryOne() {
  const { lang } = usePrefs.getState()
  const n: Notice = { id: 1, key: 'test', at: Date.now() + 5000, channel: 'timed', title: translate(lang, 'notifyTestTitle'), body: translate(lang, 'notifyTestBody'), href: '#/settings' }
  await (await deliverer()).test(n, words())
  toast(translate(lang, 'notifyTestSoon'))
}
