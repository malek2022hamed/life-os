// The note editor's building blocks (TipTap): text, headings, lists, task lists, tables, images,
// links and attachments. Images and attachments point at rows in the `files` table with
// "nous-file:<id>"; the editor turns that into a local object URL to show it.
import { mergeAttributes, Node, type Extensions } from '@tiptap/core'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import { Placeholder } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'

export const FILE_SCHEME = 'nous-file:'
export const fileIdOf = (src: string | null | undefined) => (src && src.startsWith(FILE_SCHEME) ? src.slice(FILE_SCHEME.length) : null)

export interface EditorHooks {
  /** Gives a URL the page can show for an attachment id. */
  resolve?: (id: string) => Promise<string | null>
  /** Opens (downloads or shares) an attachment. */
  open?: (id: string) => void
  placeholder?: string
}

const fmtSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** A file attached to the note, shown as a chip in the text. */
export const Attachment = Node.create<EditorHooks>({
  name: 'attachment',
  group: 'block',
  atom: true,
  draggable: true,
  addOptions: () => ({}),
  addAttributes: () => ({
    id: { default: null, parseHTML: (el) => el.getAttribute('data-id') ?? fileIdOf(el.getAttribute('href')) },
    name: { default: 'file', parseHTML: (el) => el.getAttribute('data-name') ?? el.textContent ?? 'file' },
    size: { default: 0, parseHTML: (el) => Number(el.getAttribute('data-size') ?? 0) },
    mime: { default: '', parseHTML: (el) => el.getAttribute('data-mime') ?? '' },
    // where an imported attachment came from (a path in a ZIP, a data: URL); used once on import
    src: { default: null, parseHTML: (el) => el.getAttribute('href'), renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: 'a[data-attachment]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'a',
    mergeAttributes(HTMLAttributes, {
      'data-attachment': '',
      'data-id': node.attrs.id,
      'data-name': node.attrs.name,
      'data-size': node.attrs.size,
      'data-mime': node.attrs.mime,
      href: FILE_SCHEME + node.attrs.id,
      download: node.attrs.name,
    }),
    `📎 ${node.attrs.name}`,
  ],
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('button')
      dom.type = 'button'
      dom.className = 'att-chip'
      dom.contentEditable = 'false'
      const name = document.createElement('b')
      name.textContent = node.attrs.name
      const size = document.createElement('span')
      size.textContent = node.attrs.size ? fmtSize(node.attrs.size) : ''
      dom.append('📎 ', name, size)
      dom.addEventListener('click', () => this.options.open?.(node.attrs.id))
      return { dom }
    }
  },
})

/** Images kept in the note's attachments (or any https image). */
const NoteImage = Image.extend<EditorHooks & { inline: boolean; allowBase64: boolean; HTMLAttributes: Record<string, unknown> }>({
  // In the editor (where `resolve` is set) an attachment address is not put in `src`: the browser
  // would try to load "nous-file:…". Exports render without hooks and keep it, to be swapped there.
  parseHTML() {
    // Import (no hooks) takes data: images and turns them into attachments; the editor does not.
    return [{ tag: 'img[data-file]' }, { tag: this.options.resolve ? 'img[src]:not([src^="data:"])' : 'img[src]' }]
  },
  addAttributes() {
    return { ...this.parent?.(), src: { default: null, parseHTML: (el) => el.getAttribute('data-file') ?? el.getAttribute('src') } }
  },
  renderHTML({ HTMLAttributes }) {
    const src = String(HTMLAttributes.src ?? '')
    if (this.options.resolve && fileIdOf(src)) return ['img', mergeAttributes(this.options.HTMLAttributes, { ...HTMLAttributes, src: null, 'data-file': src })]
    return ['img', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes)]
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('img')
      dom.alt = node.attrs.alt ?? ''
      dom.className = 'note-img'
      dom.draggable = true
      const id = fileIdOf(node.attrs.src)
      if (!id) dom.src = node.attrs.src
      else void this.options.resolve?.(id).then((u) => u && (dom.src = u))
      return { dom }
    }
  },
})

export function noteExtensions(h: EditorHooks = {}): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } },
    }),
    Highlight,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    NoteImage.configure({ inline: false, allowBase64: false, resolve: h.resolve }),
    Attachment.configure({ open: h.open }),
    Placeholder.configure({ placeholder: h.placeholder ?? '' }),
  ]
}

/** An empty note, or a plain-text note from before 0.10 turned into paragraphs. */
export function docFrom(doc: string, body: string) {
  if (doc) {
    try {
      return JSON.parse(doc)
    } catch {
      /* fall through to the text */
    }
  }
  const paras = body ? body.split(/\n/).map((line) => (line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' })) : [{ type: 'paragraph' }]
  return { type: 'doc', content: paras }
}
