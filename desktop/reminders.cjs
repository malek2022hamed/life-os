// Reminders in the Windows program. The page plans them (src/notify) and hands over the list; this keeps
// the clock, because a hidden window's own timers are slowed down. Each one is shown once.
const HOUR = 3600_000

/** `show(notice)` puts one on the screen. `now` and `timers` are only replaced in tests. */
function clock({ show, now = Date.now, timers = globalThis }) {
  let list = []
  let timer
  const shown = new Set()
  function tick() {
    timers.clearTimeout(timer)
    const t = now()
    const due = list.filter((n) => n.at <= t)
    list = list.filter((n) => n.at > t)
    for (const n of due) {
      const key = `${n.id}:${n.at}`
      // after a long sleep, what was due hours ago is no longer worth a sound
      if (shown.has(key) || t - n.at > HOUR) continue
      shown.add(key)
      show(n)
    }
    // short steps: a long timer is wrong after the computer sleeps
    if (list.length) timer = timers.setTimeout(tick, Math.min(list[0].at - t, 20_000))
  }
  return {
    tick,
    set(items) {
      list = clean(items)
      tick()
    },
  }
}

/** The page is ours, but still: only what a reminder is made of, and not too much of it. */
function clean(items) {
  if (!Array.isArray(items)) return []
  return items
    .filter((n) => n && Number.isInteger(n.id) && Number.isFinite(n.at) && typeof n.title === 'string')
    .slice(0, 100)
    .map((n) => ({ id: n.id, at: n.at, title: n.title.slice(0, 200), body: String(n.body ?? '').slice(0, 400) }))
    .sort((a, b) => a.at - b.at)
}

module.exports = { clock }
