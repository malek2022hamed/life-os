// Worlds the user creates. A world groups projects, learning paths and routines under one planet.
// Deleting a world never deletes its contents: they just leave the world.
import { T, type Ctx } from '../core'
import { unlinkAll } from './links'
import type { Path, Project, Routine } from '../types'

/** Planet looks a world or hobby can wear, in groups for the picker. */
export const LOOK_GROUPS = {
  classic: ['ocean', 'ember', 'moss', 'rose', 'storm', 'gold', 'ice', 'violet', 'sand', 'coral', 'teal', 'lime', 'night', 'aurora', 'mint'],
  pigment: ['starry', 'marble', 'fresco', 'gilded', 'sepia', 'lapis', 'nebula', 'jade', 'crimson', 'obsidian'],
  eclipse: ['eclipse', 'iron', 'ovum', 'paradise', 'sigil', 'abyss', 'bone', 'astral', 'wrath', 'styx'],
  sanctum: ['penance', 'guilt', 'ossuary', 'bell', 'cathedral', 'altar', 'miracle', 'ink', 'grief', 'twinmoon'],
} as const
export const WORLD_STYLES = Object.values(LOOK_GROUPS).flat()
export type WorldStyle = (typeof WORLD_STYLES)[number]
/** A Planet Lab planet as a world's or hobby's look ("lab:prismara"); shown in 3D where 3D is on. */
export type LabStyle = `lab:${string}`
export type PlanetStyle = WorldStyle | LabStyle
export const isLabStyle = (s: string): s is LabStyle => /^lab:[a-z0-9-]{2,16}$/.test(s)

export interface World {
  id: string
  title: string
  style: PlanetStyle
  description: string
  sort: number
  items: number
}

const COUNT = (t: string) => `(SELECT COUNT(*) FROM ${t} x WHERE x.world_id = w.id AND x.deleted_at IS NULL)`

export function worlds(c: Ctx) {
  const style = (s: string) => {
    if (!(WORLD_STYLES as readonly string[]).includes(s) && !isLabStyle(s)) throw new Error('bad style')
    return s
  }
  const worldSql = `SELECT w.id,w.title,w.style,w.description,w.sort, ${COUNT('projects')} + ${COUNT('paths')} + ${COUNT('routines')} + ${COUNT('hobbies')} + ${COUNT('media')} AS items
    FROM worlds w WHERE w.deleted_at IS NULL`

  return {
    listWorlds: () => c.all<World>(`${worldSql} ORDER BY w.sort, w.created_at`),
    getWorld: (id: string) => c.one<World>(`${worldSql} AND w.id = ?`, [id]),
    createWorld: async (title: string, s: PlanetStyle, description = '') =>
      c.insert(T.worlds, { title: c.need(title), style: style(s), description: description.trim(), sort: c.clock() }),
    async updateWorld(id: string, patch: Partial<{ title: string; style: PlanetStyle; description: string }>) {
      await c.update(T.worlds, id, {
        title: patch.title === undefined ? undefined : c.need(patch.title),
        style: patch.style === undefined ? undefined : style(patch.style),
        description: patch.description?.trim(),
      })
    },
    /** Removes the world; its projects, paths and routines stay and simply leave it. */
    async deleteWorld(id: string) {
      const stamp = (t: string) => ({
        sql: `UPDATE ${t} SET world_id = NULL, updated_at = ?, device_id = ? WHERE world_id = ?`,
        params: [c.hlc(), c.deviceId, id],
      })
      await c.db.batch([stamp(T.projects), stamp(T.paths), stamp(T.routines), stamp(T.hobbies), stamp(T.media), unlinkAll(c, 'world', id), c.softDelete(T.entries, "owner_type = 'world' AND owner_id = ?", [id]), c.softDelete(T.worlds, 'id = ?', [id])], [T.worlds, T.projects, T.paths, T.routines, T.hobbies, T.media, T.links, T.entries])
    },
    moveToWorld: (table: 'projects' | 'paths' | 'routines' | 'hobbies' | 'media', id: string, worldId: string | null) => c.update(table, id, { world_id: worldId }, [T.worlds]),

    projectsIn: (worldId: string) =>
      c.all<Project>(
        `SELECT p.id,p.title,p.description,p.status,p.stopped_at,p.due_date,p.sort,p.created_at,p.updated_at,
          (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS total,
          (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.done_at IS NOT NULL) AS done
         FROM projects p WHERE p.deleted_at IS NULL AND p.world_id = ? ORDER BY p.sort`,
        [worldId],
      ),
    pathsIn: (worldId: string) =>
      c.all<Path>(
        `SELECT p.id,p.title,p.description,p.status,p.stopped_at,p.sort,p.created_at,
          (SELECT COUNT(*) FROM steps s WHERE s.path_id = p.id AND s.deleted_at IS NULL) AS total,
          (SELECT COUNT(*) FROM steps s WHERE s.path_id = p.id AND s.deleted_at IS NULL AND s.done_at IS NOT NULL) AS done
         FROM paths p WHERE p.deleted_at IS NULL AND p.world_id = ? ORDER BY p.sort`,
        [worldId],
      ),
    routinesIn: (worldId: string) =>
      c.all<Routine>(
        `SELECT r.id,r.title,r.days,r.sort,
          (SELECT COUNT(*) FROM exercises e WHERE e.routine_id = r.id AND e.deleted_at IS NULL) AS exercises,
          (SELECT MAX(s.ended_at) FROM sessions s WHERE s.routine_id = r.id AND s.deleted_at IS NULL) AS last_done
         FROM routines r WHERE r.deleted_at IS NULL AND r.world_id = ? ORDER BY r.sort`,
        [worldId],
      ),
  }
}
