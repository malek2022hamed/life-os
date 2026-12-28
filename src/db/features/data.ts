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

/**
 * The version written in files. It is what a device needs to open them, not the newest migration:
 * 8 only added columns, which older versions skip, so a phone that isn't updated yet keeps syncing.
 * Raise it when a new table is added or a column changes its meaning.
 */
const FILE_SCHEMA = 7

/** What this device remembers about the copy in Drive (sync/drive.ts). Kept in the database, so it can never outlive the data. */
export interface SyncState {
  /** The Google account it belongs to. */
  who: string
  /** The file, and the fingerprint of its content when we last read or wrote it. */
  id: string
  md5: string
  /** The newest change made on this device that the file has. */
  mark: string
  /** When everything was last compared, row by row. */
  full: number
}
const SYNC_KEY = 'drive_sync'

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
        schema: FILE_SCHEMA,
        exported_at: new Date(c.clock()).toISOString(),
        tables: Object.fromEntries(list.map((t, i) => [t, t === T.meta ? res[i].filter((r) => r.key !== SYNC_KEY) : res[i]])),
      }
    },

    /** Replaces everything with the file's contents. One transaction: a bad row changes nothing. */
    async importAll(file: unknown) {
      const tables = readFile(file)
      const stmts: Stmt[] = [...ALL_TABLES].reverse().map((t) => ({ sql: `DELETE FROM ${t}` }))
      for (const t of ALL_TABLES) if (tables[t]) stmts.push(...(await rowsToStmts(t, tables[t], false)))
      // the next sync compares everything again
      stmts.push({ sql: `DELETE FROM ${T.meta} WHERE key = ?`, params: [SYNC_KEY] })
      await c.db.batch(stmts, [...ALL_TABLES])
    },

    /**
     * Sync merge: adds rows we don't have and replaces rows where the other copy is newer (row-level
     * last-writer-wins by HLC). Deletions travel as soft deletes; meta stays local. Only rows that are
     * news are written, so the screen redraws only what changed. `ahead` says whether this device has something the file lacks:
     * only then is there anything to upload (two devices never keep answering each other).
     */
    async reconcile(file: unknown): Promise<{ applied: number; ahead: boolean }> {
      const tables = readFile(file)
      const local = await c.db.batch(SYNC_TABLES.map((t) => ({ sql: `SELECT id, updated_at FROM ${t}` })))
      const stmts: Stmt[] = []
      const touched: string[] = []
      let ahead = false
      let newest = ''
      for (const [i, t] of SYNC_TABLES.entries()) {
        const theirs = tables[t] ?? []
        const ours = new Map(local[i].map((r) => [r.id as string, String(r.updated_at)]))
        const seen = new Map(theirs.map((r) => [r?.id as string, String(r?.updated_at)]))
        const news = theirs.filter((r) => {
          const mine = ours.get(r?.id as string)
          return mine === undefined || String(r.updated_at) > mine
        })
        for (const stamp of seen.values()) if (stamp > newest) newest = stamp
        if (news.length) {
          stmts.push(...(await rowsToStmts(t, news, true)))
          touched.push(t)
        }
        ahead ||= [...ours].some(([id, stamp]) => stamp > (seen.get(id) ?? ''))
        // Written by an older version, without a column we keep something in: put it back.
        if (!ahead && theirs.length) {
          for (const col of await columns(t)) {
            if (col in theirs[0]) continue
            ahead ||= !!(await c.one(`SELECT 1 AS x FROM ${t} WHERE ${col} IS NOT NULL LIMIT 1`))
          }
        }
      }
      if (stmts.length) await c.db.batch(stmts, touched)
      if (newest) c.hlc.observe(newest)
      return { applied: stmts.length, ahead }
    },

    /** The stamp of the newest change made on this device ('' when there is none). */
    async ownMark(): Promise<string> {
      const r = await c.one<{ m: string | null }>(
        `SELECT MAX(m) AS m FROM (${SYNC_TABLES.map((t) => `SELECT MAX(updated_at) AS m FROM ${t} WHERE device_id = ?`).join(' UNION ALL ')})`,
        SYNC_TABLES.map(() => c.deviceId),
      )
      return r?.m ?? ''
    },

    async getSyncState(): Promise<SyncState | null> {
      const r = await c.one<{ value: string }>(`SELECT value FROM ${T.meta} WHERE key = ?`, [SYNC_KEY])
      return r ? (JSON.parse(r.value) as SyncState) : null
    },
    /** Written without announcing a change: nothing on screen shows it. */
    setSyncState: (s: SyncState) =>
      c.db.batch([{ sql: `INSERT INTO ${T.meta} (key,value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, params: [SYNC_KEY, JSON.stringify(s)] }]).then(() => undefined),
  }
  return api
}
