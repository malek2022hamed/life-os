import { T } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { useLive } from '../state/data'
import { usePrefs } from '../state/prefs'
import { Planet, type PlanetKind } from '../ui/Planet'
import { go, type Route } from '../ui/router'
import { useActiveSession } from '../ui/session'

export function Spaces() {
  const t = useT()
  const spaces = usePrefs((p) => p.spaces)
  const active = useActiveSession()
  const c = useLive((r) => r.counts(), [T.projects, T.tasks, T.paths, T.routines, T.blocks, T.sessions])
  if (!c) return null

  const items: { kind: PlanetKind; label: Key; route: Route; stat: string; on: boolean }[] = [
    { kind: 'projects', label: 'projects', route: { name: 'projects' }, stat: `${c.projects} · ${c.tasks}`, on: spaces.projects },
    { kind: 'learning', label: 'learning', route: { name: 'learning' }, stat: String(c.paths), on: spaces.learning },
    { kind: 'fitness', label: 'fitness', route: { name: 'fitness' }, stat: String(c.routines), on: spaces.fitness },
    { kind: 'focus', label: 'focus', route: { name: 'focus' }, stat: active && active.kind === 'focus' ? t('running') : String(c.sessions), on: true },
    { kind: 'calendar', label: 'calendar', route: { name: 'calendar' }, stat: String(c.blocks), on: true },
  ]

  return (
    <div className="page page-enter">
      <header>
        <h1 className="h1">{t('spaces')}</h1>
        <p className="muted" style={{ margin: 0 }}>{t('spacesHint')}</p>
      </header>
      <div className="orbit">
        {items.filter((i) => i.on).map((i, n) => (
          <button key={i.kind} className="world" style={{ ['--i' as string]: n }} onClick={() => go(i.route)}>
            <Planet kind={i.kind} size={n === 0 ? 128 : 96} />
            <b>{t(i.label)}</b>
            <span className="muted small">{i.stat}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
