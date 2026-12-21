// The General planet: to-dos and notes that belong to nothing else. Each one has a priority,
// can be pinned to Today, and can be linked to any project, planet or item.
import { useState } from 'react'
import { T, type HomeKind } from '../db/repo'
import { useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { IcNote, IcPin, IcPlus } from '../ui/icons'
import { AddRow, Check, Empty } from '../ui/kit'
import { ItemSheet, PriorityMark } from '../ui/ItemSheet'
import { ModuleHeader } from '../ui/ModuleHeader'

type Tab = 'todos' | 'notes'

export function Notes() {
  const t = useT()
  const repo = useRepo()
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('lifeos-notes-tab') === 'notes' ? 'notes' : 'todos'))
  const [open, setOpen] = useState<{ kind: HomeKind; id?: string } | null>(null)
  const data = useLive(async (r) => ({ todos: await r.listTodos(), notes: await r.listNotes() }), [T.tasks, T.notes])
  if (!data) return null
  const pick = (x: Tab) => {
    setTab(x)
    sessionStorage.setItem('lifeos-notes-tab', x)
  }
  const openCount = data.todos.filter((x) => !x.done_at).length

  return (
    <div className="page page-enter">
      <ModuleHeader space="notes" title={t('notes')} sub={t('notesSub')} back={{ name: 'spaces' }}>
        {tab === 'notes' && data.notes.length > 0 && (
          <button className="btn pri sm" onClick={() => setOpen({ kind: 'note' })}>
            <IcPlus /> {t('newNote')}
          </button>
        )}
      </ModuleHeader>

      <div className="pills" role="tablist">
        <button className="pill" role="tab" aria-selected={tab === 'todos'} aria-pressed={tab === 'todos'} onClick={() => pick('todos')}>
          {t('todos')}{openCount ? ` · ${openCount}` : ''}
        </button>
        <button className="pill" role="tab" aria-selected={tab === 'notes'} aria-pressed={tab === 'notes'} onClick={() => pick('notes')}>
          {t('notesTab')}{data.notes.length ? ` · ${data.notes.length}` : ''}
        </button>
      </div>

      {tab === 'todos' ? (
        <section className="card stack">
          <AddRow placeholder={t('addTodo')} onAdd={(v) => repo.createTask(null, v)} />
          {data.todos.length === 0 ? (
            <Empty title={t('noTodos')} body={t('noTodosBody')} />
          ) : (
            <ul className="tasks">
              {data.todos.map((x) => (
                <li key={x.id} className={`task ${x.done_at ? 'done' : ''}`}>
                  <Check checked={x.done_at !== null} label={x.title} onChange={(v) => repo.setTaskDone(x.id, v)} />
                  <button type="button" className="title" onClick={() => setOpen({ kind: 'task', id: x.id })}>
                    <span className="row" style={{ gap: 6 }}>
                      <PriorityMark p={x.priority} />
                      <span className="grow">{x.title}</span>
                    </span>
                    {x.notes && <span className="muted small clamp1">{x.notes}</span>}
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
              ))}
            </ul>
          )}
        </section>
      ) : data.notes.length === 0 ? (
        <Empty title={t('noNotes')} body={t('noNotesBody')}>
          <button className="btn pri" onClick={() => setOpen({ kind: 'note' })}>
            <IcPlus /> {t('newNote')}
          </button>
        </Empty>
      ) : (
        <ul className="notegrid">
          {data.notes.map((n, i) => (
            <li key={n.id} style={{ ['--i' as string]: i }}>
              <button type="button" className={`card notecard prio-${n.priority}`} onClick={() => setOpen({ kind: 'note', id: n.id })}>
                <span className="row" style={{ gap: 6 }}>
                  <IcNote />
                  <b className="grow">{n.title || t('untitledNote')}</b>
                  <PriorityMark p={n.priority} />
                  {!!n.home && <span className="pinned-ic" title={t('onToday')} aria-label={t('onToday')}><IcPin /></span>}
                </span>
                {n.body && <span className="muted small notebody">{n.body}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && <ItemSheet kind={open.kind} id={open.id} onClose={() => setOpen(null)} />}
    </div>
  )
}
