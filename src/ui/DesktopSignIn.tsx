import { useT } from '../lib/i18n'
import { cancelDesktopSignIn, useDesktopSignIn } from '../sync/desktop'
import { Sheet } from './kit'

/** Windows app: shown while the person signs in to Google in their browser. */
export function DesktopSignIn() {
  const t = useT()
  const waiting = useDesktopSignIn((s) => s.waiting)
  if (!waiting) return null
  return (
    <Sheet title={t('deskSignTitle')} onClose={cancelDesktopSignIn}>
      <p className="muted" style={{ margin: 0 }}>{t('deskSignBody')}</p>
      <button className="btn block" onClick={cancelDesktopSignIn}>{t('cancel')}</button>
    </Sheet>
  )
}
