import { useState } from 'react'
import { T, WORLD_STYLES, type PlanetStyle, type World } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { usePrefs } from '../state/prefs'
import { Details } from '../ui/Details'
import { LinksCard } from '../ui/Links'
import { IcEdit, IcPlus } from '../ui/icons'
import { AddRow, ConfirmButton, Sheet } from '../ui/kit'
import { ModuleHeader, BackBtn } from '../ui/ModuleHeader'
import { Orbit, type Body } from '../ui/Orbit'
import { Planet, atmOf } from '../ui/Planet'
import { PlanetBadge } from '../ui/Planet3D'
import { use3DPlanets } from '../ui/use3d'
import { PlanetPicker } from '../ui/PlanetPicker'
import { randomPlanetStyle } from '../planet3d/assign'
import { diveTo } from '../ui/dive'
import { go } from '../ui/router'
import { useActiveSession } from '../ui/session'

export function Spaces() {
  const t = useT()
  const spaces = usePrefs((p) => p.spaces)
  const theme = usePrefs((p) => p.theme)
  const active = useActiveSession()
  const three = use3DPlanets()
  const [adding, setAdding] = useState(false)
  const data = useLive(
    async (r) => {
      const [c, worlds, edges, hobbies, media, todos] = await Promise.all([r.counts(), r.listWorlds(), r.worldEdges(), r.listHobbies(), r.listMedia(), r.listTodos()])
      return { c, worlds, edges, hobbies, media, todos: todos.filter((x) => !x.done_at).length }
    },
    [T.projects, T.tasks, T.paths, T.routines, T.blocks, T.sessions, T.worlds, T.hobbies, T.hobbyItems, T.media, T.links, T.notes],
  )
  if (!data) return null
  const { c, worlds, edges, hobbies, media, todos } = data
  const reading = media.filter((m) => m.status === 'active').length

  const bodies: Body[] = [
    spaces.projects && { key: 'projects', kind: 'projects', label: t('projects'), route: { name: 'projects' }, stat: `${c.projects} · ${c.tasks}`, big: true },
    spaces.learning && { key: 'learning', kind: 'learning', label: t('learning'), route: { name: 'learning' }, stat: String(c.paths) },
    { key: 'focus', kind: 'focus', label: t('focus'), route: { name: 'focus' }, stat: active && active.kind === 'focus' ? t('running') : String(c.sessions) },
    spaces.fitness && { key: 'fitness', kind: 'fitness', label: t('fitness'), route: { name: 'fitness' }, stat: String(c.routines) },
    spaces.hobbies && { key: 'hobbies', kind: 'hobbies', label: t('hobbies'), route: { name: 'hobbies' }, stat: String(hobbies.length) },
    { key: 'calendar', kind: 'calendar', label: t('calendar'), route: { name: 'calendar' }, stat: String(c.blocks) },
    spaces.library && { key: 'library', kind: 'library', label: t('library'), route: { name: 'library' }, stat: reading ? `${reading} · ${media.length}` : String(media.length) },
    spaces.tasks && { key: 'tasks', kind: 'tasks', label: t('tasks'), route: { name: 'tasks' }, stat: String(todos) },
    spaces.notes && { key: 'notes', kind: 'notes', label: t('notes'), route: { name: 'notes' }, stat: String(c.notes) },
    spaces.insights && { key: 'insights', kind: 'insights', label: t('insights'), route: { name: 'insights' }, stat: String(c.sessions) },
    ...worlds.map((w): Body => ({ key: w.id, kind: w.style, label: w.title, route: { name: 'world', id: w.id }, stat: t('items', { n: w.items }) })),
  ].filter(Boolean) as Body[]

  return (
    <div className="page page-enter spaces-page">
      <header className="row between">
        <div>
          <h1 className="h1">{t('spaces')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t(three ? 'orbitHint3d' : 'orbitHint')}</p>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {three && (
            <button className="btn sm" onClick={() => go({ name: 'planets' })}>
              {t('explorer')}
            </button>
          )}
          <button className="btn pri sm" onClick={() => setAdding(true)}>
            <IcPlus /> {t('addWorld')}
          </button>
        </div>
      </header>

      <Orbit bodies={bodies} label={t('spaces')} edges={edges} />
      {edges.length > 0 && <p className="muted small orbit-legend"><i className="tether-key" aria-hidden="true" /> {t('linksLegend', { n: edges.length })}</p>}

      <ul className="worldlist">
        {bodies.map((b, n) => (
          <li key={b.key} style={{ ['--i' as string]: n }}>
            <button className="card worldrow" onClick={(e) => diveTo(e.currentTarget.querySelector('.p3d, canvas') ?? e.currentTarget, atmOf(theme, b.kind), b.route)}>
              <PlanetBadge kind={b.kind} size={34} room={8} />
              <span className="worldrow-text">
                <b>{b.label}</b>
                <span className="muted small">{b.stat}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {adding && <WorldSheet onClose={() => setAdding(false)} />}
    </div>
  )
}

/** Create or edit a world: name, a planet look, and a short description. */
function WorldSheet({ world, onClose }: { world?: World; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [title, setTitle] = useState(world?.title ?? '')
  const [desc, setDesc] = useState(world?.description ?? '')
  const three = use3DPlanets()
  const [style, setStyle] = useState<PlanetStyle>(() => world?.style ?? randomPlanetStyle(three, WORLD_STYLES))
  return (
    <Sheet title={world ? t('edit') : t('addWorld')} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          if (world) {
            await repo.updateWorld(world.id, { title, style, description: desc })
            onClose()
          } else {
            const id = await repo.createWorld(title, style, desc)
            onClose()
            go({ name: 'world', id })
          }
        }}
      >
        <label className="field">
          <span>{t('worldName')}</span>
          <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <PlanetPicker value={style} onChange={setStyle} />
        <label className="field">
          <span>{t('worldDesc')}</span>
          <textarea className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <button className="btn pri block" disabled={!title.trim()}>{t('save')}</button>
      </form>
      {world && (
        <>
          <p className="muted small" style={{ margin: 0 }}>{t('deleteWorldHint')}</p>
          <ConfirmButton
            className="block"
            onConfirm={async () => {
              await repo.deleteWorld(world.id)
              onClose()
              go({ name: 'spaces' })
            }}
          >
            {t('deleteWorld')}
          </ConfirmButton>
        </>
      )}
    </Sheet>
  )
}

type AddKind = 'project' | 'path' | 'routine' | 'hobby' | 'media'
const ADD_LABEL: Record<AddKind, Key> = { project: 'addProjectHere', path: 'addPathHere', routine: 'addRoutineHere', hobby: 'addHobbyHere', media: 'addMediaHere' }

export function WorldPage({ id }: { id: string }) {
  const t = useT()
  const repo = useRepo()
  const data = useLive(
    async (r) => {
      const [w, projects, paths, routines, hobbies, media] = await Promise.all([r.getWorld(id), r.projectsIn(id), r.pathsIn(id), r.routinesIn(id), r.hobbiesIn(id), r.mediaIn(id)])
      return { w, projects, paths, routines, hobbies, media }
    },
    [T.worlds, T.projects, T.tasks, T.paths, T.steps, T.routines, T.exercises, T.hobbies, T.hobbyItems, T.media],
    [id],
  )
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState(false)
  const [kind, setKind] = useState<AddKind>('project')
  if (!data) return null
  const { w, projects, paths, routines, hobbies, media } = data
  if (!w)
    return (
      <div className="page page-enter">
        <BackBtn to={{ name: 'spaces' }} />
        <p className="muted">{t('notFound')}</p>
      </div>
    )
  const empty = projects.length + paths.length + routines.length + hobbies.length + media.length === 0
  const add = async (title: string) => {
    if (kind === 'project') await repo.createProject({ title, world_id: id })
    else if (kind === 'path') await repo.createPath({ title, world_id: id })
    else if (kind === 'routine') await repo.createRoutine(title, id)
    else if (kind === 'hobby') await repo.createHobby({ title, template: 'custom', style: w.style, world_id: id })
    else await repo.createMedia({ title, type: 'other', world_id: id })
  }

  return (
    <div className="page page-enter">
      <ModuleHeader space={w.style} title={w.title} sub={w.description} back={{ name: 'spaces' }}>
        <button className="btn sm" onClick={() => setEditing(true)}>
          <IcEdit /> {t('edit')}
        </button>
      </ModuleHeader>

      <section className="card stack">
        <h2 className="h2" style={{ margin: 0 }}>{t('inWorld')}</h2>
        {empty && <p className="muted small" style={{ margin: 0 }}>{t('worldEmpty')}</p>}
        {projects.length > 0 && (
          <Group title={t('projects')} kind="projects">
            {projects.map((p) => (
              <Item key={p.id} title={p.title} meta={p.total ? `${p.done}/${p.total}` : t(`st_${p.status}` as Key)} onClick={() => go({ name: 'project', id: p.id })} />
            ))}
          </Group>
        )}
        {paths.length > 0 && (
          <Group title={t('learning')} kind="learning">
            {paths.map((p) => (
              <Item key={p.id} title={p.title} meta={p.total ? `${p.done}/${p.total}` : ''} onClick={() => go({ name: 'path', id: p.id })} />
            ))}
          </Group>
        )}
        {routines.length > 0 && (
          <Group title={t('fitness')} kind="fitness">
            {routines.map((r) => (
              <Item key={r.id} title={r.title} meta={String(r.exercises)} onClick={() => go({ name: 'routine', id: r.id })} />
            ))}
          </Group>
        )}
        {hobbies.length > 0 && (
          <Group title={t('hobbies')} kind="hobbies">
            {hobbies.map((h) => (
              <Item key={h.id} title={h.title} meta={t(`st_${h.status}` as Key)} onClick={() => go({ name: 'hobby', id: h.id })} />
            ))}
          </Group>
        )}
        {media.length > 0 && (
          <Group title={t('library')} kind="library">
            {media.map((m) => (
              <Item key={m.id} title={m.title} meta={m.total ? `${m.cur}/${m.total}` : t(`ms_${m.status}` as Key)} onClick={() => go({ name: 'media', id: m.id })} />
            ))}
          </Group>
        )}
        <div className="pills" role="group" aria-label={t('addHere')}>
          {(Object.keys(ADD_LABEL) as AddKind[]).map((k) => (
            <button key={k} className="pill" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {t(ADD_LABEL[k])}
            </button>
          ))}
        </div>
        <AddRow placeholder={t('addHere')} onAdd={add} />
        <button className="btn sm" onClick={() => setMoving(true)}>{t('moveHere')}</button>
      </section>

      <Details owner="world" id={w.id} />
      <LinksCard type="world" id={w.id} />

      {editing && <WorldSheet world={w} onClose={() => setEditing(false)} />}
      {moving && <MoveSheet worldId={w.id} onClose={() => setMoving(false)} />}
    </div>
  )
}

function Group({ title, kind, children }: { title: string; kind: 'projects' | 'learning' | 'fitness' | 'hobbies' | 'library'; children: React.ReactNode }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 8 }}>
        <Planet kind={kind} size={20} />
        <b className="small">{title}</b>
      </div>
      <ul className="items">{children}</ul>
    </div>
  )
}

function Item({ title, meta, onClick }: { title: string; meta: string; onClick: () => void }) {
  return (
    <li>
      <button className="item" onClick={onClick}>
        <span className="grow">{title}</span>
        <span className="muted small">{meta}</span>
      </button>
    </li>
  )
}

/** Lists everything that is not in this world, with a tap to move it in. */
function MoveSheet({ worldId, onClose }: { worldId: string; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const all = useLive(
    async (r) => {
      const [p, l, f, h, m] = await Promise.all([r.listProjects(), r.listPaths(), r.listRoutines(), r.listHobbies(), r.listMedia()])
      return [
        ...h.map((x) => ({ table: 'hobbies' as const, id: x.id, title: x.title, in: x.world_id, kind: 'hobbies' as const })),
        ...m.map((x) => ({ table: 'media' as const, id: x.id, title: x.title, in: x.world_id, kind: 'library' as const })),
        ...p.map((x) => ({ table: 'projects' as const, id: x.id, title: x.title, in: x.world_id, kind: 'projects' as const })),
        ...l.map((x) => ({ table: 'paths' as const, id: x.id, title: x.title, in: x.world_id, kind: 'learning' as const })),
        ...f.map((x) => ({ table: 'routines' as const, id: x.id, title: x.title, in: x.world_id, kind: 'fitness' as const })),
      ].filter((x) => x.in !== worldId)
    },
    [T.projects, T.paths, T.routines, T.hobbies, T.media],
    [worldId],
  )
  return (
    <Sheet title={t('moveHere')} onClose={onClose}>
      {all && all.length === 0 && <p className="muted">{t('worldEmpty')}</p>}
      <ul className="items">
        {all?.map((x) => (
          <li key={x.id}>
            <button className="item" onClick={() => repo.moveToWorld(x.table, x.id, worldId)}>
              <Planet kind={x.kind} size={20} />
              <span className="grow">{x.title}</span>
              <IcPlus />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
