// In-process SQLite (no worker, no OPFS). Used by tests; the real schema and SQL run unchanged.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { ChangeBus } from './client'
import { migrate, runBatch } from './engine'
import type { Db } from './types'

export async function openMemoryDb(): Promise<Db> {
  const sqlite3 = await sqlite3InitModule()
  const db = new sqlite3.oo1.DB(':memory:')
  migrate(db)
  const bus = new ChangeBus()
  return {
    mode: 'memory',
    onChange: (fn) => bus.on(fn),
    async batch(stmts, tables) {
      const rows = runBatch(db, stmts)
      if (tables?.length) bus.emit(tables)
      return rows
    },
  }
}
