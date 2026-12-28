import { useState } from 'react'
import { T, T_META, T_PROJECTS, T_TASKS, type HomeItem, type HomeKind } from '../db/repo'
import { localDay, useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcDown, IcNote, IcPin, IcPlus, IcStar, IcUp, IcX } from '../ui/icons'
import { ItemSheet, PriorityMark } from '../ui/ItemSheet'
import { Check, Empty, Sheet } from '../ui/kit'
import { TaskRow } from '../ui/TaskRow'
import { startFocus } from '../ui/session'
import { go } from '../ui/router'
import { NotifyCard } from '../ui/NotifyCard'

const SHOW = 7

export function Today({ onAdd }: { onAdd: (kind: 'task' | 'project') => void }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const name = usePrefs((p) => p.name.trim())
  const day = localDay()
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<{ kind: HomeKind; id: string } | null>(null)
  const data = useLive(
    async (r) => {
      const [main, open, counts, blocks, routines, paths, hobbies, media, pinned] = await Promise.all([
        r.getMain(day), r.openTasks(50), r.counts(), r.blocksOn(day), r.listRoutines(), r.listPaths(), r.listHobbies(), r.listMedia(), r.homeItems(),
      ])
      const dow = String(new Date().getDay())
      const path = paths.find((p) => p.status === 'active')
      const next = path ? await r.nextStep(path.id) : null
      return {
        main, open, counts, blocks, pinned, routines: routines.filter((x) => x.days.split(',').includes(dow)), path, next,
        hobbies: hobbies.filter((h) => h.status === 'active' && h.days.split(',').includes(dow)),
        reading: media.filter((m) => m.status === 'active').slice(0, 2),
      }
    },
    [T_TASKS, T_PROJECTS, T_META, T.blocks, T.routines, T.paths, T.steps, T.sessions, T.hobbies, T.media, T.notes],
    [day],
  )
  if (!data) return null
  const { main, open, counts, blocks, routines, path, next, hobbies, reading, pinned } = data
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const isEmpty = Object.values(counts).every((n) => n === 0)
  const hour = new Date().getHours()
  const dateStr = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  const rest = open.filter((x) => x.id !== main?.id && !x.home)

  return (
    <div className="page page-enter">
      <header>
        <p className="eyebrow">{dateStr}</p>
        <h1 className="h1">{hour < 15 ? t('goodMorning') : t('goodEvening')}{name ? (lang === 'ar' ? ` يا ${name}` : `, ${name}`) : ''}</h1>
      </header>

      {isEmpty ? (
        <Empty title={t('emptyTodayTitle')} body={t('emptyTodayBody')}>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn pri" onClick={() => onAdd('project')}>
              <IcPlus /> {t('newProject')}
            </button>
            <button className="btn" onClick={() => onAdd('task')}>
              {t('quickTask')}
            </button>
          </div>
        </Empty>
      ) : (
        <>
          <section className="card hero stack" aria-label={t('mainThing')}>
            <p className="eyebrow row">
              <IcStar /> {t('mainThing')}
            </p>
            {main ? (
              <>
                <div className="row">
                  <Check checked={main.done_at !== null} label={main.title} onChange={(v) => repo.setTaskDone(main.id, v)} />
                  <div className="grow">
                    <h2 className="h2" style={{ textDecoration: main.done_at ? 'line-through' : undefined }}>{main.title}</h2>
                    {main.project_title && <p className="muted small" style={{ margin: 0 }}>{main.project_title}</p>}
                  </div>
                </div>
                <div className="row wrap">
                  {!main.done_at && <button className="btn pri sm" onClick={() => startFocus(repo, { kind: 'focus', label: main.title, task_id: main.id, project_id: main.project_id, planned_min: usePrefs.getState().focusMin })}>{t('startFocus')}</button>}
                  <button className="btn sm" onClick={() => setPicking(true)}>{t('edit')}</button>
                  <button className="btn sm ghost" onClick={() => repo.setMain(day, null)}>{t('clearMain')}</button>
                </div>
              </>
            ) : (
              <>
                <p className="muted" style={{ margin: 0 }}>{t('noMain')}</p>
                <div className="row wrap">
                  {open.length > 0 && <button className="btn pri sm" onClick={() => setPicking(true)}>{t('pickMain')}</button>}
                  <button className="btn sm" onClick={() => onAdd('task')}><IcPlus /> {t('quickTask')}</button>
                </div>
              </>
            )}
          </section>

          <NotifyCard />

          {pinned.length > 0 && (
            <section className="card stack pinned" aria-label={t('pinnedToday')}>
              <div className="row between">
                <h2 className="h2 row" style={{ margin: 0, gap: 8 }}><IcPin /> {t('pinnedToday')}</h2>
                {pinned.length > 1 && <button className="btn sm ghost" onClick={() => repo.sortHomeByPriority()}>{t('sortByPriority')}</button>}
              </div>
              <ul className="tasks">
                {pinned.map((x, i) => (
                  <PinnedRow key={x.kind + x.id} x={x} first={i === 0} last={i === pinned.length - 1} onOpen={() => (x.kind === 'note' ? go({ name: 'note', id: x.id }) : setEditing({ kind: x.kind, id: x.id }))} />
                ))}
              </ul>
              {pinned.length > 1 && <p className="muted small" style={{ margin: 0 }}>{t('pinnedTodayHint')}</p>}
            </section>
          )}

          {blocks.length > 0 && (
            <section className="card">
              <div className="row between" style={{ marginBottom: 4 }}>
                <h2 className="h2">{t('calendar')}</h2>
                <a className="btn sm ghost" href="#/calendar">{t('open')}</a>
              </div>
              <ul className="tasks">
                {blocks.map((b) => (
                  <li key={b.id} className={`task ${b.done_at ? 'done' : ''} ${b.start_min <= nowMin && nowMin < b.start_min + b.dur_min ? 'now' : ''}`}>
                    <span className="badge">{String(Math.floor(b.start_min / 60)).padStart(2, '0')}:{String(b.start_min % 60).padStart(2, '0')}</span>
                    <span className="title">{b.title}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(routines.length > 0 || next || hobbies.length > 0 || reading.length > 0) && (
            <div className="row wrap">
              {routines.map((r) => (
                <a key={r.id} className="card grow mini" href={`#/fitness/${r.id}`}>
                  <span className="muted small">{t('fitness')}</span>
                  <b>{r.title}</b>
                </a>
              ))}
              {next && path && (
                <a className="card grow mini" href={`#/learning/${path.id}`}>
                  <span className="muted small">{t('nextStep')} · {path.title}</span>
                  <b>{next.title}</b>
                </a>
              )}
              {hobbies.map((h) => (
                <a key={h.id} className="card grow mini" href={`#/hobbies/${h.id}`}>
                  <span className="muted small">{t('hobbiesToday')}</span>
                  <b>{h.title}</b>
                </a>
              ))}
              {reading.map((m) => (
                <a key={m.id} className="card grow mini" href={`#/library/${m.id}`}>
                  <span className="muted small">{t('readingNow')}{m.total ? ` · ${m.cur}/${m.total}` : ''}</span>
                  <b>{m.title}</b>
                </a>
              ))}
            </div>
          )}

          {rest.length > 0 && (
            <section className="card">
              <h2 className="h2" style={{ marginBottom: 4 }}>{t('openTasks')}</h2>
              <ul className="tasks">
                {rest.slice(0, SHOW).map((x) => (
                  <TaskRow key={x.id} task={x} isMain={false} sub={x.project_title ?? t('noProject')} />
                ))}
              </ul>
              {rest.length > SHOW && <p className="note">{t('more', { n: rest.length - SHOW })}</p>}
            </section>
          )}
        </>
      )}

      {editing && <ItemSheet kind={editing.kind} id={editing.id} onClose={() => setEditing(null)} />}

      {picking && (
        <Sheet title={t('pickMain')} onClose={() => setPicking(false)}>
          <div className="stack">
            {open.map((x) => (
              <button
                key={x.id}
                className="choice"
                aria-pressed={x.id === main?.id}
                onClick={async () => {
                  await repo.setMain(day, x.id)
                  setPicking(false)
                }}
              >
                <b>{x.title}</b>
                <span className="muted small">{x.project_title ?? t('noProject')}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  )
}

/** One row of "Pinned to Today": done box (to-dos), title, priority, and order controls. */
function PinnedRow({ x, first, last, onOpen }: { x: HomeItem; first: boolean; last: boolean; onOpen: () => void }) {
  const t = useT()
  const repo = useRepo()
  const done = x.done_at !== null
  const sub = x.kind === 'task' ? (x.project_title ?? t('noProject')) : x.title ? x.body : ''
  return (
    <li className={`task ${done ? 'done' : ''}`}>
      {x.kind === 'task' ? (
        <Check checked={done} label={x.title} onChange={(v) => repo.setTaskDone(x.id, v)} />
      ) : (
        <span className="pin-note-ic" aria-hidden="true"><IcNote /></span>
      )}
      <button type="button" className="title" onClick={onOpen} aria-label={`${t('options')}: ${x.title || x.body}`}>
        <span className="row" style={{ gap: 6 }}>
          <PriorityMark p={x.priority} />
          <span className="grow">{x.title || x.body}</span>
        </span>
        {sub && <span className="muted small clamp1">{sub}</span>}
      </button>
      <span className="order-btns">
        <button type="button" className="task-star" disabled={first} aria-label={t('moveUp')} title={t('moveUp')} onClick={() => repo.moveHome(x.kind, x.id, -1)}><IcUp /></button>
        <button type="button" className="task-star" disabled={last} aria-label={t('moveDown')} title={t('moveDown')} onClick={() => repo.moveHome(x.kind, x.id, 1)}><IcDown /></button>
      </span>
      <button type="button" className="task-star" aria-label={t('unpinToday')} title={t('unpinToday')} onClick={() => repo.setHome(x.kind, x.id, false)}><IcX /></button>
    </li>
  )
}
