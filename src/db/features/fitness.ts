import { T, type Ctx } from '../core'
import { unlinkAll } from './links'
import type { Exercise, Routine, WorkoutSet } from '../types'
import { minute } from './reminders'

const DAYS_RE = /^([0-6](,[0-6])*)?$/

export function fitness(c: Ctx) {
  const routineSql = `SELECT r.id,r.title,r.days,r.at_min,r.sort,r.world_id,
      (SELECT COUNT(*) FROM exercises e WHERE e.routine_id = r.id AND e.deleted_at IS NULL) AS exercises,
      (SELECT MAX(s.ended_at) FROM sessions s WHERE s.routine_id = r.id AND s.deleted_at IS NULL) AS last_done
    FROM routines r WHERE r.deleted_at IS NULL`
  const num = (v: number, min: number, max: number) => {
    if (!Number.isFinite(v) || v < min || v > max) throw new Error('out of range')
    return v
  }

  const api = {
    listRoutines: () => c.all<Routine>(`${routineSql} ORDER BY r.sort`),
    getRoutine: (id: string) => c.one<Routine>(`${routineSql} AND r.id = ?`, [id]),
    createRoutine: async (title: string, world_id: string | null = null) => c.insert(T.routines, { title: c.need(title), sort: c.clock(), world_id }, world_id ? [T.worlds] : []),
    async updateRoutine(id: string, patch: Partial<{ title: string; days: number[]; at_min: number | null }>) {
      const days = patch.days ? [...new Set(patch.days)].sort().join(',') : undefined
      if (days !== undefined && !DAYS_RE.test(days)) throw new Error('bad days')
      await c.update(T.routines, id, { title: patch.title === undefined ? undefined : c.need(patch.title), days, at_min: patch.at_min === undefined ? undefined : minute(patch.at_min) })
    },
    deleteRoutine: (id: string) =>
      c.db.batch([c.softDelete(T.exercises, 'routine_id = ?', [id]), c.softDelete(T.entries, "owner_type = 'routine' AND owner_id = ?", [id]), unlinkAll(c, 'routine', id), c.softDelete(T.routines, 'id = ?', [id])], [T.routines, T.exercises, T.entries, T.links]).then(() => undefined),

    listExercises: (routineId: string) =>
      c.all<Exercise>(`SELECT id,routine_id,name,sets,reps,weight,sort FROM exercises WHERE routine_id = ? AND deleted_at IS NULL ORDER BY sort, created_at`, [routineId]),
    createExercise: async (routineId: string, name: string, sets = 3, reps = 10, weight = 0) =>
      c.insert(T.exercises, { routine_id: routineId, name: c.need(name), sets: num(sets, 1, 20), reps: num(reps, 0, 1000), weight: num(weight, 0, 2000), sort: c.clock() }, [T.routines]),
    async updateExercise(id: string, patch: Partial<{ name: string; sets: number; reps: number; weight: number }>) {
      await c.update(T.exercises, id, {
        name: patch.name === undefined ? undefined : c.need(patch.name),
        sets: patch.sets === undefined ? undefined : num(patch.sets, 1, 20),
        reps: patch.reps === undefined ? undefined : num(patch.reps, 0, 1000),
        weight: patch.weight === undefined ? undefined : num(patch.weight, 0, 2000),
      })
    },
    deleteExercise: (id: string) => c.db.batch([c.softDelete(T.exercises, 'id = ?', [id])], [T.exercises, T.routines]).then(() => undefined),

    setsFor: (sessionId: string) =>
      c.all<WorkoutSet>(`SELECT id,session_id,exercise_id,set_no,reps,weight,done_at FROM workout_sets WHERE session_id = ? AND deleted_at IS NULL ORDER BY done_at`, [sessionId]),
    async logSet(sessionId: string, exerciseId: string, reps: number, weight: number) {
      const n = await c.one<{ n: number }>(`SELECT COUNT(*) AS n FROM workout_sets WHERE session_id = ? AND exercise_id = ? AND deleted_at IS NULL`, [sessionId, exerciseId])
      return c.insert(T.sets, { session_id: sessionId, exercise_id: exerciseId, set_no: Number(n?.n ?? 0) + 1, reps: num(reps, 0, 1000), weight: num(weight, 0, 2000), done_at: c.clock() })
    },
    undoSet: (id: string) => c.db.batch([c.softDelete(T.sets, 'id = ?', [id])], [T.sets]).then(() => undefined),

    /** The last weight and reps logged for an exercise, to prefill the next set. */
    lastSet: (exerciseId: string) =>
      c.one<{ reps: number; weight: number }>(`SELECT reps, weight FROM workout_sets WHERE exercise_id = ? AND deleted_at IS NULL ORDER BY done_at DESC LIMIT 1`, [exerciseId]),
  }
  return api
}
