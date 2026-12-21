// Note content (the editor's JSON) to Markdown. Plain data in, text out: no editor needed,
// so it also runs in tests. Attachments become links/images through `fileUrl`.
import { fileIdOf } from './extensions'

export interface PMNode {
  type: string
  attrs?: Record<string, unknown>
  content?: PMNode[]
  text?: string
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

const escText = (s: string) => s.replace(/([\\`*_[\]#<>|])/g, '\\$1')

function inline(nodes: PMNode[] | undefined, fileUrl: (id: string) => string): string {
  if (!nodes) return ''
  return nodes
    .map((n) => {
      if (n.type === 'hardBreak') return '  \n'
      if (n.type === 'image') return image(n, fileUrl)
      if (n.type !== 'text') return inline(n.content, fileUrl)
      let s = n.text ?? ''
      const marks = n.marks ?? []
      const has = (m: string) => marks.some((x) => x.type === m)
      if (has('code')) s = '`' + s.replace(/`/g, '\\`') + '`'
      else s = escText(s)
      if (has('bold')) s = `**${s}**`
      if (has('italic')) s = `*${s}*`
      if (has('strike')) s = `~~${s}~~`
      if (has('underline')) s = `<u>${s}</u>`
      if (has('highlight')) s = `<mark>${s}</mark>`
      const link = marks.find((x) => x.type === 'link')
      if (link) s = `[${s}](${String(link.attrs?.href ?? '')})`
      return s
    })
    .join('')
}

function image(n: PMNode, fileUrl: (id: string) => string) {
  const src = String(n.attrs?.src ?? '')
  const id = fileIdOf(src)
  return `![${String(n.attrs?.alt ?? '')}](${id ? fileUrl(id) : src})`
}

const cellText = (cell: PMNode, fileUrl: (id: string) => string) =>
  (cell.content ?? []).map((p) => inline(p.content, fileUrl)).join(' ').replace(/\|/g, '\\|').replace(/\n/g, ' ')

function block(n: PMNode, fileUrl: (id: string) => string, indent = ''): string {
  const kids = n.content ?? []
  switch (n.type) {
    case 'paragraph':
      return indent + inline(kids, fileUrl)
    case 'heading':
      return `${'#'.repeat(Number(n.attrs?.level ?? 1))} ${inline(kids, fileUrl)}`
    case 'blockquote':
      return kids.map((k) => block(k, fileUrl)).join('\n\n').split('\n').map((l) => `> ${l}`).join('\n')
    case 'codeBlock':
      return '```' + String(n.attrs?.language ?? '') + '\n' + kids.map((k) => k.text ?? '').join('') + '\n```'
    case 'horizontalRule':
      return '---'
    case 'image':
      return image(n, fileUrl)
    case 'attachment': {
      const id = String(n.attrs?.id ?? '')
      const name = String(n.attrs?.name ?? 'file')
      const q = (s: string) => s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]!)
      // raw HTML, so Import knows it is an attachment and not a plain link
      return `<a data-attachment data-name="${q(name)}" data-size="${Number(n.attrs?.size ?? 0)}" data-mime="${q(String(n.attrs?.mime ?? ''))}" href="${q(fileUrl(id))}">📎 ${q(name)}</a>`
    }
    case 'bulletList':
    case 'orderedList':
    case 'taskList': {
      let i = Number(n.attrs?.start ?? 1)
      return kids
        .map((item) => {
          const mark = n.type === 'bulletList' ? '- ' : n.type === 'orderedList' ? `${i++}. ` : item.attrs?.checked ? '- [x] ' : '- [ ] '
          const parts = (item.content ?? []).map((k, j) => (j === 0 ? block(k, fileUrl) : block(k, fileUrl, '')))
          const pad = ' '.repeat(mark.length)
          return indent + mark + parts.join('\n').split('\n').map((l, j) => (j === 0 ? l : l ? indent + pad + l : l)).join('\n')
        })
        .join('\n')
    }
    case 'table': {
      const rows = kids.map((r) => (r.content ?? []).map((c) => cellText(c, fileUrl)))
      if (!rows.length) return ''
      const w = Math.max(...rows.map((r) => r.length))
      const line = (r: string[]) => `| ${Array.from({ length: w }, (_, k) => r[k] ?? '').join(' | ')} |`
      return [line(rows[0]), `| ${Array.from({ length: w }, () => '---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n')
    }
    default:
      return kids.map((k) => block(k, fileUrl)).join('\n\n')
  }
}

/** The whole note as Markdown, with its title as the first heading. */
export function noteToMarkdown(title: string, doc: PMNode, fileUrl: (id: string) => string = (id) => `attachments/${id}`) {
  const body = (doc.content ?? []).map((n) => block(n, fileUrl)).filter((s, i, a) => s !== '' || (i > 0 && a[i - 1] !== '')).join('\n\n')
  return (title ? `# ${title}\n\n` : '') + body.trim() + '\n'
}

/** Every attachment id a note uses (images and file chips). */
export function filesIn(doc: PMNode): string[] {
  const out = new Set<string>()
  const walk = (n: PMNode) => {
    if (n.type === 'image') {
      const id = fileIdOf(String(n.attrs?.src ?? ''))
      if (id) out.add(id)
    }
    if (n.type === 'attachment' && n.attrs?.id) out.add(String(n.attrs.id))
    n.content?.forEach(walk)
  }
  walk(doc)
  return [...out]
}
