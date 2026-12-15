import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Repo } from '../db/repo'

const RepoCtx = createContext<Repo | null>(null)
export const RepoProvider = RepoCtx.Provider

export function useRepo(): Repo {
  const r = useContext(RepoCtx)
  if (!r) throw new Error('RepoProvider missing')
  return r
}

/**
 * Live query: runs `load` now and again whenever one of `tables` changes.
 * Returns undefined until the first result arrives.
 */
export function useLive<T>(load: (r: Repo) => Promise<T>, tables: string[], deps: unknown[] = []): T | undefined {
  const repo = useRepo()
  const [val, setVal] = useState<T>()
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })
  const key = tables.join(',')
  useEffect(() => {
    let alive = true
    let seq = 0
    const run = () => {
      const my = ++seq
      loadRef.current(repo).then((v) => alive && my === seq && setVal(v))
    }
    run()
    const off = repo.db.onChange((changed) => {
      if (changed.some((t) => key.split(',').includes(t))) run()
    })
    return () => {
      alive = false
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, key, ...deps])
  return val
}
