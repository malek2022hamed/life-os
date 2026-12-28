// Keeps the reminders true: whenever something with a time changes (here, or on another device through
// sync), the next two weeks are planned again and handed over. Also does what their buttons say.
import { useEffect } from 'react'
import { T } from '../db/repo'
import { addDays } from '../lib/days'
import { localDay, translate, useT } from '../lib/i18n'
import { deliverer, type Act } from '../notify/deliver'
import { useExactAsk, words } from '../notify'
import { DAYS_AHEAD, planNotices, snooze, type Notice } from '../notify/plan'
import { useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { Sheet, toast } from './kit'

const WATCH: string[] = [T.tasks, T.taskLists, T.blocks, T.projects, T.routines, T.hobbies, T.entries, T.sessions]
const SNOOZE_MIN = 10
const SNOOZED = 'nous-snoozed'
const snoozed = (): Notice[] => JSON.parse(localStorage.getItem(SNOOZED) ?? '[]') as Notice[]
const keepSnoozed = (l: Notice[]) => localStorage.setItem(SNOOZED, JSON.stringify(l))

export function Reminders() {
  const repo = useRepo()
  const notify = usePrefs((p) => p.notify)
  const lang = usePrefs((p) => p.lang)

  // Listen from the start, on or off: a click on a reminder may be what opened the app.
  useEffect(() => {
    const act = async ({ action, notice }: Act) => {
      const l = usePrefs.getState().lang
      if (action === 'done' && notice.task) {
        await repo.setTaskDone(notice.task, true)
        toast(translate(l, 'taskDone'))
      } else if (action === 'snooze') {
        const n = snooze(notice, SNOOZE_MIN, Date.now())
        keepSnoozed([...snoozed().filter((x) => x.id !== n.id), n])
        dispatchEvent(new Event('nous-snoozed'))
        toast(translate(l, 'notifySnoozed'))
      } else if (notice.href?.startsWith('#/')) location.hash = notice.href
    }
    void deliverer().then((d) => d.onAct((a) => void act(a).catch(() => {})))
  }, [repo])

  useEffect(() => {
    if (!notify.on) return
    let timer = 0
    let alive = true
    const run = async () => {
      clearTimeout(timer)
      timer = 0
      const d = await deliverer()
      const now = Date.now()
      const today = localDay(new Date(now))
      const later = snoozed().filter((n) => n.at > now - 3600_000)
      keepSnoozed(later)
      const data = await repo.reminderData(today, addDays(today, DAYS_AHEAD))
      if (alive) await d.set(planNotices(data, notify, lang, now, later, d.since(now)), words())
    }
    const go = () => void run().catch((e) => console.warn('reminders', e))
    const soon = () => {
      clearTimeout(timer)
      timer = window.setTimeout(go, 400)
    }
    const off = repo.db.onChange((tables) => tables.some((x) => WATCH.includes(x)) && soon())
    // leaving right after adding something: hand it over now
    const onVis = () => (document.visibilityState === 'visible' ? soon() : timer && go())
    const hourly = window.setInterval(go, 3600_000)
    document.addEventListener('visibilitychange', onVis)
    addEventListener('nous-snoozed', go)
    soon()
    return () => {
      alive = false
      off()
      clearTimeout(timer)
      clearInterval(hourly)
      document.removeEventListener('visibilitychange', onVis)
      removeEventListener('nous-snoozed', go)
    }
  }, [repo, notify, lang])

  // Turned off: nothing may be left waiting.
  const on = notify.on
  useEffect(() => {
    if (!on) return
    return () => {
      if (!usePrefs.getState().notify.on) void deliverer().then((d) => d.set([], words()))
    }
  }, [on])

  const t = useT()
  const askExact = useExactAsk((s) => s.open)
  const shut = () => useExactAsk.setState({ open: false })
  if (!askExact) return null
  return (
    <Sheet title={t('notifyExact')} onClose={shut}>
      <p className="note">{t('notifyExactNote')}</p>
      <button className="btn pri block" onClick={() => (shut(), void deliverer().then((d) => d.askExact?.()))}>{t('notifyAllow')}</button>
      <button className="btn block ghost" onClick={shut}>{t('notifyLater')}</button>
    </Sheet>
  )
}
