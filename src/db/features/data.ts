// Export, import and sync-merge of everything the user owns.
import { LOCAL_TABLES, SYNC_TABLES, T, type Ctx } from '../core'
import { MIGRATIONS } from '../migrations'
import type { Param, Row, Stmt } from '../types'

export interface ExportFile {
  app: 'life-os'
  schema: number
  exported_at: string
  tables: Record<string, Row[]>
}

const ALL_TABLES = [...SYNC_TABLES, ...LOCAL_TABLES, T.meta]
/** What Drive sync uploads: everything but attachments. */
const SYNC_EXPORT = [...SYNC_TABLES, T.meta]

export function data(c: Ctx) {
  const colCache = new Map<string, string[]>()
  async function columns(table: string) {
    if (!colCache.has(table)) colCache.set(table, (await c.all<{ name: string }>(`PRAGMA table_info(${table})`)).map((r) => r.name))
    return colCache.get(table)!
  }

  /** Accepts the current format and the v0.1 format (projects/tasks/meta at the top level). */
  function readFile(file: unknown): Record<string, Row[]> {
    const f = file as Partial<ExportFile> & Record<string, unknown>
    if (!f || f.app !== 'life-os') throw new Error('not a NOUS export')
    if (typeof f.schema !== 'number' || f.schema > MIGRATIONS.length) throw new Error('export is from a newer version')
    const tables = (f.tables ?? { projects: f.projects, tasks: f.tasks, meta: f.meta }) as Record<string, unknown>
    const out: Record<string, Row[]> = {}
    for (const [k, v] of Object.entries(tables)) {
      if (v === undefined) continue
      if (!(ALL_TABLES as readonly string[]).includes(k) || !Array.isArray(v)) throw new Error(`bad table ${k}`)
      out[k] = v as Row[]
    }
    return out
  }

  async function rowsToStmts(table: string, rows: Row[], merge: boolean): Promise<Stmt[]> {
    const cols = await columns(table)
    return rows.map((r) => {
      if (!r || typeof r !== 'object') throw new Error('bad row')
      const keys = cols.filter((k) => k in r)
      const params = keys.map((k) => {
        const v = r[k]
        if (v !== null && typeof v !== 'string' && typeof v !== 'number') throw new Error('bad value')
        return v as Param
      })
      let sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
      if (merge) {
        const set = keys.filter((k) => k !== 'id').map((k) => `${k} = excluded.${k}`)
        sql += ` ON CONFLICT(id) DO UPDATE SET ${set.join(', ')} WHERE excluded.updated_at > ${table}.updated_at`
      }
      return { sql, params }
    })
  }

  const api = {
    async counts() {
      const r = await c.one<Record<string, number>>(
        `SELECT ${['projects', 'tasks', 'paths', 'routines', 'blocks', 'sessions', 'worlds', 'hobbies', 'media', 'links', 'notes'].map((t) => `(SELECT COUNT(*) FROM ${t} WHERE deleted_at IS NULL) AS ${t}`).join(', ')}`,
      )
      return {
        projects: Number(r?.projects ?? 0),
        tasks: Number(r?.tasks ?? 0),
        paths: Number(r?.paths ?? 0),
        routines: Number(r?.routines ?? 0),
        blocks: Number(r?.blocks ?? 0),
        sessions: Number(r?.sessions ?? 0),
        worlds: Number(r?.worlds ?? 0),
        hobbies: Number(r?.hobbies ?? 0),
        media: Number(r?.media ?? 0),
        links: Number(r?.links ?? 0),
        notes: Number(r?.notes ?? 0),
      }
    },

    /** Everything, for a backup file. `forSync` leaves attachments out (Drive sync stays small). */
    async exportAll(opts: { forSync?: boolean } = {}): Promise<ExportFile> {
      const list = opts.forSync ? SYNC_EXPORT : ALL_TABLES
      const res = await c.db.batch(list.map((t) => ({ sql: `SELECT * FROM ${t}` })))
      return {
        app: 'life-os',
        schema: MIGRATIONS.length,
        exported_at: new Date(c.clock()).toISOString(),
        tables: Object.fromEntries(list.map((t, i) => [t, res[i]])),
      }
    },

    /** Replaces everything with the file's contents. One transaction: a bad row changes nothing. */
    async importAll(file: unknown) {
      const tables = readFile(file)
      const stmts: Stmt[] = [...ALL_TABLES].reverse().map((t) => ({ sql: `DELETE FROM ${t}` }))
      for (const t of ALL_TABLES) if (tables[t]) stmts.push(...(await rowsToStmts(t, tables[t], false)))
      await c.db.batch(stmts, [...ALL_TABLES])
    },

    /**
     * Sync merge: adds rows we don't have and replaces rows where the other copy is newer
     * (row-level last-writer-wins by HLC). Deletions travel as soft deletes. Meta stays local.
     */
    async mergeAll(file: unknown) {
      const tables = readFile(file)
      const stmts: Stmt[] = []
      for (const t of SYNC_TABLES) if (tables[t]) stmts.push(...(await rowsToStmts(t, tables[t], true)))
      if (stmts.length) await c.db.batch(stmts, [...SYNC_TABLES])
      return stmts.length
    },
  }
  return api
}
