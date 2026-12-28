export type Param = string | number | null
export type Row = Record<string, unknown>
export type Stmt = { sql: string; params?: Param[] }

/** Where the data lives right now. Shown honestly in Settings. */
export type StorageMode = 'persistent' | 'memory'

export interface Db {
  /** Runs statements in one transaction. `tables` lists what a write touches, so live queries refresh. */
  batch(stmts: Stmt[], tables?: string[]): Promise<Row[][]>
  onChange(fn: (tables: string[]) => void): () => void
  readonly mode: StorageMode
}

export type ProjectStatus = 'active' | 'paused' | 'idea' | 'done'
export const PROJECT_STATUSES: ProjectStatus[] = ['active', 'paused', 'idea', 'done']

export interface Project {
  id: string
  world_id?: string | null
  title: string
  description: string
  status: ProjectStatus
  stopped_at: string
  due_date: string | null
  sort: number
  created_at: number
  updated_at: string
  total: number
  done: number
}

export interface Task {
  id: string
  project_id: string | null
  title: string
  notes: string
  done_at: number | null
  sort: number
  created_at: number
  updated_at: string
  /** 0 none, 1 low, 2 medium, 3 high. */
  priority: number
  /** 1 when it is shown on the Today page. */
  home: number
  home_sort: number
  /** A general to-do's list (null = Inbox). */
  list_id?: string | null
  /** YYYY-MM-DD, or null. */
  due_date?: string | null
  /** The time on that day, in minutes from midnight (null = the whole day). */
  due_min?: number | null
  /** Minutes before to be reminded; null = as in Settings, -1 = no reminder. */
  remind?: number | null
}

export interface Session {
  id: string
  kind: 'focus' | 'workout'
  label: string
  task_id: string | null
  project_id: string | null
  path_id: string | null
  step_id: string | null
  routine_id: string | null
  hobby_id?: string | null
  media_id?: string | null
  started_at: number
  paused_at: number | null
  paused_ms: number
  ended_at: number | null
  planned_min: number | null
  note: string
}

export interface Block {
  id: string
  title: string
  day: string
  start_min: number
  dur_min: number
  task_id: string | null
  done_at: number | null
  /** Minutes before to be reminded; null = as in Settings, -1 = no reminder. */
  remind?: number | null
}

export type StepKind = 'lesson' | 'practice' | 'project' | 'read' | 'video'
export const STEP_KINDS: StepKind[] = ['lesson', 'practice', 'project', 'read', 'video']

export interface Path {
  id: string
  world_id?: string | null
  title: string
  description: string
  status: ProjectStatus
  stopped_at: string
  sort: number
  created_at: number
  total: number
  done: number
}
export interface Phase {
  id: string
  path_id: string
  title: string
  sort: number
}
export interface Step {
  id: string
  path_id: string
  phase_id: string
  title: string
  kind: StepKind
  minutes: number | null
  link: string
  done_at: number | null
  sort: number
}

export interface Routine {
  id: string
  world_id?: string | null
  title: string
  days: string
  /** Reminder time on those days, in minutes from midnight. */
  at_min?: number | null
  sort: number
  exercises: number
  last_done: number | null
}
export interface Exercise {
  id: string
  routine_id: string
  name: string
  sets: number
  reps: number
  weight: number
  sort: number
}
export interface WorkoutSet {
  id: string
  session_id: string
  exercise_id: string
  set_no: number
  reps: number
  weight: number
  done_at: number
}

/** Active time of a session in ms, computed from timestamps (correct after reloads and sleep). */
export function activeMs(s: Pick<Session, 'started_at' | 'paused_at' | 'paused_ms' | 'ended_at'>, now = Date.now()) {
  const end = s.ended_at ?? s.paused_at ?? now
  return Math.max(0, end - s.started_at - s.paused_ms)
}
