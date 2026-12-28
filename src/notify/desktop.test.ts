// @vitest-environment node
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript that runs inside the program
import { clock } from '../../desktop/reminders.cjs'

const HOUR = 3600_000
function start() {
  let now = 1_000_000_000
  const shown: string[] = []
  let next: { fn: () => void; at: number } | null = null
  const timers = { setTimeout: (fn: () => void, ms: number) => (next = { fn, at: now + ms }), clearTimeout: () => (next = null) }
  const c = clock({ show: (n: { title: string }) => shown.push(n.title), now: () => now, timers })
  /** Lets time pass, running the clock's own timers. */
  const pass = (ms: number) => {
    const end = now + ms
    while (next && next.at <= end) {
      now = next.at
      next.fn()
    }
    now = end
  }
  return { c, shown, pass, sleep: (ms: number) => (now += ms), at: (ms: number) => now + ms }
}
const n = (id: number, at: number, title = `n${id}`) => ({ id, at, title, body: '' })

describe('the Windows reminder clock', () => {
  it('shows each one at its time, once, even when the same list comes again', () => {
    const { c, shown, pass, at } = start()
    const list = [n(2, at(300_000)), n(1, at(60_000))]
    c.set(list)
    pass(59_000)
    expect(shown).toEqual([])
    pass(1000)
    expect(shown).toEqual(['n1'])
    c.set(list)
    pass(240_000)
    expect(shown).toEqual(['n1', 'n2'])
  })
  it('forgets what was cancelled, and follows a new time', () => {
    const { c, shown, pass, at } = start()
    c.set([n(1, at(60_000)), n(2, at(60_000))])
    c.set([n(1, at(120_000))])
    pass(100_000)
    expect(shown).toEqual([])
    pass(20_000)
    expect(shown).toEqual(['n1'])
  })
  it('after sleep, says what was missed in the last hour only', () => {
    const { c, shown, sleep, at } = start()
    c.set([n(1, at(HOUR), 'old'), n(2, at(3 * HOUR), 'recent'), n(3, at(5 * HOUR), 'later')])
    sleep(3.5 * HOUR)
    c.tick()
    expect(shown).toEqual(['recent'])
  })
  it('ignores anything that is not a reminder', () => {
    const { c, shown } = start()
    for (const x of [null, 'x', [null, { id: 'a', at: 1, title: 'x' }, { id: 1, at: NaN, title: 'x' }, { id: 1, at: 1 }]]) c.set(x)
    expect(shown).toEqual([])
  })
})
