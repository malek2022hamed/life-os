// Keeps this device and the Google Drive copy the same while the app is open, without being asked:
// a change goes up a moment after you make it, and what other devices changed comes in within
// seconds (a tiny look at the file's fingerprint; see sync/drive.ts). Nothing to do costs nothing on
// screen. The button shows only if Google wants a new yes (permission taken back, or a copy of the
// site without our sign-in function).
import { useEffect } from 'react'
import { T } from '../db/repo'
import { useT } from '../lib/i18n'
import { useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { runSync, syncing, useSync } from '../state/sync'
import { DESKTOP } from '../sync/desktop'
import { syncConfigured } from '../sync/drive'
import { toast } from './kit'

/** After the last change; a long stretch of typing is saved every MAX_WAIT. */
const AFTER_CHANGE = 2_000
const MAX_WAIT = 10_000
/** How often to look for other devices' changes: in use, open but untouched for a while, hidden. */
const LIVE = 10_000
const RESTING = 60_000
const HIDDEN = 5 * 60_000
const RESTS_AFTER = 3 * 60_000
const STALE = 30 * 60_000

/** These never leave the device, so a change to them is nothing to upload. */
const LOCAL: string[] = [T.meta, T.files]

export function AutoSync() {
  const t = useT()
  const repo = useRepo()
  const on = usePrefs((p) => p.syncOn && p.autoSync && !!p.account)
  const status = useSync((s) => s.status)
  const dirty = useSync((s) => s.dirty)

  useEffect(() => {
    if (!syncConfigured || !on) return
    let timer = 0
    let due = 0
    let fails = 0
    let lastSize = 0
    let firstChange = 0
    let used = Date.now()
    let alive = true

    const next = () => {
      if (document.visibilityState === 'hidden') return HIDDEN
      const every = Date.now() - used > RESTS_AFTER ? RESTING : LIVE
      return Math.min(every * 2 ** Math.min(fails, 5), 5 * 60_000)
    }
    const plan = (ms: number) => {
      if (!alive) return
      clearTimeout(timer)
      due = Date.now() + ms
      timer = window.setTimeout(run, ms)
    }
    const run = async () => {
      clearTimeout(timer)
      await syncing()?.catch(() => {}) // started from Settings: let it finish, then look again
      if (!alive) return
      // hidden browser pages stop here; the Windows program stays up to date for its reminders
      if (document.visibilityState === 'hidden' && !DESKTOP && !useSync.getState().dirty && !firstChange) return
      firstChange = 0
      try {
        const r = await runSync(repo, false)
        fails = 0
        if (r.size) lastSize = r.size
      } catch {
        fails++
      }
      // a change that came in meanwhile has already planned an earlier one
      if (due <= Date.now()) plan(next())
    }

    const off = repo.db.onChange((tables) => {
      if (tables.every((x) => LOCAL.includes(x))) return
      if (!syncing()) useSync.setState({ dirty: true })
      firstChange ||= Date.now()
      // everything goes up in one file: a big one waits a little longer between uploads
      const wait = Math.min(AFTER_CHANGE + lastSize / 500, MAX_WAIT)
      plan(Math.max(0, Math.min(wait, firstChange + MAX_WAIT - Date.now())))
    })
    const onUse = () => {
      const rested = Date.now() - used > RESTS_AFTER
      used = Date.now()
      if (rested) plan(0)
    }
    const onVis = () => {
      used = Date.now()
      if (document.visibilityState === 'visible') plan(200)
      else if (useSync.getState().dirty || firstChange) void run()
      else if (DESKTOP) plan(HIDDEN)
    }
    const onOnline = () => {
      fails = 0
      plan(200)
    }
    document.addEventListener('visibilitychange', onVis)
    addEventListener('online', onOnline)
    addEventListener('pointerdown', onUse, { passive: true })
    addEventListener('keydown', onUse, { passive: true })
    plan(300)
    return () => {
      alive = false
      off()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVis)
      removeEventListener('online', onOnline)
      removeEventListener('pointerdown', onUse)
      removeEventListener('keydown', onUse)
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
          .catch((e: Error) => !/needs-tap|cancel|popup_closed/.test(e.message) && toast(e.message === 'no-drive' ? t('needDrive') : t('syncFail', { e: e.message })))
      }
    >
      <span aria-hidden="true">☁</span> {dirty ? t('syncTapDirty') : t('syncTap')}
    </button>
  )
}
