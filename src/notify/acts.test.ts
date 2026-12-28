import { beforeEach, expect, test, vi } from 'vitest'
import type { Act } from './deliver'
import type { Notice } from './plan'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
vi.stubGlobal('location', { hash: '' })
const { firstTime, hear, onAct } = await import('./acts')

const notice = (at = 1000): Notice => ({ id: 7, key: 'task:a', at, channel: 'timed', title: 'Dentist', body: '', href: '#/tasks/today', task: 'a' })
beforeEach(() => {
  store.clear()
  location.hash = ''
})

test('a tapped reminder opens its page at once, before the data is ready', () => {
  hear({ action: 'open', notice: notice() })
  expect(location.hash).toBe('#/tasks/today')
})

test('Done tapped while the app was closed waits for the data, and is done once', () => {
  const done: Act[] = []
  hear({ action: 'done', notice: notice() })
  const stop = onAct((a) => done.push(a))
  expect(done).toHaveLength(1)
  hear({ action: 'snooze', notice: notice() })
  expect(done.map((a) => a.action)).toEqual(['done', 'snooze'])
  stop()
  onAct((a) => done.push(a))
  expect(done).toHaveLength(2)
})

test('Android repeating the last tap does nothing; a new reminder counts again', () => {
  expect(firstTime({ action: 'done', notice: notice() })).toBe(true)
  expect(firstTime({ action: 'done', notice: notice() })).toBe(false)
  expect(firstTime({ action: 'done', notice: notice(2000) })).toBe(true)
})
