// "Details" for a project, learning path or world: notes, links, resources, ideas and milestones.
import { useState, type ReactNode } from 'react'
import { ENTRY_KINDS, RESOURCE_TYPES, T, safeUrl, type Entry, type EntryKind, type OwnerType } from '../db/repo'
import { fmtDate, localDay, useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcBook, IcFlag, IcIdea, IcLink, IcNote, IcOpen, IcPin, IcPlus } from './icons'
import { Check, ConfirmButton, Sheet, toast } from './kit'

const ICON: Record<EntryKind, ReactNode> = { note: <IcNote />, link: <IcLink />, resource: <IcBook />, idea: <IcIdea />, milestone: <IcFlag /> }

export function Details({ owner, id }: { owner: OwnerType; id: string }) {
  const t = useT()
  const list = useLive((r) => r.listEntries(owner, id), [T.entries], [owner, id])
  const [filter, setFilter] = useState<EntryKind | 'all'>('all')
  const [editing, setEditing] = useState<{ kind: EntryKind; entry?: Entry } | null>(null)
  if (!list) return null
  const count = (k: EntryKind) => list.filter((e) => e.kind === k).length
  const shown = filter === 'all' ? list : list.filter((e) => e.kind === filter)
  const kinds = ENTRY_KINDS.filter((k) => count(k) > 0)

  return (
    <section className="card stack details">
      <div className="row between">
        <h2 className="h2" style={{ margin: 0 }}>{t('details')}</h2>
        <span className="muted small">{list.length || ''}</span>
      </div>

      <div className="addkinds" role="group" aria-label={t('details')}>
        {ENTRY_KINDS.map((k) => (
          <button key={k} className={`addkind k-${k}`} onClick={() => setEditing({ kind: k })}>
            {ICON[k]}
            <span>{t(`add_${k}` as Key)}</span>
            <IcPlus />
          </button>
        ))}
      </div>

      {kinds.length > 1 && (
        <div className="pills" role="group">
          <button className="pill" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('k_all')}</button>
          {kinds.map((k) => (
            <button key={k} className="pill" aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {t(`k_${k}` as Key)} · {count(k)}
            </button>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <p className="muted small">{t('noEntries')}</p>
      ) : (
        <ul className="entries">
          {shown.map((e, n) => (
            <EntryRow key={e.id} e={e} n={n} onEdit={() => setEditing({ kind: e.kind, entry: e })} />
          ))}
        </ul>
      )}

      {editing && <EntrySheet owner={owner} ownerId={id} kind={editing.kind} entry={editing.entry} onClose={() => setEditing(null)} />}
    </section>
  )
}

function EntryRow({ e, n, onEdit }: { e: Entry; n: number; onEdit: () => void }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const late = e.kind === 'milestone' && !e.done_at && e.due_date && e.due_date < localDay()
  let host = ''
  try {
    host = e.url ? new URL(e.url).hostname.replace(/^www\./, '') : ''
  } catch {
    host = e.url
  }
  return (
    <li className={`entry k-${e.kind} ${e.done_at ? 'done' : ''}`} style={{ ['--i' as string]: n }}>
      {e.kind === 'milestone' ? (
        <Check checked={!!e.done_at} label={e.title} onChange={(v) => repo.setEntryDone(e.id, v)} />
      ) : (
        <span className="entry-ic" aria-hidden="true">{ICON[e.kind]}</span>
      )}
      <button className="entry-main" onClick={onEdit}>
        <span className="entry-title">
          {e.pinned ? <IcPin /> : null}
          {e.title || e.body.split('\n')[0] || host}
        </span>
        <span className="entry-meta muted small">
          {e.kind === 'resource' && e.subtype && <span className="tag">{t(`r_${e.subtype}` as Key)}</span>}
          {e.kind === 'milestone' && e.due_date && <span className={late ? 'late' : ''}>{fmtDate(e.due_date, lang)}</span>}
          {host && <span dir="ltr">{host}</span>}
          {e.title && e.body && <span className="entry-body">{e.body}</span>}
        </span>
      </button>
      {e.url && (
        <a className="btn sm icon" href={e.url} target="_blank" rel="noopener noreferrer" aria-label={t('open')}>
          <IcOpen />
        </a>
      )}
    </li>
  )
}

function EntrySheet({ owner, ownerId, kind, entry, onClose }: { owner: OwnerType; ownerId: string; kind: EntryKind; entry?: Entry; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [title, setTitle] = useState(entry?.title ?? '')
  const [body, setBody] = useState(entry?.body ?? '')
  const [url, setUrl] = useState(entry?.url ?? '')
  const [subtype, setSubtype] = useState(entry?.subtype || (kind === 'resource' ? 'book' : ''))
  const [due, setDue] = useState(entry?.due_date ?? '')
  const [pinned, setPinned] = useState(!!entry?.pinned)
  const urlOk = (() => {
    try {
      safeUrl(url)
      return true
    } catch {
      return false
    }
  })()
  const hasUrl = kind === 'link' || kind === 'resource'
  const empty = !title.trim() && !body.trim() && !url.trim()

  return (
    <Sheet title={t(`add_${kind}` as Key)} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (ev) => {
          ev.preventDefault()
          if (empty) return toast(t('emptyEntry'))
          if (!urlOk) return toast(t('badUrl'))
          const input = { title, body, url: hasUrl ? url : '', subtype: kind === 'resource' ? subtype : '', due_date: kind === 'milestone' ? due : null, pinned }
          try {
            if (entry) await repo.updateEntry(entry.id, kind, input)
            else await repo.addEntry(owner, ownerId, kind, input)
            onClose()
          } catch (err) {
            toast(String((err as Error).message))
          }
        }}
      >
        {kind === 'resource' && (
          <div className="pills" role="group" aria-label={t('f_type')}>
            {RESOURCE_TYPES.map((r) => (
              <button type="button" key={r} className="pill" aria-pressed={subtype === r} onClick={() => setSubtype(r)}>
                {t(`r_${r}` as Key)}
              </button>
            ))}
          </div>
        )}
        <label className="field">
          <span>{t('f_title')}</span>
          <input className="input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />
        </label>
        {hasUrl && (
          <label className="field">
            <span>{t('f_url')}</span>
            <input className="input" dir="ltr" inputMode="url" value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} aria-invalid={!urlOk} />
            {!urlOk && <small className="late">{t('badUrl')}</small>}
            {kind === 'resource' && subtype === 'file' && <small className="muted">{t('fileHint')}</small>}
          </label>
        )}
        {kind === 'milestone' && (
          <label className="field">
            <span>{t('f_due')}</span>
            <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>{t('f_body')}</span>
          <textarea className="input" rows={kind === 'note' || kind === 'idea' ? 6 : 3} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          <span>{t('f_pin')}</span>
        </label>
        <button className="btn pri block" disabled={empty || !urlOk}>{t('save')}</button>
      </form>
      {entry && (
        <ConfirmButton
          className="block"
          onConfirm={async () => {
            await repo.deleteEntry(entry.id)
            onClose()
          }}
        >
          {t('delete')}
        </ConfirmButton>
      )}
    </Sheet>
  )
}

/** Pills to put a project, path or routine inside one of the user's worlds. Hidden until a world exists. */
export function WorldPicker({ table, id, worldId }: { table: 'projects' | 'paths' | 'routines' | 'hobbies' | 'media'; id: string; worldId?: string | null }) {
  const t = useT()
  const repo = useRepo()
  const worlds = useLive((r) => r.listWorlds(), [T.worlds])
  if (!worlds || worlds.length === 0) return null
  return (
    <div className="field">
      <span>{t('world')}</span>
      <div className="pills" role="group" aria-label={t('world')}>
        <button className="pill" aria-pressed={!worldId} onClick={() => repo.moveToWorld(table, id, null)}>{t('noWorld')}</button>
        {worlds.map((w) => (
          <button key={w.id} className="pill" aria-pressed={worldId === w.id} onClick={() => repo.moveToWorld(table, id, w.id)}>
            <i className={`dot w-${w.style}`} aria-hidden="true" /> {w.title}
          </button>
        ))}
      </div>
    </div>
  )
}
