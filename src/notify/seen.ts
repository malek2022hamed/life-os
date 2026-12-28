// The website and the Windows program show reminders themselves, so they remember up to when they did:
// after sleep, the ones missed in the last hour still arrive, and none arrives twice.
const KEY = 'nous-reminded-until'
const BACK = 3600_000

export const since = (now: number) => {
  const seen = Number(localStorage.getItem(KEY)) || now
  return Math.min(now, Math.max(seen, now - BACK))
}
export const seenUntil = (at: number) => {
  if (at > (Number(localStorage.getItem(KEY)) || 0)) localStorage.setItem(KEY, String(at))
}
