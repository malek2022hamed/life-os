import { useEffect, useState } from 'react'
import { T } from '../db/repo'
import { PROJECT_STATUSES, STEP_KINDS, type Path, type Phase, type Step } from '../db/types'
import { useT } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcEdit, IcPlus } from '../ui/icons'
import { AddRow, Bar, Check, ConfirmButton, Empty, Sheet, toast } from '../ui/kit'
import { go } from '../ui/router'
import { startFocus } from '../ui/session'
import { Details, WorldPicker } from '../ui/Details'
import { LinksCard } from '../ui/Links'
import { BackBtn, ModuleHeader } from '../ui/ModuleHeader'

export function Learning() {
  const t = useT()
  const repo = useRepo()
  const [adding, setAdding] = useState(false)
  const list = useLive((r) => r.listPaths(), [T.paths, T.steps])
  if (!list) return null
  return (
    <div className="page page-enter">
      <ModuleHeader space="learning" title={t('learning')} back={{ name: 'spaces' }}>
        {list.length > 0 && <button className="btn pri sm" onClick={() => setAdding(true)}><IcPlus /> {t('newPath')}</button>}
      </ModuleHeader>
      {list.length === 0 ? (
        <Empty title={t('emptyPathsTitle')} body={t('emptyPathsBody')}>
          <button className="btn pri" onClick={() => setAdding(true)}><IcPlus /> {t('newPath')}</button>
        </Empty>
      ) : (
        list.map((p) => <PathCard key={p.id} p={p} />)
      )}
      {adding && (
        <NameSheet
          title={t('newPath')}
          label={t('pathName')}
          onClose={() => setAdding(false)}
          onSave={async (title, description) => {
            const id = await repo.createPath({ title, description })
            go({ name: 'path', id })
          }}
        />
      )}
    </div>
  )
}

function PathCard({ p }: { p: Path }) {
  const t = useT()
  const next = useLive((r) => r.nextStep(p.id), [T.steps, T.phases], [p.id])
  return (
    <a className="card proj" href={`#/learning/${p.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
      <div className="row between">
        <h2 className="h2 grow" style={{ overflowWrap: 'anywhere' }}>{p.title}</h2>
        <span className={`badge ${p.status}`}>{t(`st_${p.status}`)}</span>
      </div>
      {p.total > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <Bar value={p.done / p.total} />
          <span className="muted small">{t('progress', { d: p.done, t: p.total })}</span>
        </div>
      )}
      {next && <p className="small" style={{ margin: 0 }}><span className="muted">{t('nextStep')}: </span>{next.title}</p>}
      {p.stopped_at && <p className="small" style={{ margin: 0 }}><span className="muted">{t('stoppedAt')}: </span>{p.stopped_at}</p>}
    </a>
  )
}

export function PathPage({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const [editing, setEditing] = useState(false)
  const [step, setStep] = useState<Step | null>(null)
  const data = useLive(
    async (r) => {
      const [p, phases, steps, next] = await Promise.all([r.getPath(id), r.listPhases(id), r.listSteps(id), r.nextStep(id)])
      return { p, phases, steps, next }
    },
    [T.paths, T.phases, T.steps],
    [id],
  )
  if (!data) return null
  const { p, phases, steps, next } = data
  if (!p) return <div className="page"><BackBtn to={{ name: 'learning' }} /><p className="muted">{t('notFound')}</p></div>

  return (
    <div className="page page-enter">
      <ModuleHeader space="learning" title={p.title} sub={p.description} back={{ name: 'learning' }}>
        <button className="btn sm" onClick={() => setEditing(true)}><IcEdit /> {t('edit')}</button>
      </ModuleHeader>

      <section className="card stack">
        <div className="pills" role="group" aria-label={t('status')}>
          {PROJECT_STATUSES.map((s) => (
            <button key={s} className="pill" aria-pressed={p.status === s} onClick={() => repo.updatePath(p.id, { status: s })}>{t(`st_${s}`)}</button>
          ))}
        </div>
        {p.total > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <Bar value={p.done / p.total} />
            <span className="muted small">{t('progress', { d: p.done, t: p.total })}</span>
          </div>
        )}
        <StoppedAtField value={p.stopped_at} onSave={(v) => repo.updatePath(p.id, { stopped_at: v })} />
        <WorldPicker table="paths" id={p.id} worldId={p.world_id} />
      </section>

      {p.total > 0 && (
        <section className="card hero stack">
          <p className="eyebrow">{t('nextStep')}</p>
          {next ? (
            <>
              <h2 className="h2">{next.title}</h2>
              <p className="muted small" style={{ margin: 0 }}>{next.phase_title} · {t(`k_${next.kind}`)}{next.minutes ? ` · ${next.minutes} ${t('minutes')}` : ''}</p>
              <div className="row wrap">
                <button className="btn pri sm" onClick={() => startFocus(repo, { kind: 'focus', label: next.title, path_id: p.id, step_id: next.id, planned_min: next.minutes ?? usePrefs.getState().focusMin })}>{t('startFocus')}</button>
                <button className="btn sm" onClick={() => repo.setStepDone(next.id, true)}>{t('markDone')}</button>
                {next.link && <a className="btn sm" href={next.link} target="_blank" rel="noopener noreferrer">{t('open')}</a>}
              </div>
            </>
          ) : (
            <p style={{ margin: 0 }}>{t('allDone')}</p>
          )}
        </section>
      )}

      <section className="stack">
        <h2 className="h2">{t('phases')}</h2>
        {phases.length === 0 && <p className="muted small">{t('noPhases')}</p>}
        {phases.map((ph, i) => (
          <PhaseCard key={ph.id} n={i + 1} ph={ph} steps={steps.filter((s) => s.phase_id === ph.id)} onStep={setStep} />
        ))}
        <div className="card"><AddRow placeholder={t('addPhase')} onAdd={(v) => repo.createPhase(p.id, v)} /></div>
      </section>

      <Details owner="path" id={p.id} />
      <LinksCard type="path" id={p.id} />

      {editing && (
        <NameSheet
          title={t('edit')}
          label={t('pathName')}
          initial={[p.title, p.description]}
          onClose={() => setEditing(false)}
          onSave={(title, description) => repo.updatePath(p.id, { title, description })}
          onDelete={async () => (await repo.deletePath(p.id), go({ name: 'learning' }))}
          deleteLabel={t('deletePath')}
        />
      )}
      {step && <StepSheet s={step} onClose={() => setStep(null)} />}
    </div>
  )
}

function PhaseCard({ n, ph, steps, onStep }: { n: number; ph: Phase; steps: Step[]; onStep: (s: Step) => void }) {
  const t = useT()
  const repo = useRepo()
  const [renaming, setRenaming] = useState(false)
  const done = steps.filter((s) => s.done_at).length
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 4 }}>
        <div className="row grow">
          <span className={`phase-n ${steps.length && done === steps.length ? 'full' : ''}`}>{n}</span>
          <h3 className="h2 grow" style={{ fontSize: 16 }}>{ph.title}</h3>
        </div>
        <span className="muted small">{done}/{steps.length}</span>
        <button className="icon-btn" aria-label={t('rename')} onClick={() => setRenaming(true)}><IcEdit /></button>
      </div>
      <ul className="tasks">
        {steps.map((s) => (
          <li key={s.id} className={`task ${s.done_at ? 'done' : ''}`}>
            <Check checked={!!s.done_at} label={s.title} onChange={(v) => repo.setStepDone(s.id, v)} />
            <button className="title" onClick={() => onStep(s)}>
              {s.title}
              <span className="muted small" style={{ display: 'block' }}>{t(`k_${s.kind}`)}{s.minutes ? ` · ${s.minutes} ${t('minutes')}` : ''}{s.link ? ' · 🔗' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 8 }}><AddRow placeholder={t('addStep')} onAdd={(v) => repo.createStep(ph.path_id, ph.id, v)} /></div>
      {renaming && (
        <NameSheet
          title={t('rename')}
          label={t('phases')}
          initial={[ph.title]}
          noDesc
          onClose={() => setRenaming(false)}
          onSave={(title) => repo.renamePhase(ph.id, title)}
          onDelete={() => repo.deletePhase(ph.id)}
          deleteLabel={t('deletePhase')}
        />
      )}
    </div>
  )
}

function StepSheet({ s, onClose }: { s: Step; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [title, setTitle] = useState(s.title)
  const [kind, setKind] = useState(s.kind)
  const [minutes, setMinutes] = useState(s.minutes ? String(s.minutes) : '')
  const [link, setLink] = useState(s.link)
  return (
    <Sheet title={t('editStep')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await repo.updateStep(s.id, { title, kind, minutes: minutes ? Number(minutes) : null, link })
            onClose()
          } catch (err) {
            toast(/link/.test(String(err)) ? t('badLink') : String((err as Error).message))
          }
        }}
      >
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t('blockTitle')} maxLength={500} />
        <div className="field">
          <span>{t('stepKind')}</span>
          <div className="pills">
            {STEP_KINDS.map((k) => <button type="button" key={k} className="pill" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`k_${k}`)}</button>)}
          </div>
        </div>
        <label className="field"><span>{t('estMinutes')}</span><input className="input" type="number" min={1} max={600} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        <label className="field"><span>{t('linkUrl')}</span><input className="input" type="url" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" /></label>
        <button className="btn pri block" disabled={!title.trim()}>{t('save')}</button>
      </form>
      <ConfirmButton className="block" onConfirm={async () => (await repo.deleteStep(s.id), onClose())}>{t('deleteStep')}</ConfirmButton>
    </Sheet>
  )
}

/** Name + optional description sheet, shared by paths, phases, routines. */
export function NameSheet(props: {
  title: string
  label: string
  initial?: [string, string?]
  noDesc?: boolean
  onClose: () => void
  onSave: (title: string, description: string) => Promise<unknown>
  onDelete?: () => Promise<unknown>
  deleteLabel?: string
}) {
  const t = useT()
  const [title, setTitle] = useState(props.initial?.[0] ?? '')
  const [desc, setDesc] = useState(props.initial?.[1] ?? '')
  return (
    <Sheet title={props.title} onClose={props.onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          await props.onSave(title, desc)
          props.onClose()
        }}
      >
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={props.label} aria-label={props.label} maxLength={500} />
        {!props.noDesc && <textarea className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('projectDesc')} aria-label={t('description')} />}
        <button className="btn pri block" disabled={!title.trim()}>{t('save')}</button>
      </form>
      {props.onDelete && (
        <ConfirmButton className="block" onConfirm={async () => (await props.onDelete!(), props.onClose())}>{props.deleteLabel ?? t('delete')}</ConfirmButton>
      )}
    </Sheet>
  )
}

export function StoppedAtField({ value, onSave }: { value: string; onSave: (v: string) => unknown }) {
  const t = useT()
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <label className="field">
      <span>{t('stoppedAt')}</span>
      <textarea className="input" rows={2} value={v} placeholder={t('stoppedAtHint')} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
    </label>
  )
}
