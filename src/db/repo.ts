// All reads and writes of user data, grouped by module. Screens call these; none of them write SQL.
import { createCtx, T } from './core'
import { calendar } from './features/calendar'
import { data } from './features/data'
import { entries } from './features/entries'
import { general } from './features/general'
import { notebook } from './features/notebook'
import { tasklists } from './features/tasklists'
import { hobbies } from './features/hobbies'
import { links } from './features/links'
import { media } from './features/media'
import { fitness } from './features/fitness'
import { focus } from './features/focus'
import { learning } from './features/learning'
import { projects } from './features/projects'
import { reminders } from './features/reminders'
import { worlds } from './features/worlds'
import type { Db } from './types'

export { T }
export type { ExportFile, SyncState } from './features/data'
export type { TaskWithProject } from './features/projects'
export { PRIORITIES, homeSlot, type HomeItem, type HomeKind, type Note, type Priority } from './features/general'
export { ENTRY_KINDS, RESOURCE_TYPES, safeUrl, type Entry, type EntryKind, type OwnerType, type ResourceType } from './features/entries'
export { HOBBY_TEMPLATES, ITEM_STATUSES, weekStart, type Hobby, type HobbyItem, type HobbyTemplate, type ItemStatus } from './features/hobbies'
export { MEDIA_STATUSES, MEDIA_TYPES, type Media, type MediaStatus, type MediaType } from './features/media'
export { MAX_FILE, descendants, type FileMeta, type Folder, type NoteFull, type NoteRow, type NoteSort } from './features/notebook'
export { REMIND_NONE, type ReminderData } from './features/reminders'
export { LIST_COLORS, type TaskList, type TaskRow, type TaskView } from './features/tasklists'
export { NODE_TYPES, SPACE_KEYS, SPACE_OF, type LinkView, type Node, type NodeType, type SpaceKey } from './features/links'
export { LOOK_GROUPS, WORLD_STYLES, isLabStyle, type LabStyle, type PlanetStyle, type World, type WorldStyle } from './features/worlds'

// Kept for existing imports.
export const T_PROJECTS = T.projects
export const T_TASKS = T.tasks
export const T_META = T.meta

export function createRepo(db: Db, deviceId: string, clock: () => number = Date.now) {
  const c = createCtx(db, deviceId, clock)
  return { db, ...projects(c), ...focus(c), ...calendar(c), ...learning(c), ...fitness(c), ...worlds(c), ...entries(c), ...hobbies(c), ...media(c), ...links(c), ...general(c), ...notebook(c), ...tasklists(c), ...reminders(c), ...data(c) }
}

export type Repo = ReturnType<typeof createRepo>
