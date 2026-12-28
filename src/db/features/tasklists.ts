// The Tasks section: lists for general to-dos, due dates, and the smart views (Today, Upcoming…).
// A general to-do has no project; it sits in one list or in the Inbox (list_id NULL).
// Project tasks show up in the smart views too, so everything due is in one place.
import { T, type Ctx } from '../core'
import type { Task } from '../types'
import { minute, remindBefore } from './reminders'

export interface TaskList {
  id: string
  title: string
  color: string
  sort: number
  open: number
}

export type TaskRow = Task & { list_id: string | null; due_date: string | null; project_title: string | null; list_title: string | null }

export type TaskView = 'inbox' | 'today' | 'upcoming' | 'all' | 'done' | { list: string }

export const LIST_COLORS = ['#3d7bff', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#ec4899', '#14b8a6', '#94a3b8'] as const

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const COLS = `t.id,t.project_id,t.title,t.notes,t.done_at,t.sort,t.created_at,t.updated_at,t.priority,t.home,t.home_sort,t.list_id,t.due_date,t.due_min,t.remind,
  p.title AS project_title, l.title AS list_title`
const FROM = `FROM tasks t LEFT JOIN projects p ON p.id = t.project_id LEFT JOIN task_lists l ON l.id = t.list_id AND l.deleted_at IS NULL
  WHERE t.deleted_at IS NULL AND (t.project_id IS NULL OR (p.deleted_at IS NULL AND p.status = 'active'))`
const OPEN_ORDER = `ORDER BY (t.due_date IS NULL), t.due_date, (t.due_min IS NULL), t.due_min, t.priority DESC, t.sort, t.created_at`

export function tasklists(c: Ctx) {
  const api = {
    listTaskLists: () =>
      c.all<TaskList>(
        `SELECT l.id,l.title,l.color,l.sort,
           (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.deleted_at IS NULL AND t.done_at IS NULL AND t.project_id IS NULL) AS open
         FROM task_lists l WHERE l.deleted_at IS NULL ORDER BY l.sort, l.created_at`,
      ),
    createTaskList: (title: string, color: string = LIST_COLORS[0]) => c.insert(T.taskLists, { title: c.need(title).slice(0, 120), color: c.clean(color, 20), sort: c.clock() }),
    updateTaskList: (id: string, p: Partial<{ title: string; color: string }>) =>
      c.update(T.taskLists, id, { title: p.title === undefined ? undefined : c.need(p.title).slice(0, 120), color: p.color === undefined ? undefined : c.clean(p.color, 20) }),
    /** Deletes a list; its to-dos move to the Inbox. */
    async deleteTaskList(id: string) {
      await c.db.batch(
        [
          { sql: `UPDATE tasks SET list_id = NULL, updated_at = ?, device_id = ? WHERE list_id = ?`, params: [c.hlc(), c.deviceId, id] },
          c.softDelete(T.taskLists, 'id = ?', [id]),
        ],
        [T.tasks, T.taskLists],
      )
    },

    /** One of the views in the Tasks section. `today` is YYYY-MM-DD. */
    tasksView(view: TaskView, today: string) {
      if (view === 'inbox') return c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.project_id IS NULL AND t.list_id IS NULL AND t.done_at IS NULL ${OPEN_ORDER}`)
      if (view === 'today') return c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.done_at IS NULL AND t.due_date IS NOT NULL AND t.due_date <= ? ${OPEN_ORDER}`, [today])
      if (view === 'upcoming') return c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.done_at IS NULL AND t.due_date > ? ${OPEN_ORDER} LIMIT 500`, [today])
      if (view === 'all') return c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.done_at IS NULL ${OPEN_ORDER} LIMIT 1000`)
      if (view === 'done') return c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.done_at IS NOT NULL ORDER BY t.done_at DESC LIMIT 300`)
      return c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.list_id = ? ORDER BY (t.done_at IS NOT NULL), t.done_at DESC, (t.due_date IS NULL), t.due_date, t.priority DESC, t.sort`, [view.list])
    },

    /** Open counts for the smart views. */
    async taskCounts(today: string) {
      const r = await c.one<Record<string, number>>(
        `SELECT
          SUM(t.project_id IS NULL AND t.list_id IS NULL) AS inbox,
          SUM(t.due_date IS NOT NULL AND t.due_date <= ?) AS today,
          SUM(t.due_date > ?) AS upcoming,
          COUNT(*) AS allOpen
         ${FROM} AND t.done_at IS NULL`,
        [today, today],
      )
      return { inbox: Number(r?.inbox ?? 0), today: Number(r?.today ?? 0), upcoming: Number(r?.upcoming ?? 0), all: Number(r?.allOpen ?? 0) }
    },

    /** A general to-do, straight into a list and/or with a due date. */
    async createTodo(title: string, p: { list_id?: string | null; due_date?: string | null } = {}) {
      if (p.due_date && !DAY_RE.test(p.due_date)) throw new Error('bad day')
      return c.insert(T.tasks, { project_id: null, title: c.need(title), sort: c.clock(), list_id: p.list_id ?? null, due_date: p.due_date ?? null })
    },

    async setDue(id: string, day: string | null) {
      if (day && !DAY_RE.test(day)) throw new Error('bad day')
      // no day, no time
      return c.update(T.tasks, id, { due_date: day, due_min: day ? undefined : null }, [T.projects])
    },
    /** The time on the due day (minutes from midnight), or null for the whole day. */
    setTime: async (id: string, min: number | null) => c.update(T.tasks, id, { due_min: minute(min) }),
    setTaskRemind: async (id: string, before: number | null) => c.update(T.tasks, id, { remind: remindBefore(before) }),
    setTaskList: (id: string, list_id: string | null) => c.update(T.tasks, id, { list_id }),

    /** Open and done tasks due between two days (for the calendar). */
    dueBetween: (from: string, to: string) =>
      c.all<TaskRow>(`SELECT ${COLS} ${FROM} AND t.due_date >= ? AND t.due_date <= ? ORDER BY t.due_date, (t.done_at IS NOT NULL), (t.due_min IS NULL), t.due_min, t.priority DESC`, [from, to]),
  }
  return api
}
