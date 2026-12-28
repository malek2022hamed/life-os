// Reminders on Android and iPhone: handed to the system, which shows them with the app closed too.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications as LN, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { firstTime } from './acts'
import type { Act, Deliverer, Permission, Words } from './deliver'
import type { Notice } from './plan'

const ANDROID = Capacitor.getPlatform() === 'android'
const read = (p: { display: string }): Permission => (p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'ask')

export function make(): Deliverer {
  /** What the system holds from this run of the app: number → content. Null until the first list. */
  let held: Map<number, string> | null = null
  let named = ''
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <R,>(job: () => Promise<R>): Promise<R> => {
    const r = queue.then(job)
    queue = r.catch(() => {})
    return r
  }

  /** The buttons, and Android's channels (what the person sees in the phone's notification settings). */
  async function name(w: Words) {
    const key = JSON.stringify(w)
    if (named === key) return
    await LN.registerActionTypes({
      types: [
        { id: 'task', actions: [{ id: 'done', title: w.done, foreground: true }, { id: 'snooze', title: w.snooze, foreground: true }] },
        { id: 'plain', actions: [{ id: 'snooze', title: w.snooze, foreground: true }] },
      ],
    })
    if (ANDROID) {
      await LN.createChannel({ id: 'timed', name: w.timed, importance: 4, visibility: 0, vibration: true })
      await LN.createChannel({ id: 'daily', name: w.daily, importance: 3, visibility: 0 })
      await LN.createChannel({ id: 'focus', name: w.focus, importance: 4, visibility: 0, vibration: true })
    }
    named = key
  }

  const exact = async () => !ANDROID || (await LN.checkExactNotificationSetting()).exact_alarm === 'granted'
  const form = (n: Notice, onTime: boolean): LocalNotificationSchema => ({
    id: n.id,
    title: n.title,
    body: n.body,
    schedule: { at: new Date(n.at), allowWhileIdle: true },
    channelId: n.channel,
    threadIdentifier: n.channel,
    actionTypeId: n.task ? 'task' : n.channel === 'timed' ? 'plain' : undefined,
    foreground: true,
    // without the permission, asking for "exact" would open the phone's settings each time
    isExactNotification: onTime,
    extra: n,
  })

  return {
    permission: async () => read(await LN.checkPermissions()),
    ask: async () => read(await LN.requestPermissions()),
    exact,
    askExact: async () => (await LN.changeExactNotificationSetting()).exact_alarm === 'granted',
    since: (now) => now,

    set: (list, w) =>
      inTurn(async () => {
        const onTime = list.length > 0 && (await exact())
        const want = new Map(list.map((n) => [n.id, JSON.stringify([n, onTime])]))
        const drop = held ? [...held.keys()].filter((id) => held!.get(id) !== want.get(id)) : (await LN.getPending()).notifications.map((n) => n.id)
        if (drop.length) await LN.cancel({ notifications: drop.map((id) => ({ id })) })
        const fresh = list.filter((n) => held?.get(n.id) !== want.get(n.id))
        held = null // if the next line fails, the next list starts from what the system really has
        if (fresh.length) {
          await name(w)
          await LN.schedule({ notifications: fresh.map((n) => form(n, onTime)) })
        }
        held = want
      }),

    test: (n, w) =>
      inTurn(async () => {
        await name(w)
        if (await exact()) return void (await LN.schedule({ notifications: [form(n, true)] }))
        // Android may hold this one back for minutes: not much of a test. Show it ourselves.
        setTimeout(() => void LN.schedule({ notifications: [{ ...form(n, false), schedule: undefined }] }).catch(() => {}), n.at - Date.now())
      }),

    onAct: (fn) =>
      void LN.addListener('localNotificationActionPerformed', (e) => {
        const a: Act = { action: e.actionId === 'done' || e.actionId === 'snooze' ? e.actionId : 'open', notice: e.notification.extra as Notice }
        if (a.notice && firstTime(a)) fn(a)
      }),
  }
}
