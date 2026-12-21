// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { openMemoryDb } from './memory'
import { createRepo, homeSlot } from './repo'

async function fresh() {
  let t = 1_700_000_000_000
  return createRepo(await openMemoryDb(), 'dev-a', () => (t += 1))
}

describe('general to-dos and notes', () => {
  it('lists general to-dos by priority, done last', async () => {
    const repo = await fresh()
    const a = await repo.createTask(null, 'Low one')
    const b = await repo.createTask(null, 'Urgent')
    const p = await repo.createProject({ title: 'P' })
    await repo.createTask(p, 'In a project')
    await repo.setPriority('task', a, 1)
    await repo.setPriority('task', b, 3)
    const c = await repo.createTask(null, 'Done already')
    await repo.setTaskDone(c, true)
    expect((await repo.listTodos()).map((x) => x.title)).toEqual(['Urgent', 'Low one', 'Done already'])
    await expect(repo.setPriority('task', a, 7)).rejects.toThrow()
  })

  it('keeps notes, needs a title or a body, and sorts by priority', async () => {
    const repo = await fresh()
    await expect(repo.createNote({ title: ' ', body: '' })).rejects.toThrow()
    const n1 = await repo.createNote({ body: 'just a thought' })
    const n2 = await repo.createNote({ title: 'Important', priority: 3 })
    expect((await repo.listNotes()).map((n) => n.id)).toEqual([n2, n1])
    await repo.updateNote(n1, { title: 'Thought' })
    expect((await repo.getNote(n1))?.title).toBe('Thought')
    await expect(repo.updateNote(n1, { title: '', body: '' })).rejects.toThrow()
    await repo.deleteNote(n2)
    expect((await repo.listNotes()).map((n) => n.id)).toEqual([n1])
  })

  it('puts items on Home in priority place, lets the user reorder, and sorts back', async () => {
    const repo = await fresh()
    const low = await repo.createTask(null, 'low')
    await repo.setPriority('task', low, 1)
    await repo.setHome('task', low, true)
    const high = await repo.createNote({ title: 'high', priority: 3, home: true })
    const p = await repo.createProject({ title: 'P' })
    const mid = await repo.createTask(p, 'mid')
    await repo.setPriority('task', mid, 2)
    await repo.setHome('task', mid, true)
    const names = async () => (await repo.homeItems()).map((x) => x.title)
    expect(await names()).toEqual(['high', 'mid', 'low'])
    expect((await repo.homeItems())[1]).toMatchObject({ kind: 'task', project_title: 'P' })

    await repo.moveHome('task', low, -1)
    expect(await names()).toEqual(['high', 'low', 'mid'])
    await repo.moveHome('note', high, -1) // already first: no change
    expect(await names()).toEqual(['high', 'low', 'mid'])
    await repo.sortHomeByPriority()
    expect(await names()).toEqual(['high', 'mid', 'low'])

    await repo.setHome('note', high, false)
    expect(await names()).toEqual(['mid', 'low'])
    await repo.deleteTask(low)
    expect(await names()).toEqual(['mid'])
  })

  it('finds the Home slot after everything at least as important', () => {
    const list = [{ priority: 3, home_sort: 0 }, { priority: 2, home_sort: 1 }, { priority: 0, home_sort: 2 }]
    expect(homeSlot([], 2)).toBe(0)
    expect(homeSlot(list, 3)).toBe(0.5)
    expect(homeSlot(list, 2)).toBe(1.5)
    expect(homeSlot(list, 0)).toBe(3)
    expect(homeSlot([{ priority: 1, home_sort: 4 }], 3)).toBe(3)
  })

  it('links to-dos and notes to anything, both ways, with planet edges', async () => {
    const repo = await fresh()
    const music = await repo.createWorld('Music', 'rose')
    const p = await repo.createProject({ title: 'Album', world_id: music })
    const n = await repo.createNote({ title: 'Lyrics idea' })
    const todo = await repo.createTask(null, 'Call studio')
    await repo.addLink('note', n, 'project', p)
    await repo.addLink('task', todo, 'world', music)
    expect((await repo.linksOf('project', p)).map((x) => [x.type, x.title])).toEqual([['note', 'Lyrics idea']])
    expect((await repo.linksOf('note', n)).map((x) => x.title)).toEqual(['Album'])
    const edges = await repo.worldEdges()
    // since 0.10 a to-do belongs to the Tasks planet and a note to the Notes planet
    expect(edges.map((e) => [[e.a, e.b].sort().join('|'), e.n]).sort()).toEqual([[[music, 'notes'].sort().join('|'), 1], [[music, 'tasks'].sort().join('|'), 1]].sort())
    await repo.deleteNote(n)
    expect(await repo.linksOf('project', p)).toEqual([])
  })

  it('survives export and import', async () => {
    const repo = await fresh()
    await repo.createNote({ title: 'Keep me', priority: 2, home: true })
    const file = await repo.exportAll()
    const other = await fresh()
    await other.importAll(JSON.parse(JSON.stringify(file)))
    expect((await other.homeItems()).map((x) => [x.title, x.priority])).toEqual([['Keep me', 2]])
  })
})
