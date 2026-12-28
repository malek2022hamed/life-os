// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { openMemoryDb } from './memory'
import { createRepo } from './repo'
import { activeMs } from './types'

async function fresh(device = 'dev-a', start = 1_700_000_000_000) {
  let t = start
  const clock = Object.assign(() => t, { advance: (ms: number) => (t += ms) })
  const repo = createRepo(await openMemoryDb(), device, () => (t += 1))
  return { repo, clock, now: () => t }
}

describe('focus sessions', () => {
  it('counts only active time across pause and resume', async () => {
    const { repo, clock } = await fresh()
    const id = await repo.startSession({ kind: 'focus', label: 'Write', planned_min: 25 })
    clock.advance(10 * 60_000)
    await repo.pauseSession(id)
    clock.advance(5 * 60_000) // paused: not counted
    await repo.resumeSession(id)
    clock.advance(3 * 60_000)
    await repo.finishSession(id, 'done intro')
    const [s] = await repo.recentSessions(5)
    expect(Math.round(activeMs(s) / 60_000)).toBe(13)
    expect(s.note).toBe('done intro')
  })

  it('finishing while paused does not count the paused time', async () => {
    const { repo, clock } = await fresh()
    const id = await repo.startSession({ kind: 'focus', label: 'x' })
    clock.advance(60_000)
    await repo.pauseSession(id)
    clock.advance(30 * 60_000)
    await repo.finishSession(id)
    const [s] = await repo.recentSessions(1)
    expect(Math.round(activeMs(s) / 1000)).toBe(60)
  })

  it('allows only one running session', async () => {
    const { repo } = await fresh()
    await repo.startSession({ kind: 'focus', label: 'a' })
    await expect(repo.startSession({ kind: 'focus', label: 'b' })).rejects.toThrow()
  })

  it('the end note becomes the project "stopped at"', async () => {
    const { repo } = await fresh()
    const p = await repo.createProject({ title: 'Site' })
    const id = await repo.startSession({ kind: 'focus', label: 'Site', project_id: p })
    await repo.finishSession(id, 'header done, footer next')
    expect((await repo.getProject(p))?.stopped_at).toBe('header done, footer next')
    expect(await repo.activeSession()).toBeNull()
  })

  it('discard removes the session', async () => {
    const { repo } = await fresh()
    const id = await repo.startSession({ kind: 'focus', label: 'oops' })
    await repo.discardSession(id)
    expect(await repo.activeSession()).toBeNull()
    expect(await repo.recentSessions(5)).toEqual([])
  })
})

describe('calendar', () => {
  it('moving a block updates the same record', async () => {
    const { repo } = await fresh()
    const id = await repo.createBlock({ title: 'Gym', day: '2026-12-15', start_min: 18 * 60, dur_min: 60 })
    await repo.updateBlock(id, { day: '2026-12-16', start_min: 7 * 60 })
    expect(await repo.blocksOn('2026-12-15')).toEqual([])
    const [b] = await repo.blocksOn('2026-12-16')
    expect(b).toMatchObject({ id, start_min: 420, dur_min: 60 })
    const dump = await repo.exportAll()
    expect(dump.tables.blocks).toHaveLength(1)
  })

  it('rejects impossible times', async () => {
    const { repo } = await fresh()
    await expect(repo.createBlock({ title: 'x', day: '2026-12-15', start_min: 1500, dur_min: 30 })).rejects.toThrow()
    await expect(repo.createBlock({ title: 'x', day: '15/12', start_min: 60, dur_min: 30 })).rejects.toThrow()
    await expect(repo.createBlock({ title: 'x', day: '2026-12-15', start_min: 60, dur_min: 2 })).rejects.toThrow()
  })
})

describe('learning', () => {
  it('builds a path with phases and steps and tracks progress', async () => {
    const { repo } = await fresh()
    const p = await repo.createPath({ title: 'SQL' })
    const ph1 = await repo.createPhase(p, 'Basics')
    const ph2 = await repo.createPhase(p, 'Joins')
    const s1 = await repo.createStep(p, ph1, 'SELECT')
    await repo.createStep(p, ph1, 'WHERE', 'practice')
    await repo.createStep(p, ph2, 'INNER JOIN')
    await repo.setStepDone(s1, true)
    expect(await repo.getPath(p)).toMatchObject({ total: 3, done: 1 })
    expect((await repo.nextStep(p))?.title).toBe('WHERE')
    await repo.deletePhase(ph1)
    expect((await repo.nextStep(p))?.title).toBe('INNER JOIN')
    expect(await repo.getPath(p)).toMatchObject({ total: 1, done: 0 })
  })

  it('only accepts web or obsidian links', async () => {
    const { repo } = await fresh()
    const p = await repo.createPath({ title: 'x' })
    const s = await repo.createStep(p, await repo.createPhase(p, 'a'), 'b')
    await expect(repo.updateStep(s, { link: 'javascript:alert(1)' })).rejects.toThrow()
    await repo.updateStep(s, { link: 'https://example.com', minutes: 20 })
    expect((await repo.listSteps(p))[0]).toMatchObject({ link: 'https://example.com', minutes: 20 })
  })
})

describe('fitness', () => {
  it('logs sets during a workout and prefills from the last set', async () => {
    const { repo } = await fresh()
    const r = await repo.createRoutine('Push')
    await repo.updateRoutine(r, { days: [5, 1, 1, 3] })
    const ex = await repo.createExercise(r, 'Bench', 3, 8, 60)
    const s = await repo.startSession({ kind: 'workout', label: 'Push', routine_id: r })
    await repo.logSet(s, ex, 8, 60)
    const second = await repo.logSet(s, ex, 7, 62.5)
    expect((await repo.setsFor(s)).map((x) => x.set_no)).toEqual([1, 2])
    expect(await repo.lastSet(ex)).toEqual({ reps: 7, weight: 62.5 })
    await repo.undoSet(second)
    expect(await repo.setsFor(s)).toHaveLength(1)
    await repo.finishSession(s)
    const routine = await repo.getRoutine(r)
    expect(routine).toMatchObject({ days: '1,3,5', exercises: 1 })
    expect(routine?.last_done).not.toBeNull()
  })

  it('rejects negative weights', async () => {
    const { repo } = await fresh()
    const r = await repo.createRoutine('x')
    await expect(repo.createExercise(r, 'y', 3, 10, -5)).rejects.toThrow()
  })
})

describe('sync merge', () => {
  it('two devices converge, newest edit wins, deletes travel', async () => {
    const A = (await fresh('dev-a', 1_000)).repo
    const B = (await fresh('dev-b', 5_000)).repo // B's clock is later
    const p = await A.createProject({ title: 'Shared' })
    const t1 = await A.createTask(p, 'one')
    const t2 = await A.createTask(p, 'two')
    await B.reconcile(await A.exportAll())
    expect((await B.listTasks(p)).map((x) => x.title).sort()).toEqual(['one', 'two'])

    // Offline edits on both devices
    await A.updateTask(t1, { title: 'one (A)' })
    await B.updateTask(t1, { title: 'one (B)' }) // later HLC → wins
    await B.deleteTask(t2)
    const r2 = await B.createPath({ title: 'Only on B' })

    await A.reconcile(await B.exportAll())
    await B.reconcile(await A.exportAll())
    for (const R of [A, B]) {
      expect((await R.listTasks(p)).map((x) => x.title)).toEqual(['one (B)'])
      expect((await R.getPath(r2))?.title).toBe('Only on B')
    }
  })

  it('merging the same file twice changes nothing', async () => {
    const A = (await fresh()).repo
    await A.createProject({ title: 'x' })
    const file = await A.exportAll()
    await A.reconcile(file)
    await A.reconcile(file)
    expect(await A.listProjects()).toHaveLength(1)
  })

  it('full export/import round-trips every module', async () => {
    const A = (await fresh()).repo
    const p = await A.createPath({ title: 'P' })
    await A.createStep(p, await A.createPhase(p, 'ph'), 'st')
    const r = await A.createRoutine('R')
    const ex = await A.createExercise(r, 'Squat')
    const s = await A.startSession({ kind: 'workout', label: 'R', routine_id: r })
    await A.logSet(s, ex, 5, 100)
    await A.finishSession(s)
    await A.createBlock({ title: 'B', day: '2026-12-15', start_min: 60, dur_min: 30 })
    const file = JSON.parse(JSON.stringify(await A.exportAll()))
    const B = (await fresh()).repo
    await B.importAll(file)
    expect(await B.counts()).toMatchObject({ paths: 1, routines: 1, blocks: 1, sessions: 1 })
    expect(await B.setsFor(s)).toHaveLength(1)
  })

  it('rejects a file with an unknown table', async () => {
    const A = (await fresh()).repo
    await expect(A.reconcile({ app: 'life-os', schema: 1, tables: { users: [] } })).rejects.toThrow()
  })
})

describe('worlds', () => {
  it('groups items and deleting a world keeps its items', async () => {
    const { repo } = await fresh()
    const w = await repo.createWorld('Music', 'rose')
    const p = await repo.createProject({ title: 'Album', world_id: w })
    const path = await repo.createPath({ title: 'Theory', world_id: w })
    await repo.createRoutine('Warm-up', w)
    await repo.createProject({ title: 'Elsewhere' })
    expect((await repo.getWorld(w))?.items).toBe(3)
    expect((await repo.projectsIn(w)).map((x) => x.title)).toEqual(['Album'])
    await repo.moveToWorld('paths', path, null)
    expect(await repo.pathsIn(w)).toEqual([])
    await repo.deleteWorld(w)
    expect(await repo.listWorlds()).toEqual([])
    expect((await repo.getProject(p))?.title).toBe('Album')
    expect(await repo.listProjects()).toHaveLength(2)
  })

  it('rejects unknown planet styles', async () => {
    const { repo } = await fresh()
    await expect(repo.createWorld('x', 'plaid' as never)).rejects.toThrow()
    await expect(repo.createWorld('x', 'lab:Bad Id!' as never)).rejects.toThrow()
    const w = await repo.createWorld('Glass', 'lab:veloria')
    expect((await repo.getWorld(w))?.style).toBe('lab:veloria')
  })

  it('worlds sync and export with everything else', async () => {
    const A = (await fresh()).repo
    const w = await A.createWorld('Garden', 'moss')
    await A.createProject({ title: 'Beds', world_id: w })
    const B = (await fresh('dev-b')).repo
    await B.reconcile(await A.exportAll())
    expect((await B.listWorlds()).map((x) => x.title)).toEqual(['Garden'])
    expect(await B.projectsIn(w)).toHaveLength(1)
  })
})

describe('project details (entries)', () => {
  it('adds notes, links, resources, ideas and milestones, in a useful order', async () => {
    const { repo } = await fresh()
    const p = await repo.createProject({ title: 'App' })
    await repo.addEntry('project', p, 'note', { title: 'Scope', body: 'Only Android first' })
    const link = await repo.addEntry('project', p, 'link', { title: 'Repo', url: 'github.com/x/y' })
    await repo.addEntry('project', p, 'resource', { title: 'Refactoring UI', subtype: 'book' })
    await repo.addEntry('project', p, 'milestone', { title: 'Beta', due_date: '2027-03-01' })
    await repo.addEntry('project', p, 'milestone', { title: 'Alpha', due_date: '2027-01-10' })
    const idea = await repo.addEntry('project', p, 'idea', { body: 'Widget on home screen', pinned: true })
    const list = await repo.listEntries('project', p)
    expect(list[0].id).toBe(idea)
    expect(list.filter((e) => e.kind === 'milestone').map((e) => e.title)).toEqual(['Alpha', 'Beta'])
    expect(list.find((e) => e.id === link)?.url).toBe('https://github.com/x/y')
    await repo.setEntryDone(list.find((e) => e.title === 'Alpha')!.id, true)
    expect((await repo.listEntries('project', p)).find((e) => e.title === 'Alpha')?.done_at).toBeTruthy()
  })

  it('refuses unsafe links, bad types and empty entries', async () => {
    const { repo } = await fresh()
    const p = await repo.createProject({ title: 'App' })
    await expect(repo.addEntry('project', p, 'link', { url: 'javascript:alert(1)' })).rejects.toThrow()
    await expect(repo.addEntry('project', p, 'resource', { title: 'x', subtype: 'spaceship' })).rejects.toThrow()
    await expect(repo.addEntry('project', p, 'note', { title: '  ' })).rejects.toThrow()
  })

  it('deleting a project deletes its details, and details sync', async () => {
    const { repo: A } = await fresh()
    const p = await A.createProject({ title: 'App' })
    await A.addEntry('project', p, 'note', { body: 'hello' })
    const { repo: B } = await fresh('dev-b')
    await B.reconcile(await A.exportAll())
    expect(await B.listEntries('project', p)).toHaveLength(1)
    await A.deleteProject(p)
    expect(await A.listEntries('project', p)).toEqual([])
  })
})

describe('hobbies', () => {
  it('creates a hobby from a template, logs time and items', async () => {
    const { repo } = await fresh()
    const h = await repo.createHobby({ title: 'Guitar', template: 'music', style: 'rose', days: [0, 2, 0] })
    expect((await repo.getHobby(h))?.days).toBe('0,2')
    const it = await repo.addHobbyItem(h, 'skills', 'G to C fast')
    await repo.setHobbyItemDone(it, true)
    await repo.logTime({ minutes: 25, label: 'Guitar', hobby_id: h })
    const got = await repo.getHobby(h)
    expect(got).toMatchObject({ items: 1, done_items: 1, week_min: 25 })
    expect(await repo.sessionsFor('hobby_id', h)).toHaveLength(1)
    await expect(repo.createHobby({ title: 'x', template: 'skydiving' as never, style: 'rose' })).rejects.toThrow()
    await expect(repo.addHobbyItem(h, 'Bad Section!', 'x')).rejects.toThrow()
    await expect(repo.logTime({ minutes: 0, label: 'x', hobby_id: h })).rejects.toThrow()
  })

  it('a focus session note becomes the hobby "stopped at"', async () => {
    const { repo } = await fresh()
    const h = await repo.createHobby({ title: 'Drawing', template: 'drawing', style: 'coral' })
    const s = await repo.startSession({ kind: 'focus', label: 'Drawing', hobby_id: h })
    await repo.finishSession(s, 'Shading spheres')
    expect((await repo.getHobby(h))?.stopped_at).toBe('Shading spheres')
  })
})

describe('library', () => {
  it('progress moves status and sets dates', async () => {
    const { repo } = await fresh()
    const m = await repo.createMedia({ title: 'Stats book', type: 'book', total: 10, unit: 'chapters' })
    expect((await repo.getMedia(m))?.status).toBe('queued')
    await repo.setProgress(m, 3)
    expect(await repo.getMedia(m)).toMatchObject({ status: 'active', cur: 3 })
    expect((await repo.getMedia(m))?.started_on).toMatch(/^\d{4}-/)
    await repo.setProgress(m, 99)
    expect(await repo.getMedia(m)).toMatchObject({ status: 'done', cur: 10 })
    expect((await repo.getMedia(m))?.finished_on).toMatch(/^\d{4}-/)
    await expect(repo.createMedia({ title: 'x', type: 'book', url: 'javascript:x' })).rejects.toThrow()
    await expect(repo.setProgress(m, -1)).rejects.toThrow()
  })
})

describe('links between worlds and items', () => {
  it('links both ways, dedupes, and draws planet edges', async () => {
    const { repo } = await fresh()
    const music = await repo.createWorld('Music', 'rose')
    const p = await repo.createProject({ title: 'Album', world_id: music })
    const course = await repo.createMedia({ title: 'Mixing course', type: 'course' })
    const l = await repo.addLink('project', p, 'media', course)
    expect(await repo.addLink('media', course, 'project', p)).toBe(l)
    await expect(repo.addLink('project', p, 'project', p)).rejects.toThrow()
    await expect(repo.addLink('space', 'nowhere', 'project', p)).rejects.toThrow()
    expect((await repo.linksOf('media', course)).map((x) => x.title)).toEqual(['Album'])
    expect(await repo.worldEdges()).toEqual([{ a: music, b: 'library', n: 1 }].map((e) => ({ ...e, a: [e.a, e.b].sort()[0], b: [e.a, e.b].sort()[1] })))
    await repo.deleteMedia(course)
    expect(await repo.linksOf('project', p)).toEqual([])
  })

  it('time by planet counts sessions per world or space', async () => {
    const { repo } = await fresh()
    const w = await repo.createWorld('Garden', 'moss')
    const h = await repo.createHobby({ title: 'Herbs', template: 'gardening', style: 'moss', world_id: w })
    await repo.logTime({ minutes: 30, label: 'Herbs', hobby_id: h })
    await repo.logTime({ minutes: 20, label: 'Free focus' })
    const r = await repo.timeByBody(0, Number.MAX_SAFE_INTEGER)
    expect(r.bodies).toEqual([{ body: w, min: 30, n: 1 }, { body: 'focus', min: 20, n: 1 }])
  })

  it('weekly review saves once per week', async () => {
    const { repo } = await fresh()
    await repo.saveReview('2026-12-12', { went_well: 'Shipped' })
    await repo.saveReview('2026-12-12', { stuck: 'Sleep' })
    expect(await repo.getReview('2026-12-12')).toMatchObject({ went_well: 'Shipped', stuck: 'Sleep' })
    expect(await repo.recentReviews()).toHaveLength(1)
  })

  it('migrated entries accept hobby and media owners and sync everything', async () => {
    const { repo: A } = await fresh()
    const h = await A.createHobby({ title: 'Chess', template: 'chess', style: 'night' })
    await A.addEntry('hobby', h, 'link', { url: 'lichess.org' })
    await A.addLink('hobby', h, 'space', 'learning')
    const { repo: B } = await fresh('dev-b')
    await B.reconcile(await A.exportAll())
    expect(await B.listEntries('hobby', h)).toHaveLength(1)
    expect(await B.linksOf('space', 'learning')).toHaveLength(1)
    expect((await B.listHobbies()).map((x) => x.title)).toEqual(['Chess'])
  })
})
