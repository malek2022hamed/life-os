// One note in the full editor: title, formatting toolbar, text with images, tables, task lists,
// links and attachments. Saves by itself while you type. Loaded only when a note is opened.
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_FILE, T } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { blobToBase64, base64ToBytes, saveBlobFile } from '../lib/native'
import { docFrom, FILE_SCHEME, noteExtensions } from '../notes/extensions'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { IcDownload, IcLink, IcPin, IcTrash } from '../ui/icons'
import { ConfirmButton, Sheet, toast } from '../ui/kit'
import { LinksCard } from '../ui/Links'
import { BackBtn } from '../ui/ModuleHeader'
import { go } from '../ui/router'
import { ExportSheet } from '../ui/ExportCenter'
import { folderLabel, MoveSheet } from '../ui/FolderPick'

const SAVE_MS = 600
const MAX_IMG = 2000

/** Shrinks a photo to at most 2000px and re-encodes it; small images, GIFs and SVGs stay as they are. */
async function prepareImage(file: File): Promise<{ blob: Blob; mime: string }> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size < 400_000) return { blob: file, mime: file.type }
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, MAX_IMG / Math.max(bmp.width, bmp.height))
    const cv = document.createElement('canvas')
    cv.width = Math.round(bmp.width * k)
    cv.height = Math.round(bmp.height * k)
    cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height)
    const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, mime, 0.86))
    return blob && blob.size < file.size ? { blob, mime } : { blob: file, mime: file.type }
  } catch {
    return { blob: file, mime: file.type }
  }
}

export default function NoteEditor({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const lang = usePrefs((p) => p.lang)
  const note = useLive((r) => r.noteFull(id), [T.notes], [id])
  const folders = useLive((r) => r.listFolders(), [T.folders])
  const files = useLive((r) => r.filesOf(id), [T.files], [id])
  const [title, setTitle] = useState<string | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [moving, setMoving] = useState(false)
  const urls = useRef(new Map<string, string>())
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef(false)
  const titleRef = useRef('')
  const imgInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const resolve = useCallback(
    async (fid: string) => {
      if (urls.current.has(fid)) return urls.current.get(fid)!
      const f = await repo.fileData(fid)
      if (!f) return null
      const u = URL.createObjectURL(new Blob([base64ToBytes(f.data)], { type: f.mime }))
      urls.current.set(fid, u)
      return u
    },
    [repo],
  )
  const openFile = useCallback(
    async (fid: string) => {
      const f = await repo.fileData(fid)
      if (!f) return toast(t('fileMissing'))
      await saveBlobFile(f.name, new Blob([base64ToBytes(f.data)], { type: f.mime }), f.name)
    },
    [repo, t],
  )

  // The editor is built once per note: its hooks read the latest functions through refs.
  const hooks = useRef({ resolve, openFile, placeholder: t('notePlaceholder') })
  hooks.current = { resolve, openFile, placeholder: t('notePlaceholder') }
  const extensions = useMemo(
    () => noteExtensions({ resolve: (fid) => hooks.current.resolve(fid), open: (fid) => void hooks.current.openFile(fid), placeholder: hooks.current.placeholder }),
    [],
  )

  const save = useCallback(
    async (ed: Editor | null) => {
      if (!ed || ed.isDestroyed) return
      pending.current = false
      try {
        await repo.saveNote(id, { title: titleRef.current, doc: JSON.stringify(ed.getJSON()), body: ed.getText({ blockSeparator: '\n' }).replace(/\n{3,}/g, '\n\n') })
      } catch (e) {
        toast(String((e as Error).message))
      }
    },
    [repo, id],
  )
  const later = useCallback(
    (ed: Editor | null) => {
      pending.current = true
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void save(ed), SAVE_MS)
    },
    [save],
  )

  const laterRef = useRef(later)
  laterRef.current = later

  const addFiles = useCallback(
    async (ed: Editor, list: File[], asImage: boolean | 'auto') => {
      for (const file of list) {
        const image = asImage === 'auto' ? file.type.startsWith('image/') : asImage
        try {
          const { blob, mime } = image ? await prepareImage(file) : { blob: file as Blob, mime: file.type }
          if (blob.size > MAX_FILE) {
            toast(t('fileTooBig', { name: file.name }))
            continue
          }
          const fid = await repo.addFile(id, { name: file.name, mime: mime || 'application/octet-stream', size: blob.size, data: await blobToBase64(blob) })
          if (image) ed.chain().focus().setImage({ src: FILE_SCHEME + fid, alt: file.name }).run()
          else ed.chain().focus().insertContent({ type: 'attachment', attrs: { id: fid, name: file.name, size: blob.size, mime } }).run()
        } catch (e) {
          toast(String((e as Error).message))
        }
      }
    },
    [repo, id, t],
  )

  const editor = useEditor(
    {
      extensions,
      content: note ? docFrom(note.doc, note.body) : undefined,
      editable: true,
      immediatelyRender: false,
      editorProps: {
        attributes: { class: 'note-prose', dir: 'auto', 'aria-label': t('noteBody') },
        handlePaste: (_v, e) => {
          const fl = [...(e.clipboardData?.files ?? [])]
          if (!fl.length || !editorRef.current) return false
          void addFiles(editorRef.current, fl, 'auto')
          return true
        },
        handleDrop: (_v, e) => {
          const fl = [...((e as DragEvent).dataTransfer?.files ?? [])]
          if (!fl.length || !editorRef.current) return false
          e.preventDefault()
          void addFiles(editorRef.current, fl, 'auto')
          return true
        },
      },
      onUpdate: ({ editor: ed }) => laterRef.current(ed),
    },
    [extensions, !!note],
  )
  const editorRef = useRef<Editor | null>(null)
  editorRef.current = editor

  // the title is filled once, then belongs to the input
  if (note && title === null) {
    setTitle(note.title)
    titleRef.current = note.title
  }

  // leave: save what is pending, drop the note if it was left empty, free the image URLs
  useEffect(() => {
    const map = urls.current
    return () => {
      clearTimeout(timer.current)
      const ed = editorRef.current
      const run = async () => {
        if (pending.current) await save(ed)
        // still on this note (React mounting the page again): keep it
        if (location.hash.includes(id)) return
        if (await repo.dropIfEmpty(id)) toast(t('emptyNoteDropped'))
      }
      setTimeout(() => void run(), 0)
      for (const u of map.values()) URL.revokeObjectURL(u)
      map.clear()
    }
  }, [repo, id, save, t])

  if (note === null) {
    return (
      <div className="page page-enter">
        <BackBtn to={{ name: 'notes' }} />
        <p className="muted">{t('noteNotFound')}</p>
      </div>
    )
  }
  if (!note || !folders) return null
  const here = note.folder_id ?? null
  const edited = new Date(note.edited_at || note.created_at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })

  const makeTask = async () => {
    if (!editor) return
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, ' ').trim() || titleRef.current.trim() || t('untitledNote')
    const tid = await repo.createTodo(text.slice(0, 500))
    await repo.addLink('note', id, 'task', tid)
    toast(t('taskFromNoteDone'))
  }

  return (
    <div className="page page-enter note-page">
      <header className="row between note-head">
        <BackBtn to={here ? { name: 'notes', folder: here } : { name: 'notes' }} />
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => setMoving(true)} title={t('moveToFolder')}>
            📁 {folderLabel(folders, here, t)}
          </button>
          <button className="icon-btn" aria-pressed={!!note.home} aria-label={note.home ? t('unpinToday') : t('pinToday')} title={note.home ? t('unpinToday') : t('pinToday')} onClick={() => repo.setHome('note', id, !note.home)}>
            <IcPin />
          </button>
          <button className="icon-btn" aria-label={t('exportCenter')} title={t('exportCenter')} onClick={async () => (await save(editor), setExporting(true))}>
            <IcDownload />
          </button>
        </div>
      </header>

      <input
        className="note-title"
        dir="auto"
        value={title ?? ''}
        placeholder={t('noteTitlePh')}
        aria-label={t('noteTitle')}
        maxLength={300}
        onChange={(e) => {
          setTitle(e.target.value)
          titleRef.current = e.target.value
          later(editor)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.preventDefault(), editor?.commands.focus('start'))
        }}
      />
      <p className="muted small note-meta">{t('editedAt', { d: edited })}</p>

      {editor && <Toolbar editor={editor} onLink={() => setLinkOpen(true)} onImage={() => imgInput.current?.click()} onFile={() => fileInput.current?.click()} onTask={makeTask} />}
      <div className="card note-sheet">
        <EditorContent editor={editor} />
      </div>
      <input ref={imgInput} type="file" accept="image/*" multiple hidden onChange={(e) => (editor && addFiles(editor, [...(e.target.files ?? [])], true), (e.target.value = ''))} />
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => (editor && addFiles(editor, [...(e.target.files ?? [])], false), (e.target.value = ''))} />

      {files && files.length > 0 && (
        <section className="card stack">
          <h2 className="h2" style={{ margin: 0 }}>{t('attachments')} · {files.length}</h2>
          <p className="muted small" style={{ margin: 0 }}>{t('attachmentsLocal')}</p>
          <ul className="att-list">
            {files.map((f) => (
              <li key={f.id} className="row">
                <button className="att-chip grow" onClick={() => openFile(f.id)}>
                  📎 <b>{f.name}</b>
                  <span>{f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`}</span>
                </button>
                <ConfirmButton
                  onConfirm={async () => {
                    editor?.commands.command(({ tr, state }) => {
                      state.doc.descendants((n, pos) => {
                        if ((n.type.name === 'attachment' && n.attrs.id === f.id) || (n.type.name === 'image' && n.attrs.src === FILE_SCHEME + f.id)) tr.delete(tr.mapping.map(pos), tr.mapping.map(pos + n.nodeSize))
                      })
                      return true
                    })
                    await repo.deleteFile(f.id)
                  }}
                >
                  <IcTrash />
                </ConfirmButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="stack">
        <div className="row between">
          <h2 className="h2" style={{ margin: 0 }}>{t('linkedTasks')}</h2>
          <button className="btn sm" onClick={makeTask}>✓ {t('taskFromNote')}</button>
        </div>
        <LinksCard type="note" id={id} />
      </section>

      <ConfirmButton
        className="block"
        onConfirm={async () => {
          clearTimeout(timer.current)
          pending.current = false
          await repo.deleteNote(id)
          toast(t('noteDeleted'))
          go(here ? { name: 'notes', folder: here } : { name: 'notes' }, true)
        }}
      >
        {t('deleteNote')}
      </ConfirmButton>

      {linkOpen && editor && <LinkSheet editor={editor} onClose={() => setLinkOpen(false)} />}
      {exporting && <ExportSheet scope={{ kind: 'note', id }} onClose={() => setExporting(false)} />}
      {moving && <MoveSheet folders={folders} current={here} onPick={async (f) => (await repo.moveNote(id, f), setMoving(false))} onClose={() => setMoving(false)} />}
    </div>
  )
}

type Btn = { k: string; label: Key; run: () => void; on?: boolean; text: string }

function Toolbar({ editor, onLink, onImage, onFile, onTask }: { editor: Editor; onLink: () => void; onImage: () => void; onFile: () => void; onTask: () => void }) {
  const t = useT()
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      b: e.isActive('bold'),
      i: e.isActive('italic'),
      u: e.isActive('underline'),
      st: e.isActive('strike'),
      hl: e.isActive('highlight'),
      code: e.isActive('code'),
      ul: e.isActive('bulletList'),
      ol: e.isActive('orderedList'),
      tl: e.isActive('taskList'),
      q: e.isActive('blockquote'),
      cb: e.isActive('codeBlock'),
      link: e.isActive('link'),
      table: e.isActive('table'),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  })
  const c = () => editor.chain().focus()
  const groups: Btn[][] = [
    [
      { k: 'undo', label: 'tb_undo', text: '↶', run: () => c().undo().run() },
      { k: 'redo', label: 'tb_redo', text: '↷', run: () => c().redo().run() },
    ],
    [
      { k: 'h1', label: 'tb_h1', text: 'H1', on: s.h1, run: () => c().toggleHeading({ level: 1 }).run() },
      { k: 'h2', label: 'tb_h2', text: 'H2', on: s.h2, run: () => c().toggleHeading({ level: 2 }).run() },
      { k: 'h3', label: 'tb_h3', text: 'H3', on: s.h3, run: () => c().toggleHeading({ level: 3 }).run() },
    ],
    [
      { k: 'b', label: 'tb_bold', text: 'B', on: s.b, run: () => c().toggleBold().run() },
      { k: 'i', label: 'tb_italic', text: 'I', on: s.i, run: () => c().toggleItalic().run() },
      { k: 'u', label: 'tb_underline', text: 'U', on: s.u, run: () => c().toggleUnderline().run() },
      { k: 'st', label: 'tb_strike', text: 'S', on: s.st, run: () => c().toggleStrike().run() },
      { k: 'hl', label: 'tb_highlight', text: '🖍', on: s.hl, run: () => c().toggleHighlight().run() },
      { k: 'code', label: 'tb_code', text: '</>', on: s.code, run: () => c().toggleCode().run() },
    ],
    [
      { k: 'ul', label: 'tb_bullets', text: '•≡', on: s.ul, run: () => c().toggleBulletList().run() },
      { k: 'ol', label: 'tb_numbers', text: '1.', on: s.ol, run: () => c().toggleOrderedList().run() },
      { k: 'tl', label: 'tb_checklist', text: '☑', on: s.tl, run: () => c().toggleTaskList().run() },
      { k: 'q', label: 'tb_quote', text: '❝', on: s.q, run: () => c().toggleBlockquote().run() },
      { k: 'cb', label: 'tb_codeblock', text: '{ }', on: s.cb, run: () => c().toggleCodeBlock().run() },
      { k: 'hr', label: 'tb_divider', text: '―', run: () => c().setHorizontalRule().run() },
    ],
    [
      { k: 'link', label: 'tb_link', text: '🔗', on: s.link, run: onLink },
      { k: 'img', label: 'tb_image', text: '🖼', run: onImage },
      { k: 'file', label: 'tb_file', text: '📎', run: onFile },
      { k: 'table', label: 'tb_table', text: '▦', on: s.table, run: () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { k: 'task', label: 'taskFromNote', text: '✓+', run: onTask },
    ],
  ]
  const tableOps: Btn[] = s.table
    ? [
        { k: 'r+', label: 'tb_rowAdd', text: '+ ' + t('tb_row'), run: () => c().addRowAfter().run() },
        { k: 'c+', label: 'tb_colAdd', text: '+ ' + t('tb_col'), run: () => c().addColumnAfter().run() },
        { k: 'r-', label: 'tb_rowDel', text: '− ' + t('tb_row'), run: () => c().deleteRow().run() },
        { k: 'c-', label: 'tb_colDel', text: '− ' + t('tb_col'), run: () => c().deleteColumn().run() },
        { k: 'hdr', label: 'tb_header', text: t('tb_headerShort'), run: () => c().toggleHeaderRow().run() },
        { k: 'tx', label: 'tb_tableDel', text: '✕ ' + t('tb_tableShort'), run: () => c().deleteTable().run() },
      ]
    : []
  return (
    <div className="ne-toolbar" role="toolbar" aria-label={t('formatting')}>
      <div className="ne-row">
        {groups.map((g, gi) => (
          <div key={gi} className="ne-group">
            {g.map((b) => (
              <button
                key={b.k}
                type="button"
                className={`ne-btn ne-${b.k}`}
                aria-pressed={b.on}
                aria-label={t(b.label)}
                title={t(b.label)}
                disabled={(b.k === 'undo' && !s.undo) || (b.k === 'redo' && !s.redo)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={b.run}
              >
                {b.text}
              </button>
            ))}
          </div>
        ))}
      </div>
      {tableOps.length > 0 && (
        <div className="ne-row ne-table">
          {tableOps.map((b) => (
            <button key={b.k} type="button" className="ne-btn wide" aria-label={t(b.label)} title={t(b.label)} onMouseDown={(e) => e.preventDefault()} onClick={b.run}>
              {b.text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function LinkSheet({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const t = useT()
  const [url, setUrl] = useState<string>(() => editor.getAttributes('link').href ?? '')
  const apply = (e: React.FormEvent) => {
    e.preventDefault()
    const u = url.trim()
    if (!u) editor.chain().focus().extendMarkRange('link').unsetLink().run()
    else {
      const href = /^[a-z][\w+.-]*:/i.test(u) ? u : `https://${u}`
      if (!/^(https?|mailto|tel):/i.test(href)) return toast(t('noteBadLink'))
      if (editor.state.selection.empty && !editor.isActive('link')) editor.chain().focus().insertContent({ type: 'text', text: u, marks: [{ type: 'link', attrs: { href } }] }).run()
      else editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
    }
    onClose()
  }
  return (
    <Sheet title={t('tb_link')} onClose={onClose}>
      <form className="stack" onSubmit={apply}>
        <label className="field">
          <span>{t('noteLinkUrl')}</span>
          <input className="input" dir="ltr" inputMode="url" value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} />
        </label>
        <div className="row">
          <button className="btn pri grow"><IcLink /> {t('save')}</button>
          {editor.isActive('link') && (
            <button type="button" className="btn" onClick={() => (editor.chain().focus().extendMarkRange('link').unsetLink().run(), onClose())}>
              {t('removeLink')}
            </button>
          )}
        </div>
      </form>
    </Sheet>
  )
}
