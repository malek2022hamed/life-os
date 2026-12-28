// Automatic sync with the user's Google Drive. Local data is always the source of truth: the app
// works the same offline, and sync only copies changes to and from the Drive app folder.
import { create } from 'zustand'
import type { Repo } from '../db/repo'
import { syncNow, type SyncResult } from '../sync/drive'
import { usePrefs } from './prefs'

export type SyncStatus = 'idle' | 'syncing' | 'needs-tap' | 'offline' | 'error'

export const useSync = create<{ status: SyncStatus; dirty: boolean; error: string }>()(() => ({ status: 'idle', dirty: false, error: '' }))

let running: Promise<SyncResult> | null = null
/** The sync that is going on now, if any. */
export const syncing = () => running

/** "Last sync" is written to storage at most this often when nothing moved (it checks every few seconds). */
const NOTE_EVERY = 5 * 60_000

/** Runs one sync (never two at once). interactive = started by a tap, so the Google window may open. */
export function runSync(repo: Repo, interactive: boolean): Promise<SyncResult> {
  if (running) return running
  const p = usePrefs.getState()
  const show = () => useSync.setState({ status: 'syncing' })
  if (interactive) show()
  // cleared now, not at the end: a change made while this runs stays "to be saved"
  const was = useSync.getState().dirty
  useSync.setState({ dirty: false })
  running = syncNow(repo, { interactive, hint: p.account?.email, onWork: show })
    .then((r) => {
      const { lastSync, syncOn, set } = usePrefs.getState()
      if (r.moved || !syncOn || !lastSync || Date.now() - lastSync > NOTE_EVERY) set({ syncOn: true, lastSync: Date.now() })
      useSync.setState({ status: 'idle', error: '' })
      return r
    })
    .catch((e: Error) => {
      const msg = String(e.message)
      const status = /^(needs-tap|cancelled)$/.test(msg) ? 'needs-tap' : msg === 'offline' || e instanceof TypeError ? 'offline' : 'error'
      useSync.setState((s) => ({ status, error: msg, dirty: s.dirty || was }))
      throw e
    })
    .finally(() => {
      running = null
    })
  return running
}
