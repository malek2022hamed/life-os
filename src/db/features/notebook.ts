// The Notes section: folders (nested), rich notes and their attachments. A note's content is the
// editor's JSON (`doc`); `body` keeps its plain text for previews, search and the Today page.
// Attachments live in `files` (base64), on this device only: backups and the Export Center take
// them, Drive sync does not.
import { T, type Ctx } from '../core'
import { unlinkAll } from './links'

export interface Folder {
  id: string
  parent_id: string | null
  title: string
  sort: number
}

export interface NoteRow {
  id: string
  title: string
  body: string
  folder_id: string | null
  priority: number
  home: number
  pinned: number
  created_at: number
  edited_at: number
}

export interface NoteFull extends NoteRow {
  doc: string
}

export interface FileMeta {
  id: string
  note_id: string | null
  name: string
  mime: string
  size: number
}

/** Largest attachment kept (after images are shrunk): 15 MB. */
export const MAX_FILE = 15 * 1024 * 1024
/** Largest note content (editor JSON, without attachments): 4 MB. */
const MAX_DOC = 4 * 1024 * 1024

const ROW = 'id,title,body,folder_id,priority,home,pinned,created_at,edited_at'
export type NoteSort = 'edited' | 'created' | 'title'
const ORDER: Record<NoteSort, string> = { edited: 'edited_at DESC', created: 'created_at DESC', title: 'title COLLATE NOCASE, edited_at DESC' }

/** Every folder under `id` (not including it), from a flat list. */
export function descendants(all: Folder[], id: string): string[] {
  const out: string[] = []
  const walk = (p: string) => {
    for (const f of all) if (f.parent_id === p) (out.push(f.id), walk(f.id))
  }
  walk(id)
  return out
}

export function notebook(c: Ctx) {
  const now = () => c.clock()
  const api = {
    listFolders: () => c.all<Folder>(`SELECT id,parent_id,title,sort FROM folders WHERE deleted_at IS NULL ORDER BY sort, title COLLATE NOCASE`),

    async createFolder(title: string, parent_id: string | null = null) {
      return c.insert(T.folders, { title: c.need(title).slice(0, 120), parent_id, sort: now() })
    },
    renameFolder: (id: string, title: string) => c.update(T.folders, id, { title: c.need(title).slice(0, 120) }),

    /** Moves a folder under another one (null = top level). Refuses to move it inside itself. */
    async moveFolder(id: string, parent_id: string | null) {
      if (parent_id === id) throw new Error('a folder cannot go inside itself')
      if (parent_id && descendants(await api.listFolders(), id).includes(parent_id)) throw new Error('a folder cannot go inside itself')
      await c.update(T.folders, id, { parent_id })
    },

    /** Deletes a folder, its sub-folders and their notes (to Recently deleted). */
    async deleteFolder(id: string) {
      const ids = [id, ...descendants(await api.listFolders(), id)]
      const q = ids.map(() => '?').join(',')
      await c.db.batch([c.softDelete(T.folders, `id IN (${q})`, ids), c.softDelete(T.notes, `folder_id IN (${q})`, ids)], [T.folders, T.notes])
    },

    /** Notes in a folder (null = not in any folder), or every note with 'all'. */
    notesIn: (folder: string | null | 'all', sort: NoteSort = 'edited') =>
      folder === 'all'
        ? c.all<NoteRow>(`SELECT ${ROW} FROM notes WHERE deleted_at IS NULL ORDER BY pinned DESC, ${ORDER[sort]}`)
        : folder === null
          ? c.all<NoteRow>(`SELECT ${ROW} FROM notes WHERE deleted_at IS NULL AND folder_id IS NULL ORDER BY pinned DESC, ${ORDER[sort]}`)
          : c.all<NoteRow>(`SELECT ${ROW} FROM notes WHERE deleted_at IS NULL AND folder_id = ? ORDER BY pinned DESC, ${ORDER[sort]}`, [folder]),

    /** How many notes each folder holds directly (key '' = no folder). */
    async folderCounts(): Promise<Record<string, number>> {
      const rows = await c.all<{ f: string | null; n: number }>(`SELECT folder_id AS f, COUNT(*) AS n FROM notes WHERE deleted_at IS NULL GROUP BY folder_id`)
      return Object.fromEntries(rows.map((r) => [r.f ?? '', Number(r.n)]))
    },

    searchNotes: (q: string) => {
      const like = `%${q.trim().replace(/[\\%_]/g, (m) => '\\' + m)}%`
      return c.all<NoteRow>(`SELECT ${ROW} FROM notes WHERE deleted_at IS NULL AND (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\') ORDER BY edited_at DESC LIMIT 200`, [like, like])
    },

    noteFull: (id: string) => c.one<NoteFull>(`SELECT ${ROW},doc FROM notes WHERE id = ? AND deleted_at IS NULL`, [id]),

    /** A new empty note (the editor fills it). */
    newNote: (folder_id: string | null, title = '') => c.insert(T.notes, { title: c.clean(title, 300), body: '', doc: '', folder_id, sort: now(), edited_at: now() }),

    /** Saves what the editor holds. `body` is the note's plain text. */
    async saveNote(id: string, p: { title: string; doc: string; body: string }) {
      if (p.doc.length > MAX_DOC) throw new Error('note too large')
      await c.update(T.notes, id, { title: c.clean(p.title, 300), doc: p.doc, body: p.body.trim().slice(0, 200000), edited_at: now() })
    },

    moveNote: (id: string, folder_id: string | null) => c.update(T.notes, id, { folder_id }),
    pinNote: (id: string, pinned: boolean) => c.update(T.notes, id, { pinned: pinned ? 1 : 0 }),

    /** Drops a note that was opened and left empty (no title, text or attachments). */
    async dropIfEmpty(id: string) {
      const n = await api.noteFull(id)
      if (!n || n.title.trim() || n.body.trim()) return false
      const f = await c.one<{ n: number }>(`SELECT COUNT(*) AS n FROM files WHERE note_id = ? AND deleted_at IS NULL`, [id])
      if (Number(f?.n ?? 0) > 0) return false
      await c.db.batch([c.softDelete(T.notes, 'id = ?', [id]), unlinkAll(c, 'note', id)], [T.notes, T.links])
      return true
    },

    /** Recently deleted notes (the last 30 days). */
    trash: () =>
      c.all<NoteRow & { deleted_at: number }>(`SELECT ${ROW},deleted_at FROM notes WHERE deleted_at IS NOT NULL AND deleted_at > ? ORDER BY deleted_at DESC LIMIT 300`, [now() - 30 * 86400000]),

    /** Brings a note back; it goes to the top level if its folder is gone. */
    async restoreNote(id: string) {
      const n = await c.one<{ folder_id: string | null }>(`SELECT folder_id FROM notes WHERE id = ?`, [id])
      if (!n) return
      const folderAlive = n.folder_id ? await c.one(`SELECT id FROM folders WHERE id = ? AND deleted_at IS NULL`, [n.folder_id]) : null
      await c.update(T.notes, id, { deleted_at: null, folder_id: folderAlive ? n.folder_id : null })
    },

    // ---- attachments ----
    async addFile(note_id: string, f: { name: string; mime: string; size: number; data: string }) {
      if (f.size > MAX_FILE) throw new Error('file too large')
      return c.insert(T.files, { note_id, name: c.clean(f.name, 200) || 'file', mime: c.clean(f.mime, 100), size: f.size, data: f.data })
    },
    filesOf: (note_id: string) => c.all<FileMeta>(`SELECT id,note_id,name,mime,size FROM files WHERE note_id = ? AND deleted_at IS NULL ORDER BY created_at`, [note_id]),
    fileData: (id: string) => c.one<FileMeta & { data: string }>(`SELECT id,note_id,name,mime,size,data FROM files WHERE id = ?`, [id]),
    deleteFile: (id: string) => c.db.batch([c.softDelete(T.files, 'id = ?', [id])], [T.files]).then(() => undefined),
  }
  return api
}
