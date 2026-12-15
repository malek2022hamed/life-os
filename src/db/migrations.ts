// Schema migrations, applied in order. PRAGMA user_version stores how many have run.
// Never edit a shipped migration: add a new one.
// Shared columns (architecture §2): id, created_at, updated_at (HLC), deleted_at (soft delete), device_id.

export const MIGRATIONS: string[] = [
  `
  CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','idea','done')),
    stopped_at  TEXT NOT NULL DEFAULT '',
    due_date    TEXT,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE tasks (
    id          TEXT PRIMARY KEY,
    project_id  TEXT REFERENCES projects(id),
    title       TEXT NOT NULL,
    notes       TEXT NOT NULL DEFAULT '',
    done_at     INTEGER,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX tasks_by_project ON tasks (project_id, deleted_at, sort);
  CREATE TABLE meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE sessions (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL CHECK (kind IN ('focus','workout')),
    label       TEXT NOT NULL DEFAULT '',
    task_id     TEXT,
    project_id  TEXT,
    path_id     TEXT,
    step_id     TEXT,
    routine_id  TEXT,
    started_at  INTEGER NOT NULL,
    paused_at   INTEGER,
    paused_ms   INTEGER NOT NULL DEFAULT 0,
    ended_at    INTEGER,
    planned_min INTEGER,
    note        TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX sessions_by_time ON sessions (deleted_at, started_at);
  CREATE TABLE blocks (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    day         TEXT NOT NULL,
    start_min   INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
    dur_min     INTEGER NOT NULL CHECK (dur_min BETWEEN 5 AND 1440),
    task_id     TEXT,
    done_at     INTEGER,
    tz          TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX blocks_by_day ON blocks (day, deleted_at, start_min);
  CREATE TABLE paths (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','idea','done')),
    stopped_at  TEXT NOT NULL DEFAULT '',
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE phases (
    id          TEXT PRIMARY KEY,
    path_id     TEXT NOT NULL REFERENCES paths(id),
    title       TEXT NOT NULL,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE steps (
    id          TEXT PRIMARY KEY,
    path_id     TEXT NOT NULL REFERENCES paths(id),
    phase_id    TEXT NOT NULL REFERENCES phases(id),
    title       TEXT NOT NULL,
    kind        TEXT NOT NULL DEFAULT 'lesson' CHECK (kind IN ('lesson','practice','project','read','video')),
    minutes     INTEGER,
    link        TEXT NOT NULL DEFAULT '',
    done_at     INTEGER,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX steps_by_phase ON steps (phase_id, deleted_at, sort);
  CREATE TABLE routines (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    days        TEXT NOT NULL DEFAULT '',
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE exercises (
    id          TEXT PRIMARY KEY,
    routine_id  TEXT NOT NULL REFERENCES routines(id),
    name        TEXT NOT NULL,
    sets        INTEGER NOT NULL DEFAULT 3 CHECK (sets BETWEEN 1 AND 20),
    reps        INTEGER NOT NULL DEFAULT 10 CHECK (reps BETWEEN 0 AND 1000),
    weight      REAL NOT NULL DEFAULT 0 CHECK (weight >= 0),
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE workout_sets (
    id          TEXT PRIMARY KEY,
    session_id  TEXT NOT NULL REFERENCES sessions(id),
    exercise_id TEXT NOT NULL,
    set_no      INTEGER NOT NULL,
    reps        INTEGER NOT NULL CHECK (reps >= 0),
    weight      REAL NOT NULL CHECK (weight >= 0),
    done_at     INTEGER NOT NULL,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX sets_by_session ON workout_sets (session_id, deleted_at);
  `,
]
