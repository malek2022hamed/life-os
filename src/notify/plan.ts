// Decides every reminder of the next two weeks from the data and the settings: which, when, what it
// says and what it opens. Nothing here shows anything: the phone, the Windows app and the browser each
// deliver this list in their own way (deliver.ts). Pure, so it can be tested minute by minute.
import type { ReminderData } from '../db/repo'
import { addDays, dayIndex, locale, parseDay } from '../lib/days'
import { localDay, translate, type Key, type Lang } from '../lib/i18n'
import type { NotifySettings } from './settings'

export type Channel = 'timed' | 'daily' | 'focus'
export interface Notice {
  /** A number, the same each time for the same reminder (phones know notifications by number). */
  id: number
  key: string
  at: number
  title: string
  body: string
  /** The page it opens. */
  href: string
  channel: Channel
  /** The task that its "Done" button completes. */
  task?: string
}

export const DAYS_AHEAD = 14
/** An iPhone keeps 64 waiting notifications; the soonest ones matter. They are renewed whenever the app is used. */
const MOST = 60

/** A stable positive 31-bit number for a key (FNV-1a). */
export function idOf(key: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193)
  return (h >>> 1) || 1
}

/** A time of day on a calendar day, right on the days the clocks change too. */
export function atMinute(day: string, min: number) {
  const d = parseDay(day)
  d.setHours(0, min, 0, 0)
  return d.getTime()
}
export const clockOf = (ms: number, lang: Lang) => new Date(ms).toLocaleTimeString(locale(lang), { hour: 'numeric', minute: '2-digit' })

/** `since`: reminders from this moment on (a little before `now` when catching up after sleep). */
export function planNotices(d: ReminderData, s: NotifySettings, lang: Lang, now: number, snoozed: Notice[] = [], since = now): Notice[] {
  if (!s.on) return []
  const t = (k: Key, v?: Record<string, string | number>) => translate(lang, k, v)
  const out: Notice[] = []
  const add = (key: string, at: number, channel: Channel, title: string, body: string, href: string, task?: string) => {
    if (at > since) out.push({ id: idOf(key), key, at, channel, title, body, href, ...(task ? { task } : {}) })
  }
  /** Where a task is found on the day the reminder arrives. */
  const list = (due: string, at: number) => `#/tasks/${due > localDay(new Date(at)) ? 'upcoming' : 'today'}`
  const today = localDay(new Date(now))
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i))

  // ---- tasks with a time, and appointments ----
  const timed = (key: string, start: number, x: { remind: number | null; updated_at: string; title: string }, place: string | null, href: string, task?: string) => {
    const before = x.remind ?? s.before
    if (before < 0) return
    const body = [before >= 1440 ? t('ntOn', { d: new Date(start).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' }), h: clockOf(start, lang) }) : t('ntAt', { h: clockOf(start, lang) }), place]
    // Made or moved too late for the early word: say it at the time itself. (Not when the early word
    // was already given: one reminder is enough.)
    const early = start - before * 60_000
    const tooLate = Number(x.updated_at.slice(0, 15)) > early
    const at = tooLate ? start : early
    add(key, at, 'timed', x.title, body.filter(Boolean).join(' · '), task ? list(localDay(new Date(start)), at) : href, task)
  }
  for (const x of d.tasks) if (x.due_min !== null) timed(`task:${x.id}`, atMinute(x.due_date, x.due_min), x, x.place, '', x.id)
  for (const b of d.blocks) timed(`block:${b.id}`, atMinute(b.day, b.start_min), b, null, `#/calendar/${b.day}`)

  // ---- workouts and hobbies at their time, unless already done that day ----
  const on = (h: ReminderData['habits'][number], day: string) => h.days.split(',').includes(String(dayIndex(day)))
  if (s.habits) {
    for (const h of d.habits) {
      if (h.at_min === null) continue
      for (const day of days) {
        if (!on(h, day) || (h.last_at && localDay(new Date(h.last_at)) === day)) continue
        add(`habit:${h.id}:${day}`, atMinute(day, h.at_min), 'timed', h.title, t(h.kind === 'routine' ? 'ntWorkout' : 'ntHobby'), `#/${h.kind === 'routine' ? 'fitness' : 'hobbies'}/${h.id}`)
      }
    }
  }

  // ---- morning: the day in one line; deadlines the day before and on the day ----
  if (s.morning) {
    for (const day of days) {
      const at = atMinute(day, s.morningAt)
      const due = d.tasks.filter((x) => x.due_date === day).length
      // what is late today counts today only: nobody knows yet what will be left over on the days after
      const late = day === today ? d.tasks.filter((x) => x.due_date < day).length : 0
      const blocks = d.blocks.filter((b) => b.day === day).length
      const habits = s.habits ? d.habits.filter((h) => on(h, day)).map((h) => h.title) : []
      const parts = [due && t('ntTasks', { n: due }), late && t('ntLate', { n: late }), blocks && t('ntBlocks', { n: blocks }), ...habits.slice(0, 2), habits.length > 2 && `+${habits.length - 2}`]
      const body = parts.filter(Boolean).join(' · ')
      if (body) add(`morning:${day}`, at, 'daily', t('ntMorning'), body, '#/today')
      for (const [key, on_, title] of [['due', day, 'ntDueToday'], ['soon', addDays(day, 1), 'ntDueTomorrow']] as const)
        for (const x of d.deadlines) if (x.due_date === on_) add(`${key}:${x.id}:${day}`, at, 'daily', t(title, { x: x.title }), t('ntDeadline'), x.href)
    }
  }

  // ---- evening: what is left; on Friday (the last day of the week here), the week in review ----
  if (s.evening) {
    for (const day of days) {
      const week = dayIndex(day) === 6
      const left = d.tasks.filter((x) => (day === today ? x.due_date <= day : x.due_date === day)).length
      add(`evening:${day}`, atMinute(day, s.eveningAt), 'daily', t(week ? 'ntWeek' : 'ntEvening'), week ? t('ntWeekBody') : left ? t('ntLeft', { n: left }) : t('ntPlan'), week ? '#/insights' : left ? '#/tasks/today' : '#/calendar')
    }
  }

  // ---- the end of the focus session that is running ----
  const f = d.session
  if (s.focus && f && f.kind === 'focus' && f.planned_min && !f.paused_at) add(`focus:${f.id}:${f.paused_ms}`, f.started_at + f.paused_ms + f.planned_min * 60_000, 'focus', t('ntFocus'), f.label, '#/focus')

  // ---- put off with "later", as long as the task is still open ----
  for (const n of snoozed) if (n.at > since && (!n.task || d.tasks.some((x) => x.id === n.task))) out.push(n)

  return out.sort((a, b) => a.at - b.at || a.id - b.id).slice(0, MOST)
}

/** The same reminder again, `minutes` from now. */
export function snooze(n: Notice, minutes: number, now: number): Notice {
  const key = `later:${n.key.replace(/^later:/, '')}`
  return { ...n, key, id: idOf(key), at: now + minutes * 60_000 }
}
