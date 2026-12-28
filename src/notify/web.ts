// Reminders on the website: the open page watches the clock and shows them (in the background too).
// A closed page can't: that would take a server that knows your plans.
import type { Act, Deliverer, Permission, Words } from './deliver'
import type { Notice } from './plan'
import { seenUntil, since } from './seen'

const HAS = 'Notification' in globalThis
const read = (p: NotificationPermission): Permission => (p === 'default' ? 'ask' : p)

export function make(): Deliverer {
  let list: Notice[] = []
  let words: Words | null = null
  let timer = 0
  let act: (a: Act) => void = () => {}

  async function show(n: Notice) {
    const o = { body: n.body, tag: n.key, icon: './icon-192.png', data: n, dir: 'auto' as const }
    const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
    if (reg?.active) {
      const snooze = { action: 'snooze', title: words?.snooze ?? '' }
      const actions = n.task ? [{ action: 'done', title: words?.done ?? '' }, snooze] : n.channel === 'timed' ? [snooze] : []
      return reg.showNotification(n.title, { ...o, actions } as NotificationOptions)
    }
    const x = new Notification(n.title, o)
    x.onclick = () => {
      window.focus()
      x.close()
      act({ action: 'open', notice: n })
    }
  }
  function tick() {
    clearTimeout(timer)
    const now = Date.now()
    const due = list.filter((n) => n.at <= now)
    list = list.filter((n) => n.at > now)
    seenUntil(now)
    for (const n of due) void show(n).catch(() => {})
    // short steps: a long timer is wrong after the computer sleeps
    if (list.length) timer = window.setTimeout(tick, Math.min(list[0].at - now, 20_000))
  }
  document.addEventListener('visibilitychange', () => list.length && tick())
  // a button on a notification: public/sw-notify.js passes it on
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent<{ nous?: Act }>) => e.data?.nous && act(e.data.nous))

  return {
    permission: async () => (HAS ? read(Notification.permission) : 'none'),
    ask: async () => (HAS ? read(await Notification.requestPermission()) : 'none'),
    since,
    set: async (l, w) => {
      list = [...l]
      words = w
      tick()
    },
    test: async (n, w) => {
      words = w
      setTimeout(() => void show(n).catch(() => {}), Math.max(0, n.at - Date.now()))
    },
    onAct: (fn) => void (act = fn),
  }
}
