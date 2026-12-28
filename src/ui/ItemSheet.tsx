// Edit sheet for one to-do or note: text, priority, "on Today" and links. Opened from the General
// planet, from a project's task list and from the Today page, so the same controls work everywhere.
import { useEffect, useState } from 'react'
import { PRIORITIES, T, type HomeKind } from '../db/repo'
import { addDays } from '../lib/days'
import { localDay, useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { IcPin } from './icons'
import { ConfirmButton, Sheet, toast } from './kit'
import { LinksCard } from './Links'
import { RemindSelect, TimeInput } from './Remind'

export function PriorityPills({ value, onChange }: { value: number; onChange: (p: number) => void }) {
  const t = useT()
  return (
    <div className="pills" role="group" aria-label={t('priority')}>
      {PRIORITIES.map((p) => (
        <button key={p} type="button" className={`pill prio-pill prio-${p}`} aria-pressed={value === p} onClick={() => onChange(p)}>
          {p > 0 && <i className="prio-dot" aria-hidden="true" />}
          {t(`pr_${p}` as Key)}
        </button>
      ))}
    </div>
  )
}

/** A small coloured mark for priority; nothing for "none". */
export function PriorityMark({ p }: { p: number }) {
  const t = useT()
  if (!p) return null
  return <span className={`prio-mark prio-${p}`} title={`${t('priority')}: ${t(`pr_${p}` as Key)}`} aria-label={`${t('priority')}: ${t(`pr_${p}` as Key)}`} />
}

/** `id` undefined with kind 'note' makes a new note; after saving, the sheet keeps it open for links. */
export function ItemSheet({ kind, id: startId, onClose }: { kind: HomeKind; id?: string; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [id, setId] = useState(startId)
  const item = useLive(
    async (r) => {
      if (!id) return null
      if (kind === 'task') {
        const x = await r.getTask(id)
        return x && { title: x.title, body: x.notes, priority: x.priority, home: !!x.home, project: x.project_title, general: !x.project_id, list: x.list_id ?? null, due: x.due_date ?? null, time: x.due_min ?? null, remind: x.remind ?? null }
      }
      const n = await r.getNote(id)
      return n && { title: n.title, body: n.body, priority: n.priority, home: !!n.home, project: null, general: false, list: null, due: null, time: null, remind: null }
    },
    [T.tasks, T.notes, T.projects],
    [kind, id],
  )
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [priority, setPriority] = useState(0)
  const [home, setHome] = useState(false)
  const loadedKey = item ? `${kind}:${id}` : null
  // Fill the fields once per item, not on every live refresh (that would undo typing).
  const [filled, setFilled] = useState<string | null>(null)
  if (item && filled !== loadedKey) {
    setTitle(item.title)
    setBody(item.body)
    setPriority(item.priority)
    setHome(item.home)
    setFilled(loadedKey)
  }
  // Deleted elsewhere (another device, or from the list behind): close.
  // Only after it was loaded once: a just-made note is null for a moment before it loads.
  const gone = !!id && item === null && filled === `${kind}:${id}`
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])

  if (id && !item) return null
  const isNew = !id
  const empty = kind === 'task' ? !title.trim() : !title.trim() && !body.trim()

  const save = async () => {
    try {
      if (isNew) {
        const nid = await repo.createNote({ title, body, priority, home })
        setId(nid)
        toast(t('saved'))
        return
      }
      if (kind === 'task') await repo.updateTask(id, { title, notes: body })
      else await repo.updateNote(id, { title, body })
      onClose()
    } catch (e) {
      toast(String((e as Error).message))
    }
  }

  return (
    <Sheet title={kind === 'task' ? t('n_task') : isNew ? t('newNote') : t('n_note')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!empty) save()
        }}
      >
        {item?.project && <p className="muted small" style={{ margin: 0 }}>{t('todoIn')}: {item.project}</p>}
        <label className="field">
          <span>{kind === 'task' ? t('f_title') : t('noteTitle')}</span>
          <input className="input" value={title} maxLength={kind === 'task' ? 500 : 300} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>{kind === 'task' ? t('todoNotes') : t('f_body')}</span>
          <textarea className="input" rows={kind === 'note' ? 6 : 3} value={body} placeholder={t('noteBody')} onChange={(e) => setBody(e.target.value)} />
        </label>
        <div className="field">
          <span>{t('priority')}</span>
          <PriorityPills
            value={priority}
            onChange={(p) => {
              setPriority(p)
              if (id) repo.setPriority(kind, id, p)
            }}
          />
        </div>
        <button
          type="button"
          className="pill pin-toggle"
          aria-pressed={home}
          onClick={() => {
            setHome(!home)
            if (id) repo.setHome(kind, id, !home)
          }}
        >
          <IcPin /> {home ? t('onToday') : t('pinToday')}
        </button>
        {kind === 'task' && id && item && <TaskPlan id={id} general={item.general} list={item.list} due={item.due} time={item.time} remind={item.remind} />}
        <button className="btn pri block" disabled={empty}>{isNew ? t('add') : t('save')}</button>
      </form>
      {id && <LinksCard type={kind} id={id} />}
      {id && (
        <ConfirmButton
          className="block"
          onConfirm={async () => {
            if (kind === 'task') await repo.deleteTask(id)
            else await repo.deleteNote(id)
            onClose()
          }}
        >
          {t('delete')}
        </ConfirmButton>
      )}
    </Sheet>
  )
}

/** Due date, time, reminder and list for a task (a list only for general to-dos). Saves at once. */
function TaskPlan({ id, general, list, due, time, remind }: { id: string; general: boolean; list: string | null; due: string | null; time: number | null; remind: number | null }) {
  const t = useT()
  const repo = useRepo()
  const lists = useLive((r) => r.listTaskLists(), [T.taskLists])
  const today = localDay()
  const quick: [Key, string | null][] = [
    ['dueToday', today],
    ['dueTomorrow', addDays(today, 1)],
    ['dueNextWeek', addDays(today, 7)],
    ['dueNone', null],
  ]
  return (
    <>
      <div className="field">
        <span>{t('dueDate')}</span>
        <div className="row wrap" style={{ gap: 8 }}>
          <input className="input" type="date" value={due ?? ''} style={{ maxWidth: 180 }} aria-label={t('dueDate')} onChange={(e) => repo.setDue(id, e.target.value || null)} />
          <TimeInput
            value={time}
            label={t('timeOfDay')}
            onChange={async (min) => {
              if (min !== null && !due) await repo.setDue(id, today) // a time alone means today
              await repo.setTime(id, min)
            }}
          />
          {time !== null && <button type="button" className="btn sm ghost" onClick={() => repo.setTime(id, null)}>{t('timeNone')}</button>}
          <div className="pills">
            {quick.map(([k, d]) => (
              <button key={k} type="button" className="pill sm" aria-pressed={due === d} onClick={() => repo.setDue(id, d)}>
                {t(k)}
              </button>
            ))}
          </div>
        </div>
      </div>
      {time !== null && <RemindSelect value={remind} onChange={(v) => repo.setTaskRemind(id, v)} />}
      {general && lists && (
        <label className="field">
          <span>{t('taskList')}</span>
          <select className="input" value={list ?? ''} onChange={(e) => repo.setTaskList(id, e.target.value || null)}>
            <option value="">{t('inbox')}</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>
        </label>
      )}
    </>
  )
}
