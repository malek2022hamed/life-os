// The Export Center and Import for notes. Everything happens on the device: files are built in
// memory and saved or shared; nothing is uploaded.
//   Markdown: one .md file (one note, or many notes one after another)
//   ZIP:      the folders as folders, each note a .md file, attachments in attachments/
//   JSON:     NOUS notes format (folders, notes, attachments) that Import reads back exactly
//   HTML:     one page that opens in any browser, images and attachments inside it
// Import reads .md, .markdown, .txt, .html, .htm, .json (NOUS notes) and .zip (folders of .md).
import { generateHTML, generateJSON } from '@tiptap/core'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { marked } from 'marked'
import { descendants, type Folder, type NoteFull, type Repo } from '../db/repo'
import { base64ToBytes } from '../lib/native'
import { docFrom, FILE_SCHEME, noteExtensions } from './extensions'
import { filesIn, noteToMarkdown, type PMNode } from './markdown'

export type ExportFormat = 'md' | 'zip' | 'json' | 'html'
export type ExportScope = { kind: 'all' } | { kind: 'folder'; id: string } | { kind: 'note'; id: string }

interface Gathered {
  folders: Folder[]
  notes: NoteFull[]
  files: Map<string, { id: string; name: string; mime: string; size: number; data: string }>
  /** The folder the export starts from (its notes sit at the top of a ZIP). */
  root: string | null
}

const exts = () => noteExtensions()
/** Safe as a file or folder name on Windows, macOS, Android and in ZIPs. */
export const safeName = (s: string, fallback = 'note') =>
  (s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || fallback).replace(/[. ]+$/, '') || fallback
const fileKey = (f: { id: string; name: string }) => `${f.id.slice(-8)}-${safeName(f.name, 'file')}`
const stamp = () => new Date().toISOString().slice(0, 10)

async function gather(repo: Repo, scope: ExportScope): Promise<Gathered> {
  const allFolders = await repo.listFolders()
  let notes: NoteFull[] = []
  let folders: Folder[] = []
  let root: string | null = null
  if (scope.kind === 'note') {
    const n = await repo.noteFull(scope.id)
    if (n) notes = [n]
  } else {
    const ids = scope.kind === 'all' ? null : new Set([scope.id, ...descendants(allFolders, scope.id)])
    folders = ids ? allFolders.filter((f) => ids.has(f.id)) : allFolders
    root = scope.kind === 'folder' ? scope.id : null
    const rows = await repo.notesIn('all', 'title')
    const keep = rows.filter((n) => !ids || (n.folder_id && ids.has(n.folder_id)))
    notes = (await Promise.all(keep.map((n) => repo.noteFull(n.id)))).filter((n): n is NoteFull => !!n)
  }
  const files: Gathered['files'] = new Map()
  for (const n of notes) {
    const ids = new Set([...filesIn(docFrom(n.doc, n.body)), ...(await repo.filesOf(n.id)).map((f) => f.id)])
    for (const id of ids) {
      if (files.has(id)) continue
      const f = await repo.fileData(id)
      if (f) files.set(id, f)
    }
  }
  return { folders, notes, files, root }
}

/** Folder names from the export's root down to the note's folder. */
function pathOf(folders: Folder[], id: string | null, root: string | null): string[] {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const out: string[] = []
  let cur = id ? byId.get(id) : undefined
  while (cur && cur.id !== root) {
    out.unshift(safeName(cur.title, 'folder'))
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
  }
  return out
}

const noteHtml = (n: NoteFull) => generateHTML(docFrom(n.doc, n.body), exts())

/** Builds the export file. Returns its name and contents. */
export async function buildExport(repo: Repo, scope: ExportScope, format: ExportFormat): Promise<{ name: string; blob: Blob; count: number }> {
  const g = await gather(repo, scope)
  const one = scope.kind === 'note' ? g.notes[0] : null
  const base = one ? safeName(one.title || 'note') : scope.kind === 'folder' ? safeName(g.folders.find((f) => f.id === scope.id)?.title ?? 'notes') : `nous-notes-${stamp()}`
  const count = g.notes.length

  if (format === 'json') {
    const data = {
      app: 'nous-notes',
      version: 1,
      exported_at: new Date().toISOString(),
      folders: g.folders.map((f) => ({ id: f.id, parent_id: f.parent_id, title: f.title })),
      notes: g.notes.map((n) => ({ id: n.id, folder_id: n.folder_id, title: n.title, doc: n.doc, body: n.body, pinned: n.pinned, created_at: n.created_at, edited_at: n.edited_at })),
      files: [...g.files.values()],
    }
    return { name: `${base}.json`, blob: new Blob([JSON.stringify(data)], { type: 'application/json' }), count }
  }

  if (format === 'md') {
    const text = g.notes.map((n) => noteToMarkdown(n.title, docFrom(n.doc, n.body) as PMNode, (id) => `attachments/${fileKey(g.files.get(id) ?? { id, name: 'file' })}`)).join('\n---\n\n')
    return { name: `${base}.md`, blob: new Blob([text], { type: 'text/markdown' }), count }
  }

  if (format === 'zip') {
    const out: Record<string, Uint8Array> = {}
    const used = new Set<string>()
    for (const n of g.notes) {
      const dirs = pathOf(g.folders, n.folder_id, g.root)
      let name = [...dirs, safeName(n.title || 'note')].join('/')
      for (let k = 2; used.has(name.toLowerCase()); k++) name = [...dirs, `${safeName(n.title || 'note')} (${k})`].join('/')
      used.add(name.toLowerCase())
      const up = '../'.repeat(dirs.length)
      out[`${name}.md`] = strToU8(noteToMarkdown(n.title, docFrom(n.doc, n.body) as PMNode, (id) => `${up}attachments/${encodeURI(fileKey(g.files.get(id) ?? { id, name: 'file' }))}`))
    }
    for (const f of g.files.values()) out[`attachments/${fileKey(f)}`] = base64ToBytes(f.data)
    return { name: `${base}.zip`, blob: new Blob([zipSync(out, { level: 6 })], { type: 'application/zip' }), count }
  }

  // HTML: one page, attachments inside as data: URLs
  const dataUrl = (id: string) => {
    const f = g.files.get(id)
    return f ? `data:${f.mime || 'application/octet-stream'};base64,${f.data}` : '#'
  }
  const fix = (html: string) => html.replace(new RegExp(`${FILE_SCHEME}([\\w-]+)`, 'g'), (_m, id: string) => dataUrl(id))
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  const body = g.notes
    .map((n) => `<article><h1>${esc(n.title || '')}</h1><p class="meta">${new Date(n.edited_at || n.created_at).toLocaleString()}</p>${fix(noteHtml(n))}</article>`)
    .join('\n<hr class="split">\n')
  const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(base)}</title>
<style>body{font:16px/1.65 system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 20px;color:#1a1b2e}article{margin-bottom:48px}h1{margin-bottom:4px}.meta{color:#777;font-size:13px;margin-top:0}
img{max-width:100%;border-radius:8px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd;padding:6px 8px;vertical-align:top}th{background:#f1f2f8}
blockquote{border-inline-start:3px solid #99a;margin:0;padding-inline-start:14px;color:#555}pre{background:#f4f4f8;padding:12px;border-radius:8px;overflow:auto}
ul[data-type=taskList]{list-style:none;padding-inline-start:4px}ul[data-type=taskList] li{display:flex;gap:8px}ul[data-type=taskList] li>label{flex:none}
a[data-attachment]{display:inline-block;padding:6px 10px;border:1px solid #ccd;border-radius:8px;text-decoration:none}hr.split{border:0;border-top:2px dashed #ccd;margin:40px 0}mark{background:#fde68a}</style></head>
<body dir="auto">${body}</body></html>`
  return { name: `${base}.html`, blob: new Blob([page], { type: 'text/html' }), count }
}

// ---------------- import ----------------

export interface ImportResult {
  notes: number
  folders: number
  skipped: string[]
}

const IMPORTABLE = /\.(md|markdown|txt|html?|json|zip)$/i
export const IMPORT_ACCEPT = '.md,.markdown,.txt,.html,.htm,.json,.zip'

/** Data URLs and attachment links inside imported HTML become note attachments. */
async function adoptFiles(repo: Repo, noteId: string, json: PMNode, lookup: (src: string) => { name: string; mime: string; bytes: Uint8Array } | null) {
  const walk = async (n: PMNode) => {
    if ((n.type === 'image' || n.type === 'attachment') && n.attrs) {
      const src = String(n.attrs.src ?? (n.attrs.id ? FILE_SCHEME + String(n.attrs.id) : ''))
      const got = lookup(src)
      if (got) {
        const name = n.type === 'attachment' && n.attrs.name && n.attrs.name !== 'file' ? String(n.attrs.name) : got.name
        const mime = n.type === 'attachment' && n.attrs.mime ? String(n.attrs.mime) : got.mime
        const id = await repo.addFile(noteId, { name, mime, size: got.bytes.length, data: bytesToB64(got.bytes) })
        if (n.type === 'image') n.attrs.src = FILE_SCHEME + id
        else Object.assign(n.attrs, { id, name, size: got.bytes.length, mime })
      }
      if (n.type === 'attachment') n.attrs.src = null
    }
    for (const k of n.content ?? []) await walk(k)
  }
  await walk(json)
}

function bytesToB64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', txt: 'text/plain' }
const mimeOf = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'

function fromDataUrl(src: string) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(src)
  if (!m) return null
  const mime = m[1] || 'application/octet-stream'
  const bytes = m[2] ? base64ToBytes(m[3]) : strToU8(decodeURIComponent(m[3]))
  return { name: `image.${mime.split('/')[1]?.split('+')[0] ?? 'bin'}`, mime, bytes }
}

/** Title from the first level-1 heading (removed from the text), else the file name. */
function splitTitle(json: PMNode, fallback: string): string {
  const first = json.content?.[0]
  if (first?.type === 'heading' && Number(first.attrs?.level) === 1) {
    json.content = json.content!.slice(1)
    if (!json.content.length) json.content = [{ type: 'paragraph' }]
    return (first.content ?? []).map((t) => t.text ?? '').join('').trim() || fallback
  }
  return fallback
}

const plain = (json: PMNode): string => {
  const out: string[] = []
  const walk = (n: PMNode) => {
    if (n.text) out.push(n.text)
    n.content?.forEach(walk)
    if (['paragraph', 'heading', 'listItem', 'taskItem', 'tableRow', 'codeBlock', 'blockquote'].includes(n.type)) out.push('\n')
  }
  walk(json)
  return out.join('').replace(/\n{3,}/g, '\n\n').trim()
}

async function saveImported(repo: Repo, folder: string | null, title: string, json: PMNode, lookup: Parameters<typeof adoptFiles>[3]) {
  const id = await repo.newNote(folder, title)
  await adoptFiles(repo, id, json, lookup)
  await repo.saveNote(id, { title, doc: JSON.stringify(json), body: plain(json) })
}

const htmlToJson = (html: string) => generateJSON(html, exts()) as PMNode
/** Markdown task lists ("- [x] done") come out of marked as checkboxes; the editor wants its own task list markup. */
function taskLists(html: string) {
  if (!html.includes('type="checkbox"')) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const boxOf = (li: Element) => li.querySelector(':scope > input[type="checkbox"], :scope > p > input[type="checkbox"]')
  for (const ul of doc.querySelectorAll('ul')) {
    const items = [...ul.children].filter((c) => c.tagName === 'LI')
    // only a list where every item has a box becomes a task list
    if (!items.length || !items.every((li) => boxOf(li))) continue
    ul.setAttribute('data-type', 'taskList')
    for (const li of items) {
      const box = boxOf(li)!
      li.setAttribute('data-type', 'taskItem')
      li.setAttribute('data-checked', String(box.hasAttribute('checked')))
      box.remove()
    }
  }
  return doc.body.innerHTML
}
const mdToJson = (md: string) => htmlToJson(taskLists(marked.parse(md, { async: false, gfm: true, breaks: false }) as string))
const stripExt = (n: string) => n.replace(/\.[^.]+$/, '')

/** Imports files into a folder (null = top level). */
export async function importFiles(repo: Repo, files: File[], folder: string | null): Promise<ImportResult> {
  const res: ImportResult = { notes: 0, folders: 0, skipped: [] }
  for (const file of files) {
    if (!IMPORTABLE.test(file.name)) {
      res.skipped.push(file.name)
      continue
    }
    const ext = file.name.split('.').pop()!.toLowerCase()
    try {
      if (ext === 'zip') await importZip(repo, new Uint8Array(await file.arrayBuffer()), folder, res)
      else if (ext === 'json') await importJson(repo, JSON.parse(await file.text()), folder, res)
      else {
        const text = await file.text()
        const json = ext === 'html' || ext === 'htm' ? htmlToJson(text) : ext === 'txt' ? (docFrom('', text) as PMNode) : mdToJson(text)
        const title = ext === 'txt' ? stripExt(file.name) : splitTitle(json, stripExt(file.name))
        await saveImported(repo, folder, title, json, (src) => (src.startsWith('data:') ? fromDataUrl(src) : null))
        res.notes++
      }
    } catch (e) {
      console.warn('import', file.name, e)
      res.skipped.push(file.name)
    }
  }
  return res
}

async function importJson(repo: Repo, data: unknown, folder: string | null, res: ImportResult) {
  const d = data as { app?: string; folders?: { id: string; parent_id: string | null; title: string }[]; notes?: { folder_id: string | null; title: string; doc: string; body: string; pinned?: number }[]; files?: { id: string; name: string; mime: string; data: string }[] }
  if (d?.app !== 'nous-notes' || !Array.isArray(d.notes)) throw new Error('not a NOUS notes file')
  const folderMap = new Map<string, string>()
  const pending = [...(d.folders ?? [])]
  // parents first; a folder whose parent is not in the file goes under the target
  for (let guard = 0; pending.length && guard < 10000; guard++) {
    const f = pending.shift()!
    const known = !f.parent_id || folderMap.has(f.parent_id) || !(d.folders ?? []).some((x) => x.id === f.parent_id)
    if (!known) {
      pending.push(f)
      continue
    }
    folderMap.set(f.id, await repo.createFolder(f.title || 'Folder', (f.parent_id && folderMap.get(f.parent_id)) || folder))
    res.folders++
  }
  const files = new Map((d.files ?? []).map((f) => [f.id, f]))
  for (const n of d.notes) {
    const json = docFrom(n.doc ?? '', n.body ?? '') as PMNode
    await saveImported(repo, (n.folder_id && folderMap.get(n.folder_id)) || folder, n.title ?? '', json, (src) => {
      const id = src.startsWith(FILE_SCHEME) ? src.slice(FILE_SCHEME.length) : null
      const f = id ? files.get(id) : null
      return f ? { name: f.name, mime: f.mime, bytes: base64ToBytes(f.data) } : null
    })
    res.notes++
  }
}

async function importZip(repo: Repo, bytes: Uint8Array, folder: string | null, res: ImportResult) {
  const entries = unzipSync(bytes)
  const names = Object.keys(entries).filter((n) => !n.endsWith('/') && !n.startsWith('__MACOSX/'))
  const folderIds = new Map<string, string | null>([['', folder]])
  const ensure = async (dir: string): Promise<string | null> => {
    if (folderIds.has(dir)) return folderIds.get(dir)!
    const parent = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : ''
    const pid = await ensure(parent)
    const id = await repo.createFolder(dir.split('/').pop() || 'Folder', pid)
    res.folders++
    folderIds.set(dir, id)
    return id
  }
  const norm = (p: string) => {
    const out: string[] = []
    for (const part of p.split('/')) {
      if (part === '..') out.pop()
      else if (part && part !== '.') out.push(part)
    }
    return out.join('/')
  }
  for (const name of names) {
    if (!/\.(md|markdown|txt|html?)$/i.test(name)) continue
    const dir = name.includes('/') ? name.slice(0, name.lastIndexOf('/')) : ''
    const fid = await ensure(dir)
    const text = strFromU8(entries[name])
    const isHtml = /\.html?$/i.test(name)
    const json = isHtml ? htmlToJson(text) : /\.txt$/i.test(name) ? (docFrom('', text) as PMNode) : mdToJson(text)
    const title = splitTitle(json, stripExt(name.split('/').pop()!))
    await saveImported(repo, fid, title, json, (src) => {
      if (src.startsWith('data:')) return fromDataUrl(src)
      if (/^[a-z]+:/i.test(src)) return null
      const path = norm((dir ? dir + '/' : '') + decodeURI(src.split('#')[0].split('?')[0]))
      const hit = entries[path]
      return hit ? { name: path.split('/').pop()!.replace(/^[\w]{8}-/, ''), mime: mimeOf(path), bytes: hit } : null
    })
    res.notes++
  }
}
