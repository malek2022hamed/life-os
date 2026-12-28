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
  `
  CREATE TABLE worlds (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    style       TEXT NOT NULL DEFAULT 'ocean',
    description TEXT NOT NULL DEFAULT '',
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  ALTER TABLE projects ADD COLUMN world_id TEXT;
  ALTER TABLE paths ADD COLUMN world_id TEXT;
  ALTER TABLE routines ADD COLUMN world_id TEXT;
  `,
  `
  CREATE TABLE entries (
    id          TEXT PRIMARY KEY,
    owner_type  TEXT NOT NULL CHECK (owner_type IN ('project','path','world')),
    owner_id    TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('note','link','resource','idea','milestone')),
    subtype     TEXT NOT NULL DEFAULT '',
    title       TEXT NOT NULL DEFAULT '',
    body        TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    due_date    TEXT,
    done_at     INTEGER,
    pinned      INTEGER NOT NULL DEFAULT 0,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX entries_by_owner ON entries (owner_type, owner_id, deleted_at, kind);
  `,
  `
  CREATE TABLE hobbies (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    template    TEXT NOT NULL DEFAULT 'custom',
    style       TEXT NOT NULL DEFAULT 'ember',
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','idea','done')),
    days        TEXT NOT NULL DEFAULT '',
    weekly_min  INTEGER NOT NULL DEFAULT 0 CHECK (weekly_min >= 0),
    stopped_at  TEXT NOT NULL DEFAULT '',
    world_id    TEXT,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE hobby_items (
    id          TEXT PRIMARY KEY,
    hobby_id    TEXT NOT NULL REFERENCES hobbies(id),
    section     TEXT NOT NULL,
    title       TEXT NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    done_at     INTEGER,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX hobby_items_by_hobby ON hobby_items (hobby_id, deleted_at, section);
  CREATE TABLE media (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    type        TEXT NOT NULL DEFAULT 'book' CHECK (type IN ('book','course','video','article','podcast','film','series','game','other')),
    creator     TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','active','done','dropped')),
    cur         REAL NOT NULL DEFAULT 0 CHECK (cur >= 0),
    total       REAL NOT NULL DEFAULT 0 CHECK (total >= 0),
    unit        TEXT NOT NULL DEFAULT '',
    started_on  TEXT,
    finished_on TEXT,
    world_id    TEXT,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE TABLE links (
    id          TEXT PRIMARY KEY,
    a_type      TEXT NOT NULL,
    a_id        TEXT NOT NULL,
    b_type      TEXT NOT NULL,
    b_id        TEXT NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX links_a ON links (a_type, a_id, deleted_at);
  CREATE INDEX links_b ON links (b_type, b_id, deleted_at);
  CREATE TABLE reviews (
    id          TEXT PRIMARY KEY,
    week        TEXT NOT NULL,
    went_well   TEXT NOT NULL DEFAULT '',
    stuck       TEXT NOT NULL DEFAULT '',
    next_main   TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  ALTER TABLE sessions ADD COLUMN hobby_id TEXT;
  ALTER TABLE sessions ADD COLUMN media_id TEXT;
  CREATE TABLE entries_v2 (
    id          TEXT PRIMARY KEY,
    owner_type  TEXT NOT NULL CHECK (owner_type IN ('project','path','world','hobby','media','routine')),
    owner_id    TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('note','link','resource','idea','milestone')),
    subtype     TEXT NOT NULL DEFAULT '',
    title       TEXT NOT NULL DEFAULT '',
    body        TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    due_date    TEXT,
    done_at     INTEGER,
    pinned      INTEGER NOT NULL DEFAULT 0,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  INSERT INTO entries_v2 SELECT id,owner_type,owner_id,kind,subtype,title,body,url,due_date,done_at,pinned,sort,created_at,updated_at,deleted_at,device_id FROM entries;
  DROP TABLE entries;
  ALTER TABLE entries_v2 RENAME TO entries;
  CREATE INDEX entries_by_owner ON entries (owner_type, owner_id, deleted_at, kind);
  `,
  `
  ALTER TABLE tasks ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3);
  ALTER TABLE tasks ADD COLUMN home INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE tasks ADD COLUMN home_sort REAL NOT NULL DEFAULT 0;
  CREATE TABLE notes (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL DEFAULT '',
    body        TEXT NOT NULL DEFAULT '',
    priority    INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3),
    home        INTEGER NOT NULL DEFAULT 0,
    home_sort   REAL NOT NULL DEFAULT 0,
    pinned      INTEGER NOT NULL DEFAULT 0,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX notes_live ON notes (deleted_at, sort);
  CREATE INDEX tasks_home ON tasks (home, deleted_at);
  `,
  // 0.10: folders for notes, rich note content, attachments, task lists and due dates.
  `
  CREATE TABLE folders (
    id          TEXT PRIMARY KEY,
    parent_id   TEXT,
    title       TEXT NOT NULL,
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX folders_live ON folders (deleted_at, parent_id);
  ALTER TABLE notes ADD COLUMN folder_id TEXT;
  ALTER TABLE notes ADD COLUMN doc TEXT NOT NULL DEFAULT '';
  ALTER TABLE notes ADD COLUMN edited_at INTEGER NOT NULL DEFAULT 0;
  UPDATE notes SET edited_at = created_at;
  CREATE INDEX notes_folder ON notes (folder_id, deleted_at);
  CREATE TABLE files (
    id          TEXT PRIMARY KEY,
    note_id     TEXT,
    name        TEXT NOT NULL DEFAULT '',
    mime        TEXT NOT NULL DEFAULT '',
    size        INTEGER NOT NULL DEFAULT 0,
    data        TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  CREATE INDEX files_note ON files (note_id, deleted_at);
  CREATE TABLE task_lists (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    color       TEXT NOT NULL DEFAULT '',
    sort        REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  INTEGER,
    device_id   TEXT NOT NULL
  );
  ALTER TABLE tasks ADD COLUMN list_id TEXT;
  ALTER TABLE tasks ADD COLUMN due_date TEXT;
  CREATE INDEX tasks_due ON tasks (due_date, deleted_at);
  `,
  // 8: reminders. A time for a due task (minutes from midnight; NULL = the whole day), how long before
  // to be told (NULL = as in Settings, -1 = never), and a reminder time for workouts and hobbies on
  // their days. Only new columns: files written by this version still open in older ones (see data.ts).
  `
  ALTER TABLE tasks ADD COLUMN due_min INTEGER;
  ALTER TABLE tasks ADD COLUMN remind INTEGER;
  ALTER TABLE blocks ADD COLUMN remind INTEGER;
  ALTER TABLE routines ADD COLUMN at_min INTEGER;
  ALTER TABLE hobbies ADD COLUMN at_min INTEGER;
  `,
]
