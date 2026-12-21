// Tiny hash router: works on any static host and offline, no server rewrites needed.
import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'today' }
  | { name: 'calendar'; day?: string }
  | { name: 'spaces' }
  | { name: 'settings' }
  | { name: 'projects' }
  | { name: 'project'; id: string }
  | { name: 'learning' }
  | { name: 'path'; id: string }
  | { name: 'fitness' }
  | { name: 'routine'; id: string }
  | { name: 'focus' }
  | { name: 'world'; id: string }
  | { name: 'hobbies' }
  | { name: 'hobby'; id: string }
  | { name: 'library' }
  | { name: 'media'; id: string }
  | { name: 'insights' }
  /** The General planet: to-dos and notes. */
  | { name: 'notes' }
  /** The Planet Explorer; `for` = a space or world look to choose a planet for. */
  | { name: 'planets'; for?: string }

const WITH_ID = { projects: 'project', learning: 'path', fitness: 'routine', spaces: 'world', hobbies: 'hobby', library: 'media' } as const
const PARENT = { project: 'projects', path: 'learning', routine: 'fitness', world: 'spaces', hobby: 'hobbies', media: 'library' } as const

export function parse(hash: string): Route {
  const [a, b] = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (a in WITH_ID && b) return { name: WITH_ID[a as keyof typeof WITH_ID], id: b }
  if (a === 'planets') return b ? { name: 'planets', for: b } : { name: 'planets' }
  if (a === 'calendar') return /^\d{4}-\d{2}-\d{2}$/.test(b ?? '') ? { name: 'calendar', day: b } : { name: 'calendar' }
  if (['spaces', 'settings', 'projects', 'learning', 'fitness', 'focus', 'hobbies', 'library', 'insights', 'notes'].includes(a)) return { name: a } as Route
  return { name: 'today' }
}

export function href(r: Route): string {
  if ('id' in r) return `#/${PARENT[r.name]}/${encodeURIComponent(r.id)}`
  if (r.name === 'calendar' && r.day) return `#/calendar/${r.day}`
  if (r.name === 'planets' && r.for) return `#/planets/${encodeURIComponent(r.for)}`
  return `#/${r.name}`
}

export function go(r: Route, replace = false) {
  if (replace) history.replaceState(null, '', href(r)), dispatchEvent(new HashChangeEvent('hashchange'))
  else location.hash = href(r)
}

/** Back within the app; falls back to a parent screen when there is no history (e.g. opened from a link). */
export function back(fallback: Route) {
  if (history.state?.idx === 0 || history.length <= 1) go(fallback)
  else history.back()
}

/** Which tab a route belongs to. */
export function tabOf(r: Route): 'today' | 'calendar' | 'spaces' | 'settings' {
  if (r.name === 'today' || r.name === 'focus') return 'today'
  if (r.name === 'calendar' || r.name === 'settings') return r.name
  return 'spaces'
}

const sub = (fn: () => void) => {
  addEventListener('hashchange', fn)
  return () => removeEventListener('hashchange', fn)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(sub, () => location.hash)
  return parse(hash)
}
