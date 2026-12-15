import type { Db, Row, Stmt, StorageMode } from './types'
import type { WorkerMsg } from './worker'

/** Shared change notifications so live queries refresh after writes. */
export class ChangeBus {
  private fns = new Set<(t: string[]) => void>()
  on(fn: (t: string[]) => void) {
    this.fns.add(fn)
    return () => void this.fns.delete(fn)
  }
  emit(tables: string[]) {
    this.fns.forEach((f) => f(tables))
  }
}

export type OpenResult = { ok: true; db: Db } | { ok: false; reason: 'locked' | 'failed'; message: string }

/** Starts the data worker and resolves once the database is open and migrated. */
export function openWorkerDb(): Promise<OpenResult> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const bus = new ChangeBus()
  const pending = new Map<number, { res: (r: Row[][]) => void; rej: (e: Error) => void }>()
  let seq = 0
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<WorkerMsg>) => {
      const m = e.data
      if (m.type === 'ready') {
        const mode: StorageMode = m.mode
        resolve({
          ok: true,
          db: {
            mode,
            onChange: (fn) => bus.on(fn),
            batch(stmts: Stmt[], tables?: string[]) {
              const id = ++seq
              return new Promise<Row[][]>((res, rej) => {
                pending.set(id, {
                  res: (rows) => {
                    if (tables?.length) bus.emit(tables)
                    res(rows)
                  },
                  rej,
                })
                worker.postMessage({ id, stmts })
              })
            },
          },
        })
      } else if (m.type === 'fatal') {
        resolve({ ok: false, reason: m.reason, message: m.message })
      } else {
        const p = pending.get(m.id)
        if (!p) return
        pending.delete(m.id)
        if (m.error) p.rej(new Error(m.error))
        else p.res((m.rows ?? []) as Row[][])
      }
    }
    worker.onerror = (e) => resolve({ ok: false, reason: 'failed', message: e.message })
  })
}
