import { useState } from 'react'
import type { Task } from '../db/types'
import { localDay, useT } from '../lib/i18n'
import { useRepo } from '../state/data'
import { IcMore, IcPin, IcStar, IcTrash } from './icons'
import { ItemSheet, PriorityMark } from './ItemSheet'
import { Check } from './kit'

export function TaskRow({ task, isMain, sub }: { task: Task; isMain: boolean; sub?: string | null }) {
  const repo = useRepo()
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [options, setOptions] = useState(false)
  const [val, setVal] = useState(task.title)
  const done = task.done_at !== null

  const commit = async () => {
    setEditing(false)
    if (val.trim() && val.trim() !== task.title) await repo.updateTask(task.id, { title: val })
    else setVal(task.title)
  }

  return (
    <li className={`task ${done ? 'done' : ''}`}>
      <Check checked={done} label={task.title} onChange={(v) => repo.setTaskDone(task.id, v)} />
      {editing ? (
        <input
          className="input edit"
          autoFocus
          value={val}
          maxLength={500}
          onChange={(e) => setVal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
            if (e.key === 'Escape') {
              setVal(task.title)
              setEditing(false)
            }
          }}
        />
      ) : (
        <button type="button" className="title" onClick={() => setEditing(true)} aria-label={`${t('edit')}: ${task.title}`}>
          <span className="row" style={{ gap: 6 }}>
            <PriorityMark p={task.priority} />
            <span className="grow">{task.title}</span>
            {!!task.home && <span className="pinned-ic" title={t('onToday')} aria-label={t('onToday')}><IcPin /></span>}
          </span>
          {sub && <span className="muted small" style={{ display: 'block' }}>{sub}</span>}
        </button>
      )}
      {!editing && !done && (
        <button
          type="button"
          className="task-star"
          aria-pressed={isMain}
          aria-label={isMain ? t('isMain') : t('setMain')}
          title={isMain ? t('isMain') : t('setMain')}
          onClick={() => repo.setMain(localDay(), isMain ? null : task.id)}
        >
          <IcStar />
        </button>
      )}
      {!editing && (
        <button type="button" className="task-star" aria-label={t('options')} title={t('options')} onClick={() => setOptions(true)}>
          <IcMore />
        </button>
      )}
      {options && <ItemSheet kind="task" id={task.id} onClose={() => setOptions(false)} />}
      {editing && (
        <button type="button" className="star" aria-label={t('delete')} onMouseDown={(e) => e.preventDefault()} onClick={() => repo.deleteTask(task.id)}>
          <IcTrash />
        </button>
      )}
    </li>
  )
}
