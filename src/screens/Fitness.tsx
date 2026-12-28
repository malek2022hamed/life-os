import { useEffect, useState } from 'react'
import { T } from '../db/repo'
import { activeMs, type Exercise, type Session } from '../db/types'
import { useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcEdit, IcPlus } from '../ui/icons'
import { AddRow, ConfirmButton, Empty, Sheet, toast } from '../ui/kit'
import { Details, WorldPicker } from '../ui/Details'
import { LinksCard } from '../ui/Links'
import { BackBtn, ModuleHeader } from '../ui/ModuleHeader'
import { go } from '../ui/router'
import { fmtClock, useActiveSession, useNow } from '../ui/session'
import { NameSheet } from './Learning'
import { DaysReminder } from '../ui/Remind'

// Saturday-first, matching the calendar (D10 default). Values are JS getDay() numbers.
const WEEK = [6, 0, 1, 2, 3, 4, 5]

function dayName(d: number, lang: 'ar' | 'en') {
  const base = new Date(2026, 0, 4 + d) // 4 Jan 2026 is a Sunday
  return base.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short' })
}

export function Fitness() {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const [adding, setAdding] = useState(false)
  const list = useLive((r) => r.listRoutines(), [T.routines, T.exercises, T.sessions])
  if (!list) return null
  const today = new Date().getDay()
  return (
    <div className="page page-enter">
      <ModuleHeader space="fitness" title={t('fitness')} back={{ name: 'spaces' }}>
        {list.length > 0 && <button className="btn pri sm" onClick={() => setAdding(true)}><IcPlus /> {t('newRoutine')}</button>}
      </ModuleHeader>
      {list.length === 0 ? (
        <Empty title={t('emptyRoutinesTitle')} body={t('emptyRoutinesBody')}>
          <button className="btn pri" onClick={() => setAdding(true)}><IcPlus /> {t('newRoutine')}</button>
        </Empty>
      ) : (
        list.map((r) => {
          const days = r.days ? r.days.split(',').map(Number) : []
          return (
            <a key={r.id} className="card proj" href={`#/fitness/${r.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row between">
                <h2 className="h2 grow">{r.title}</h2>
                {days.includes(today) && <span className="badge active">{t('todayBtn')}</span>}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {t('nExercises', { n: r.exercises })}
                {days.length > 0 && ` · ${WEEK.filter((d) => days.includes(d)).map((d) => dayName(d, lang)).join('، ')}`}
              </p>
              <p className="small muted" style={{ margin: 0 }}>
                {r.last_done ? t('lastDone', { d: new Date(r.last_done).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' }) }) : t('never')}
              </p>
            </a>
          )
        })
      )}
      {adding && (
        <NameSheet
          title={t('newRoutine')}
          label={t('routineName')}
          noDesc
          onClose={() => setAdding(false)}
          onSave={async (title) => go({ name: 'routine', id: await repo.createRoutine(title) })}
        />
      )}
    </div>
  )
}

export function RoutinePage({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const [editing, setEditing] = useState(false)
  const [exEdit, setExEdit] = useState<Exercise | null>(null)
  const active = useActiveSession()
  const data = useLive(async (r) => ({ r: await r.getRoutine(id), ex: await r.listExercises(id) }), [T.routines, T.exercises, T.sessions], [id])
  if (!data || active === undefined) return null
  const { r, ex } = data
  if (!r) return <div className="page"><BackBtn to={{ name: 'fitness' }} /><p className="muted">{t('notFound')}</p></div>
  const workout = active && active.kind === 'workout' && active.routine_id === id ? active : null
  const days = r.days ? r.days.split(',').map(Number) : []

  return (
    <div className="page page-enter">
      <ModuleHeader space="fitness" title={r.title} back={{ name: 'fitness' }}>
        {!workout && <button className="btn sm" onClick={() => setEditing(true)}><IcEdit /> {t('edit')}</button>}
      </ModuleHeader>

      {workout ? (
        <Workout s={workout} ex={ex} />
      ) : (
        <>
          <section className="card stack">
            <b className="small">{t('days')}</b>
            <div className="pills">
              {WEEK.map((d) => (
                <button
                  key={d}
                  className="pill"
                  aria-pressed={days.includes(d)}
                  onClick={() => repo.updateRoutine(id, { days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] })}
                >
                  {dayName(d, lang)}
                </button>
              ))}
            </div>
            <DaysReminder value={r.at_min ?? null} days={days.length} onChange={(at_min) => repo.updateRoutine(id, { at_min })} />
            <WorldPicker table="routines" id={id} worldId={r.world_id} />
            <button
              className="btn pri block"
              disabled={ex.length === 0}
              onClick={async () => {
                if (await repo.activeSession()) return toast(t('oneRunning'))
                await repo.startSession({ kind: 'workout', label: r.title, routine_id: id })
              }}
            >
              {t('startWorkout')}
            </button>
          </section>

          <section className="card">
            <h2 className="h2" style={{ marginBottom: 4 }}>{t('exercises')}</h2>
            {ex.length === 0 ? <p className="muted small">{t('noExercises')}</p> : (
              <ul className="tasks">
                {ex.map((e) => (
                  <li key={e.id} className="task">
                    <button className="title" onClick={() => setExEdit(e)}>
                      {e.name}
                      <span className="muted small" style={{ display: 'block' }}>{e.sets} × {e.reps}{e.weight ? ` · ${e.weight} ${t('kg')}` : ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div style={{ marginTop: 8 }}><AddRow placeholder={t('addExercise')} onAdd={(v) => repo.createExercise(id, v)} /></div>
          </section>
          <Details owner="routine" id={id} />
          <LinksCard type="routine" id={id} />
        </>
      )}

      {editing && (
        <NameSheet
          title={t('edit')}
          label={t('routineName')}
          initial={[r.title]}
          noDesc
          onClose={() => setEditing(false)}
          onSave={(title) => repo.updateRoutine(id, { title })}
          onDelete={async () => (await repo.deleteRoutine(id), go({ name: 'fitness' }))}
          deleteLabel={t('deleteRoutine')}
        />
      )}
      {exEdit && <ExerciseSheet e={exEdit} onClose={() => setExEdit(null)} />}
    </div>
  )
}

function ExerciseSheet({ e, onClose }: { e: Exercise; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [name, setName] = useState(e.name)
  const [sets, setSets] = useState(String(e.sets))
  const [reps, setReps] = useState(String(e.reps))
  const [weight, setWeight] = useState(String(e.weight))
  return (
    <Sheet title={t('edit')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (ev) => {
          ev.preventDefault()
          try {
            await repo.updateExercise(e.id, { name, sets: Number(sets), reps: Number(reps), weight: Number(weight) })
            onClose()
          } catch (err) {
            toast(String((err as Error).message))
          }
        }}
      >
        <input className="input" value={name} onChange={(x) => setName(x.target.value)} aria-label={t('exercises')} maxLength={200} />
        <div className="row">
          <label className="field grow"><span>{t('sets')}</span><input className="input" type="number" inputMode="numeric" min={1} max={20} value={sets} onChange={(x) => setSets(x.target.value)} /></label>
          <label className="field grow"><span>{t('reps')}</span><input className="input" type="number" inputMode="numeric" min={0} max={1000} value={reps} onChange={(x) => setReps(x.target.value)} /></label>
          <label className="field grow"><span>{t('weight')}</span><input className="input" type="number" inputMode="decimal" min={0} step={0.5} value={weight} onChange={(x) => setWeight(x.target.value)} /></label>
        </div>
        <button className="btn pri block" disabled={!name.trim()}>{t('save')}</button>
      </form>
      <ConfirmButton className="block" onConfirm={async () => (await repo.deleteExercise(e.id), onClose())}>{t('deleteExercise')}</ConfirmButton>
    </Sheet>
  )
}

function Workout({ s, ex }: { s: Session; ex: Exercise[] }) {
  const t = useT()
  const repo = useRepo()
  const now = useNow(1000, !s.paused_at)
  const sets = useLive((r) => r.setsFor(s.id), [T.sets], [s.id])

  // Keep the screen on during a workout where the browser allows it.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => void lock?.release().catch(() => {})
  }, [])

  if (!sets) return null
  return (
    <>
      <section className="card row between">
        <b className="timer-sm">{fmtClock(activeMs(s, now))}</b>
        <div className="row">
          <button className="btn sm" onClick={() => (s.paused_at ? repo.resumeSession(s.id) : repo.pauseSession(s.id))}>{s.paused_at ? t('resume') : t('pause')}</button>
          <button
            className="btn pri sm"
            onClick={async () => {
              const m = Math.round(activeMs(s) / 60000)
              await repo.finishSession(s.id)
              toast(t('workoutSummary', { s: sets.length, m }))
            }}
          >
            {t('finishWorkout')}
          </button>
        </div>
      </section>
      {ex.map((e) => <ExerciseLog key={e.id} e={e} sessionId={s.id} done={sets.filter((x) => x.exercise_id === e.id)} />)}
      <ConfirmButton className="block ghost" onConfirm={() => repo.discardSession(s.id)}>{t('discard')}</ConfirmButton>
    </>
  )
}

function ExerciseLog({ e, sessionId, done }: { e: Exercise; sessionId: string; done: { id: string; set_no: number; reps: number; weight: number }[] }) {
  const t = useT()
  const repo = useRepo()
  const last = done.at(-1)
  const [reps, setReps] = useState(String(last?.reps ?? e.reps))
  const [weight, setWeight] = useState(String(last?.weight ?? e.weight))
  useEffect(() => {
    if (done.length === 0) repo.lastSet(e.id).then((l) => l && (setReps(String(l.reps)), setWeight(String(l.weight))))
    // only on mount: prefill from the previous workout
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const complete = done.length >= e.sets
  return (
    <section className={`card stack ${complete ? 'ex-done' : ''}`}>
      <div className="row between">
        <h3 className="h2" style={{ fontSize: 16 }}>{e.name}</h3>
        <span className="muted small">{done.length}/{e.sets}</span>
      </div>
      {done.length > 0 && (
        <div className="pills">
          {done.map((d) => (
            <button key={d.id} className="pill" title={t('undo')} onClick={() => repo.undoSet(d.id)}>
              {t('setN', { n: d.set_no })}: {d.reps} × {d.weight}
            </button>
          ))}
        </div>
      )}
      <form
        className="row"
        onSubmit={async (ev) => {
          ev.preventDefault()
          try {
            await repo.logSet(sessionId, e.id, Number(reps), Number(weight))
          } catch (err) {
            toast(String((err as Error).message))
          }
        }}
      >
        <label className="field grow"><span>{t('reps')}</span><input className="input" type="number" inputMode="numeric" min={0} value={reps} onChange={(x) => setReps(x.target.value)} /></label>
        <label className="field grow"><span>{t('weight')}</span><input className="input" type="number" inputMode="decimal" min={0} step={0.5} value={weight} onChange={(x) => setWeight(x.target.value)} /></label>
        <button className={`btn ${complete ? '' : 'pri'}`} style={{ alignSelf: 'flex-end' }}>{t('logSet')}</button>
      </form>
    </section>
  )
}
