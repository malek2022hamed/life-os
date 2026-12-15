// The part of the data layer that talks to SQLite directly. It runs inside the Web Worker
// in the app, and directly in Node for tests, so it must not touch the DOM.
import type { Database } from '@sqlite.org/sqlite-wasm'
import { MIGRATIONS } from './migrations'
import type { Row, Stmt } from './types'

export function migrate(db: Database): number {
  db.exec('PRAGMA foreign_keys = ON;')
  const current = Number(db.selectValue('PRAGMA user_version') ?? 0)
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
    })
  }
  return MIGRATIONS.length
}

/** Runs every statement in one transaction; returns the rows of each. All or nothing. */
export function runBatch(db: Database, stmts: Stmt[]): Row[][] {
  return db.transaction(() =>
    stmts.map((s) => {
      return db.selectObjects(s.sql, s.params ?? []) as Row[]
    }),
  )
}
