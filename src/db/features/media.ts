// The library: books, courses, videos, articles, podcasts, films, series and games, with progress.
import { T, type Ctx } from '../core'
import { safeUrl } from './entries'
import { unlinkAll } from './links'

export const MEDIA_TYPES = ['book', 'course', 'video', 'article', 'podcast', 'film', 'series', 'game', 'other'] as const
export type MediaType = (typeof MEDIA_TYPES)[number]
export const MEDIA_STATUSES = ['queued', 'active', 'done', 'dropped'] as const
export type MediaStatus = (typeof MEDIA_STATUSES)[number]

export interface Media {
  id: string
  title: string
  type: MediaType
  creator: string
  url: string
  status: MediaStatus
  cur: number
  total: number
  unit: string
  started_on: string | null
  finished_on: string | null
  world_id: string | null
  sort: number
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const localDay = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function media(c: Ctx) {
  const COLS = 'id,title,type,creator,url,status,cur,total,unit,started_on,finished_on,world_id,sort'
  const num = (n: number) => {
    if (!Number.isFinite(n) || n < 0 || n > 1e6) throw new Error('bad number')
    return n
  }
  const api = {
    listMedia: () =>
      c.all<Media>(`SELECT ${COLS} FROM media WHERE deleted_at IS NULL ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'queued' THEN 1 WHEN 'done' THEN 2 ELSE 3 END, sort DESC`),
    getMedia: (id: string) => c.one<Media>(`SELECT ${COLS} FROM media WHERE id = ? AND deleted_at IS NULL`, [id]),
    mediaIn: (worldId: string) => c.all<Media>(`SELECT ${COLS} FROM media WHERE world_id = ? AND deleted_at IS NULL ORDER BY sort DESC`, [worldId]),

    async createMedia(i: { title: string; type: MediaType; creator?: string; url?: string; total?: number; unit?: string; status?: MediaStatus; world_id?: string | null }) {
      if (!(MEDIA_TYPES as readonly string[]).includes(i.type)) throw new Error('bad type')
      const status = i.status ?? 'queued'
      if (!(MEDIA_STATUSES as readonly string[]).includes(status)) throw new Error('bad status')
      return c.insert(
        T.media,
        {
          title: c.need(i.title),
          type: i.type,
          creator: c.clean(i.creator ?? '', 200),
          url: safeUrl(i.url ?? ''),
          total: num(i.total ?? 0),
          unit: c.clean(i.unit ?? '', 30),
          status,
          started_on: status === 'active' ? localDay(c.clock()) : null,
          world_id: i.world_id ?? null,
          sort: c.clock(),
        },
        i.world_id ? [T.worlds] : [],
      )
    },
    async updateMedia(id: string, p: Partial<{ title: string; type: MediaType; creator: string; url: string; total: number; unit: string; status: MediaStatus; started_on: string | null; finished_on: string | null }>) {
      if (p.type && !(MEDIA_TYPES as readonly string[]).includes(p.type)) throw new Error('bad type')
      if (p.status && !(MEDIA_STATUSES as readonly string[]).includes(p.status)) throw new Error('bad status')
      for (const d of [p.started_on, p.finished_on]) if (d && !DAY_RE.test(d)) throw new Error('bad date')
      const cur = await api.getMedia(id)
      if (!cur) return
      const today = localDay(c.clock())
      await c.update(T.media, id, {
        title: p.title === undefined ? undefined : c.need(p.title),
        type: p.type,
        creator: p.creator === undefined ? undefined : c.clean(p.creator, 200),
        url: p.url === undefined ? undefined : safeUrl(p.url),
        total: p.total === undefined ? undefined : num(p.total),
        unit: p.unit === undefined ? undefined : c.clean(p.unit, 30),
        status: p.status,
        // Dates follow the status unless the user set them.
        started_on: p.started_on !== undefined ? p.started_on : p.status === 'active' && !cur.started_on ? today : undefined,
        finished_on: p.finished_on !== undefined ? p.finished_on : p.status === 'done' && !cur.finished_on ? today : p.status && p.status !== 'done' ? null : undefined,
      })
    },
    /** Sets progress. Starting moves it to "in progress"; reaching the total marks it finished. */
    async setProgress(id: string, value: number) {
      const m = await api.getMedia(id)
      if (!m) return
      const v = m.total > 0 ? Math.min(num(value), m.total) : num(value)
      const status: MediaStatus = m.total > 0 && v >= m.total ? 'done' : v > 0 && m.status === 'queued' ? 'active' : m.status === 'done' && v < m.total ? 'active' : m.status
      await c.update(T.media, id, { cur: v })
      if (status !== m.status) await api.updateMedia(id, { status })
    },
    deleteMedia: (id: string) =>
      c.db
        .batch([c.softDelete(T.entries, "owner_type = 'media' AND owner_id = ?", [id]), unlinkAll(c, 'media', id), c.softDelete(T.media, 'id = ?', [id])], [T.media, T.entries, T.links])
        .then(() => undefined),
  }
  return api
}
