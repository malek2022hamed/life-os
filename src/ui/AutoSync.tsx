// Keeps the Google Drive copy up to date while the app is open: shortly after changes, when you
// leave the app, when you come back, and every few minutes (to pick up other devices' changes).
// When Google needs a tap to continue (the sign-in token lasts about an hour), a small button shows.
import { useEffect } from 'react'
import { useT } from '../lib/i18n'
import { useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { isSyncing, runSync, useSync } from '../state/sync'
import { syncConfigured } from '../sync/drive'
import { toast } from './kit'

const AFTER_CHANGE = 12_000
const EVERY = 5 * 60_000
const STALE = 30 * 60_000

export function AutoSync() {
  const t = useT()
  const repo = useRepo()
  const on = usePrefs((p) => p.syncOn && p.autoSync && !!p.account)
  const status = useSync((s) => s.status)
  const dirty = useSync((s) => s.dirty)

  useEffect(() => {
    if (!syncConfigured || !on) return
    let timer = 0
    const quiet = () => void runSync(repo, false).catch(() => {})
    const kick = (ms: number) => {
      clearTimeout(timer)
      timer = window.setTimeout(quiet, ms)
    }
    // A merge from Drive writes too; those writes are not "changes to upload".
    const off = repo.db.onChange(() => {
      if (isSyncing()) return
      useSync.setState({ dirty: true })
      kick(AFTER_CHANGE)
    })
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        if (useSync.getState().dirty) quiet()
      } else kick(500)
    }
    const onOnline = () => kick(500)
    const every = window.setInterval(() => document.visibilityState === 'visible' && quiet(), EVERY)
    document.addEventListener('visibilitychange', onVis)
    addEventListener('online', onOnline)
    kick(800)
    return () => {
      off()
      clearTimeout(timer)
      clearInterval(every)
      document.removeEventListener('visibilitychange', onVis)
      removeEventListener('online', onOnline)
    }
  }, [on, repo])

  const last = usePrefs((p) => p.lastSync)
  // Ask for the tap only when it matters: unsaved changes, or other devices may have news.
  const stale = !last || Date.now() - last > STALE
  if (!syncConfigured || !on || status !== 'needs-tap' || !(dirty || stale)) return null
  return (
    <button
      className="syncpill"
      onClick={() =>
        runSync(repo, true)
          .then(() => toast(t('syncDone')))
          .catch((e: Error) => !/needs-tap|cancel/.test(e.message) && toast(t('syncFail', { e: e.message })))
      }
    >
      <span aria-hidden="true">☁</span> {dirty ? t('syncTapDirty') : t('syncTap')}
    </button>
  )
}
