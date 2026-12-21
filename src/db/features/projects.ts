import { T, type Ctx } from '../core'
import { unlinkAll } from './links'
import type { Project, ProjectStatus, Task } from '../types'

const PROJECT_COLS = 'p.id,p.title,p.description,p.status,p.stopped_at,p.due_date,p.sort,p.created_at,p.updated_at,p.world_id'
const ORDER_STATUS = `CASE p.status WHEN 'active' THEN 0 WHEN 'idea' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END`
const TASK_COLS = 't.id,t.project_id,t.title,t.notes,t.done_at,t.sort,t.created_at,t.updated_at,t.priority,t.home,t.home_sort'
export type TaskWithProject = Task & { project_title: string | null }

export function projects(c: Ctx) {
  const projectSql = `SELECT ${PROJECT_COLS},
      (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS total,
      (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.done_at IS NOT NULL) AS done
    FROM projects p WHERE p.deleted_at IS NULL`

  const api = {
    listProjects: () => c.all<Project>(`${projectSql} ORDER BY ${ORDER_STATUS}, p.sort, p.created_at DESC`),
    getProject: (id: string) => c.one<Project>(`${projectSql} AND p.id = ?`, [id]),

    createProject: async ({ title, description = '', world_id = null }: { title: string; description?: string; world_id?: string | null }) =>
      c.insert(T.projects, { title: c.need(title), description: description.trim(), sort: -c.clock(), world_id }, world_id ? [T.worlds] : []),

    async updateProject(id: string, patch: Partial<{ title: string; description: string; status: ProjectStatus; stopped_at: string; due_date: string | null }>) {
      await c.update(T.projects, id, {
        title: patch.title === undefined ? undefined : c.need(patch.title),
        description: patch.description?.trim(),
        status: patch.status,
        stopped_at: patch.stopped_at === undefined ? undefined : c.clean(patch.stopped_at, 2000),
        due_date: patch.due_date === undefined ? undefined : patch.due_date || null,
      })
    },

    deleteProject: (id: string) =>
      c.db.batch([c.softDelete(T.tasks, 'project_id = ?', [id]), c.softDelete(T.entries, "owner_type = 'project' AND owner_id = ?", [id]), unlinkAll(c, 'project', id), c.softDelete(T.projects, 'id = ?', [id])], [T.projects, T.tasks, T.entries, T.links]).then(() => undefined),

    listTasks: (projectId: string | null) =>
      c.all<Task>(
        `SELECT ${TASK_COLS} FROM tasks t
         WHERE t.deleted_at IS NULL AND ${projectId === null ? 't.project_id IS NULL' : 't.project_id = ?'}
         ORDER BY (t.done_at IS NOT NULL), t.priority DESC, t.sort, t.created_at`,
        projectId === null ? [] : [projectId],
      ),

    openTasks: (limit: number) =>
      c.all<TaskWithProject>(
        `SELECT ${TASK_COLS}, p.title AS project_title
         FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
         WHERE t.deleted_at IS NULL AND t.done_at IS NULL AND (t.project_id IS NULL OR (p.deleted_at IS NULL AND p.status = 'active'))
         ORDER BY t.priority DESC, t.created_at LIMIT ?`,
        [limit],
      ),

    getTask: (id: string) =>
      c.one<TaskWithProject>(`SELECT ${TASK_COLS}, p.title AS project_title FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND t.deleted_at IS NULL`, [id]),

    createTask: async (projectId: string | null, title: string) => c.insert(T.tasks, { project_id: projectId, title: c.need(title), sort: c.clock() }),

    async updateTask(id: string, patch: Partial<{ title: string; notes: string }>) {
      await c.update(T.tasks, id, { title: patch.title === undefined ? undefined : c.need(patch.title), notes: patch.notes?.trim() })
    },
    setTaskDone: (id: string, done: boolean) => c.update(T.tasks, id, { done_at: done ? c.clock() : null }, [T.projects]),
    deleteTask: (id: string) => c.db.batch([c.softDelete(T.tasks, 'id = ?', [id]), unlinkAll(c, 'task', id)], [T.tasks, T.projects, T.links]).then(() => undefined),

    async getMain(today: string) {
      const m = await c.one<{ value: string }>(`SELECT value FROM meta WHERE key = 'today_main'`)
      if (!m) return null
      const { date, taskId } = JSON.parse(m.value) as { date: string; taskId: string }
      return date === today ? api.getTask(taskId) : null
    },
    setMain: (today: string, taskId: string | null) =>
      taskId
        ? c.write([T.meta], `INSERT INTO meta (key,value) VALUES ('today_main', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [JSON.stringify({ date: today, taskId })])
        : c.write([T.meta], `DELETE FROM meta WHERE key = 'today_main'`, []),

    async addExample(lang: 'ar' | 'en') {
      const ar = lang === 'ar'
      const id = await api.createProject({
        title: ar ? 'مثال: جرّب هنا' : 'Example: try things here',
        description: ar ? 'مشروع تجريبي عشان تتعلم التطبيق. احذفه لما تخلص.' : 'A sample project to learn the app. Delete it when you are done.',
      })
      const steps = ar
        ? ['اضغط على الدايرة عشان تخلّص مهمة', 'اضغط على اسم المهمة عشان تعدّلها', 'ضيف مهمة جديدة من تحت', 'اكتب انت وقفت فين في "وقفت عند"']
        : ['Tap the circle to complete a task', 'Tap a task name to edit it', 'Add a new task below', 'Write where you stopped under “Stopped at”']
      for (const s of steps) await api.createTask(id, s)
    },
  }
  return api
}
