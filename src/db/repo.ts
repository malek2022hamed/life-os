// All reads and writes of user data, grouped by module. Screens call these; none of them write SQL.
import { createCtx, T } from './core'
import { calendar } from './features/calendar'
import { data } from './features/data'
import { entries } from './features/entries'
import { fitness } from './features/fitness'
import { focus } from './features/focus'
import { learning } from './features/learning'
import { projects } from './features/projects'
import { worlds } from './features/worlds'
import type { Db } from './types'

export { T }
export type { ExportFile } from './features/data'
export type { TaskWithProject } from './features/projects'
export { ENTRY_KINDS, RESOURCE_TYPES, safeUrl, type Entry, type EntryKind, type OwnerType, type ResourceType } from './features/entries'
export { WORLD_STYLES, type World, type WorldStyle } from './features/worlds'

// Kept for existing imports.
export const T_PROJECTS = T.projects
export const T_TASKS = T.tasks
export const T_META = T.meta

export function createRepo(db: Db, deviceId: string, clock: () => number = Date.now) {
  const c = createCtx(db, deviceId, clock)
  return { db, ...projects(c), ...focus(c), ...calendar(c), ...learning(c), ...fitness(c), ...worlds(c), ...entries(c), ...data(c) }
}

export type Repo = ReturnType<typeof createRepo>
