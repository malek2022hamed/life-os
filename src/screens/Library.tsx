import { useEffect, useState } from 'react'
import { MEDIA_STATUSES, MEDIA_TYPES, T, safeUrl, type Media, type MediaStatus, type MediaType } from '../db/repo'
import { fmtDate, useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { Details, WorldPicker } from '../ui/Details'
import { IcClock, IcEdit, IcMinus, IcOpen, IcPlay, IcPlus, Svg } from '../ui/icons'
import { Bar, ConfirmButton, Empty, Sheet, toast } from '../ui/kit'
import { LinksCard } from '../ui/Links'
import { BackBtn, ModuleHeader } from '../ui/ModuleHeader'
import { go } from '../ui/router'
import { startFocus } from '../ui/session'
import { LogTimeSheet, TimeLog } from '../ui/TimeLog'

export const TYPE_ICON: Record<MediaType, string> = {
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM6.5 17A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5',
  course: 'M22 10 12 5 2 10l10 5zM6 12v5c3 2 9 2 12 0v-5',
  video: 'M3 5h13v14H3zM16 10l5-3v10l-5-3',
  article: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5',
  podcast: 'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 13v8M5 10a7 7 0 0 1 14 0M8.5 16.5a5 5 0 0 1-1-1.5',
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 12h18',
  series: 'M3 6h18v12H3zM8 21h8M12 18v3',
  game: 'M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.2 2l1.3-1.5h7l1.3 1.5A3 3 0 0 0 22 15l-.7-6.4A4 4 0 0 0 17.3 5z',
  other: 'M12 5v14M5 12h14',
}
const DEFAULT_UNIT: Record<MediaType, Key> = {
  book: 'u_pages', course: 'u_lessons', video: 'u_parts', article: 'u_parts', podcast: 'u_episodes', film: 'u_parts', series: 'u_episodes', game: 'u_percent', other: 'u_parts',
}

type Filter = 'all' | MediaType
type StatusTab = 'now' | 'queued' | 'done' | 'all'

export function Library() {
  const t = useT()
  const list = useLive((r) => r.listMedia(), [T.media])
  const [filter, setFilter] = useState<Filter>('all')
  const [tab, setTab] = useState<StatusTab>('now')
  const [adding, setAdding] = useState(false)
  if (!list) return null
  const types = MEDIA_TYPES.filter((ty) => list.some((m) => m.type === ty))
  const byTab = (m: Media) => tab === 'all' || (tab === 'now' ? m.status === 'active' : tab === 'queued' ? m.status === 'queued' : m.status === 'done' || m.status === 'dropped')
  const shown = list.filter((m) => (filter === 'all' || m.type === filter) && byTab(m))
  const n = (s: MediaStatus) => list.filter((m) => m.status === s).length

  return (
    <div className="page page-enter">
      <ModuleHeader space="library" title={t('library')} sub={t('librarySub')} back={{ name: 'spaces' }}>
        <button className="btn pri sm" onClick={() => setAdding(true)}>
          <IcPlus /> {t('addMedia')}
        </button>
      </ModuleHeader>

      {list.length === 0 ? (
        <Empty title={t('noMedia')} body={t('noMediaBody')}>
          <button className="btn pri" onClick={() => setAdding(true)}>
            <IcPlus /> {t('addMedia')}
          </button>
        </Empty>
      ) : (
        <>
          <div className="wstats">
            <div><b>{n('active')}</b><span>{t('ms_active')}</span></div>
            <div><b>{n('queued')}</b><span>{t('ms_queued')}</span></div>
            <div><b>{n('done')}</b><span>{t('ms_done')}</span></div>
          </div>
          <div className="pills" role="group">
            {(['now', 'queued', 'done', 'all'] as StatusTab[]).map((k) => (
              <button key={k} className="pill" aria-pressed={tab === k} onClick={() => setTab(k)}>{t(`lt_${k}` as Key)}</button>
            ))}
          </div>
          {types.length > 1 && (
            <div className="pills" role="group">
              <button className="pill" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('k_all')}</button>
              {types.map((ty) => (
                <button key={ty} className="pill" aria-pressed={filter === ty} onClick={() => setFilter(ty)}>
                  <Svg d={TYPE_ICON[ty]} /> {t(`mt_${ty}` as Key)}
                </button>
              ))}
            </div>
          )}
          {shown.length === 0 ? (
            <p className="muted small">{t('nothingHere')}</p>
          ) : (
            <div className="stack">
              {shown.map((m, i) => (
                <MediaCard key={m.id} m={m} n={i} />
              ))}
            </div>
          )}
        </>
      )}
      {adding && <MediaSheet onClose={() => setAdding(false)} />}
    </div>
  )
}

function MediaCard({ m, n }: { m: Media; n: number }) {
  const t = useT()
  const repo = useRepo()
  const unit = m.unit || t(DEFAULT_UNIT[m.type])
  return (
    <article className={`card mediacard ms-${m.status}`} style={{ ['--i' as string]: n }}>
      <button className="hobby-open" onClick={() => go({ name: 'media', id: m.id })}>
        <span className={`mtype mt-${m.type}`}><Svg d={TYPE_ICON[m.type]} /></span>
        <span className="grow" style={{ minWidth: 0 }}>
          <b className="hobby-title">{m.title}</b>
          <small className="muted" style={{ display: 'block' }}>
            {t(`mt_${m.type}` as Key)}
            {m.creator ? ` · ${m.creator}` : ''} · {t(`ms_${m.status}` as Key)}
          </small>
        </span>
      </button>
      {m.total > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <Bar value={m.cur / m.total} />
          <div className="row between">
            <span className="muted small">{t('progOf', { c: m.cur, t: m.total, u: unit })}</span>
            {m.status !== 'done' && (
              <button className="btn sm" onClick={() => repo.setProgress(m.id, m.cur + 1)}>
                +1 {unit}
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  )
}

function MediaSheet({ m, onClose }: { m?: Media; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [type, setType] = useState<MediaType>(m?.type ?? 'book')
  const [title, setTitle] = useState(m?.title ?? '')
  const [creator, setCreator] = useState(m?.creator ?? '')
  const [url, setUrl] = useState(m?.url ?? '')
  const [total, setTotal] = useState(m?.total ?? 0)
  const [unit, setUnit] = useState(m?.unit ?? '')
  const [status, setStatus] = useState<MediaStatus>(m?.status ?? 'queued')
  const urlOk = (() => {
    try {
      safeUrl(url)
      return true
    } catch {
      return false
    }
  })()
  return (
    <Sheet title={m ? t('edit') : t('addMedia')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim() || !urlOk) return
          try {
            if (m) await repo.updateMedia(m.id, { title, type, creator, url, total, unit, status })
            else {
              const id = await repo.createMedia({ title, type, creator, url, total, unit, status })
              go({ name: 'media', id })
            }
            onClose()
          } catch (err) {
            toast(String((err as Error).message))
          }
        }}
      >
        <div className="pills" role="group" aria-label={t('f_type')}>
          {MEDIA_TYPES.map((ty) => (
            <button type="button" key={ty} className="pill" aria-pressed={type === ty} onClick={() => setType(ty)}>
              <Svg d={TYPE_ICON[ty]} /> {t(`mt_${ty}` as Key)}
            </button>
          ))}
        </div>
        <label className="field">
          <span>{t('f_title')}</span>
          <input className="input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('creator')}</span>
          <input className="input" value={creator} maxLength={200} onChange={(e) => setCreator(e.target.value)} />
        </label>
        <div className="row" style={{ alignItems: 'end' }}>
          <label className="field grow">
            <span>{t('totalAmount')}</span>
            <input className="input" type="number" min={0} value={total} onChange={(e) => setTotal(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label className="field grow">
            <span>{t('unit')}</span>
            <input className="input" value={unit} placeholder={t(DEFAULT_UNIT[type])} maxLength={30} onChange={(e) => setUnit(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>{t('f_url')}</span>
          <input className="input" dir="ltr" inputMode="url" value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} aria-invalid={!urlOk} />
          {!urlOk && <small className="late">{t('badUrl')}</small>}
        </label>
        <div className="pills" role="group" aria-label={t('status')}>
          {MEDIA_STATUSES.map((s) => (
            <button type="button" key={s} className="pill" aria-pressed={status === s} onClick={() => setStatus(s)}>{t(`ms_${s}` as Key)}</button>
          ))}
        </div>
        <button className="btn pri block" disabled={!title.trim() || !urlOk}>{t('save')}</button>
      </form>
      {m && (
        <ConfirmButton
          className="block"
          onConfirm={async () => {
            await repo.deleteMedia(m.id)
            onClose()
            go({ name: 'library' })
          }}
        >
          {t('delete')}
        </ConfirmButton>
      )}
    </Sheet>
  )
}

export function MediaPage({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const m = useLive((r) => r.getMedia(id), [T.media], [id])
  const [editing, setEditing] = useState(false)
  const [logging, setLogging] = useState(false)
  const [val, setVal] = useState(0)
  useEffect(() => setVal(m?.cur ?? 0), [m?.cur])
  if (m === undefined) return null
  if (!m)
    return (
      <div className="page page-enter">
        <BackBtn to={{ name: 'library' }} />
        <p className="muted">{t('notFound')}</p>
      </div>
    )
  const unit = m.unit || t(DEFAULT_UNIT[m.type])
  return (
    <div className="page page-enter">
      <ModuleHeader space="library" title={m.title} sub={m.creator} eyebrow={`${t('library')} · ${t(`mt_${m.type}` as Key)}`} back={{ name: 'library' }}>
        <button className="btn sm" onClick={() => setEditing(true)}>
          <IcEdit /> {t('edit')}
        </button>
      </ModuleHeader>

      <section className="card stack">
        <div className="pills" role="group" aria-label={t('status')}>
          {MEDIA_STATUSES.map((s) => (
            <button key={s} className="pill" aria-pressed={m.status === s} onClick={() => repo.updateMedia(m.id, { status: s })}>{t(`ms_${s}` as Key)}</button>
          ))}
        </div>
        <div className="progctl">
          <button className="icon-btn" aria-label="-1" onClick={() => repo.setProgress(m.id, Math.max(0, m.cur - 1))}><IcMinus /></button>
          <label className="grow stack" style={{ gap: 4, alignItems: 'center' }}>
            <input
              className="input big-num"
              type="number"
              min={0}
              value={val}
              aria-label={unit}
              onChange={(e) => setVal(Number(e.target.value))}
              onBlur={() => val !== m.cur && repo.setProgress(m.id, Math.max(0, val || 0)).catch(() => toast(t('badMinutes')))}
            />
            <span className="muted small">{m.total > 0 ? t('ofTotal', { t: m.total, u: unit }) : unit}</span>
          </label>
          <button className="icon-btn" aria-label="+1" onClick={() => repo.setProgress(m.id, m.cur + 1)}><IcPlus /></button>
        </div>
        {m.total > 0 && <Bar value={m.cur / m.total} />}
        <dl className="meta">
          {m.started_on && (<><dt>{t('startedOn')}</dt><dd>{fmtDate(m.started_on, lang)}</dd></>)}
          {m.finished_on && (<><dt>{t('finishedOn')}</dt><dd>{fmtDate(m.finished_on, lang)}</dd></>)}
        </dl>
        <div className="row wrap">
          <button className="btn pri" onClick={() => startFocus(repo, { kind: 'focus', label: m.title, media_id: m.id, planned_min: usePrefs.getState().focusMin })}>
            <IcPlay /> {t('startFocus')}
          </button>
          <button className="btn" onClick={() => setLogging(true)}>
            <IcClock /> {t('logTime')}
          </button>
          {m.url && (
            <a className="btn" href={m.url} target="_blank" rel="noopener noreferrer">
              <IcOpen /> {t('open')}
            </a>
          )}
        </div>
        <WorldPicker table="media" id={m.id} worldId={m.world_id} />
      </section>

      <TimeLog field="media_id" id={m.id} />
      <Details owner="media" id={m.id} />
      <LinksCard type="media" id={m.id} />

      {editing && <MediaSheet m={m} onClose={() => setEditing(false)} />}
      {logging && <LogTimeSheet label={m.title} ids={{ media_id: m.id }} onClose={() => setLogging(false)} />}
    </div>
  )
}
