// "Linked to": connect anything to anything else (a project to the course it needs, a hobby to
// a world…). Links show on both sides and draw lines between planets in the orbit.
import { useMemo, useState } from 'react'
import { SPACE_KEYS, T, type NodeType } from '../db/repo'
import { useT, type Key } from '../lib/i18n'
import { useLive, useRepo } from '../state/data'
import { IcLink, IcPlus, IcSearch, IcX } from './icons'
import { Sheet, toast } from './kit'
import { NODE_LABEL, nodeKind, nodeRoute } from './nodes'
import { Planet } from './Planet'
import { go } from './router'

const ALL_TABLES = [T.links, T.projects, T.paths, T.routines, T.hobbies, T.media, T.worlds, T.tasks, T.notes]

export function LinksCard({ type, id }: { type: NodeType; id: string }) {
  const t = useT()
  const repo = useRepo()
  const list = useLive((r) => r.linksOf(type, id), ALL_TABLES, [type, id])
  const [adding, setAdding] = useState(false)
  if (!list) return null
  const title = (n: { type: NodeType; id: string; title: string }) => (n.type === 'space' ? t(n.id as Key) : n.title)
  return (
    <section className="card stack links">
      <div className="row between">
        <h2 className="h2" style={{ margin: 0 }}>
          <span className="row" style={{ gap: 8 }}><IcLink /> {t('linked')}</span>
        </h2>
        <button className="btn sm" onClick={() => setAdding(true)}>
          <IcPlus /> {t('linkAdd')}
        </button>
      </div>
      {list.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>{t('linkNone')}</p>
      ) : (
        <ul className="items">
          {list.map((n) => (
            <li key={n.link_id} className="linkrow">
              <button className="item" onClick={() => go(nodeRoute(n.type, n.id, n.extra))}>
                <Planet kind={nodeKind(n)} size={24} />
                <span className="grow">
                  {title(n)}
                  <small className="muted" style={{ display: 'block' }}>{t(NODE_LABEL[n.type])}</small>
                </span>
              </button>
              <button className="icon-btn" aria-label={t('unlink')} onClick={() => repo.removeLink(n.link_id)}>
                <IcX />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <LinkSheet
          exclude={new Set([`${type}:${id}`, ...list.map((n) => `${n.type}:${n.id}`)])}
          onPick={async (bt, bid) => {
            try {
              await repo.addLink(type, id, bt, bid)
            } catch (e) {
              toast(String((e as Error).message))
            }
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  )
}

const ORDER: NodeType[] = ['world', 'space', 'project', 'path', 'hobby', 'media', 'routine', 'task', 'note']

function LinkSheet({ exclude, onPick, onClose }: { exclude: Set<string>; onPick: (t: NodeType, id: string) => void; onClose: () => void }) {
  const t = useT()
  const nodes = useLive((r) => r.allNodes(), ALL_TABLES)
  const [q, setQ] = useState('')
  const groups = useMemo(() => {
    const spaces = SPACE_KEYS.map((k) => ({ type: 'space' as NodeType, id: k, title: t(k as Key), world_id: null, extra: null }))
    const all = [...(nodes ?? []), ...spaces].filter((n) => !exclude.has(`${n.type}:${n.id}`))
    const ql = q.trim().toLowerCase()
    const hit = ql ? all.filter((n) => n.title.toLowerCase().includes(ql)) : all
    return ORDER.map((type) => ({ type, items: hit.filter((n) => n.type === type) })).filter((g) => g.items.length)
    // t changes with language only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, q, exclude])
  return (
    <Sheet title={t('linkAdd')} onClose={onClose}>
      <label className="search">
        <IcSearch />
        <input className="input" value={q} placeholder={t('linkSearch')} aria-label={t('linkSearch')} onChange={(e) => setQ(e.target.value)} />
      </label>
      {groups.length === 0 && <p className="muted">{t('nothingFound')}</p>}
      {groups.map((g) => (
        <div key={g.type} className="stack" style={{ gap: 6 }}>
          <b className="small muted">{t(NODE_LABEL[g.type])}</b>
          <ul className="items">
            {g.items.map((n) => (
              <li key={n.type + n.id}>
                <button
                  className="item"
                  onClick={() => {
                    onPick(n.type, n.id)
                    onClose()
                  }}
                >
                  <Planet kind={nodeKind(n)} size={22} />
                  <span className="grow">{n.title}</span>
                  <IcPlus />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Sheet>
  )
}
