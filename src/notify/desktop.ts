// Reminders in the Windows app: the program keeps the list and watches the clock (a hidden window's own
// timers are slowed down), shows them as Windows notifications, and says when one was clicked.
import type { Act, Deliverer } from './deliver'
import type { Notice } from './plan'
import { seenUntil, since } from './seen'

export function make(): Deliverer {
  const pc = window.nousDesktop!
  const known = new Map<number, Notice>()
  let act: (a: Act) => void = () => {}
  let list: Notice[] = []
  const send = () => pc.remind(list.map(({ id, at, title, body }) => ({ id, at, title, body })))
  pc.onReminder(({ id, action }) => {
    const n = known.get(id)
    if (!n) return
    if (action === 'shown') seenUntil(n.at)
    else act({ action: 'open', notice: n })
  })
  return {
    permission: async () => 'granted',
    ask: async () => 'granted',
    since,
    set: async (l) => {
      list = [...l]
      for (const n of l) known.set(n.id, n)
      send()
      seenUntil(Date.now())
    },
    test: async (n) => {
      list = [...list, n]
      known.set(n.id, n)
      send()
    },
    onAct: (fn) => void (act = fn),
  }
}
