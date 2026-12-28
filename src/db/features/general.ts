// The General planet: notes that belong to nothing in particular, plus what is shown on the
// Today page. Any to-do (general or in a project) and any general note can be put "on Home",
// where the user sets the order; priority is 0 none, 1 low, 2 medium, 3 high.
import { T, type Ctx } from '../core'
import { unlinkAll } from './links'
import type { Task } from '../types'

export const PRIORITIES = [0, 1, 2, 3] as const
export type Priority = (typeof PRIORITIES)[number]

export interface Note {
  id: string
  title: string
  body: string
  priority: number
  home: number
  home_sort: number
  pinned: number
  sort: number
  created_at: number
  updated_at: string
}

/** One row of the Home list: a to-do or a note. */
export type HomeItem =
  | { kind: 'task'; id: string; title: string; body: string; priority: number; home_sort: number; done_at: number | null; project_id: string | null; project_title: string | null }
  | { kind: 'note'; id: string; title: string; body: string; priority: number; home_sort: number; done_at: null; project_id: null; project_title: null }

export type HomeKind = HomeItem['kind']

const NOTE_COLS = 'id,title,body,priority,home,home_sort,pinned,sort,created_at,updated_at'
const tableOf = (k: HomeKind) => (k === 'task' ? T.tasks : T.notes)

const checkPriority = (p: number) => {
  if (!(PRIORITIES as readonly number[]).includes(p)) throw new Error('bad priority')
  return p
}

/** Where a new item goes in the Home order: after everything at least as important as it. */
export function homeSlot(list: { priority: number; home_sort: number }[], priority: number) {
  const i = list.findIndex((x) => x.priority < priority)
  if (list.length === 0) return 0
  if (i === -1) return list[list.length - 1].home_sort + 1
  if (i === 0) return list[0].home_sort - 1
  return (list[i - 1].home_sort + list[i].home_sort) / 2
}

export function general(c: Ctx) {
  const api = {
    listNotes: () =>
      c.all<Note>(`SELECT ${NOTE_COLS} FROM notes WHERE deleted_at IS NULL ORDER BY pinned DESC, priority DESC, sort DESC`),
    getNote: (id: string) => c.one<Note>(`SELECT ${NOTE_COLS} FROM notes WHERE id = ? AND deleted_at IS NULL`, [id]),

    async createNote(p: { title?: string; body?: string; priority?: number; home?: boolean }) {
      const title = c.clean(p.title ?? '', 300)
      const body = (p.body ?? '').trim().slice(0, 20000)
      if (!title && !body) throw new Error('empty note')
      const priority = checkPriority(p.priority ?? 0)
      const home_sort = p.home ? homeSlot(await api.homeItems(), priority) : 0
      return c.insert(T.notes, { title, body, priority, home: p.home ? 1 : 0, home_sort, sort: c.clock() })
    },

    async updateNote(id: string, p: Partial<{ title: string; body: string; pinned: boolean }>) {
      const cur = await api.getNote(id)
      if (!cur) return
      const title = p.title === undefined ? cur.title : c.clean(p.title, 300)
      const body = p.body === undefined ? cur.body : p.body.trim().slice(0, 20000)
      if (!title && !body) throw new Error('empty note')
      await c.update(T.notes, id, { title, body, pinned: p.pinned === undefined ? undefined : p.pinned ? 1 : 0 })
    },

    deleteNote: (id: string) =>
      c.db.batch([c.softDelete(T.notes, 'id = ?', [id]), unlinkAll(c, 'note', id)], [T.notes, T.links]).then(() => undefined),

    getTask: (id: string) =>
      c.one<Task & { project_title: string | null }>(
        `SELECT t.id,t.project_id,t.title,t.notes,t.done_at,t.sort,t.created_at,t.updated_at,t.priority,t.home,t.home_sort,t.list_id,t.due_date,t.due_min,t.remind, p.title AS project_title
         FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND t.deleted_at IS NULL`,
        [id],
      ),

    /** General to-dos: the ones with no project. */
    listTodos: () =>
      c.all<Task>(
        `SELECT id,project_id,title,notes,done_at,sort,created_at,updated_at,priority,home,home_sort FROM tasks
         WHERE deleted_at IS NULL AND project_id IS NULL
         ORDER BY (done_at IS NOT NULL), priority DESC, sort, created_at`,
      ),

    async setPriority(kind: HomeKind, id: string, priority: number) {
      await c.update(tableOf(kind), id, { priority: checkPriority(priority) }, kind === 'task' ? [T.projects] : [])
    },

    /** Puts an item on the Today page (in its priority's place) or takes it off. */
    async setHome(kind: HomeKind, id: string, on: boolean) {
      if (!on) return c.update(tableOf(kind), id, { home: 0 })
      const row = await c.one<{ priority: number; home: number }>(`SELECT priority, home FROM ${tableOf(kind)} WHERE id = ? AND deleted_at IS NULL`, [id])
      if (!row || row.home) return
      const list = (await api.homeItems()).filter((x) => !(x.kind === kind && x.id === id))
      await c.update(tableOf(kind), id, { home: 1, home_sort: homeSlot(list, row.priority) })
    },

    /** Everything on the Today page, in the user's order. Done to-dos stay until the end of the day they were done. */
    async homeItems(): Promise<HomeItem[]> {
      const dayStart = new Date(c.clock())
      dayStart.setHours(0, 0, 0, 0)
      const tasks = await c.all<Omit<Extract<HomeItem, { kind: 'task' }>, 'kind'> & { notes: string }>(
        `SELECT t.id, t.title, t.notes, t.priority, t.home_sort, t.done_at, t.project_id, p.title AS project_title
         FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
         WHERE t.deleted_at IS NULL AND t.home = 1 AND (t.project_id IS NULL OR p.deleted_at IS NULL)
           AND (t.done_at IS NULL OR t.done_at >= ?)`,
        [dayStart.getTime()],
      )
      const notes = await c.all<Note>(`SELECT ${NOTE_COLS} FROM notes WHERE deleted_at IS NULL AND home = 1`)
      const items: HomeItem[] = [
        ...tasks.map((x): HomeItem => ({ kind: 'task', id: x.id, title: x.title, body: x.notes, priority: x.priority, home_sort: x.home_sort, done_at: x.done_at, project_id: x.project_id, project_title: x.project_title })),
        ...notes.map((x): HomeItem => ({ kind: 'note', id: x.id, title: x.title, body: x.body, priority: x.priority, home_sort: x.home_sort, done_at: null, project_id: null, project_title: null })),
      ]
      return items.sort((a, b) => a.home_sort - b.home_sort || b.priority - a.priority)
    },

    /** Moves one Home item up (-1) or down (+1) by swapping it with its neighbour. */
    async moveHome(kind: HomeKind, id: string, dir: -1 | 1) {
      const list = await api.homeItems()
      const i = list.findIndex((x) => x.kind === kind && x.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= list.length) return
      // Re-number the whole list so equal sort values (old rows) can still swap.
      const order = list.map((x, n) => ({ x, s: n }))
      ;[order[i].s, order[j].s] = [order[j].s, order[i].s]
      await api.writeHomeOrder(order.map((o) => ({ kind: o.x.kind, id: o.x.id, home_sort: o.s })))
    },

    /** Sorts the Home list by priority (high first), keeping the current order within a priority. */
    async sortHomeByPriority() {
      const list = await api.homeItems()
      const sorted = list.map((x, n) => ({ x, n })).sort((a, b) => b.x.priority - a.x.priority || a.n - b.n)
      await api.writeHomeOrder(sorted.map((o, n) => ({ kind: o.x.kind, id: o.x.id, home_sort: n })))
    },

    async writeHomeOrder(rows: { kind: HomeKind; id: string; home_sort: number }[]) {
      const stmts = rows.map((r) => ({
        sql: `UPDATE ${tableOf(r.kind)} SET home_sort = ?, updated_at = ?, device_id = ? WHERE id = ?`,
        params: [r.home_sort, c.hlc(), c.deviceId, r.id],
      }))
      if (stmts.length) await c.db.batch(stmts, [T.tasks, T.notes])
    },
  }
  return api
}
