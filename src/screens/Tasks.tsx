// The Tasks section: Inbox, Today, Upcoming, All and Completed, plus your own lists. General to-dos
// live here; project tasks show in the smart views too. Notes stay in their own section and can be
// linked to any task (the task sheet shows its links).
import { useEffect, useMemo, useRef, useState } from 'react'
import { LIST_COLORS, T, type TaskList, type TaskRow, type TaskView } from '../db/repo'
import { addDays, locale, parseDay } from '../lib/days'
import { localDay, useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { atMinute, clockOf } from '../notify/plan'
import { usePrefs } from '../state/prefs'
import { IcMore, IcPin, IcPlus } from '../ui/icons'
import { AddRow, Check, ConfirmButton, Empty, Sheet, toast } from '../ui/kit'
import { ItemSheet, PriorityMark } from '../ui/ItemSheet'
import { ModuleHeader } from '../ui/ModuleHeader'
import { go } from '../ui/router'

const SMART = ['inbox', 'today', 'upcoming', 'all', 'done'] as const
type Smart = (typeof SMART)[number]
const ICON: Record<Smart, string> = { inbox: '📥', today: '☀️', upcoming: '📅', all: '🗂', done: '✅' }

export function Tasks({ view: param }: { view?: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const today = localDay()
  const smart = (SMART as readonly string[]).includes(param ?? '') ? (param as Smart) : null
  const view: TaskView = smart ?? (param ? { list: param } : 'inbox')
  const key = smart ?? param ?? 'inbox'
  const [open, setOpen] = useState<string | null>(null)
  const [listSheet, setListSheet] = useState<{ edit?: TaskList } | null>(null)
  const data = useLive(
    async (r) => {
      const [lists, counts, tasks] = await Promise.all([r.listTaskLists(), r.taskCounts(today), r.tasksView(view, today)])
      return { key, lists, counts, tasks }
    },
    [T.tasks, T.taskLists, T.projects],
    [key, today],
  )
  const dayFmt = useMemo(() => new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' }), [lang])
  // on a phone the views are one sideways row: bring the open one into sight
  const tree = useRef<HTMLElement>(null)
  const loaded = !!data
  useEffect(() => {
    tree.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [key, loaded])
  if (!data) return null
  const { lists, counts } = data
  // Right after switching views, `data` still holds the view before it: its lists and counts are
  // good, its tasks are not (Upcoming drew Inbox tasks with no date, and that crashed the app).
  const fresh = data.key === key
  const tasks = fresh ? data.tasks : []
  const list = typeof view === 'object' ? lists.find((l) => l.id === view.list) : null
  if (typeof view === 'object' && !list) {
    if (fresh) queueMicrotask(() => go({ name: 'tasks' }, true))
    return null
  }
  const title = list ? list.title : t(`tv_${smart ?? 'inbox'}` as Key)
  const countOf: Partial<Record<Smart, number>> = { inbox: counts.inbox, today: counts.today, upcoming: counts.upcoming, all: counts.all }

  const dueLabel = (d: string) => {
    if (d === today) return t('dueToday')
    if (d === addDays(today, 1)) return t('dueTomorrow')
    if (d === addDays(today, -1)) return t('dueYesterday')
    return dayFmt.format(parseDay(d))
  }

  const add = async (v: string) => {
    const due = smart === 'today' ? today : smart === 'upcoming' ? addDays(today, 1) : null
    await repo.createTodo(v, { list_id: list?.id ?? null, due_date: due })
  }

  // Upcoming: grouped by day. Today: overdue first.
  const groups: { label: string; rows: TaskRow[]; late?: boolean }[] = []
  if (smart === 'upcoming') {
    for (const x of tasks) {
      const label = dueLabel(x.due_date!)
      const g = groups[groups.length - 1]
      if (g && g.label === label) g.rows.push(x)
      else groups.push({ label, rows: [x] })
    }
  } else if (smart === 'today') {
    const late = tasks.filter((x) => x.due_date! < today)
    if (late.length) groups.push({ label: t('overdue'), rows: late, late: true })
    groups.push({ label: t('dueToday'), rows: tasks.filter((x) => x.due_date === today) })
  } else if (list) {
    const openRows = tasks.filter((x) => !x.done_at)
    const doneRows = tasks.filter((x) => x.done_at)
    groups.push({ label: '', rows: openRows })
    if (doneRows.length) groups.push({ label: `${t('tv_done')} · ${doneRows.length}`, rows: doneRows })
  } else groups.push({ label: '', rows: tasks })

  return (
    <div className="page page-enter">
      <ModuleHeader space="tasks" title={t('tasksTitle')} sub={t('tasksSub')} back={{ name: 'spaces' }} />

      <div className="nb">
        <aside ref={tree} className="nb-tree card" aria-label={t('taskViews')}>
          {SMART.map((s) => (
            <button key={s} className="nb-place" aria-current={key === s ? 'page' : undefined} onClick={() => go({ name: 'tasks', view: s })}>
              <span aria-hidden="true">{ICON[s]}</span>
              <span className="grow">{t(`tv_${s}` as Key)}</span>
              {!!countOf[s] && <span className={`muted small ${s === 'today' ? 'count-hot' : ''}`}>{countOf[s]}</span>}
            </button>
          ))}
          <h3 className="nb-head">{t('myLists')}</h3>
          {lists.map((l) => (
            <button key={l.id} className="nb-place" aria-current={key === l.id ? 'page' : undefined} onClick={() => go({ name: 'tasks', view: l.id })}>
              <i className="list-dot" style={{ background: l.color || LIST_COLORS[0] }} aria-hidden="true" />
              <span className="grow clamp1">{l.title}</span>
              {!!l.open && <span className="muted small">{l.open}</span>}
            </button>
          ))}
          <button className="btn sm block" onClick={() => setListSheet({})}>
            <IcPlus /> {t('newList')}
          </button>
        </aside>

        <div className="nb-main stack">
          <div className="row between">
            <h2 className="h1 row" style={{ gap: 8, margin: 0 }}>
              {list ? <i className="list-dot big" style={{ background: list.color || LIST_COLORS[0] }} aria-hidden="true" /> : <span aria-hidden="true">{ICON[smart ?? 'inbox']}</span>}
              {title}
            </h2>
            {list && (
              <button className="icon-btn" aria-label={t('listOptions')} title={t('listOptions')} onClick={() => setListSheet({ edit: list })}>
                <IcMore />
              </button>
            )}
          </div>

          {smart !== 'done' && smart !== 'all' && <AddRow placeholder={t('addTodo')} onAdd={add} />}

          {!fresh ? null : tasks.length === 0 ? (
            <Empty title={t(`te_${smart ?? 'list'}` as Key)} body={t(`te_${smart ?? 'list'}_b` as Key)} />
          ) : (
            groups.map(
              (g, gi) =>
                g.rows.length > 0 && (
                  <section key={gi} className="card stack">
                    {g.label && <h3 className={`h3 ${g.late ? 'late' : ''}`} style={{ margin: 0 }}>{g.label}</h3>}
                    <ul className="tasks">
                      {g.rows.map((x) => (
                        <TaskLine key={x.id} x={x} today={today} showList={!list} due={x.due_date && smart !== 'upcoming' ? dueLabel(x.due_date) : null} onOpen={() => setOpen(x.id)} />
                      ))}
                    </ul>
                  </section>
                ),
            )
          )}
        </div>
      </div>

      {open && <ItemSheet kind="task" id={open} onClose={() => setOpen(null)} />}
      {listSheet && <ListSheet edit={listSheet.edit} onClose={() => setListSheet(null)} />}
    </div>
  )
}

function TaskLine({ x, today, showList, due, onOpen }: { x: TaskRow; today: string; showList: boolean; due: string | null; onOpen: () => void }) {
  const t = useT()
  const repo = useRepo()
  const late = !x.done_at && !!x.due_date && x.due_date < today
  const time = x.due_min != null ? clockOf(atMinute(today, x.due_min), usePrefs.getState().lang) : null
  const where = x.project_title ? `📁 ${x.project_title}` : showList && x.list_title ? `• ${x.list_title}` : null
  return (
    <li className={`task ${x.done_at ? 'done' : ''}`}>
      <Check
        checked={x.done_at !== null}
        label={x.title}
        onChange={async (v) => {
          await repo.setTaskDone(x.id, v)
          if (v) toast(t('taskDone'))
        }}
      />
      <button type="button" className="title" onClick={onOpen}>
        <span className="row" style={{ gap: 6 }}>
          <PriorityMark p={x.priority} />
          <span className="grow">{x.title}</span>
        </span>
        {(due || time || where || x.notes) && (
          <span className="muted small task-meta">
            {(due || time) && <span className={late ? 'late' : x.due_date === today ? 'due-today' : ''}>📅 {[due, time].filter(Boolean).join(' · ')}</span>}
            {where && <span>{where}</span>}
            {x.notes && <span className="clamp1">{x.notes}</span>}
          </span>
        )}
      </button>
      {!x.done_at && (
        <button
          type="button"
          className="task-star pin"
          aria-pressed={!!x.home}
          aria-label={x.home ? t('unpinToday') : t('pinToday')}
          title={x.home ? t('unpinToday') : t('pinToday')}
          onClick={() => repo.setHome('task', x.id, !x.home)}
        >
          <IcPin />
        </button>
      )}
    </li>
  )
}

function ListSheet({ edit, onClose }: { edit?: TaskList; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [name, setName] = useState(edit?.title ?? '')
  const [color, setColor] = useState<string>(edit?.color || LIST_COLORS[0])
  return (
    <Sheet title={edit ? t('listOptions') : t('newList')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          if (edit) await repo.updateTaskList(edit.id, { title: name, color })
          else go({ name: 'tasks', view: await repo.createTaskList(name, color) })
          onClose()
        }}
      >
        <label className="field">
          <span>{t('listName')}</span>
          <input className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="field">
          <span>{t('listColor')}</span>
          <div className="row wrap" style={{ gap: 8 }}>
            {LIST_COLORS.map((c) => (
              <button key={c} type="button" className="swatch" aria-pressed={color === c} aria-label={c} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <button className="btn pri block" disabled={!name.trim()}>{edit ? t('save') : t('add')}</button>
      </form>
      {edit && (
        <>
          <ConfirmButton
            className="block"
            onConfirm={async () => {
              await repo.deleteTaskList(edit.id)
              go({ name: 'tasks' }, true)
              onClose()
            }}
          >
            {t('deleteList')}
          </ConfirmButton>
          <p className="muted small" style={{ margin: 0 }}>{t('deleteListHint')}</p>
        </>
      )}
    </Sheet>
  )
}
