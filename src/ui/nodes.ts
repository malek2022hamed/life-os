// How any linkable thing (project, path, hobby, world, space…) is shown and opened.
import { SPACE_OF, type Node, type NodeType } from '../db/repo'
import type { Key } from '../lib/i18n'
import type { PlanetKind } from './Planet'
import type { Route } from './router'

export function nodeKind(n: Pick<Node, 'type' | 'id' | 'extra'>): PlanetKind {
  if (n.type === 'task' && n.extra) return 'projects' // a to-do inside a project
  if (n.type === 'world' || n.type === 'hobby') return (n.extra || 'ocean') as PlanetKind
  if (n.type === 'space') return n.id as PlanetKind
  return SPACE_OF[n.type] as PlanetKind
}

/** Where a node opens; `extra` is a to-do's project id (a general to-do opens the General planet). */
export function nodeRoute(type: NodeType, id: string, extra?: string | null): Route {
  switch (type) {
    case 'project': return { name: 'project', id }
    case 'path': return { name: 'path', id }
    case 'routine': return { name: 'routine', id }
    case 'hobby': return { name: 'hobby', id }
    case 'media': return { name: 'media', id }
    case 'world': return { name: 'world', id }
    case 'note': return { name: 'note', id }
    case 'task': return extra ? { name: 'project', id: extra } : { name: 'tasks' }
    default: return { name: id as 'projects' }
  }
}

export const NODE_LABEL: Record<NodeType, Key> = {
  project: 'n_project', path: 'n_path', routine: 'n_routine', hobby: 'n_hobby', media: 'n_media', world: 'world', space: 'n_space', task: 'n_task', note: 'n_note',
}
