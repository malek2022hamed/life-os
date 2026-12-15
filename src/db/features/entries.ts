// Details attached to a project, a learning path or a world: notes, links, resources, ideas, milestones.
import { T, type Ctx } from '../core'

export type OwnerType = 'project' | 'path' | 'world' | 'hobby' | 'media' | 'routine'
export type EntryKind = 'note' | 'link' | 'resource' | 'idea' | 'milestone'
export const ENTRY_KINDS: EntryKind[] = ['milestone', 'note', 'link', 'resource', 'idea']
export const RESOURCE_TYPES = ['book', 'course', 'video', 'article', 'tool', 'file', 'person'] as const
export type ResourceType = (typeof RESOURCE_TYPES)[number]

export interface Entry {
  id: string
  owner_type: OwnerType
  owner_id: string
  kind: EntryKind
  subtype: string
  title: string
  body: string
  url: string
  due_date: string | null
  done_at: number | null
  pinned: number
  sort: number
  created_at: number
}

export type EntryInput = Partial<Pick<Entry, 'subtype' | 'title' | 'body' | 'url' | 'due_date'>> & { pinned?: boolean }

/** Only web links, obsidian:// notes and mail links are allowed: never javascript: or data:. */
export function safeUrl(u: string) {
  const v = u.trim()
  if (!v) return ''
  if (/^(https?:\/\/|obsidian:\/\/|mailto:)/i.test(v)) return v.slice(0, 2000)
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)) return `https://${v}`.slice(0, 2000) // "example.com/x"
  throw new Error('bad link')
}

export function entries(c: Ctx) {
  const check = (kind: EntryKind, i: EntryInput) => {
    const url = i.url === undefined ? undefined : safeUrl(i.url)
    const title = i.title === undefined ? undefined : c.clean(i.title, 300)
    const body = i.body === undefined ? undefined : i.body.trim().slice(0, 20000)
    if (i.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(i.due_date)) throw new Error('bad date')
    if (i.subtype && kind === 'resource' && !(RESOURCE_TYPES as readonly string[]).includes(i.subtype)) throw new Error('bad type')
    return { url, title, body }
  }
  return {
    listEntries: (ownerType: OwnerType, ownerId: string) =>
      c.all<Entry>(
        `SELECT id,owner_type,owner_id,kind,subtype,title,body,url,due_date,done_at,pinned,sort,created_at FROM entries
         WHERE owner_type = ? AND owner_id = ? AND deleted_at IS NULL
         ORDER BY pinned DESC, CASE WHEN kind = 'milestone' THEN COALESCE(due_date, '9999') END, sort DESC`,
        [ownerType, ownerId],
      ),

    async addEntry(ownerType: OwnerType, ownerId: string, kind: EntryKind, input: EntryInput) {
      const v = check(kind, input)
      if (!v.title && !v.body && !v.url) throw new Error('empty entry')
      return c.insert(T.entries, {
        owner_type: ownerType,
        owner_id: ownerId,
        kind,
        subtype: input.subtype ?? '',
        title: v.title ?? '',
        body: v.body ?? '',
        url: v.url ?? '',
        due_date: input.due_date || null,
        pinned: input.pinned ? 1 : 0,
        sort: c.clock(),
      })
    },

    async updateEntry(id: string, kind: EntryKind, input: EntryInput) {
      const v = check(kind, input)
      await c.update(T.entries, id, {
        title: v.title,
        body: v.body,
        url: v.url,
        subtype: input.subtype,
        due_date: input.due_date === undefined ? undefined : input.due_date || null,
        pinned: input.pinned === undefined ? undefined : input.pinned ? 1 : 0,
      })
    },
    setEntryDone: (id: string, done: boolean) => c.update(T.entries, id, { done_at: done ? c.clock() : null }),
    deleteEntry: (id: string) => c.db.batch([c.softDelete(T.entries, 'id = ?', [id])], [T.entries]).then(() => undefined),
  }
}
