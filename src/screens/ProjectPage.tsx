import { useEffect, useState } from 'react'
import { T_META, T_PROJECTS, T_TASKS } from '../db/repo'
import { PROJECT_STATUSES, type Project } from '../db/types'
import { localDay, useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcEdit } from '../ui/icons'
import { Details, WorldPicker } from '../ui/Details'
import { LinksCard } from '../ui/Links'
import { BackBtn, ModuleHeader } from '../ui/ModuleHeader'
import { startFocus } from '../ui/session'
import { AddRow, Bar, ConfirmButton, Sheet } from '../ui/kit'
import { go } from '../ui/router'
import { TaskRow } from '../ui/TaskRow'

export function ProjectPage({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const day = localDay()
  const data = useLive(
    async (r) => {
      const [p, tasks, main] = await Promise.all([r.getProject(id), r.listTasks(id), r.getMain(day)])
      return { p, tasks, mainId: main?.id ?? null }
    },
    [T_PROJECTS, T_TASKS, T_META],
    [id, day],
  )
  const [editing, setEditing] = useState(false)

  if (!data) return null
  const { p, tasks, mainId } = data
  if (!p)
    return (
      <div className="page page-enter">
        <BackBtn to={{ name: 'projects' }} />
        <p className="muted">{t('notFound')}</p>
      </div>
    )

  return (
    <div className="page page-enter">
      <ModuleHeader space="projects" title={p.title} sub={p.description} back={{ name: 'projects' }}>
        <button className="btn sm" onClick={() => startFocus(repo, { kind: 'focus', label: p.title, project_id: p.id, planned_min: usePrefs.getState().focusMin })}>{t('startFocus')}</button>
        <button className="btn sm" onClick={() => setEditing(true)}>
          <IcEdit /> {t('edit')}
        </button>
      </ModuleHeader>

      <section className="card stack">
        <div className="pills" role="group" aria-label={t('status')}>
          {PROJECT_STATUSES.map((s) => (
            <button key={s} className="pill" aria-pressed={p.status === s} onClick={() => repo.updateProject(p.id, { status: s })}>
              {t(`st_${s}`)}
            </button>
          ))}
        </div>
        {p.total > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <Bar value={p.done / p.total} />
            <span className="muted small">{t('progress', { d: p.done, t: p.total })}</span>
          </div>
        )}
        <StoppedAt p={p} />
        <WorldPicker table="projects" id={p.id} worldId={p.world_id} />
        <label className="field">
          <span>{t('due')}</span>
          <input
            className="input"
            type="date"
            value={p.due_date ?? ''}
            onChange={(e) => repo.updateProject(p.id, { due_date: e.target.value || null })}
          />
        </label>
      </section>

      <section className="card">
        <h2 className="h2" style={{ marginBottom: 4 }}>{t('tasks')}</h2>
        {tasks.length === 0 ? (
          <p className="muted small">{t('noTasks')}</p>
        ) : (
          <ul className="tasks">
            {tasks.map((x) => (
              <TaskRow key={x.id} task={x} isMain={x.id === mainId} />
            ))}
          </ul>
        )}
        <div style={{ marginTop: 10 }}>
          <AddRow placeholder={t('addTask')} onAdd={(v) => repo.createTask(p.id, v)} />
        </div>
      </section>

      <Details owner="project" id={p.id} />
      <LinksCard type="project" id={p.id} />

      {editing && <EditProject p={p} onClose={() => setEditing(false)} />}
    </div>
  )
}

function StoppedAt({ p }: { p: Project }) {
  const t = useT()
  const repo = useRepo()
  const [v, setV] = useState(p.stopped_at)
  useEffect(() => setV(p.stopped_at), [p.stopped_at])
  return (
    <label className="field">
      <span>{t('stoppedAt')}</span>
      <textarea
        className="input"
        rows={2}
        value={v}
        placeholder={t('stoppedAtHint')}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== p.stopped_at && repo.updateProject(p.id, { stopped_at: v })}
      />
    </label>
  )
}

function EditProject({ p, onClose }: { p: Project; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [title, setTitle] = useState(p.title)
  const [desc, setDesc] = useState(p.description)
  return (
    <Sheet title={t('edit')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          await repo.updateProject(p.id, { title, description: desc })
          onClose()
        }}
      >
        <label className="field">
          <span>{t('projectName')}</span>
          <input className="input" value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('description')}</span>
          <textarea className="input" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <button className="btn pri block" disabled={!title.trim()}>{t('save')}</button>
      </form>
      <ConfirmButton
        className="block"
        onConfirm={async () => {
          await repo.deleteProject(p.id)
          onClose()
          go({ name: 'projects' })
        }}
      >
        {t('deleteProject')}
      </ConfirmButton>
    </Sheet>
  )
}
