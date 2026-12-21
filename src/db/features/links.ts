// Links between anything: a project and the course it needs, a hobby and its world, two worlds…
// Also the descriptive "insights" (time by world) and the weekly review, which read across modules.
import { T, type Ctx } from '../core'
import { activeMs, type Session } from '../types'

export const NODE_TYPES = ['project', 'path', 'routine', 'hobby', 'media', 'world', 'space', 'task', 'note'] as const
export type NodeType = (typeof NODE_TYPES)[number]
/** Built-in spaces that have a planet but no row. */
export const SPACE_KEYS = ['projects', 'learning', 'fitness', 'hobbies', 'library', 'focus', 'calendar', 'insights', 'notes', 'tasks'] as const
export type SpaceKey = (typeof SPACE_KEYS)[number]
/** Which built-in space an item lives in when it is not inside a user world. */
export const SPACE_OF: Record<Exclude<NodeType, 'world' | 'space'>, SpaceKey> = {
  project: 'projects',
  path: 'learning',
  routine: 'fitness',
  hobby: 'hobbies',
  media: 'library',
  task: 'tasks',
  note: 'notes',
}

export interface Node {
  type: NodeType
  id: string
  title: string
  /** The user world it lives in; for a to-do, its planet key (a world id or 'projects'). */
  world_id: string | null
  /** Hobby template, media type or world style; for a to-do, its project's id. */
  extra: string | null
}
export interface LinkView extends Node {
  link_id: string
  note: string
}

const NODES_SQL = `
  SELECT 'project' AS type, id, title, world_id, status AS extra FROM projects WHERE deleted_at IS NULL
  UNION ALL SELECT 'path', id, title, world_id, status FROM paths WHERE deleted_at IS NULL
  UNION ALL SELECT 'routine', id, title, world_id, NULL FROM routines WHERE deleted_at IS NULL
  UNION ALL SELECT 'hobby', id, title, world_id, style FROM hobbies WHERE deleted_at IS NULL
  UNION ALL SELECT 'media', id, title, world_id, type FROM media WHERE deleted_at IS NULL
  UNION ALL SELECT 'world', id, title, NULL, style FROM worlds WHERE deleted_at IS NULL
  UNION ALL SELECT 'task', t.id, t.title, CASE WHEN t.project_id IS NULL THEN NULL ELSE COALESCE(p.world_id, 'projects') END, t.project_id
    FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.deleted_at IS NULL AND (t.project_id IS NULL OR p.deleted_at IS NULL)
  UNION ALL SELECT 'note', id, CASE WHEN title = '' THEN substr(body, 1, 80) ELSE title END, NULL, NULL FROM notes WHERE deleted_at IS NULL`

/** Statement that removes every link touching one node (used when the node is deleted). */
export const unlinkAll = (c: Ctx, type: NodeType, id: string) =>
  c.softDelete(T.links, '((a_type = ? AND a_id = ?) OR (b_type = ? AND b_id = ?))', [type, id, type, id])

const validNode = (type: string, id: string) => {
  if (!(NODE_TYPES as readonly string[]).includes(type)) throw new Error('bad node')
  if (type === 'space' && !(SPACE_KEYS as readonly string[]).includes(id)) throw new Error('bad space')
  if (!id) throw new Error('bad node')
}

export function links(c: Ctx) {
  const nodes = async () => {
    const list = await c.all<Node>(NODES_SQL)
    const map = new Map(list.map((n) => [`${n.type}:${n.id}`, n]))
    return { list, map }
  }
  const resolve = (map: Map<string, Node>, type: NodeType, id: string): Node | null =>
    type === 'space' ? { type, id, title: id, world_id: null, extra: null } : (map.get(`${type}:${id}`) ?? null)

  /** The planet (body key) a node belongs to: its user world, or its built-in space. */
  const bodyOf = (n: Node): string => (n.type === 'world' || n.type === 'space' ? n.id : (n.world_id ?? SPACE_OF[n.type]))

  const api = {
    allNodes: async () => (await nodes()).list,

    async linksOf(type: NodeType, id: string): Promise<LinkView[]> {
      const rows = await c.all<{ id: string; note: string; a_type: NodeType; a_id: string; b_type: NodeType; b_id: string }>(
        `SELECT id,note,a_type,a_id,b_type,b_id FROM links WHERE deleted_at IS NULL AND ((a_type = ? AND a_id = ?) OR (b_type = ? AND b_id = ?)) ORDER BY created_at`,
        [type, id, type, id],
      )
      const { map } = await nodes()
      const out: LinkView[] = []
      for (const r of rows) {
        const mine = r.a_type === type && r.a_id === id
        const n = resolve(map, mine ? r.b_type : r.a_type, mine ? r.b_id : r.a_id)
        if (n) out.push({ ...n, link_id: r.id, note: r.note })
      }
      return out
    },

    async addLink(aType: NodeType, aId: string, bType: NodeType, bId: string, note = '') {
      validNode(aType, aId)
      validNode(bType, bId)
      if (aType === bType && aId === bId) throw new Error('self link')
      const dup = await c.one<{ id: string }>(
        `SELECT id FROM links WHERE deleted_at IS NULL AND ((a_type=? AND a_id=? AND b_type=? AND b_id=?) OR (a_type=? AND a_id=? AND b_type=? AND b_id=?))`,
        [aType, aId, bType, bId, bType, bId, aType, aId],
      )
      if (dup) return dup.id
      return c.insert(T.links, { a_type: aType, a_id: aId, b_type: bType, b_id: bId, note: c.clean(note, 300) })
    },
    removeLink: (id: string) => c.db.batch([c.softDelete(T.links, 'id = ?', [id])], [T.links]).then(() => undefined),

    /** Connections between planets: every link between items of two different worlds/spaces. */
    async worldEdges() {
      const rows = await c.all<{ a_type: NodeType; a_id: string; b_type: NodeType; b_id: string }>(`SELECT a_type,a_id,b_type,b_id FROM links WHERE deleted_at IS NULL`)
      const { map } = await nodes()
      const edges = new Map<string, { a: string; b: string; n: number }>()
      for (const r of rows) {
        const a = resolve(map, r.a_type, r.a_id), b = resolve(map, r.b_type, r.b_id)
        if (!a || !b) continue
        const [x, y] = [bodyOf(a), bodyOf(b)].sort()
        if (x === y) continue
        const k = `${x}|${y}`
        const e = edges.get(k) ?? { a: x, b: y, n: 0 }
        e.n++
        edges.set(k, e)
      }
      return [...edges.values()]
    },

    /** Minutes and sessions per planet in a time range. Descriptive only: no scores. */
    async timeByBody(from: number, to: number) {
      const list = await c.all<Session & { hobby_id: string | null; media_id: string | null }>(
        `SELECT * FROM sessions WHERE deleted_at IS NULL AND ended_at IS NOT NULL AND started_at >= ? AND started_at < ?`,
        [from, to],
      )
      const { map } = await nodes()
      const w = (type: NodeType, id: string | null) => (id ? map.get(`${type}:${id}`)?.world_id : null)
      const by = new Map<string, { min: number; n: number }>()
      for (const s of list) {
        const body =
          (s.hobby_id && (w('hobby', s.hobby_id) ?? 'hobbies')) ||
          (s.media_id && (w('media', s.media_id) ?? 'library')) ||
          (s.project_id && (w('project', s.project_id) ?? 'projects')) ||
          (s.path_id && (w('path', s.path_id) ?? 'learning')) ||
          ((s.routine_id || s.kind === 'workout') && (w('routine', s.routine_id) ?? 'fitness')) ||
          'focus'
        const e = by.get(body) ?? { min: 0, n: 0 }
        e.min += activeMs(s) / 60000
        e.n++
        by.set(body, e)
      }
      const sessions = list.map((s) => ({ label: s.label, min: Math.round(activeMs(s) / 60000), hour: new Date(s.started_at).getHours(), day: new Date(s.started_at).getDay() }))
      return {
        bodies: [...by.entries()].map(([body, v]) => ({ body, min: Math.round(v.min), n: v.n })).sort((a, b) => b.min - a.min),
        sessions,
      }
    },

    getReview: (week: string) => c.one<{ id: string; week: string; went_well: string; stuck: string; next_main: string }>(
      `SELECT id,week,went_well,stuck,next_main FROM reviews WHERE week = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1`,
      [week],
    ),
    recentReviews: (limit = 8) =>
      c.all<{ id: string; week: string; went_well: string; stuck: string; next_main: string }>(
        `SELECT id,week,went_well,stuck,next_main FROM reviews WHERE deleted_at IS NULL ORDER BY week DESC LIMIT ?`,
        [limit],
      ),
    async saveReview(week: string, p: { went_well?: string; stuck?: string; next_main?: string }) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) throw new Error('bad week')
      const f = { went_well: p.went_well?.trim().slice(0, 4000), stuck: p.stuck?.trim().slice(0, 4000), next_main: p.next_main?.trim().slice(0, 1000) }
      const cur = await api.getReview(week)
      if (cur) await c.update(T.reviews, cur.id, f)
      else await c.insert(T.reviews, { week, went_well: f.went_well ?? '', stuck: f.stuck ?? '', next_main: f.next_main ?? '' })
    },
  }
  return api
}
