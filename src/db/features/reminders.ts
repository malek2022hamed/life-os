// What the reminders are made from (notify/plan.ts): everything with a time or a day in the next two weeks.
import type { Ctx } from '../core'
import type { Session } from '../types'

/** NULL (as in Settings), -1 (no reminder), or minutes before. */
export const REMIND_NONE = -1

export interface ReminderData {
  /** Open tasks due up to the last day, the late ones too. `updated_at` starts with the moment of the last change. */
  tasks: { id: string; title: string; due_date: string; due_min: number | null; remind: number | null; place: string | null; updated_at: string }[]
  blocks: { id: string; title: string; day: string; start_min: number; remind: number | null; updated_at: string }[]
  /** Workouts and hobbies on their days (0 = Saturday). `at_min` NULL: only in the morning summary. */
  habits: { id: string; kind: 'routine' | 'hobby'; title: string; days: string; at_min: number | null; last_at: number | null }[]
  /** Projects and milestones with a date. */
  deadlines: { id: string; title: string; due_date: string; href: string }[]
  session: Session | null
}

/** Minutes from midnight, or null. */
export const minute = (v: number | null) => {
  if (v !== null && (!Number.isInteger(v) || v < 0 || v > 1439)) throw new Error('bad time')
  return v
}
export const remindBefore = (v: number | null) => {
  if (v !== null && (!Number.isInteger(v) || v < REMIND_NONE || v > 7 * 1440)) throw new Error('bad reminder')
  return v
}

export function reminders(c: Ctx) {
  return {
    async reminderData(from: string, to: string): Promise<ReminderData> {
      const [tasks, blocks, habits, deadlines, session] = await c.db.batch([
        {
          sql: `SELECT t.id, t.title, t.due_date, t.due_min, t.remind, t.updated_at, COALESCE(p.title, l.title) AS place
            FROM tasks t LEFT JOIN projects p ON p.id = t.project_id LEFT JOIN task_lists l ON l.id = t.list_id AND l.deleted_at IS NULL
            WHERE t.deleted_at IS NULL AND t.done_at IS NULL AND t.due_date IS NOT NULL AND t.due_date <= ?
              AND (t.project_id IS NULL OR (p.deleted_at IS NULL AND p.status = 'active'))
            ORDER BY t.due_date, t.due_min`,
          params: [to],
        },
        { sql: `SELECT id, title, day, start_min, remind, updated_at FROM blocks WHERE deleted_at IS NULL AND done_at IS NULL AND day >= ? AND day <= ? ORDER BY day, start_min`, params: [from, to] },
        {
          sql: `SELECT r.id, 'routine' AS kind, r.title, r.days, r.at_min,
              (SELECT MAX(s.started_at) FROM sessions s WHERE s.routine_id = r.id AND s.deleted_at IS NULL) AS last_at
            FROM routines r WHERE r.deleted_at IS NULL AND r.days <> ''
            UNION ALL
            SELECT h.id, 'hobby', h.title, h.days, h.at_min,
              (SELECT MAX(s.started_at) FROM sessions s WHERE s.hobby_id = h.id AND s.deleted_at IS NULL)
            FROM hobbies h WHERE h.deleted_at IS NULL AND h.status = 'active' AND h.days <> ''`,
        },
        {
          sql: `SELECT id, title, due_date, '#/projects/' || id AS href FROM projects
            WHERE deleted_at IS NULL AND status = 'active' AND due_date >= ? AND due_date <= ?
            UNION ALL
            SELECT id, title, due_date, CASE owner_type WHEN 'project' THEN '#/projects/' WHEN 'path' THEN '#/learning/' WHEN 'world' THEN '#/spaces/' WHEN 'hobby' THEN '#/hobbies/' WHEN 'media' THEN '#/library/' ELSE '#/fitness/' END || owner_id
            FROM entries WHERE deleted_at IS NULL AND kind = 'milestone' AND done_at IS NULL AND due_date >= ? AND due_date <= ?
            ORDER BY 3`,
          params: [from, to, from, to],
        },
        { sql: `SELECT * FROM sessions WHERE ended_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC LIMIT 1` },
      ])
      return { tasks, blocks, habits, deadlines, session: session[0] ?? null } as unknown as ReminderData
    },
  }
}
