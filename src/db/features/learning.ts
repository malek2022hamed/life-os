import { T, type Ctx } from '../core'
import { unlinkAll } from './links'
import type { Path, Phase, ProjectStatus, Step, StepKind } from '../types'

const ALSO = [T.paths]

export function learning(c: Ctx) {
  const pathSql = `SELECT p.id,p.title,p.description,p.status,p.stopped_at,p.sort,p.created_at,p.world_id,
      (SELECT COUNT(*) FROM steps s WHERE s.path_id = p.id AND s.deleted_at IS NULL) AS total,
      (SELECT COUNT(*) FROM steps s WHERE s.path_id = p.id AND s.deleted_at IS NULL AND s.done_at IS NOT NULL) AS done
    FROM paths p WHERE p.deleted_at IS NULL`

  const api = {
    listPaths: () => c.all<Path>(`${pathSql} ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'idea' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END, p.sort`),
    getPath: (id: string) => c.one<Path>(`${pathSql} AND p.id = ?`, [id]),

    async createPath(input: { title: string; description?: string; world_id?: string | null }) {
      const id = await c.insert(T.paths, { title: c.need(input.title), description: (input.description ?? '').trim(), sort: -c.clock(), world_id: input.world_id ?? null }, input.world_id ? [T.worlds] : [])
      return id
    },
    async updatePath(id: string, patch: Partial<{ title: string; description: string; status: ProjectStatus; stopped_at: string }>) {
      await c.update(T.paths, id, {
        title: patch.title === undefined ? undefined : c.need(patch.title),
        description: patch.description?.trim(),
        status: patch.status,
        stopped_at: patch.stopped_at === undefined ? undefined : c.clean(patch.stopped_at, 2000),
      })
    },
    deletePath: (id: string) =>
      c.db
        .batch([c.softDelete(T.steps, 'path_id = ?', [id]), c.softDelete(T.phases, 'path_id = ?', [id]), c.softDelete(T.entries, "owner_type = 'path' AND owner_id = ?", [id]), unlinkAll(c, 'path', id), c.softDelete(T.paths, 'id = ?', [id])], [T.paths, T.phases, T.steps, T.entries, T.links])
        .then(() => undefined),

    listPhases: (pathId: string) => c.all<Phase>(`SELECT id,path_id,title,sort FROM phases WHERE path_id = ? AND deleted_at IS NULL ORDER BY sort, created_at`, [pathId]),
    createPhase: async (pathId: string, title: string) => c.insert(T.phases, { path_id: pathId, title: c.need(title), sort: c.clock() }, ALSO),
    renamePhase: async (id: string, title: string) => c.update(T.phases, id, { title: c.need(title) }),
    deletePhase: (id: string) =>
      c.db.batch([c.softDelete(T.steps, 'phase_id = ?', [id]), c.softDelete(T.phases, 'id = ?', [id])], [T.phases, T.steps, T.paths]).then(() => undefined),

    listSteps: (pathId: string) =>
      c.all<Step>(`SELECT id,path_id,phase_id,title,kind,minutes,link,done_at,sort FROM steps WHERE path_id = ? AND deleted_at IS NULL ORDER BY sort, created_at`, [pathId]),

    async createStep(pathId: string, phaseId: string, title: string, kind: StepKind = 'lesson') {
      return c.insert(T.steps, { path_id: pathId, phase_id: phaseId, title: c.need(title), kind, sort: c.clock() }, ALSO)
    },
    async updateStep(id: string, patch: Partial<{ title: string; kind: StepKind; minutes: number | null; link: string }>) {
      const link = patch.link?.trim()
      if (link && !/^https?:\/\//i.test(link) && !/^obsidian:\/\//i.test(link)) throw new Error('link must start with http(s):// or obsidian://')
      await c.update(T.steps, id, {
        title: patch.title === undefined ? undefined : c.need(patch.title),
        kind: patch.kind,
        minutes: patch.minutes === undefined ? undefined : patch.minutes && patch.minutes > 0 ? Math.round(patch.minutes) : null,
        link,
      })
    },
    setStepDone: (id: string, done: boolean) => c.update(T.steps, id, { done_at: done ? c.clock() : null }, ALSO),
    deleteStep: (id: string) => c.db.batch([c.softDelete(T.steps, 'id = ?', [id])], [T.steps, T.paths]).then(() => undefined),

    /** First open step of a path, in phase order. */
    nextStep: (pathId: string) =>
      c.one<Step & { phase_title: string }>(
        `SELECT s.id,s.path_id,s.phase_id,s.title,s.kind,s.minutes,s.link,s.done_at,s.sort, ph.title AS phase_title
         FROM steps s JOIN phases ph ON ph.id = s.phase_id
         WHERE s.path_id = ? AND s.deleted_at IS NULL AND ph.deleted_at IS NULL AND s.done_at IS NULL
         ORDER BY ph.sort, ph.created_at, s.sort, s.created_at LIMIT 1`,
        [pathId],
      ),
  }
  return api
}
