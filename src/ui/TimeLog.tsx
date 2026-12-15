// Time spent on something: recent sessions, and logging time done without the timer.
import { useState } from 'react'
import { T } from '../db/repo'
import { fmtDate, localDay, useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { Sheet, toast } from './kit'

type Field = 'hobby_id' | 'media_id' | 'project_id' | 'path_id'

export function TimeLog({ field, id }: { field: Field; id: string }) {
  const t = useT()
  const lang = usePrefs((p) => p.lang)
  const list = useLive((r) => r.sessionsFor(field, id, 12), [T.sessions], [field, id])
  if (!list) return null
  const total = list.reduce((a, s) => a + Math.round((s.ended_at - s.started_at - s.paused_ms) / 60000), 0)
  return (
    <section className="card stack">
      <div className="row between">
        <h2 className="h2" style={{ margin: 0 }}>{t('sessionLog')}</h2>
        {list.length > 0 && <span className="muted small">{t('minTotal', { n: total })}</span>}
      </div>
      {list.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>{t('noSessionsYet')}</p>
      ) : (
        <ul className="exl">
          {list.map((s) => (
            <li key={s.id}>
              <span>
                {fmtDate(localDay(new Date(s.started_at)), lang)}
                {s.note && <small className="muted" style={{ display: 'block' }}>{s.note}</small>}
              </span>
              <span>{t('minN', { n: Math.round((s.ended_at - s.started_at - s.paused_ms) / 60000) })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function LogTimeSheet({ label, ids, onClose }: { label: string; ids: { hobby_id?: string; media_id?: string }; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [min, setMin] = useState(30)
  const [note, setNote] = useState('')
  return (
    <Sheet title={t('logTime')} onClose={onClose}>
      <div className="pills" role="group" aria-label={t('minutes')}>
        {[10, 15, 20, 30, 45, 60, 90].map((m) => (
          <button key={m} className="pill" aria-pressed={min === m} onClick={() => setMin(m)}>
            {t('minN', { n: m })}
          </button>
        ))}
      </div>
      <label className="field">
        <span>{t('minutes')}</span>
        <input className="input" type="number" min={1} max={1440} value={min} onChange={(e) => setMin(Number(e.target.value))} />
      </label>
      <label className="field">
        <span>{t('whatDidYouDo')}</span>
        <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button
        className="btn pri block"
        onClick={async () => {
          try {
            await repo.logTime({ minutes: min, label, note, ...ids })
            toast(t('logged'))
            onClose()
          } catch {
            toast(t('badMinutes'))
          }
        }}
      >
        {t('save')}
      </button>
    </Sheet>
  )
}
