import { useState } from 'react'
import { T } from '../db/repo'
import { activeMs, type Session } from '../db/types'
import { useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { ConfirmButton, Sheet, toast } from '../ui/kit'
import { go } from '../ui/router'
import { elapsedOrLeft, fmtClock, useActiveSession, useNow } from '../ui/session'

const DURATIONS = [15, 25, 45, 60, 90]

export function Focus() {
  const s = useActiveSession()
  if (s === undefined) return null
  if (s && s.kind === 'workout' && s.routine_id) {
    go({ name: 'routine', id: s.routine_id }, true)
    return null
  }
  return <div className="page page-enter">{s ? <Running s={s} /> : <Setup />}</div>
}

function Setup() {
  const t = useT()
  const repo = useRepo()
  const prefs = usePrefs()
  const [min, setMin] = useState<number | null>(prefs.focusMin)
  const [target, setTarget] = useState('free')
  const data = useLive(
    async (r) => {
      const d = new Date()
      d.setHours(0, 0, 0, 0)
      const dayStart = d.getTime()
      const weekStart = dayStart - ((d.getDay() + 1) % 7) * 86400000 // week starts Saturday (D10 default)
      const [tasks, projects, paths, recent, today, week, hobbies, media] = await Promise.all([
        r.openTasks(50),
        r.listProjects(),
        r.listPaths(),
        r.recentSessions(8),
        r.focusMinutes(dayStart, dayStart + 86400000),
        r.focusMinutes(weekStart, dayStart + 86400000),
        r.listHobbies(),
        r.listMedia(),
      ])
      const nexts = await Promise.all(paths.filter((p) => p.status === 'active').map(async (p) => ({ p, step: await r.nextStep(p.id) })))
      return {
        tasks, projects: projects.filter((p) => p.status === 'active'), nexts: nexts.filter((x) => x.step), recent, today, week,
        hobbies: hobbies.filter((h) => h.status === 'active'), media: media.filter((m) => m.status === 'active'),
      }
    },
    [T.tasks, T.projects, T.paths, T.steps, T.sessions, T.hobbies, T.media],
  )
  if (!data) return null

  const options: { key: string; label: string; sub?: string; input: Parameters<typeof repo.startSession>[0] }[] = [
    { key: 'free', label: t('focusFree'), input: { kind: 'focus', label: t('focusFree') } },
    ...data.tasks.map((x) => ({ key: `t:${x.id}`, label: x.title, sub: x.project_title ?? t('noProject'), input: { kind: 'focus' as const, label: x.title, task_id: x.id, project_id: x.project_id } })),
    ...data.projects.map((p) => ({ key: `p:${p.id}`, label: p.title, sub: t('projects'), input: { kind: 'focus' as const, label: p.title, project_id: p.id } })),
    ...data.nexts.map(({ p, step }) => ({ key: `s:${step!.id}`, label: step!.title, sub: `${t('learning')} · ${p.title}`, input: { kind: 'focus' as const, label: step!.title, path_id: p.id, step_id: step!.id } })),
    ...data.hobbies.map((h) => ({ key: `h:${h.id}`, label: h.title, sub: t('hobbies'), input: { kind: 'focus' as const, label: h.title, hobby_id: h.id } })),
    ...data.media.map((m) => ({ key: `m:${m.id}`, label: m.title, sub: t('library'), input: { kind: 'focus' as const, label: m.title, media_id: m.id } })),
  ]
  const chosen = options.find((o) => o.key === target) ?? options[0]

  return (
    <>
      <h1 className="h1">{t('focus')}</h1>
      <div className="row">
        <div className="card grow stat"><span className="muted small">{t('focusToday')}</span><b>{t('mins', { m: data.today })}</b></div>
        <div className="card grow stat"><span className="muted small">{t('focusWeek')}</span><b>{t('mins', { m: data.week })}</b></div>
      </div>

      <section className="card stack">
        <h2 className="h2">{t('focusOn')}</h2>
        <div className="stack picklist">
          {options.map((o) => (
            <button key={o.key} className="choice" aria-pressed={o.key === chosen.key} onClick={() => setTarget(o.key)}>
              <b>{o.label}</b>
              {o.sub && <span className="muted small">{o.sub}</span>}
            </button>
          ))}
        </div>
        <div className="pills" role="group" aria-label={t('duration')}>
          {DURATIONS.map((d) => (
            <button key={d} className="pill" aria-pressed={min === d} onClick={() => setMin(d)}>
              {d} {t('minutes')}
            </button>
          ))}
          <button className="pill" aria-pressed={min === null} onClick={() => setMin(null)}>∞</button>
        </div>
        <button
          className="btn pri block"
          onClick={async () => {
            if (min) prefs.set({ focusMin: min })
            await repo.startSession({ ...chosen.input, planned_min: min })
          }}
        >
          {t('startFocus')}
        </button>
      </section>

      <section className="card">
        <h2 className="h2" style={{ marginBottom: 6 }}>{t('recentSessions')}</h2>
        {data.recent.length === 0 ? <p className="muted small">{t('noSessions')}</p> : <SessionList list={data.recent} />}
      </section>
    </>
  )
}

export function SessionList({ list }: { list: Session[] }) {
  const t = useT()
  const lang = usePrefs((p) => p.lang)
  return (
    <ul className="tasks">
      {list.map((s) => (
        <li key={s.id} className="task" style={{ alignItems: 'flex-start' }}>
          <span className="badge">{t('mins', { m: Math.round(activeMs(s) / 60000) })}</span>
          <div className="grow">
            <div>{s.label}</div>
            {s.note && <div className="muted small">{s.note}</div>}
          </div>
          <span className="muted small">
            {new Date(s.started_at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Running({ s }: { s: Session }) {
  const t = useT()
  const repo = useRepo()
  const now = useNow(250, !s.paused_at)
  const [ending, setEnding] = useState(false)
  const [note, setNote] = useState('')
  const left = elapsedOrLeft(s, now)
  const planned = s.planned_min ? s.planned_min * 60000 : 0
  const frac = planned ? Math.min(1, activeMs(s, now) / planned) : (activeMs(s, now) % 3600000) / 3600000
  const over = planned > 0 && left < 0
  const R = 120
  const C = 2 * Math.PI * R

  return (
    <>
      <p className="eyebrow">{s.paused_at ? t('paused') : t('running')}</p>
      <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>{s.label}</h1>
      <div className={`timer ${s.paused_at ? 'is-paused' : ''}`}>
        <svg viewBox="0 0 280 280" aria-hidden="true">
          <circle cx="140" cy="140" r={R} className="track" />
          <circle cx="140" cy="140" r={R} className="fill" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
        </svg>
        <div className="timer-txt">
          <b aria-live="off">{over ? '+' : ''}{fmtClock(left)}</b>
          {over && <span className="small">{t('overtime')}</span>}
          {!!s.planned_min && !over && <span className="muted small">{s.planned_min} {t('minutes')}</span>}
        </div>
      </div>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button className="btn" onClick={() => (s.paused_at ? repo.resumeSession(s.id) : repo.pauseSession(s.id))}>
          {s.paused_at ? t('resume') : t('pause')}
        </button>
        <button className="btn pri" onClick={() => setEnding(true)}>{t('finish')}</button>
      </div>
      <ConfirmButton className="block ghost" onConfirm={() => repo.discardSession(s.id)}>{t('discard')}</ConfirmButton>

      {ending && (
        <Sheet title={t('endNote')} onClose={() => setEnding(false)}>
          <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('endNoteHint')} aria-label={t('endNote')} />
          <button
            className="btn pri block"
            onClick={async () => {
              const m = Math.round(activeMs(s) / 60000)
              await repo.finishSession(s.id, note)
              setEnding(false)
              toast(t('sessionSaved', { m }))
              if (s.project_id) go({ name: 'project', id: s.project_id })
              else if (s.path_id) go({ name: 'path', id: s.path_id })
              else go({ name: 'today' })
            }}
          >
            {t('saveSession')}
          </button>
        </Sheet>
      )}
    </>
  )
}

