// Choosing a world's or hobby's planet: with 3D planets on, any Planet Lab planet (by family, with
// portraits; loaded with three.js); otherwise the flat looks.
import { lazy, Suspense } from 'react'
import { LOOK_GROUPS, type PlanetStyle, type WorldStyle } from '../db/repo'
import { flatLookFor } from '../planet3d/assign'
import { useT, type Key } from '../lib/i18n'
import { usePrefs } from '../state/prefs'
import { Planet } from './Planet'
import { use3DPlanets } from './use3d'

const LabPicker = lazy(() => import('../screens/Explorer').then((m) => ({ default: m.LabPicker })))

export function PlanetPicker({ value, onChange }: { value: PlanetStyle; onChange: (s: PlanetStyle) => void }) {
  const three = use3DPlanets()
  if (!three) return <StylePicker value={(value.startsWith('lab:') ? flatLookFor(value.slice(4)) : value) as WorldStyle} onChange={onChange} />
  return (
    <Suspense fallback={<div className="field muted small">…</div>}>
      <LabPicker value={value} onChange={onChange} />
    </Suspense>
  )
}

/** The flat looks, in groups (the current theme's own first). */
export function StylePicker({ value, onChange }: { value: WorldStyle; onChange: (s: WorldStyle) => void }) {
  const t = useT()
  const theme = usePrefs((p) => p.theme)
  // The current theme's own looks come first.
  const groups = (Object.entries(LOOK_GROUPS) as [keyof typeof LOOK_GROUPS, readonly WorldStyle[]][]).sort(([a], [b]) => +(b === theme) - +(a === theme))
  return (
    <div className="field">
      <span>{t('worldLook')}</span>
      <div role="radiogroup" aria-label={t('worldLook')} className="look-groups">
        {groups.map(([g, list]) => (
          <div key={g} role="group" aria-label={t(`lg_${g}` as Key)}>
            <small className="muted look-head">{t(`lg_${g}` as Key)}</small>
            <div className="looks">
              {list.map((s) => (
                <button type="button" key={s} role="radio" aria-checked={value === s} className="look" onClick={() => onChange(s)}>
                  <Planet kind={s} size={34} />
                  <span className="small">{t(`w_${s}` as Key)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
