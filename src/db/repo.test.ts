// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createHlc, uuidv7 } from '../lib/id'
import { openMemoryDb } from './memory'
import { createRepo } from './repo'

async function fresh() {
  let t = 1_700_000_000_000
  const clock = () => (t += 1000)
  return createRepo(await openMemoryDb(), 'dev-a', clock)
}

describe('ids', () => {
  it('uuidv7 is valid and sorts by time', () => {
    const a = uuidv7(1000)
    const b = uuidv7(2000)
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a < b).toBe(true)
  })
  it('hlc stays monotonic when the clock goes back', () => {
    const times = [5000, 5000, 4000, 6000]
    const next = createHlc('d', () => times.shift()!)
    const out = [next(), next(), next(), next()]
    expect([...out].sort()).toEqual(out)
    expect(new Set(out).size).toBe(4)
  })
})

describe('repo', () => {
  it('starts empty: no demo data', async () => {
    const r = await fresh()
    expect(await r.counts()).toMatchObject({ projects: 0, tasks: 0 })
    expect(await r.listProjects()).toEqual([])
  })

  it('creates projects and tasks and counts progress', async () => {
    const r = await fresh()
    const p = await r.createProject({ title: '  Portfolio  ', description: 'site' })
    const t1 = await r.createTask(p, 'Hero section')
    await r.createTask(p, 'About page')
    await r.setTaskDone(t1, true)
    const [proj] = await r.listProjects()
    expect(proj.title).toBe('Portfolio')
    expect(proj.total).toBe(2)
    expect(proj.done).toBe(1)
    const tasks = await r.listTasks(p)
    expect(tasks.map((t) => t.title)).toEqual(['About page', 'Hero section']) // open first
  })

  it('rejects empty titles', async () => {
    const r = await fresh()
    await expect(r.createProject({ title: '   ' })).rejects.toThrow()
    const p = await r.createProject({ title: 'x' })
    await expect(r.createTask(p, '')).rejects.toThrow()
    await expect(r.updateProject(p, { title: ' ' })).rejects.toThrow()
  })

  it('updates fields and soft-deletes a project with its tasks', async () => {
    const r = await fresh()
    const p = await r.createProject({ title: 'A' })
    await r.createTask(p, 'one')
    await r.updateProject(p, { status: 'paused', stopped_at: 'chapter 3', due_date: '2027-01-10' })
    const got = await r.getProject(p)
    expect(got).toMatchObject({ status: 'paused', stopped_at: 'chapter 3', due_date: '2027-01-10' })
    await r.deleteProject(p)
    expect(await r.listProjects()).toEqual([])
    expect(await r.counts()).toMatchObject({ projects: 0, tasks: 0 })
    // Soft delete: rows are kept (for the future 30-day trash and sync).
    const dump = await r.exportAll()
    expect(dump.tables.projects).toHaveLength(1)
    expect(dump.tables.projects[0].deleted_at).not.toBeNull()
  })

  it('rejects an invalid status at the database level', async () => {
    const r = await fresh()
    const p = await r.createProject({ title: 'A' })
    await expect(r.updateProject(p, { status: 'nope' as never })).rejects.toThrow()
  })

  it('today main task is per day', async () => {
    const r = await fresh()
    const p = await r.createProject({ title: 'A' })
    const t = await r.createTask(p, 'do it')
    await r.setMain('2026-12-15', t)
    expect((await r.getMain('2026-12-15'))?.title).toBe('do it')
    expect((await r.getMain('2026-12-15'))?.project_title).toBe('A')
    expect(await r.getMain('2026-12-16')).toBeNull()
    await r.setMain('2026-12-15', null)
    expect(await r.getMain('2026-12-15')).toBeNull()
  })

  it('open tasks skip done tasks and paused projects', async () => {
    const r = await fresh()
    const a = await r.createProject({ title: 'A' })
    const b = await r.createProject({ title: 'B' })
    const t = await r.createTask(a, 'a1')
    await r.createTask(a, 'a2')
    await r.createTask(b, 'b1')
    await r.createTask(null, 'loose')
    await r.setTaskDone(t, true)
    await r.updateProject(b, { status: 'paused' })
    expect((await r.openTasks(10)).map((x) => x.title)).toEqual(['a2', 'loose'])
  })

  it('export then import restores everything', async () => {
    const r = await fresh()
    const p = await r.createProject({ title: 'Keep me', description: 'd' })
    await r.createTask(p, 't1')
    await r.setMain('2026-12-15', (await r.listTasks(p))[0].id)
    const dump = JSON.parse(JSON.stringify(await r.exportAll()))

    const r2 = await fresh()
    await r2.createProject({ title: 'will be replaced' })
    await r2.importAll(dump)
    const ps = await r2.listProjects()
    expect(ps.map((x) => x.title)).toEqual(['Keep me'])
    expect(ps[0].total).toBe(1)
    expect((await r2.getMain('2026-12-15'))?.title).toBe('t1')
  })

  it('a bad import changes nothing', async () => {
    const r = await fresh()
    await r.createProject({ title: 'safe' })
    await expect(r.importAll({ app: 'other' })).rejects.toThrow()
    const bad = { app: 'life-os', schema: 1, projects: [{ id: 'x' }], tasks: [], meta: [] } // missing NOT NULL title
    await expect(r.importAll(bad)).rejects.toThrow()
    expect((await r.listProjects()).map((x) => x.title)).toEqual(['safe'])
  })

  it('example project is clearly labelled and removable', async () => {
    const r = await fresh()
    await r.addExample('ar')
    const [p] = await r.listProjects()
    expect(p.title.startsWith('مثال')).toBe(true)
    expect(p.total).toBe(4)
    await r.deleteProject(p.id)
    expect(await r.counts()).toMatchObject({ projects: 0, tasks: 0 })
  })

  it('emits change events for live queries', async () => {
    const r = await fresh()
    const seen: string[][] = []
    r.db.onChange((t) => seen.push(t))
    await r.createProject({ title: 'A' })
    expect(seen.at(-1)).toContain('projects')
  })
})
