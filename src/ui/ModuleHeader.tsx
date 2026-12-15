import type { ReactNode } from 'react'
import { useT } from '../lib/i18n'
import { IcBack } from './icons'
import { Planet, type PlanetKind } from './Planet'
import { back, type Route } from './router'

export function BackBtn({ to }: { to: Route }) {
  const t = useT()
  return (
    <button className="icon-btn" aria-label={t('back')} onClick={() => back(to)}>
      <span className="flip" style={{ display: 'grid' }}><IcBack /></span>
    </button>
  )
}

/** Page header for a space: its planet, the title, and actions. */
export function ModuleHeader({ space, title, sub, back: to, children }: { space: PlanetKind; title: string; sub?: string; back: Route; children?: ReactNode }) {
  return (
    <header className="mod-head">
      <div className="row between">
        <BackBtn to={to} />
        <div className="row">{children}</div>
      </div>
      <div className="row" style={{ gap: 14 }}>
        <Planet kind={space} size={58} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>{title}</h1>
          {sub && <p className="muted" style={{ margin: 0 }}>{sub}</p>}
        </div>
      </div>
    </header>
  )
}
