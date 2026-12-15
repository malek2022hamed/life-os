import { T_PROJECTS, T_TASKS } from '../db/repo'
import { fmtDate, useT } from '../lib/i18n'
import { useLive } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcPlus } from '../ui/icons'
import { Bar, Empty } from '../ui/kit'
import { go } from '../ui/router'
import { ModuleHeader } from '../ui/ModuleHeader'

export function Projects({ onNew }: { onNew: () => void }) {
  const t = useT()
  const lang = usePrefs((p) => p.lang)
  const list = useLive((r) => r.listProjects(), [T_PROJECTS, T_TASKS])
  if (!list) return null

  return (
    <div className="page page-enter">
      <ModuleHeader space="projects" title={t('projects')} back={{ name: 'spaces' }}>
        {list.length > 0 && (
          <button className="btn pri sm" onClick={onNew}>
            <IcPlus /> {t('newProject')}
          </button>
        )}
      </ModuleHeader>

      {list.length === 0 ? (
        <Empty title={t('emptyProjectsTitle')} body={t('emptyProjectsBody')}>
          <button className="btn pri" onClick={onNew}>
            <IcPlus /> {t('newProject')}
          </button>
        </Empty>
      ) : (
        list.map((p) => (
          <a
            key={p.id}
            className="card proj"
            href={`#/projects/${p.id}`}
            style={{ textDecoration: 'none', color: 'inherit' }}
            onClick={(e) => {
              e.preventDefault()
              go({ name: 'project', id: p.id })
            }}
          >
            <div className="row between">
              <h2 className="h2 grow" style={{ overflowWrap: 'anywhere' }}>{p.title}</h2>
              <span className={`badge ${p.status}`}>{t(`st_${p.status}`)}</span>
            </div>
            {p.description && <p className="muted small" style={{ margin: 0 }}>{p.description}</p>}
            {p.total > 0 && (
              <div className="stack" style={{ gap: 6 }}>
                <Bar value={p.done / p.total} />
                <span className="muted small">{t('progress', { d: p.done, t: p.total })}</span>
              </div>
            )}
            {(p.stopped_at || p.due_date) && (
              <p className="small" style={{ margin: 0 }}>
                {p.stopped_at && <><span className="muted">{t('stoppedAt')}: </span>{p.stopped_at}</>}
                {p.stopped_at && p.due_date && ' · '}
                {p.due_date && <><span className="muted">{t('due')}: </span>{fmtDate(p.due_date, lang)}</>}
              </p>
            )}
          </a>
        ))
      )}
    </div>
  )
}
