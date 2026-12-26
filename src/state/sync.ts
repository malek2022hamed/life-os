// Automatic sync with the user's Google Drive. Local data is always the source of truth: the app
// works the same offline, and sync only copies changes to and from the Drive app folder.
import { create } from 'zustand'
import type { Repo } from '../db/repo'
import { syncNow } from '../sync/drive'
import { usePrefs } from './prefs'

export type SyncStatus = 'idle' | 'syncing' | 'needs-tap' | 'offline' | 'error'

export const useSync = create<{ status: SyncStatus; dirty: boolean; error: string }>()(() => ({ status: 'idle', dirty: false, error: '' }))

let running: Promise<number> | null = null
export const isSyncing = () => !!running

/** Runs one sync (never two at once). interactive = started by a tap, so the Google window may open. */
export function runSync(repo: Repo, interactive: boolean): Promise<number> {
  if (running) return running
  const p = usePrefs.getState()
  useSync.setState({ status: 'syncing' })
  running = syncNow(repo, { interactive, hint: p.account?.email })
    .then((n) => {
      usePrefs.getState().set({ syncOn: true, lastSync: Date.now() })
      useSync.setState({ status: 'idle', dirty: false, error: '' })
      return n
    })
    .catch((e: Error) => {
      const msg = String(e.message)
      useSync.setState({ status: msg === 'needs-tap' || msg === 'cancelled' ? 'needs-tap' : msg === 'offline' ? 'offline' : 'error', error: msg })
      throw e
    })
    .finally(() => {
      running = null
    })
  return running
}
