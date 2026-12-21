// The Notes section: real folders and sub-folders, notes in the full editor (NoteEditor),
// search, sort, Recently deleted, Import and the Export Center. To-dos live in the Tasks section;
// a note and a task can be linked without merging the two.
import { useMemo, useRef, useState } from 'react'
import { descendants, T, type Folder, type NoteRow, type NoteSort } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcDownload, IcMore, IcPin, IcPlus, IcSearch, IcTrash, IcUpload } from '../ui/icons'
import { ConfirmButton, Empty, Sheet, toast } from '../ui/kit'
import { ExportSheet } from '../ui/ExportCenter'
import { ModuleHeader } from '../ui/ModuleHeader'
import { go } from '../ui/router'
import { folderLabel, MoveSheet } from '../ui/FolderPick'

/** Where the page is: the top level, every note, Recently deleted, or one folder (its id). */
type Place = 'root' | 'all' | 'trash' | string

const IMPORT_ACCEPT = '.md,.markdown,.txt,.html,.htm,.json,.zip'

const SORTS: NoteSort[] = ['edited', 'created', 'title']

export function Notes({ folder }: { folder?: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const place: Place = folder ?? 'root'
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<NoteSort>(() => (localStorage.getItem('lifeos-notes-sort') as NoteSort) || 'edited')
  const [folderSheet, setFolderSheet] = useState<{ mode: 'new' | 'edit'; folder?: Folder } | null>(null)
  const [exporting, setExporting] = useState<null | { kind: 'all' } | { kind: 'folder'; id: string }>(null)
  const importInput = useRef<HTMLInputElement>(null)

  const data = useLive(
    async (r) => {
      const [folders, counts] = await Promise.all([r.listFolders(), r.folderCounts()])
      const notes = q.trim()
        ? await r.searchNotes(q)
        : place === 'trash'
          ? await r.trash()
          : await r.notesIn(place === 'root' ? null : place, sort)
      return { folders, counts, notes }
    },
    [T.folders, T.notes],
    [place, q, sort],
  )
  const fmt = useMemo(() => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), [lang])
  if (!data) return null
  const { folders, counts, notes } = data
  const current = folders.find((f) => f.id === place) ?? null
  if (place !== 'root' && place !== 'all' && place !== 'trash' && !current) {
    // the folder was deleted (here or on another device)
    queueMicrotask(() => go({ name: 'notes' }, true))
    return null
  }
  const inFolder = current ? current.id : null
  const subs = place === 'root' ? folders.filter((f) => !f.parent_id) : current ? folders.filter((f) => f.parent_id === current.id) : []
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const deep = (id: string) => [id, ...descendants(folders, id)].reduce((a, k) => a + (counts[k] ?? 0), 0)
  const crumbs: Folder[] = []
  for (let f = current; f; f = f.parent_id ? (folders.find((x) => x.id === f!.parent_id) ?? null) : null) crumbs.unshift(f)
  const searching = !!q.trim()

  const newNote = async () => {
    const id = await repo.newNote(inFolder)
    go({ name: 'note', id })
  }
  const title = place === 'all' ? t('allNotes') : place === 'trash' ? t('trash') : current ? current.title : t('notesTitle')

  return (
    <div className="page page-enter">
      <ModuleHeader space="notes" title={t('notesTitle')} sub={t('notesSub2')} back={{ name: 'spaces' }}>
        <button className="btn pri sm" onClick={newNote}>
          <IcPlus /> {t('newNote')}
        </button>
      </ModuleHeader>

      <div className="nb">
        <aside className="nb-tree card notes-tree" aria-label={t('folders')}>
          <button className="nb-place" aria-current={place === 'root' ? 'page' : undefined} onClick={() => go({ name: 'notes' })}>
            🗂 <span className="grow">{t('notesHome')}</span>
            <span className="muted small">{counts[''] ?? 0}</span>
          </button>
          <button className="nb-place" aria-current={place === 'all' ? 'page' : undefined} onClick={() => go({ name: 'notes', folder: 'all' })}>
            📚 <span className="grow">{t('allNotes')}</span>
            <span className="muted small">{total}</span>
          </button>
          <Tree folders={folders} parent={null} depth={0} place={place} count={deep} />
          <button className="nb-place" aria-current={place === 'trash' ? 'page' : undefined} onClick={() => go({ name: 'notes', folder: 'trash' })}>
            <IcTrash /> <span className="grow">{t('trash')}</span>
          </button>
          <button className="btn sm block" onClick={() => setFolderSheet({ mode: 'new' })}>
            <IcPlus /> {t('newFolder')}
          </button>
        </aside>

        <div className="nb-main stack">
          <div className="row nb-tools">
            <label className="search input grow">
              <IcSearch />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchNotes')} aria-label={t('searchNotes')} />
            </label>
            <button className="icon-btn" title={t('importNotes')} aria-label={t('importNotes')} onClick={() => importInput.current?.click()}>
              <IcUpload />
            </button>
            <button className="icon-btn" title={t('exportCenter')} aria-label={t('exportCenter')} onClick={() => setExporting(current ? { kind: 'folder', id: current.id } : { kind: 'all' })}>
              <IcDownload />
            </button>
          </div>

          {!searching && (
            <nav className="crumbs" aria-label={t('folders')}>
              <button onClick={() => go({ name: 'notes' })}>{t('notesHome')}</button>
              {place === 'all' || place === 'trash' ? (
                <span aria-current="page">{title}</span>
              ) : (
                crumbs.map((f, i) => (
                  <button key={f.id} aria-current={i === crumbs.length - 1 ? 'page' : undefined} onClick={() => go({ name: 'notes', folder: f.id })}>
                    {f.title}
                  </button>
                ))
              )}
              {current && (
                <button className="icon-btn sm" aria-label={t('folderOptions')} title={t('folderOptions')} onClick={() => setFolderSheet({ mode: 'edit', folder: current })}>
                  <IcMore />
                </button>
              )}
            </nav>
          )}

          {!searching && place === 'root' && (
            <div className="pills nb-quick">
              <button className="pill" onClick={() => go({ name: 'notes', folder: 'all' })}>📚 {t('allNotes')} · {total}</button>
              <button className="pill" onClick={() => go({ name: 'notes', folder: 'trash' })}>🗑 {t('trash')}</button>
            </div>
          )}
          {!searching && (place === 'root' || current) && (
            <section className="stack nb-subs">
              {subs.length > 0 && (
                <ul className="folder-grid">
                  {subs.map((f) => (
                    <li key={f.id}>
                      <button className="folder-card" onClick={() => go({ name: 'notes', folder: f.id })}>
                        <span className="folder-ic" aria-hidden="true">📁</span>
                        <b className="grow">{f.title}</b>
                        <span className="muted small">{deep(f.id)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button className="btn sm nb-newfolder" onClick={() => setFolderSheet({ mode: 'new' })}>
                <IcPlus /> {current ? t('newSubfolder') : t('newFolder')}
              </button>
            </section>
          )}

          {!searching && place !== 'trash' && (
            <div className="row between wrap">
              <h2 className="h2">{place === 'root' ? t('looseNotes') : t('notesTab')} · {notes.length}</h2>
              <div className="pills" role="group" aria-label={t('sortBy')}>
                {SORTS.map((s) => (
                  <button key={s} className="pill sm" aria-pressed={sort === s} onClick={() => (setSort(s), localStorage.setItem('lifeos-notes-sort', s))}>
                    {t(`sort_${s}` as Key)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {place === 'trash' && !searching && <p className="muted small">{t('trashHint')}</p>}

          {notes.length === 0 ? (
            searching ? (
              <p className="muted">{t('noResults')}</p>
            ) : place === 'trash' ? (
              <p className="muted">{t('trashEmpty')}</p>
            ) : (
              <Empty title={t('noNotes')} body={t('noNotesBody2')}>
                <button className="btn pri" onClick={newNote}>
                  <IcPlus /> {t('newNote')}
                </button>
              </Empty>
            )
          ) : (
            <ul className="notelist">
              {notes.map((n, i) => (
                <li key={n.id} style={{ ['--i' as string]: i }}>
                  {place === 'trash' && !searching ? (
                    <div className="card notecard row">
                      <span className="grow stack" style={{ gap: 2 }}>
                        <b>{n.title || t('untitledNote')}</b>
                        {n.body && <span className="muted small clamp1">{n.body}</span>}
                      </span>
                      <button className="btn sm" onClick={async () => (await repo.restoreNote(n.id), toast(t('restored')))}>
                        {t('restore')}
                      </button>
                    </div>
                  ) : (
                    <NoteCard n={n} folder={place === 'all' || searching ? folderLabel(folders, n.folder_id, t) : null} date={fmt.format(new Date(n.edited_at || n.created_at))} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <input
        ref={importInput}
        type="file"
        multiple
        hidden
        accept={IMPORT_ACCEPT}
        onChange={async (e) => {
          const list = [...(e.target.files ?? [])]
          e.target.value = ''
          if (!list.length) return
          toast(t('importing'))
          const { importFiles } = await import('../notes/io')
          const res = await importFiles(repo, list, inFolder)
          toast(t('imported', { n: res.notes, f: res.folders }) + (res.skipped.length ? ` · ${t('importSkipped', { n: res.skipped.length })}` : ''))
        }}
      />
      {folderSheet && <FolderSheet folders={folders} parent={inFolder} edit={folderSheet.folder} onExport={(id) => (setFolderSheet(null), setExporting({ kind: 'folder', id }))} onClose={() => setFolderSheet(null)} />}
      {exporting && <ExportSheet scope={exporting} onClose={() => setExporting(null)} />}
    </div>
  )
}

function NoteCard({ n, folder, date }: { n: NoteRow; folder: string | null; date: string }) {
  const t = useT()
  return (
    <button type="button" className="card notecard" onClick={() => go({ name: 'note', id: n.id })}>
      <span className="row" style={{ gap: 6 }}>
        <b className="grow clamp1">{n.title || firstLine(n.body) || t('untitledNote')}</b>
        {!!n.home && (
          <span className="pinned-ic" title={t('onToday')} aria-label={t('onToday')}>
            <IcPin />
          </span>
        )}
      </span>
      {n.body && <span className="muted small notebody">{n.title ? n.body : n.body.split('\n').slice(1).join(' ')}</span>}
      <span className="muted small note-foot">
        {date}
        {folder && <> · 📁 {folder}</>}
      </span>
    </button>
  )
}

const firstLine = (s: string) => s.split('\n').find((l) => l.trim())?.slice(0, 80) ?? ''

function Tree({ folders, parent, depth, place, count }: { folders: Folder[]; parent: string | null; depth: number; place: Place; count: (id: string) => number }) {
  const kids = folders.filter((f) => f.parent_id === parent)
  if (!kids.length) return null
  return (
    <ul className="nb-branch" role={depth ? 'group' : 'tree'}>
      {kids.map((f) => (
        <li key={f.id} role="treeitem" aria-selected={place === f.id}>
          <button className="nb-place" style={{ paddingInlineStart: 10 + depth * 14 }} aria-current={place === f.id ? 'page' : undefined} onClick={() => go({ name: 'notes', folder: f.id })}>
            📁 <span className="grow clamp1">{f.title}</span>
            <span className="muted small">{count(f.id)}</span>
          </button>
          <Tree folders={folders} parent={f.id} depth={depth + 1} place={place} count={count} />
        </li>
      ))}
    </ul>
  )
}

/** New folder (inside the current one), or rename / move / export / delete one. */
function FolderSheet({ folders, parent, edit, onExport, onClose }: { folders: Folder[]; parent: string | null; edit?: Folder; onExport: (id: string) => void; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [name, setName] = useState(edit?.title ?? '')
  const [moving, setMoving] = useState(false)
  if (moving && edit)
    return (
      <MoveSheet
        folders={folders}
        current={edit.parent_id}
        exclude={[edit.id, ...descendants(folders, edit.id)]}
        onPick={async (p) => {
          await repo.moveFolder(edit.id, p)
          onClose()
        }}
        onClose={onClose}
      />
    )
  return (
    <Sheet title={edit ? t('folderOptions') : parent ? t('newSubfolder') : t('newFolder')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          if (edit) await repo.renameFolder(edit.id, name)
          else {
            const id = await repo.createFolder(name, parent)
            go({ name: 'notes', folder: id })
          }
          onClose()
        }}
      >
        <label className="field">
          <span>{t('folderName')}</span>
          <input className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn pri block" disabled={!name.trim()}>
          {edit ? t('save') : t('add')}
        </button>
      </form>
      {edit && (
        <div className="stack">
          <button className="btn block" onClick={() => setMoving(true)}>📁 {t('moveFolder')}</button>
          <button className="btn block" onClick={() => onExport(edit.id)}>
            <IcDownload /> {t('exportFolder')}
          </button>
          <ConfirmButton
            className="block"
            onConfirm={async () => {
              await repo.deleteFolder(edit.id)
              toast(t('folderDeleted'))
              go(edit.parent_id ? { name: 'notes', folder: edit.parent_id } : { name: 'notes' }, true)
              onClose()
            }}
          >
            {t('deleteFolder')}
          </ConfirmButton>
          <p className="muted small" style={{ margin: 0 }}>{t('deleteFolderHint')}</p>
        </div>
      )}
    </Sheet>
  )
}
