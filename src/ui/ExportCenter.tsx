// The Export Center: one note, a folder (with its sub-folders) or every note, as Markdown, ZIP,
// JSON or HTML. Built on the device and saved or shared from it; nothing is uploaded.
import { useState } from 'react'
import { useT, type Key } from '../lib/i18n'
import { saveBlobFile } from '../lib/native'
import type { ExportFormat, ExportScope } from '../notes/io'
import { useRepo } from '../state/data'
import { IcDownload } from './icons'
import { Sheet, toast } from './kit'

const FORMATS: { f: ExportFormat; icon: string }[] = [
  { f: 'md', icon: 'M↓' },
  { f: 'zip', icon: '🗜' },
  { f: 'json', icon: '{ }' },
  { f: 'html', icon: '🌐' },
]

export function ExportSheet({ scope, onClose }: { scope: ExportScope; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const run = async (f: ExportFormat) => {
    setBusy(f)
    try {
      const { buildExport } = await import('../notes/io')
      const out = await buildExport(repo, scope, f)
      if (!out.count) return void toast(t('nothingToExport'))
      await saveBlobFile(out.name, out.blob, out.name)
      toast(t('exportedN', { n: out.count }))
      onClose()
    } catch (e) {
      toast(String((e as Error).message))
    } finally {
      setBusy(null)
    }
  }
  const what = scope.kind === 'note' ? t('exportThisNote') : scope.kind === 'folder' ? t('exportThisFolder') : t('exportAllNotes')
  return (
    <Sheet title={t('exportCenter')} onClose={onClose}>
      <p className="muted small" style={{ margin: 0 }}>{what}</p>
      <ul className="export-grid">
        {FORMATS.map(({ f, icon }) => (
          <li key={f}>
            <button className="export-opt" disabled={!!busy} aria-busy={busy === f} onClick={() => run(f)}>
              <span className="export-ic" aria-hidden="true">{icon}</span>
              <b>{t(`ex_${f}` as Key)}</b>
              <span className="muted small">{t(`ex_${f}_d` as Key)}</span>
              <IcDownload />
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small" style={{ margin: 0 }}>{t('exportLocal')}</p>
    </Sheet>
  )
}
