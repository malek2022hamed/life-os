import { T, type Ctx } from '../core'
import type { Block } from '../types'
import { remindBefore } from './reminders'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

export function calendar(c: Ctx) {
  const tz = () => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone
    } catch {
      return ''
    }
  }
  const check = (day: string, start: number, dur: number) => {
    if (!DAY_RE.test(day)) throw new Error('bad day')
    if (!Number.isInteger(start) || start < 0 || start > 1439) throw new Error('bad start')
    if (!Number.isInteger(dur) || dur < 5 || dur > 1440) throw new Error('bad duration')
  }

  return {
    blocksOn: (day: string) => c.all<Block>(`SELECT id,title,day,start_min,dur_min,task_id,done_at,remind FROM blocks WHERE day = ? AND deleted_at IS NULL ORDER BY start_min`, [day]),

    blocksBetween: (from: string, to: string) =>
      c.all<Block>(`SELECT id,title,day,start_min,dur_min,task_id,done_at,remind FROM blocks WHERE day >= ? AND day <= ? AND deleted_at IS NULL ORDER BY day, start_min`, [from, to]),

    async createBlock(input: { title: string; day: string; start_min: number; dur_min: number; task_id?: string | null; remind?: number | null }) {
      check(input.day, input.start_min, input.dur_min)
      return c.insert(T.blocks, { title: c.need(input.title), day: input.day, start_min: input.start_min, dur_min: input.dur_min, task_id: input.task_id ?? null, remind: remindBefore(input.remind ?? null), tz: tz() })
    },

    /** Moving or resizing updates the same record; it never creates a new one. */
    async updateBlock(id: string, patch: Partial<{ title: string; day: string; start_min: number; dur_min: number; done: boolean; remind: number | null }>) {
      const cur = await c.one<Block>(`SELECT * FROM blocks WHERE id = ?`, [id])
      if (!cur) return
      check(patch.day ?? cur.day, patch.start_min ?? cur.start_min, patch.dur_min ?? cur.dur_min)
      await c.update(T.blocks, id, {
        title: patch.title === undefined ? undefined : c.need(patch.title),
        day: patch.day,
        start_min: patch.start_min,
        dur_min: patch.dur_min,
        remind: patch.remind === undefined ? undefined : remindBefore(patch.remind),
        done_at: patch.done === undefined ? undefined : patch.done ? c.clock() : null,
      })
    },

    deleteBlock: (id: string) => c.db.batch([c.softDelete(T.blocks, 'id = ?', [id])], [T.blocks]).then(() => undefined),
  }
}
