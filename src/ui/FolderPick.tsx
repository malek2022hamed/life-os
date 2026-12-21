// Folder helpers shared by the Notes page and the note editor.
import type { Folder } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { Sheet } from './kit'

export function folderLabel(folders: Folder[], id: string | null, t: (k: Key) => string) {
  return (id && folders.find((f) => f.id === id)?.title) || t('noFolder')
}

/** Pick a folder: the top level or any folder, shown as a tree. */
export function MoveSheet({ folders, current, exclude, onPick, onClose }: { folders: Folder[]; current: string | null; exclude?: string[]; onPick: (f: string | null) => void; onClose: () => void }) {
  const t = useT()
  const rows: { f: Folder; depth: number }[] = []
  const walk = (parent: string | null, depth: number) => {
    for (const f of folders.filter((x) => x.parent_id === parent)) {
      if (exclude?.includes(f.id)) continue
      rows.push({ f, depth })
      walk(f.id, depth + 1)
    }
  }
  walk(null, 0)
  return (
    <Sheet title={t('moveToFolder')} onClose={onClose}>
      <ul className="items folder-pick">
        <li>
          <button className="item" aria-pressed={current === null} onClick={() => onPick(null)}>
            <span className="grow">🗂 {t('noFolder')}</span>
          </button>
        </li>
        {rows.map(({ f, depth }) => (
          <li key={f.id}>
            <button className="item" aria-pressed={current === f.id} style={{ paddingInlineStart: 12 + depth * 18 }} onClick={() => onPick(f.id)}>
              <span className="grow">📁 {f.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
