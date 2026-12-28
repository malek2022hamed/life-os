// Hobbies. Each hobby comes from a template (music, drawing, cooking…) that decides its sections
// and suggestions in the UI; the data layer only stores what the user chose to add.
import { T, type Ctx } from '../core'
import { unlinkAll } from './links'
import { minute } from './reminders'

export const HOBBY_TEMPLATES = [
  'music', 'drawing', 'reading', 'photography', 'cooking', 'gaming', 'writing',
  'language', 'running', 'gardening', 'chess', 'film', 'crafts', 'custom',
] as const
export type HobbyTemplate = (typeof HOBBY_TEMPLATES)[number]
export const ITEM_STATUSES = ['active', 'paused', 'idea', 'done'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export interface Hobby {
  id: string
  title: string
  template: HobbyTemplate
  style: string
  description: string
  status: ItemStatus
  days: string
  /** Reminder time on those days, in minutes from midnight. */
  at_min?: number | null
  weekly_min: number
  stopped_at: string
  world_id: string | null
  sort: number
  items: number
  done_items: number
  week_min: number
  last_at: number | null
}

export interface HobbyItem {
  id: string
  hobby_id: string
  section: string
  title: string
  note: string
  done_at: number | null
  sort: number
}

const DAYS_RE = /^([0-6](,[0-6])*)?$/
const SECTION_RE = /^[a-z]{2,20}$/

/** Local start of the current week (Saturday), as a timestamp. */
export function weekStart(now: number) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 1) % 7))
  return d.getTime()
}

export function hobbies(c: Ctx) {
  const sql = (where: string) => `SELECT h.id,h.title,h.template,h.style,h.description,h.status,h.days,h.at_min,h.weekly_min,h.stopped_at,h.world_id,h.sort,
      (SELECT COUNT(*) FROM hobby_items i WHERE i.hobby_id = h.id AND i.deleted_at IS NULL) AS items,
      (SELECT COUNT(*) FROM hobby_items i WHERE i.hobby_id = h.id AND i.deleted_at IS NULL AND i.done_at IS NOT NULL) AS done_items,
      (SELECT COALESCE(SUM(s.ended_at - s.started_at - s.paused_ms), 0) / 60000 FROM sessions s
        WHERE s.hobby_id = h.id AND s.deleted_at IS NULL AND s.ended_at IS NOT NULL AND s.started_at >= ?) AS week_min,
      (SELECT MAX(s.ended_at) FROM sessions s WHERE s.hobby_id = h.id AND s.deleted_at IS NULL) AS last_at
    FROM hobbies h WHERE h.deleted_at IS NULL ${where}`
  const days = (d: number[]) => {
    const v = [...new Set(d)].sort().join(',')
    if (!DAYS_RE.test(v)) throw new Error('bad days')
    return v
  }
  const fix = (h: Hobby | null) => (h ? { ...h, week_min: Math.round(Number(h.week_min)) } : h)

  return {
    listHobbies: async () =>
      (await c.all<Hobby>(`${sql('')} ORDER BY CASE h.status WHEN 'active' THEN 0 WHEN 'idea' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END, h.sort`, [weekStart(c.clock())])).map(
        (h) => fix(h)!,
      ),
    getHobby: async (id: string) => fix(await c.one<Hobby>(`${sql('AND h.id = ?')}`, [weekStart(c.clock()), id])),
    hobbiesIn: async (worldId: string) => (await c.all<Hobby>(`${sql('AND h.world_id = ?')} ORDER BY h.sort`, [weekStart(c.clock()), worldId])).map((h) => fix(h)!),

    async createHobby(input: { title: string; template: HobbyTemplate; style: string; description?: string; days?: number[]; weekly_min?: number; world_id?: string | null }) {
      if (!(HOBBY_TEMPLATES as readonly string[]).includes(input.template)) throw new Error('bad template')
      return c.insert(
        T.hobbies,
        {
          title: c.need(input.title),
          template: input.template,
          style: c.clean(input.style, 20),
          description: (input.description ?? '').trim().slice(0, 2000),
          days: days(input.days ?? []),
          weekly_min: Math.max(0, Math.round(input.weekly_min ?? 0)),
          world_id: input.world_id ?? null,
          sort: c.clock(),
        },
        input.world_id ? [T.worlds] : [],
      )
    },
    async updateHobby(id: string, p: Partial<{ title: string; style: string; description: string; status: ItemStatus; days: number[]; at_min: number | null; weekly_min: number; stopped_at: string }>) {
      if (p.status && !(ITEM_STATUSES as readonly string[]).includes(p.status)) throw new Error('bad status')
      if (p.weekly_min !== undefined && (!Number.isFinite(p.weekly_min) || p.weekly_min < 0)) throw new Error('bad minutes')
      await c.update(T.hobbies, id, {
        title: p.title === undefined ? undefined : c.need(p.title),
        style: p.style === undefined ? undefined : c.clean(p.style, 20),
        description: p.description?.trim().slice(0, 2000),
        status: p.status,
        days: p.days === undefined ? undefined : days(p.days),
        at_min: p.at_min === undefined ? undefined : minute(p.at_min),
        weekly_min: p.weekly_min === undefined ? undefined : Math.round(p.weekly_min),
        stopped_at: p.stopped_at === undefined ? undefined : c.clean(p.stopped_at, 2000),
      })
    },
    deleteHobby: (id: string) =>
      c.db
        .batch(
          [
            c.softDelete(T.hobbyItems, 'hobby_id = ?', [id]),
            c.softDelete(T.entries, "owner_type = 'hobby' AND owner_id = ?", [id]),
            unlinkAll(c, 'hobby', id),
            c.softDelete(T.hobbies, 'id = ?', [id]),
          ],
          [T.hobbies, T.hobbyItems, T.entries, T.links],
        )
        .then(() => undefined),

    listHobbyItems: (hobbyId: string) =>
      c.all<HobbyItem>(
        `SELECT id,hobby_id,section,title,note,done_at,sort FROM hobby_items WHERE hobby_id = ? AND deleted_at IS NULL ORDER BY (done_at IS NOT NULL), sort, created_at`,
        [hobbyId],
      ),
    async addHobbyItem(hobbyId: string, section: string, title: string, note = '') {
      if (!SECTION_RE.test(section)) throw new Error('bad section')
      return c.insert(T.hobbyItems, { hobby_id: hobbyId, section, title: c.need(title), note: note.trim().slice(0, 2000), sort: c.clock() }, [T.hobbies])
    },
    updateHobbyItem: async (id: string, p: { title?: string; note?: string }) =>
      c.update(T.hobbyItems, id, { title: p.title === undefined ? undefined : c.need(p.title), note: p.note?.trim().slice(0, 2000) }),
    setHobbyItemDone: (id: string, done: boolean) => c.update(T.hobbyItems, id, { done_at: done ? c.clock() : null }, [T.hobbies]),
    deleteHobbyItem: (id: string) => c.db.batch([c.softDelete(T.hobbyItems, 'id = ?', [id])], [T.hobbyItems, T.hobbies]).then(() => undefined),

    /**
     * Logs time done without the timer (e.g. "played 30 minutes this morning").
     * Stored as a finished focus session, so it counts everywhere sessions count.
     */
    async logTime(input: { minutes: number; label: string; note?: string; at?: number; hobby_id?: string; media_id?: string; project_id?: string; path_id?: string }) {
      const m = Math.round(input.minutes)
      if (!Number.isFinite(m) || m < 1 || m > 24 * 60) throw new Error('bad minutes')
      const end = input.at ?? c.clock()
      return c.insert(
        T.sessions,
        {
          kind: 'focus',
          label: c.clean(input.label, 200),
          note: c.clean(input.note ?? '', 2000),
          started_at: end - m * 60000,
          ended_at: end,
          paused_ms: 0,
          hobby_id: input.hobby_id ?? null,
          media_id: input.media_id ?? null,
          project_id: input.project_id ?? null,
          path_id: input.path_id ?? null,
        },
        [T.hobbies, T.media],
      )
    },
    sessionsFor: (field: 'hobby_id' | 'media_id' | 'project_id' | 'path_id' | 'routine_id', id: string, limit = 20) =>
      c.all<{ id: string; label: string; note: string; started_at: number; ended_at: number; paused_ms: number; kind: string }>(
        `SELECT id,label,note,started_at,ended_at,paused_ms,kind FROM sessions WHERE ${field} = ? AND deleted_at IS NULL AND ended_at IS NOT NULL ORDER BY started_at DESC LIMIT ?`,
        [id, limit],
      ),
  }
}
