// Focus and workout sessions. Time is always computed from timestamps, never from a ticking
// counter, so it stays correct after reloads, locking the screen or switching apps.
import { T, type Ctx } from '../core'
import { activeMs, type Session } from '../types'

const ALSO = [T.projects, T.paths, T.hobbies]

export function focus(c: Ctx) {
  const api = {
    /** The one running (or paused) session, if any. */
    activeSession: () => c.one<Session>(`SELECT * FROM sessions WHERE ended_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC LIMIT 1`),

    async startSession(input: {
      kind: 'focus' | 'workout'
      label: string
      planned_min?: number | null
      task_id?: string | null
      project_id?: string | null
      path_id?: string | null
      step_id?: string | null
      routine_id?: string | null
      hobby_id?: string | null
      media_id?: string | null
    }) {
      if (await api.activeSession()) throw new Error('a session is already running')
      return c.insert(T.sessions, {
        kind: input.kind,
        label: c.clean(input.label, 200),
        planned_min: input.planned_min ?? null,
        task_id: input.task_id ?? null,
        project_id: input.project_id ?? null,
        path_id: input.path_id ?? null,
        step_id: input.step_id ?? null,
        routine_id: input.routine_id ?? null,
        hobby_id: input.hobby_id ?? null,
        media_id: input.media_id ?? null,
        started_at: c.clock(),
      })
    },

    async pauseSession(id: string) {
      const s = await c.one<Session>(`SELECT * FROM sessions WHERE id = ?`, [id])
      if (!s || s.ended_at || s.paused_at) return
      await c.update(T.sessions, id, { paused_at: c.clock() })
    },

    async resumeSession(id: string) {
      const s = await c.one<Session>(`SELECT * FROM sessions WHERE id = ?`, [id])
      if (!s || s.ended_at || !s.paused_at) return
      await c.update(T.sessions, id, { paused_at: null, paused_ms: s.paused_ms + (c.clock() - s.paused_at) })
    },

    /**
     * Ends a session. The note becomes the "stopped at" of the linked project or path,
     * so the next session starts where this one ended.
     */
    async finishSession(id: string, note = '') {
      const s = await c.one<Session>(`SELECT * FROM sessions WHERE id = ?`, [id])
      if (!s || s.ended_at) return
      const now = c.clock()
      const paused_ms = s.paused_ms + (s.paused_at ? now - s.paused_at : 0)
      const n = c.clean(note, 2000)
      await c.update(T.sessions, id, { ended_at: now, paused_at: null, paused_ms, note: n }, ALSO)
      if (n && s.project_id) await c.update(T.projects, s.project_id, { stopped_at: n })
      if (n && s.path_id) await c.update(T.paths, s.path_id, { stopped_at: n })
      if (n && s.hobby_id) await c.update(T.hobbies, s.hobby_id, { stopped_at: n })
    },

    /** Drops a session started by mistake (soft delete, with its logged sets). */
    discardSession: (id: string) =>
      c.db.batch([c.softDelete(T.sets, 'session_id = ?', [id]), c.softDelete(T.sessions, 'id = ?', [id])], [T.sessions, T.sets]).then(() => undefined),

    /** Finished sessions that started between two local timestamps. */
    sessionsBetween: (from: number, to: number) =>
      c.all<Session>(`SELECT * FROM sessions WHERE deleted_at IS NULL AND ended_at IS NOT NULL AND started_at >= ? AND started_at < ? ORDER BY started_at DESC`, [from, to]),

    recentSessions: (limit: number) =>
      c.all<Session>(`SELECT * FROM sessions WHERE deleted_at IS NULL AND ended_at IS NOT NULL ORDER BY started_at DESC LIMIT ?`, [limit]),

    /** Total focused minutes in a range (descriptive only: no scores). */
    async focusMinutes(from: number, to: number) {
      const list = await api.sessionsBetween(from, to)
      return Math.round(list.filter((s) => s.kind === 'focus').reduce((a, s) => a + activeMs(s), 0) / 60000)
    },
  }
  return api
}
