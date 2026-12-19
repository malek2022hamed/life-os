/// <reference lib="webworker" />
// Data engine Web Worker: SQLite WASM stored in OPFS (opfs-sahpool VFS, no special headers needed).
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm'
import { migrate, runBatch } from './engine'
import type { Stmt, StorageMode } from './types'

type Req = { id: number; stmts: Stmt[] }
export type WorkerMsg =
  | { type: 'ready'; mode: StorageMode }
  | { type: 'fatal'; reason: 'locked' | 'failed'; message: string }
  | { type: 'result'; id: number; rows?: unknown[][]; error?: string }

const post = (m: WorkerMsg) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m)
let db: Database | null = null

async function init() {
  const sqlite3 = await sqlite3InitModule()
  const hasOpfs = typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory
  let mode: StorageMode = 'memory'
  if (hasOpfs) {
    // Right after a reload the page that just closed can still hold the files for a moment, so a
    // failed open is retried for about two seconds before it is reported as "open in another tab".
    let last: unknown = null
    // forceReinitIfPreviouslyFailed is supported at runtime but missing from the bundled types.
    const opts = { name: 'lifeos-sahpool', preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true }
    for (let i = 0; i < 8 && !db; i++) {
      try {
        const pool = await sqlite3.installOpfsSAHPoolVfs(opts)
        db = new pool.OpfsSAHPoolDb('/lifeos.sqlite3')
        mode = 'persistent'
      } catch (e) {
        last = e
        await new Promise((r) => setTimeout(r, 250))
      }
    }
    if (!db) {
      // Still held: almost always another open tab. Never fall back to memory here, or the user
      // would type into a database that vanishes.
      post({ type: 'fatal', reason: 'locked', message: String(last) })
      return
    }
  } else {
    db = new sqlite3.oo1.DB(':memory:')
  }
  migrate(db)
  post({ type: 'ready', mode })
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, stmts } = e.data
  if (!db) return post({ type: 'result', id, error: 'not ready' })
  try {
    post({ type: 'result', id, rows: runBatch(db, stmts) })
  } catch (err) {
    post({ type: 'result', id, error: err instanceof Error ? err.message : String(err) })
  }
}

init().catch((e) => post({ type: 'fatal', reason: 'failed', message: String(e) }))
