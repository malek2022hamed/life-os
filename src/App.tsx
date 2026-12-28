import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { openWorkerDb } from './db/client'
import { createRepo, T_PROJECTS, type Repo } from './db/repo'
import { localDay, useT } from './lib/i18n'
import { uuidv7 } from './lib/id'
import { Calendar } from './screens/Calendar'
import { Fitness, RoutinePage } from './screens/Fitness'
import { Focus } from './screens/Focus'
import { Hobbies, HobbyPage } from './screens/Hobbies'
import { Insights } from './screens/Insights'
import { Notes } from './screens/Notes'
import { Tasks } from './screens/Tasks'
import { Library, MediaPage } from './screens/Library'
import { Learning, PathPage } from './screens/Learning'
import { Onboarding } from './screens/Onboarding'
import { Tour } from './screens/Tour'
import { Spaces, WorldPage } from './screens/Spaces'
import { ProjectPage } from './screens/ProjectPage'
import { Projects } from './screens/Projects'
import { Settings } from './screens/Settings'
import { Today } from './screens/Today'
import { RepoProvider, useLive, useRepo } from './state/data'
import { usePrefs, type DockKey } from './state/prefs'
import { IcPlus, IcSettings, IcSpaces, IcToday } from './ui/icons'
import { DOCK } from './ui/dock'
import { Sheet, ToastHost } from './ui/kit'
import { go, tabOf, useRoute } from './ui/router'
import { DiveLayer } from './ui/dive'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { smoothNow } from './ui/fx'
import { holdMotion } from './ui/hold'
import { tabTransition } from './ui/vt'
import { NowPlaying } from './ui/session'
import { Sky } from './ui/Sky'
import { SkinApplier } from './ui/ModuleHeader'
import { AutoSync } from './ui/AutoSync'
import { RemindersOff, TimeInput } from './ui/Remind'
import { Reminders } from './ui/Reminders'
import { DesktopSignIn } from './ui/DesktopSignIn'
import { FaviconSync, Logo } from './brand/Logo'

// with three.js: loaded only when opened
const Explorer = lazy(() => import('./screens/Explorer'))
const NoteEditor = lazy(() => import('./screens/NoteEditor'))

const DEVICE_KEY = 'lifeos-device'
function deviceId() {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) localStorage.setItem(DEVICE_KEY, (id = uuidv7()))
  return id
}

type Boot = { s: 'loading' } | { s: 'ok'; repo: Repo } | { s: 'locked' | 'failed'; msg: string }

// One database worker per page. React may run the start effect twice (development checks, a
// remount); a second worker would find the files held by the first and report "open elsewhere".
// Kept on globalThis so a hot reload of this file in development reuses the same worker too.
const g = globalThis as { __nousDb?: ReturnType<typeof openWorkerDb> }

export default function App() {
  const [boot, setBoot] = useState<Boot>({ s: 'loading' })
  const start = useCallback(() => {
    setBoot({ s: 'loading' })
    ;(g.__nousDb ??= openWorkerDb()).then((r) => {
      if (r.ok) setBoot({ s: 'ok', repo: createRepo(r.db, deviceId()) })
      else setBoot({ s: r.reason, msg: r.message })
    })
  }, [])
  useEffect(start, [start])

  return (
    <div className="app">
      <SkinApplier />
      <FaviconSync />
      <Sky />
      {boot.s === 'loading' && <Splash />}
      {(boot.s === 'locked' || boot.s === 'failed') && <BootError kind={boot.s} onRetry={() => location.reload()} />}
      {boot.s === 'ok' && (
        <RepoProvider value={boot.repo}>
          <ErrorBoundary>
            <Gate />
          </ErrorBoundary>
        </RepoProvider>
      )}
      <DiveLayer />
      <DesktopSignIn />
      <ToastHost />
    </div>
  )
}

function Splash() {
  const t = useT()
  return (
    <main className="full splash" aria-busy="true">
      <Logo size={96} mark />
      <p className="muted" style={{ textAlign: 'center' }}>{t('loading')}</p>
    </main>
  )
}

function BootError({ kind, onRetry }: { kind: 'locked' | 'failed'; onRetry: () => void }) {
  const t = useT()
  return (
    <main className="full">
      <div className="card stack">
        <h1 className="h2">{kind === 'locked' ? t('lockedTitle') : t('failedTitle')}</h1>
        <p className="muted" style={{ margin: 0 }}>{kind === 'locked' ? t('lockedBody') : t('failedBody')}</p>
        <button className="btn pri" onClick={onRetry}>{t('retry')}</button>
      </div>
    </main>
  )
}

function Gate() {
  const onboarded = usePrefs((p) => p.onboarded)
  const tourSeen = usePrefs((p) => p.tourSeen)
  const set = usePrefs((p) => p.set)
  const counts = useLive((r) => r.counts(), [T_PROJECTS])
  // Preferences were cleared but data exists: don't show first-run again.
  useEffect(() => {
    if (!onboarded && counts && counts.projects + counts.tasks > 0) set({ onboarded: true })
  }, [onboarded, counts, set])
  if (!counts) return null
  if (!onboarded) return <Onboarding />
  return (
    <>
      <Shell />
      {!tourSeen && <Tour />}
    </>
  )
}

function Shell() {
  const t = useT()
  const route = useRoute()
  const [adding, setAdding] = useState<null | 'task' | 'project'>(null)
  const dockPref = usePrefs((p) => p.dock)
  const dock = dockPref.filter((k, i): k is Exclude<DockKey, 'none'> => k !== 'none' && k in DOCK && dockPref.indexOf(k) === i).map((key) => ({ key, ...DOCK[key] }))
  const cur = tabOf(route, dock)
  const pageKey = 'id' in route ? `${route.name}:${route.id}` : route.name + ('day' in route ? route.day ?? '' : '')

  useEffect(() => {
    // the new page gets the first moments to itself: no sky, no planets, no textures being made
    holdMotion(smoothNow() ? 350 : 280)
    document.querySelector('.main')?.scrollTo(0, 0)
  }, [pageKey])

  return (
    <>
      <main className="main" key={pageKey}>
        <ErrorBoundary resetKey={JSON.stringify(route)}>
        {route.name === 'today' && <Today onAdd={setAdding} />}
        {route.name === 'calendar' && <Calendar day={route.day} />}
        {route.name === 'spaces' && <Spaces />}
        {route.name === 'settings' && <Settings />}
        {route.name === 'projects' && <Projects onNew={() => setAdding('project')} />}
        {route.name === 'project' && <ProjectPage id={route.id} />}
        {route.name === 'learning' && <Learning />}
        {route.name === 'path' && <PathPage id={route.id} />}
        {route.name === 'fitness' && <Fitness />}
        {route.name === 'routine' && <RoutinePage id={route.id} />}
        {route.name === 'focus' && <Focus />}
        {route.name === 'world' && <WorldPage id={route.id} />}
        {route.name === 'hobbies' && <Hobbies />}
        {route.name === 'hobby' && <HobbyPage id={route.id} />}
        {route.name === 'library' && <Library />}
        {route.name === 'media' && <MediaPage id={route.id} />}
        {route.name === 'insights' && <Insights />}
        {route.name === 'notes' && <Notes key={route.folder ?? ''} folder={route.folder} />}
        {route.name === 'note' && (
          <Suspense fallback={null}>
            <NoteEditor key={route.id} id={route.id} />
          </Suspense>
        )}
        {route.name === 'tasks' && <Tasks view={route.view} />}
        {route.name === 'planets' && (
          <Suspense fallback={null}>
            <Explorer forKind={route.for} />
          </Suspense>
        )}
        </ErrorBoundary>
      </main>

      <AutoSync />
      <Reminders />
      <NowPlaying hidden={route.name === 'focus' || route.name === 'routine'} />

      <nav className="tabbar" aria-label="Main">
        <span className="rail-brand" aria-hidden="true">
          <Logo size={44} mark />
          <span>NOUS</span>
        </span>
        <Tab label={t('today')} on={cur === 'today'} onClick={() => tabTransition(() => go({ name: 'today' }))} icon={<IcToday />} />
        {dock[0] && <Tab label={t(dock[0].label)} on={cur === dock[0].key} onClick={() => tabTransition(() => go(dock[0].route))} icon={dock[0].icon} />}
        <Tab label={t('spaces')} on={cur === 'spaces'} onClick={() => tabTransition(() => go({ name: 'spaces' }))} icon={<IcSpaces />} />
        {dock[1] && <Tab label={t(dock[1].label)} on={cur === dock[1].key} onClick={() => tabTransition(() => go(dock[1].route))} icon={dock[1].icon} />}
        {route.name !== 'note' && route.name !== 'settings' && (
          <button className="fab" aria-label={t('add')} onClick={() => setAdding('task')}>
            <IcPlus />
          </button>
        )}
        <Tab label={t('settings')} on={cur === 'settings'} onClick={() => tabTransition(() => go({ name: 'settings' }))} icon={<IcSettings />} />
      </nav>

      {adding && <QuickAdd initial={adding} projectId={route.name === 'project' ? route.id : null} onClose={() => setAdding(null)} />}
    </>
  )
}

function Tab({ label, on, onClick, icon }: { label: string; on: boolean; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button className="tab" aria-current={on ? 'page' : undefined} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

/** The (+) sheet: add a task (optionally into a project) or a new project. */
function QuickAdd({ initial, projectId, onClose }: { initial: 'task' | 'project'; projectId: string | null; onClose: () => void }) {
  const t = useT()
  const repo = useRepo()
  const [kind, setKind] = useState(initial)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [proj, setProj] = useState<string>(projectId ?? '')
  const [day, setDay] = useState('')
  const [time, setTime] = useState<number | null>(null)
  const projects = useLive((r) => r.listProjects(), [T_PROJECTS])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    if (kind === 'project') {
      const id = await repo.createProject({ title, description: desc })
      onClose()
      go({ name: 'project', id })
    } else {
      const id = await repo.createTask(proj || null, title)
      const due = day || (time !== null ? localDay() : '') // a time alone means today
      if (due) await repo.setDue(id, due)
      if (time !== null) await repo.setTime(id, time)
      onClose()
    }
  }

  return (
    <Sheet title={kind === 'task' ? t('quickTask') : t('newProject')} onClose={onClose}>
      <div className="pills">
        <button className="pill" aria-pressed={kind === 'task'} onClick={() => setKind('task')}>{t('quickTask')}</button>
        <button className="pill" aria-pressed={kind === 'project'} onClick={() => setKind('project')}>{t('newProject')}</button>
        <button
          className="pill"
          onClick={async () => {
            const id = await repo.newNote(null)
            onClose()
            go({ name: 'note', id })
          }}
        >
          {t('newNote')}
        </button>
      </div>
      <form className="stack" onSubmit={submit}>
        <input
          className="input"
          autoFocus
          value={title}
          maxLength={500}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'task' ? t('addTask') : t('projectName')}
          aria-label={kind === 'task' ? t('addTask') : t('projectName')}
        />
        {kind === 'project' ? (
          <textarea className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('projectDesc')} aria-label={t('projectDesc')} />
        ) : (
          <>
            {projects && projects.length > 0 && (
              <select className="input" value={proj} onChange={(e) => setProj(e.target.value)} aria-label={t('projects')}>
                <option value="">{t('noProject')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            )}
            <div className="field">
              <span>{t('dueAndTime')}</span>
              <div className="row wrap" style={{ gap: 8 }}>
                <input className="input" type="date" style={{ width: 'auto' }} value={day} aria-label={t('dueDate')} onChange={(e) => setDay(e.target.value)} />
                <TimeInput value={time} onChange={setTime} label={t('timeOfDay')} />
              </div>
              {time !== null && <RemindersOff />}
            </div>
          </>
        )}
        <button className="btn pri block" disabled={!title.trim()}>{t('add')}</button>
      </form>
    </Sheet>
  )
}
