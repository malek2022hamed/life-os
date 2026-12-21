// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { filesIn, noteToMarkdown, type PMNode } from '../notes/markdown'
import { openMemoryDb } from './memory'
import { createRepo } from './repo'

async function fresh() {
  let t = 1_700_000_000_000
  return createRepo(await openMemoryDb(), 'dev-a', () => (t += 1))
}

describe('notes: folders, rich notes, trash and attachments', () => {
  it('nests folders, refuses cycles and deletes a folder with its notes', async () => {
    const repo = await fresh()
    const work = await repo.createFolder('Work')
    const plans = await repo.createFolder('Plans', work)
    const deep = await repo.createFolder('2027', plans)
    await expect(repo.moveFolder(work, deep)).rejects.toThrow()
    await expect(repo.moveFolder(work, work)).rejects.toThrow()
    const n = await repo.newNote(deep, 'Roadmap')
    await repo.saveNote(n, { title: 'Roadmap', doc: '{"type":"doc","content":[]}', body: 'Q1 launch' })
    expect((await repo.folderCounts())[deep]).toBe(1)
    expect((await repo.searchNotes('launch')).map((x) => x.id)).toEqual([n])
    expect((await repo.searchNotes('50%')).length).toBe(0)
    await repo.deleteFolder(plans)
    expect((await repo.listFolders()).map((f) => f.title)).toEqual(['Work'])
    expect(await repo.noteFull(n)).toBeNull()
    expect((await repo.trash()).map((x) => x.id)).toEqual([n])
    // the folder is gone, so the note comes back at the top level
    await repo.restoreNote(n)
    expect((await repo.noteFull(n))?.folder_id).toBeNull()
    expect((await repo.notesIn(null)).map((x) => x.id)).toEqual([n])
  })

  it('drops an empty note but keeps one with an attachment', async () => {
    const repo = await fresh()
    const a = await repo.newNote(null)
    expect(await repo.dropIfEmpty(a)).toBe(true)
    const b = await repo.newNote(null)
    const f = await repo.addFile(b, { name: 'x.txt', mime: 'text/plain', size: 3, data: btoa('abc') })
    expect(await repo.dropIfEmpty(b)).toBe(false)
    expect((await repo.filesOf(b)).map((x) => x.name)).toEqual(['x.txt'])
    expect((await repo.fileData(f))?.data).toBe(btoa('abc'))
    await expect(repo.addFile(b, { name: 'big', mime: '', size: 16 * 1024 * 1024, data: '' })).rejects.toThrow()
  })

  it('keeps attachments out of the Drive copy but in backups', async () => {
    const repo = await fresh()
    const n = await repo.newNote(null, 'With file')
    await repo.addFile(n, { name: 'a.png', mime: 'image/png', size: 1, data: 'AA==' })
    const full = await repo.exportAll()
    const sync = await repo.exportAll({ forSync: true })
    expect(full.tables.files?.length).toBe(1)
    expect(sync.tables.files).toBeUndefined()
    expect(sync.tables.folders).toBeDefined()
  })
})

describe('note content to Markdown', () => {
  it('writes headings, marks, lists, task lists, tables, images and attachments', () => {
    const doc: PMNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Plan' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'bold', marks: [{ type: 'bold' }] }, { type: 'text', text: ' and ' }, { type: 'text', text: 'site', marks: [{ type: 'link', attrs: { href: 'https://x.org' } }] }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] }] },
        { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'done' }] }] }] },
        { type: 'table', content: [
          { type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }] }, { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }] }] },
          { type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }] }, { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2|3' }] }] }] },
        ] },
        { type: 'image', attrs: { src: 'nous-file:img1', alt: 'pic' } },
        { type: 'attachment', attrs: { id: 'f1', name: 'report.pdf', size: 10, mime: 'application/pdf' } },
      ],
    }
    const md = noteToMarkdown('Title', doc, (id) => `files/${id}`)
    expect(md).toContain('# Title')
    expect(md).toContain('## Plan')
    expect(md).toContain('**bold** and [site](https://x.org)')
    expect(md).toContain('- one')
    expect(md).toContain('- [x] done')
    expect(md).toContain('| A | B |\n| --- | --- |\n| 1 | 2\\\\|3 |')
    expect(md).toContain('![pic](files/img1)')
    expect(md).toContain('href="files/f1"')
    expect(filesIn(doc).sort()).toEqual(['f1', 'img1'])
  })
})

describe('tasks: lists, due dates and smart views', () => {
  it('sorts to-dos into Inbox, lists, Today, Upcoming and Completed', async () => {
    const repo = await fresh()
    const today = '2026-12-21'
    const home = await repo.createTaskList('Home', '#22c55e')
    const a = await repo.createTodo('Inbox item')
    const b = await repo.createTodo('Buy milk', { list_id: home, due_date: today })
    const c = await repo.createTodo('Late one', { due_date: '2026-12-19' })
    const d = await repo.createTodo('Next week', { due_date: '2026-12-28' })
    const p = await repo.createProject({ title: 'Site' })
    const e = await repo.createTask(p, 'Project task')
    await repo.setDue(e, '2026-12-22')
    const ids = async (v: Parameters<typeof repo.tasksView>[0]) => (await repo.tasksView(v, today)).map((x) => x.id)
    expect(await ids('inbox')).toEqual([c, d, a])
    expect(await ids({ list: home })).toEqual([b])
    expect(await ids('today')).toEqual([c, b])
    expect(await ids('upcoming')).toEqual([e, d])
    expect((await repo.tasksView('upcoming', today))[0].project_title).toBe('Site')
    expect(await repo.taskCounts(today)).toEqual({ inbox: 3, today: 2, upcoming: 2, all: 5 })
    await repo.setTaskDone(b, true)
    expect(await ids('done')).toEqual([b])
    expect((await repo.listTaskLists())[0].open).toBe(0)
    expect((await repo.dueBetween('2026-12-20', '2026-12-31')).map((x) => x.id)).toEqual([b, e, d])
    await expect(repo.setDue(a, '21/12/2026')).rejects.toThrow()
    // deleting a list moves its to-dos to the Inbox
    await repo.deleteTaskList(home)
    expect(await repo.listTaskLists()).toEqual([])
    expect((await repo.getTask(b))?.list_id).toBeNull()
  })
})
