// Settings → Notifications: on or off, what about, and whatever this device still needs for them to arrive.
import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n'
import { isNative } from '../lib/native'
import { deliverer, type Permission } from '../notify/deliver'
import { tryOne, turnOn } from '../notify'
import type { NotifySettings as S } from '../notify/settings'
import { usePrefs } from '../state/prefs'
import { DESKTOP } from '../sync/desktop'
import { Switch } from './kit'
import { TimeInput, useBeforeLabel } from './Remind'

export function NotifySettings() {
  const t = useT()
  const label = useBeforeLabel()
  const n = usePrefs((p) => p.notify)
  const set = usePrefs((p) => p.set)
  const put = (p: Partial<S>) => set({ notify: { ...n, ...p } })
  const [perm, setPerm] = useState<Permission | null>(null)
  const [exact, setExact] = useState(true)
  const [behind, setBehind] = useState<boolean | null>(null)

  // Asked again on coming back: the person may have been in the phone's settings.
  useEffect(() => {
    const look = async () => {
      const d = await deliverer()
      setPerm(await d.permission())
      if (d.exact) setExact(await d.exact())
      if (DESKTOP) setBehind(await window.nousDesktop!.background())
    }
    const go = () => void look().catch(() => {})
    const onVis = () => document.visibilityState === 'visible' && go()
    go()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [n.on])

  const blocked = perm === 'denied'

  return (
    <section className="card set-group" id="notify">
      <h2 className="h2">{t('notify')}</h2>
      {perm === 'none' ? (
        <p className="note">{t('notifyNone')}</p>
      ) : !n.on || blocked ? (
        <div className="stack">
          <p className="note">{t('notifyWhat')}</p>
          {blocked && <p className="note warn">{t(isNative ? 'notifyBlocked' : 'notifyBlockedWeb')}</p>}
          {!blocked && <button className="btn pri block" onClick={() => void turnOn()}>🔔 {t('notifyOn')}</button>}
        </div>
      ) : (
        <>
          <Switch label={t('notifyOnNow')} on onChange={(on) => put({ on })} />
          <label className="field">
            <span>{t('notifyBefore')}</span>
            <select className="input" value={n.before} onChange={(e) => put({ before: Number(e.target.value) })}>
              {[0, 5, 10, 15, 30, 60].map((m) => (
                <option key={m} value={m}>{label(m)}</option>
              ))}
            </select>
          </label>
          <Switch label={t('notifyMorning')} on={n.morning} onChange={(morning) => put({ morning })}>
            <TimeInput value={n.morningAt} label={t('notifyMorning')} onChange={(v) => v !== null && put({ morningAt: v })} />
          </Switch>
          <Switch label={t('notifyEvening')} on={n.evening} onChange={(evening) => put({ evening })}>
            <TimeInput value={n.eveningAt} label={t('notifyEvening')} onChange={(v) => v !== null && put({ eveningAt: v })} />
          </Switch>
          <Switch label={t('notifyHabits')} on={n.habits} onChange={(habits) => put({ habits })} />
          <Switch label={t('notifyFocus')} on={n.focus} onChange={(focus) => put({ focus })} />
          {!exact && (
            <div className="set-row">
              <b>{t('notifyExact')}</b>
              <p className="note">{t('notifyExactNote')}</p>
              <button className="btn block" onClick={async () => setExact(!!(await (await deliverer()).askExact?.()))}>{t('notifyAllow')}</button>
            </div>
          )}
          {behind !== null && (
            <div>
              <Switch label={t('notifyBackground')} on={behind} onChange={async (on) => setBehind(await window.nousDesktop!.background(on))} />
              <p className="note">{t('notifyBackgroundNote')}</p>
            </div>
          )}
          <button className="btn block" onClick={() => void tryOne()}>{t('notifyTest')}</button>
          <p className="note">{t(isNative ? 'notifyPhone' : DESKTOP ? 'notifyDesk' : 'notifyWeb')} {t('notifySync')}</p>
        </>
      )}
    </section>
  )
}
