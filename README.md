# Life OS — app

Offline-first personal app (Phase 1). Vite + React + TypeScript. Your data lives in SQLite on the device (WASM + OPFS); there is no server.

## Run

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # data layer tests (real SQLite, in memory)
npm run build      # static build in dist/ (PWA, works offline)
npm run preview    # serve the build on http://localhost:4173
```

## What works now (v0.1)

- Opens empty on first run (or with one labelled example project).
- **Today:** main thing for the day (+ start focus), today's calendar blocks, today's routine, next learning step, open tasks.
- **Projects & tasks:** status, "stopped at", due date, inline edit, two-tap delete.
- **Focus:** timer from timestamps (correct after reloads and sleep), pause/resume, planned or open-ended, end note becomes the project/path "stopped at". A bar above the tabs shows the running session everywhere.
- **Calendar:** Saturday-first week strip, day timeline, add/move/resize/complete blocks (moving updates the same record), the day's sessions.
- **Learning:** paths → phases → steps (type, minutes, link), progress, next step, focus on a step.
- **Fitness:** routines with training days, exercises (sets × reps × kg), live workout logging with undo and prefill from last time, wake lock.
- **Spaces:** a small solar system: every space is a procedural planet on its own orbit around a star; tap one to dive in. Desktop gets a side rail and a larger system.
- **Your own worlds:** create worlds (name, planet look, description) and put projects, learning paths and routines in them. Deleting a world keeps its contents.
- **Details** on every project, learning path and world: notes, links, resources (book, course, video, article, tool, file, person), ideas and dated milestones. Only `https://`, `obsidian://` and `mailto:` links are allowed; files stay on the device (store where they are, not the file).
- **Sync (optional):** Google Drive app-data folder, needs a Client ID: see `../docs/setup-google-sync.md`.
- Themes Cosmos / Pixel / Neon Drive × dark / light, four motion levels, Arabic (RTL) / English. Export/import of everything.

On Windows PowerShell, if `npm` is blocked by the script policy, use `npm.cmd` (for example `npm.cmd run dev`).

## Layout

| Path | What |
|---|---|
| `src/db/migrations.ts` | Schema. Add new migrations; never edit shipped ones. |
| `src/db/repo.ts` | Every read and write of user data. |
| `src/db/worker.ts` | SQLite in a Web Worker, stored in OPFS. |
| `src/styles/tokens.css` | Theme tokens. Components use only these variables. |
| `src/lib/i18n.ts` | Arabic and English strings. |

## Not yet

Hobbies, library, insights, natural-language quick capture, background notifications, automatic sync. See `../docs/phase-0/01-validation-research-ia-plan.md` §9.2.
