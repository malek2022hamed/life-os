import { useEffect, useMemo } from 'react'
import { syncAppIcon } from '../lib/appIcon'
import { usePrefs } from '../state/prefs'
import { logoDataUrl, logoSvg, type LogoId } from './logos'

/** A NOUS logo tile. `id` defaults to the one chosen in Settings. */
export function Logo({ id, size = 48, mark = false, className = '' }: { id?: LogoId; size?: number; mark?: boolean; className?: string }) {
  const chosen = usePrefs((p) => p.logo)
  const which = id ?? chosen
  // The SVG is built in this file from fixed shapes, never from user input.
  const html = useMemo(() => logoSvg(which, { mark }), [which, mark])
  return <span className={`logo ${className}`} style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
}

/** Keeps the browser tab icon (and on Android the Home Screen icon) on the chosen logo. */
export function FaviconSync() {
  const logo = usePrefs((p) => p.logo)
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel=icon]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.type = 'image/svg+xml'
    link.href = logoDataUrl(logo, true)
    void syncAppIcon(logo)
  }, [logo])
  return null
}
