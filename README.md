# NOUS — app

NOUS was called Life OS until version 0.8.0. Internal names (the package `io.github.malek2022hamed.lifeos`,
storage keys `lifeos-*`, the Drive file `lifeos-sync.json`, the export tag `life-os`) keep the old name on purpose:
changing them would cut existing installs off from their data.

Offline-first personal app (Phase 1). Vite + React + TypeScript. Your data lives in SQLite on the device (WASM + OPFS); there is no server for it.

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
- **Pinned to Today:** pin any to-do or note to Today, move items up and down, or sort them by priority in one tap. Change priority, text and links from Today itself.
- **To-dos & notes (the General planet):** general to-dos (tasks with no project) and notes, each with a priority (none / low / medium / high), "pin to Today" and links to any project, world or item.
- **Projects & tasks:** status, "stopped at", due date, inline edit, two-tap delete; each task also has priority, pin to Today and links (the ⋯ button).
- **Focus:** timer from timestamps (correct after reloads and sleep), pause/resume, planned or open-ended, end note becomes the project/path "stopped at". A bar above the tabs shows the running session everywhere.
- **Calendar:** Saturday-first week strip, day timeline, add/move/resize/complete blocks (moving updates the same record), the day's sessions.
- **Learning:** paths → phases → steps (type, minutes, link), progress, next step, focus on a step.
- **Fitness:** routines with training days, exercises (sets × reps × kg), live workout logging with undo and prefill from last time, wake lock.
- **Spaces:** a small solar system: every space is a procedural planet on its own orbit around a star; tap one to dive in. Desktop gets a side rail and a larger system.
- **Your own worlds:** create worlds (name, planet look, description) and put projects, learning paths and routines in them. Deleting a world keeps its contents.
- **Details** on every project, learning path and world: notes, links, resources (book, course, video, article, tool, file, person), ideas and dated milestones. Only `https://`, `obsidian://` and `mailto:` links are allowed; files stay on the device (store where they are, not the file).
- **World look:** inside a space or world the whole app takes that planet's palette (contrast-checked), with the planet's surface drifting behind the header, particles in its colour and a dive in/out. Can be turned off in Settings.
- **Theme skins:** Liquid Glass (clear slabs with coloured rims, glossy dark-glass buttons, flowing threads of light, and every planet as a ball of glass with real refraction), Pixel (hard shadows, coloured card bars, step animations, pixelated surfaces) and Neon Drive (glow, buzzing edges, flicker entrances, gradient titles, striped sun, and every planet redrawn in neon light: a glowing grid, sunset slats and neon rings). Theme switch spreads from the tap point; tab changes use each theme's own transition (View Transitions API, off with reduced motion).
- **Hobbies:** 14 templates (music, drawing, reading, photography, cooking, gaming, writing, language, running, gardening, chess, films, crafts, custom). Each has its own planet look, sections (skills, pieces, recipes, gear…) with tap-to-add suggestions, session ideas, days, an optional weekly goal, time log and focus.
- **Library:** books, courses, videos, articles, podcasts, films, series, games: status (queued / in progress / done / dropped), progress with units, dates set automatically, links, focus and time log.
- **Links:** connect any project, path, routine, hobby, library item, to-do, note, world or space to any other. Links show on both sides and as lines between planets in the orbit.
- **Insights:** time per planet over 7 / 30 / 90 days and plain patterns (evening/morning sessions, longest session, busiest day). Descriptive only: no scores. Weekly review with three questions, kept per week.
- **Google account (optional):** sign in with Google to keep a copy in your own Drive (hidden app-data folder) and keep every device the same: a change goes up about two seconds after you make it, and open devices pick it up within about ten (they look at the file's fingerprint and download only what changed). Signing in once is enough: Android and iPhone renew it themselves, and the website and the Windows app through one small Vercel function (`api/google.ts`), which passes Google's permission along, stores nothing and never sees your data. It needs `GOOGLE_CLIENT_SECRET` in Vercel's environment variables; without it, sign-in lasts an hour at a time. Needs a Client ID (`VITE_GOOGLE_CLIENT_ID`, a repository variable for the Pages build): see `../docs/setup-google-sync.md`.
- **Install as an app:** Settings → App installs it (Chrome/Edge on Android, Windows, Mac); on iPhone use Safari → Share → Add to Home Screen. Opens on its own and works offline.
- **Planets per theme:** a theme can bring its own planets, painted by hand: `npm run planets:export` writes the maps and GLB models, `npm run planets:import <theme>` brings the painted ones back.
- **Notifications:** before tasks with a time and appointments (as in Settings, or per item), workouts and hobbies at their time, a morning summary, deadlines the day before and on the day, an evening review, and the end of a focus session, with Done / In 10 minutes buttons on the phone and the web. All planned on the device (`src/notify/plan.ts`). On Android and iPhone the system shows them with the app closed; on Windows the program does while it runs, in the background too if you allow it; on the website only while the page is open.
- **Welcome tour:** a short animated walkthrough on first run (worlds, landing on a planet, Today, focus, links, your data), in the chosen theme; can be replayed from Settings. The welcome screen also asks what to call you (or takes the first name from Google sign-in) for the greeting.
- **Planet looks:** 25 styles for your own worlds and hobbies, including Starry night, Marble, Fresco, Gilded, Sepia, Lapis, Nebula, Jade, Crimson and Obsidian.
- `public/privacy.html`: privacy policy (needed to open Google sign-in to everyone).
- `public/about.html`: public page about NOUS and how it uses Google sign-in (the "home page" in Google's branding check).
- `public/google133200ab8aac6345.html`: proves to Google that the site is ours. Keep it.
- Themes Liquid Glass (the default) / Cosmos / Pixel / Neon Drive × dark / pure black (AMOLED) / light, four motion levels, Arabic (RTL) / English. Export/import of everything.

On Windows PowerShell, if `npm` is blocked by the script policy, use `npm.cmd` (for example `npm.cmd run dev`).

## Layout

| Path | What |
|---|---|
| `src/db/migrations.ts` | Schema. Add new migrations; never edit shipped ones. |
| `src/db/repo.ts` | Every read and write of user data. |
| `src/db/worker.ts` | SQLite in a Web Worker, stored in OPFS. |
| `src/styles/tokens.css` | Theme tokens. Components use only these variables. |
| `src/lib/i18n.ts` | Arabic and English strings. |
| `planet-lab.html`, `src/planet3d/` | Planet Lab: prototype realistic 3D planets (three.js) with a gallery of 87 planets, a page of its own, not in the app yet. See `docs/planet-lab.md`. |

## Not yet

Natural-language quick capture, and sync while the app is closed (so a task added on one device reminds you on another only after the app was opened there). See `../docs/phase-0/01-validation-research-ia-plan.md` §9.2.

## Android app

`android/` is a Capacitor project: the built web app is packed inside the APK, so the app opens
without a browser and works offline, with data kept on the phone (Android cloud backup is off;
use Export). `npm run build:native` builds the app files (no service worker) and copies them into
the project. The **Android app** workflow builds and signs `life-os.apk`, installs it on an
emulator for a first-launch check, then attaches it to a GitHub release. The signing key lives
only in the repository secrets `ANDROID_KEYSTORE_B64` / `ANDROID_KEYSTORE_PASSWORD` and in a
private backup: every update must be signed with the same key. Google Drive sync signs in with
Google's own account sheet (`@capgo/capacitor-social-login`) through the "Life OS Android" OAuth
client, which is tied to that key's SHA-1. Raise `versionCode` in `android/app/build.gradle` for
each release.

## Windows app

`desktop/` is a small Electron shell around the same built files, served from `app://life-os`. Google
refuses sign-in from that address, so **Sign in with Google** opens `desktop-sign-in.html` on the site
in the person's browser; the page hands the token back to the program over `127.0.0.1`, encrypted for
that one sign-in (`src/sync/desktop.ts`, `src/sync/handoff.ts`, `desktop/google.cjs`). It uses the same
web OAuth client: no other client, and the client secret stays in Vercel. The site's address is `SITE` in `desktop/main.cjs`.
Changes to that page must stay compatible with Windows versions already installed.

## iPhone

Two ways, both free:

- **Home Screen web app.** Open the site in Safari, then Share → Add to Home Screen. It opens full
  screen with its own icon and works offline; Google Drive sync works as on the web.
- **Native app (`ios/`).** The same Capacitor shell for iOS. The **iPhone app** workflow builds it on
  a GitHub Mac runner, opens it on an iPhone simulator with screenshots, and attaches an unsigned
  `life-os-unsigned.ipa` to an `ios-v…` release. Install it with your own Apple ID through a
  sideloading tool (Sideloadly, AltStore); a free Apple ID must re-sign it every 7 days. Google
  sign-in uses the "Life OS iPhone" OAuth client (repository variable `VITE_GOOGLE_IOS_CLIENT_ID`,
  URL scheme in `ios/App/App/Info.plist`). TestFlight or the App Store need a paid Apple Developer
  account and signing certificates, which this repository does not have.
