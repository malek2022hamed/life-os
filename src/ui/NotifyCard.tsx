import { useT } from '../lib/i18n'
import { turnOn } from '../notify'
import { usePrefs } from '../state/prefs'

/** On Today, once: offers to turn reminders on. */
export function NotifyCard() {
  const t = useT()
  const show = usePrefs((p) => !p.notify.on && !p.notifyAsked)
  const set = usePrefs((p) => p.set)
  if (!show) return null
  return (
    <section className="card stack" aria-label={t('notifyCardTitle')}>
      <div>
        <h2 className="h2">🔔 {t('notifyCardTitle')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('notifyCardBody')}</p>
      </div>
      <div className="row wrap">
        <button className="btn pri sm" onClick={() => void turnOn()}>{t('notifyOn')}</button>
        <button className="btn sm ghost" onClick={() => set({ notifyAsked: true })}>{t('notifyLater')}</button>
      </div>
    </section>
  )
}
