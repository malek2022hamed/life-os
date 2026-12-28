// The small controls for reminders on a task, an appointment, a workout or a hobby.
import { REMIND_NONE } from '../db/repo'
import { useT } from '../lib/i18n'
import { turnOn } from '../notify'
import { usePrefs } from '../state/prefs'

const CHOICES = [0, 5, 10, 15, 30, 60, 1440]
export function useBeforeLabel() {
  const t = useT()
  return (m: number) => (m === 0 ? t('remindAt') : m === 60 ? t('remindHour') : m === 1440 ? t('remindDay') : t('remindMin', { n: m }))
}

export const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
export const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
}

/** A time of day that can be empty. */
export function TimeInput({ value, onChange, label }: { value: number | null; onChange: (min: number | null) => void; label: string }) {
  return <input className="input time-in" type="time" value={value === null ? '' : toTime(value)} aria-label={label} onChange={(e) => onChange(toMinutes(e.target.value))} />
}

/** How long before to be reminded; offers to turn reminders on when they are off. */
export function RemindSelect({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const t = useT()
  const label = useBeforeLabel()
  return (
    <label className="field">
      <span>{t('remind')}</span>
      <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">{t('remindDefault')}</option>
        {CHOICES.map((m) => (
          <option key={m} value={m}>{label(m)}</option>
        ))}
        <option value={REMIND_NONE}>{t('remindNone')}</option>
      </select>
      <RemindersOff />
    </label>
  )
}

/** Shown only while reminders are off on this device. */
export function RemindersOff() {
  const t = useT()
  const on = usePrefs((p) => p.notify.on)
  if (on) return null
  return (
    <button type="button" className="btn sm ghost remind-off" onClick={(e) => (e.preventDefault(), void turnOn())}>
      🔔 {t('remindOff')}
    </button>
  )
}

/** A reminder time on the chosen days (workouts, hobbies). */
export function DaysReminder({ value, days, onChange }: { value: number | null; days: number; onChange: (v: number | null) => void }) {
  const t = useT()
  if (!days) return null
  return (
    <div className="field">
      <span>{t('remindTime')}</span>
      <div className="row wrap" style={{ gap: 8 }}>
        <TimeInput value={value} onChange={onChange} label={t('remindTime')} />
        {value !== null && <button type="button" className="btn sm ghost" onClick={() => onChange(null)}>{t('remindNone')}</button>}
      </div>
      {value !== null && <span className="muted small">{t('remindTimeHint')}</span>}
      {value !== null && <RemindersOff />}
    </div>
  )
}
