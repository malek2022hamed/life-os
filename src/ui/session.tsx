import { useEffect, useState } from 'react'
import { T } from '../db/repo'
import type { Repo } from '../db/repo'
import { activeMs, type Session } from '../db/types'
import { translate, useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { toast } from './kit'
import { go } from './router'

/** Re-renders every `ms` while enabled. Display only; time itself comes from timestamps. */
export function useNow(ms: number, enabled = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => setNow(Date.now()), ms)
    const vis = () => setNow(Date.now())
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [ms, enabled])
  return now
}

export const useActiveSession = () => useLive((r) => r.activeSession(), [T.sessions])

export function fmtClock(ms: number) {
  const s = Math.floor(Math.abs(ms) / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`
}

/** Starts a focus session and opens the focus screen. Only one session can run at a time. */
export async function startFocus(repo: Repo, input: Parameters<Repo['startSession']>[0]) {
  const lang = usePrefs.getState().lang
  if (await repo.activeSession()) {
    toast(translate(lang, 'oneRunning'))
  } else {
    await repo.startSession(input)
  }
  go({ name: 'focus' })
}

/** The bar above the tabs while a focus session or workout runs. Tapping it opens the session. */
export function NowPlaying({ hidden }: { hidden: boolean }) {
  const t = useT()
  const repo = useRepo()
  const s = useActiveSession()
  const now = useNow(1000, !!s && !s.paused_at)
  if (!s || hidden) return null
  const open = () => (s.kind === 'workout' && s.routine_id ? go({ name: 'routine', id: s.routine_id }) : go({ name: 'focus' }))
  return (
    <div className="nowplaying" role="status">
      <button className="np-main" onClick={open}>
        <span className={`np-dot ${s.paused_at ? 'off' : ''}`} aria-hidden="true" />
        <span className="grow np-label">{s.label || t(s.kind === 'workout' ? 'workout' : 'focus')}</span>
        <span className="np-time">{fmtClock(elapsedOrLeft(s, now))}</span>
      </button>
      <button className="btn sm" onClick={() => (s.paused_at ? repo.resumeSession(s.id) : repo.pauseSession(s.id))}>
        {s.paused_at ? t('resume') : t('pause')}
      </button>
    </div>
  )
}

/** Counts down when a duration was planned, otherwise counts up. */
export function elapsedOrLeft(s: Session, now: number) {
  const a = activeMs(s, now)
  return s.planned_min ? s.planned_min * 60000 - a : a
}
