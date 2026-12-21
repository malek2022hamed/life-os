// Shared helpers for the data modules. Every write stamps updated_at (HLC) and device_id,
// which is what sync uses to pick the newest version of a row.
import { createHlc, uuidv7 } from '../lib/id'
import type { Db, Param } from './types'

export const T = {
  projects: 'projects',
  tasks: 'tasks',
  meta: 'meta',
  sessions: 'sessions',
  blocks: 'blocks',
  paths: 'paths',
  phases: 'phases',
  steps: 'steps',
  routines: 'routines',
  exercises: 'exercises',
  sets: 'workout_sets',
  worlds: 'worlds',
  entries: 'entries',
  hobbies: 'hobbies',
  hobbyItems: 'hobby_items',
  media: 'media',
  links: 'links',
  reviews: 'reviews',
  notes: 'notes',
  folders: 'folders',
  files: 'files',
  taskLists: 'task_lists',
} as const

/** Parents before children: the order rows are inserted on import and merge. */
export const SYNC_TABLES = [T.worlds, T.taskLists, T.projects, T.tasks, T.paths, T.phases, T.steps, T.routines, T.exercises, T.sessions, T.sets, T.blocks, T.entries, T.hobbies, T.hobbyItems, T.media, T.links, T.reviews, T.folders, T.notes] as const

/** Kept on the device: in backups and the Export Center, but not in Drive sync (attachments can be large). */
export const LOCAL_TABLES = [T.files] as const

export type Ctx = ReturnType<typeof createCtx>

export function createCtx(db: Db, deviceId: string, clock: () => number) {
  const hlc = createHlc(deviceId, clock)
  const one = async <R>(sql: string, params: Param[] = []) => ((await db.batch([{ sql, params }]))[0][0] as R) ?? null
  const all = async <R>(sql: string, params: Param[] = []) => (await db.batch([{ sql, params }]))[0] as R[]
  const write = (tables: string[], sql: string, params: Param[]) => db.batch([{ sql, params }], tables).then(() => undefined)
  const clean = (s: string, max = 500) => s.trim().slice(0, max)
  const need = (s: string) => {
    const v = clean(s)
    if (!v) throw new Error('empty title')
    return v
  }

  /** Inserts a row with the shared columns filled in. Returns the new id. */
  async function insert(table: string, fields: Record<string, Param>, also: string[] = []) {
    const id = uuidv7(clock())
    const row: Record<string, Param> = { id, ...fields, created_at: clock(), updated_at: hlc(), device_id: deviceId }
    const cols = Object.keys(row)
    await write([table, ...also], `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((c) => row[c]))
    return id
  }

  /** Updates the given fields only. Unknown keys must never come from user input (column names are interpolated). */
  async function update(table: string, id: string, patch: Record<string, Param | undefined>, also: string[] = []) {
    const keys = Object.keys(patch).filter((k) => patch[k] !== undefined)
    if (!keys.length) return
    await write(
      [table, ...also],
      `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ?, device_id = ? WHERE id = ?`,
      [...keys.map((k) => patch[k] as Param), hlc(), deviceId, id],
    )
  }

  /** Soft delete (kept for the trash and for sync). */
  const softDelete = (table: string, where: string, params: Param[]) => ({
    sql: `UPDATE ${table} SET deleted_at = ?, updated_at = ?, device_id = ? WHERE ${where} AND deleted_at IS NULL`,
    params: [clock(), hlc(), deviceId, ...params],
  })

  return { db, deviceId, clock, hlc, one, all, write, clean, need, insert, update, softDelete }
}
