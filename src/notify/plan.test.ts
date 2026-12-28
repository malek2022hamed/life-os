// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { openMemoryDb } from '../db/memory'
import { createRepo } from '../db/repo'
import { addDays } from '../lib/days'
import { localDay } from '../lib/i18n'
import { atMinute, DAYS_AHEAD, idOf, planNotices, snooze } from './plan'
import { NOTIFY_DEFAULTS, type NotifySettings } from './settings'

const TODAY = '2026-12-29' // a Tuesday (3 with Saturday first)
const ON: NotifySettings = { ...NOTIFY_DEFAULTS, on: true, morning: false, evening: false }

async function start(min = 8 * 60) {
  let now = atMinute(TODAY, min)
  const repo = createRepo(await openMemoryDb(), 'dev', () => now)
  const plan = async (s: Partial<NotifySettings> = {}, since?: number) => planNotices(await repo.reminderData(TODAY, addDays(TODAY, DAYS_AHEAD)), { ...ON, ...s }, 'en', now, [], since)
  const show = async (s?: Partial<NotifySettings>) => (await plan(s)).map((n) => `${localDay(new Date(n.at)).slice(5)} ${new Date(n.at).toTimeString().slice(0, 5)} ${n.title}`)
  return { repo, plan, show, at: (m: number) => (now = atMinute(TODAY, m)) }
}

describe('planning reminders', () => {
  it('reminds before a task with a time, by the setting or its own choice', async () => {
    const { repo, show, at } = await start()
    const id = await repo.createTodo('Call the bank', { due_date: TODAY })
    expect(await show()).toEqual([]) // no time: only in the morning summary
    await repo.setTime(id, 17 * 60)
    expect(await show()).toEqual(['12-29 16:50 Call the bank'])
    await repo.setTaskRemind(id, 60)
    expect(await show()).toEqual(['12-29 16:00 Call the bank'])
    await repo.setTaskRemind(id, -1)
    expect(await show()).toEqual([])
    await repo.setTaskRemind(id, null)
    at(16 * 60 + 55) // the early word was given: not again at five
    expect(await show()).toEqual(['12-29 17:00 Call the bank'].slice(1))
    await repo.setTime(id, 17 * 60 + 2) // moved now, too late for ten minutes before
    expect(await show()).toEqual(['12-29 17:02 Call the bank'])
    await repo.setTaskDone(id, true)
    expect(await show()).toEqual([])
    expect(await show({ on: false })).toEqual([])
  })

  it('reminds before appointments, and of workouts and hobbies on their days until they are done', async () => {
    const { repo, show, at } = await start()
    await repo.createBlock({ title: 'Dentist', day: TODAY, start_min: 12 * 60, dur_min: 30, remind: 30 })
    const legs = await repo.createRoutine('Legs')
    await repo.updateRoutine(legs, { days: [3], at_min: 18 * 60 })
    expect(await show()).toEqual(['12-29 11:30 Dentist', '12-29 18:00 Legs', '01-05 18:00 Legs'])
    at(10 * 60)
    const s = await repo.startSession({ kind: 'workout', label: 'Legs', routine_id: legs })
    await repo.finishSession(s)
    expect(await show()).toEqual(['12-29 11:30 Dentist', '01-05 18:00 Legs'])
    expect(await show({ habits: false })).toEqual(['12-29 11:30 Dentist'])
  })

  it('sums up the day in the morning and announces deadlines', async () => {
    const { repo, plan } = await start()
    await repo.createTodo('Today', { due_date: TODAY })
    await repo.createTodo('Late', { due_date: addDays(TODAY, -2) })
    await repo.createTodo('Tomorrow', { due_date: addDays(TODAY, 1) })
    const p = await repo.createProject({ title: 'Website' })
    await repo.updateProject(p, { due_date: addDays(TODAY, 1) })
    const list = (await plan({ morning: true })).map((n) => `${localDay(new Date(n.at)).slice(5)} ${n.title} | ${n.body} | ${n.href.slice(0, 11)}`).sort()
    expect(list).toEqual([
      '12-29 Tomorrow: Website | Deadline | #/projects/',
      '12-29 Your day | Tasks: 1 · Overdue: 1 | #/today',
      '12-30 Today: Website | Deadline | #/projects/',
      '12-30 Your day | Tasks: 1 | #/today',
    ])
  })

  it('looks back in the evening, and at the week on Friday', async () => {
    const { plan } = await start()
    const list = await plan({ evening: true })
    expect(list).toHaveLength(DAYS_AHEAD)
    expect(list.filter((n) => n.title === 'End of your week').map((n) => localDay(new Date(n.at)))).toEqual(['2027-01-01', '2027-01-08'])
  })

  it('says when the focus session ends, not while it is paused', async () => {
    const { repo, show, at } = await start(10 * 60)
    const id = await repo.startSession({ kind: 'focus', label: 'Write', planned_min: 25 })
    expect(await show()).toEqual(['12-29 10:25 Focus session finished'])
    at(10 * 60 + 5)
    await repo.pauseSession(id)
    expect(await show()).toEqual([])
    at(10 * 60 + 15)
    await repo.resumeSession(id)
    expect(await show()).toEqual(['12-29 10:35 Focus session finished'])
  })

  it('keeps the soonest 60, gives each a steady number, and catches up after sleep', async () => {
    const { repo, plan, at } = await start()
    for (let i = 0; i < 70; i++) await repo.createBlock({ title: `B${i}`, day: addDays(TODAY, 1 + (i % 5)), start_min: 480 + i, dur_min: 5 })
    const list = await plan()
    expect(list).toHaveLength(60)
    expect(new Set(list.map((n) => n.id)).size).toBe(60)
    expect(list.every((n, i) => !i || list[i - 1].at <= n.at)).toBe(true)
    expect(list.every((n) => n.id === idOf(n.key) && n.id > 0 && n.id < 2 ** 31)).toBe(true)

    await repo.createBlock({ title: 'Slept through', day: TODAY, start_min: 9 * 60, dur_min: 5 })
    at(9 * 60 + 20)
    expect((await plan()).some((n) => n.title === 'Slept through')).toBe(false)
    expect((await plan({}, atMinute(TODAY, 8 * 60 + 30)))[0].title).toBe('Slept through')
  })

  it('puts a reminder off, unless its task is finished meanwhile', async () => {
    const { repo, plan } = await start()
    const id = await repo.createTodo('Call', { due_date: TODAY })
    await repo.setTime(id, 9 * 60)
    const now = atMinute(TODAY, 8 * 60)
    const later = snooze(snooze((await plan())[0], 10, now), 10, now)
    expect(later).toMatchObject({ key: `later:task:${id}`, at: now + 600_000, task: id })
    const again = async () => planNotices(await repo.reminderData(TODAY, TODAY), ON, 'en', now, [later]).map((n) => n.key)
    expect(await again()).toEqual([later.key, `task:${id}`])
    await repo.setTaskDone(id, true)
    expect(await again()).toEqual([])
  })
})
