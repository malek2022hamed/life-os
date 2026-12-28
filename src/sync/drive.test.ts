// @vitest-environment node
// Two devices and one Drive folder: the real sync code and database, with only Google played by a stand-in.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openMemoryDb } from '../db/memory'
import { createRepo, type Repo } from '../db/repo'
import { idOf } from '../notify/plan'

vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client')
vi.stubGlobal('localStorage', { getItem: () => '1', setItem() {}, removeItem() {} })
vi.stubGlobal('navigator', { onLine: true })
const { syncNow } = await import('./drive')

let files: { id: string; body: string }[] = []
let calls: string[] = []
let refuse = 0
const md5 = (s: string) => `${s.length}-${idOf(s)}`
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const meta = (f: { id: string; body: string }) => ({ id: f.id, md5Checksum: md5(f.body) })

vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
  if (url === '/api/google') return json({ token: `t${calls.push('token')}`, expiresIn: 3600 })
  const u = new URL(url)
  const id = /files\/([^/?]+)/.exec(u.pathname)?.[1]
  const f = files.find((x) => x.id === id)
  if (refuse > 0) return refuse--, json({}, 401)
  if (init.method === 'POST') {
    calls.push('create')
    files.push({ id: `f${files.length + 1}`, body: String(init.body).split('\r\n\r\n')[2].split('\r\n--')[0] })
    return json(meta(files.at(-1)!))
  }
  if (init.method === 'PATCH') return calls.push('upload'), (f!.body = String(init.body)), json(meta(f!))
  if (u.searchParams.get('alt') === 'media') return calls.push('download'), new Response(f!.body)
  calls.push('look')
  if (id) return f ? json(meta(f)) : json({}, 404)
  return json({ files: files.slice(0, 1).map(meta) })
})

let now = 0
const device = async (name: string, ahead = 0): Promise<Repo> => createRepo(await openMemoryDb(), name, () => (now += 10) + ahead)
const sync = async (r: Repo) => {
  calls = []
  const res = await syncNow(r, { interactive: false, hint: 'a@b.c' })
  return { ...res, calls: calls.filter((c) => c !== 'token') }
}
const titles = async (r: Repo) => (await r.listProjects()).map((p) => p.title).sort()

beforeEach(() => {
  files = []
  refuse = 0
  now = Date.now()
})

describe('sync between two devices', () => {
  it('carries a change over, then has nothing to do on either side', async () => {
    const [phone, laptop] = [await device('phone'), await device('laptop')]
    await phone.createProject({ title: 'One' })
    expect((await sync(phone)).calls).toEqual(['look', 'create'])
    await sync(phone) // learns the new file
    expect((await sync(laptop)).calls).toEqual(['look', 'download'])
    expect(await titles(laptop)).toEqual(['One'])
    for (const r of [phone, laptop, phone, laptop]) expect((await sync(r)).calls).toEqual(['look'])

    await laptop.createProject({ title: 'Two' })
    expect((await sync(laptop)).calls).toEqual(['look', 'upload'])
    expect(await sync(phone)).toMatchObject({ applied: 1, calls: ['look', 'download'] })
    expect(await titles(phone)).toEqual(['One', 'Two'])
    expect((await sync(laptop)).calls).toEqual(['look'])
  })

  it('loses nothing when both upload over each other', async () => {
    const [phone, laptop] = [await device('phone'), await device('laptop')]
    await phone.createProject({ title: 'Start' })
    for (const r of [phone, phone, laptop]) await sync(r)
    const before = files[0].body
    await phone.createProject({ title: 'From the phone' })
    await sync(phone)
    files[0].body = before // the laptop looked just before the phone's upload...
    await laptop.createProject({ title: 'From the laptop' })
    await sync(laptop) // ...and wrote over it
    for (const r of [phone, laptop]) await sync(r)
    expect(await titles(phone)).toEqual(['From the laptop', 'From the phone', 'Start'])
    expect(await titles(laptop)).toEqual(['From the laptop', 'From the phone', 'Start'])
    for (const r of [phone, laptop]) expect((await sync(r)).calls).toEqual(['look'])
  })

  it('the latest edit wins even when the other clock runs ahead', async () => {
    const [phone, laptop] = [await device('phone', 90_000), await device('laptop')]
    const id = await phone.createProject({ title: 'Draft' })
    for (const r of [phone, phone, laptop]) await sync(r)
    await laptop.updateProject(id, { title: 'Final' })
    for (const r of [laptop, phone]) await sync(r)
    expect(await titles(phone)).toEqual(['Final'])
  })

  it('works with a device that has not been updated yet', async () => {
    const [phone, laptop] = [await device('phone'), await device('laptop')]
    await phone.createTodo('Call', { due_date: '2026-12-30' })
    const id = (await phone.tasksView('all', '2026-12-28'))[0].id
    await phone.setTime(id, 17 * 60)
    for (const r of [phone, phone, laptop]) await sync(r)
    const file = JSON.parse(files[0].body)
    expect(file.schema).toBe(7) // the older version opens it
    // the older version uploads its rows without the new columns, one of them edited
    for (const row of file.tables.tasks) {
      delete row.due_min
      delete row.remind
      row.title = 'Call them'
      row.updated_at = row.updated_at.replace(/^\d{15}/, String(now + 5000).padStart(15, '0'))
    }
    files[0].body = JSON.stringify(file)
    expect((await sync(phone)).calls).toEqual(['look', 'download', 'upload'])
    expect((await phone.getTask(id)) as unknown).toMatchObject({ title: 'Call them', due_min: 17 * 60 })
    expect(JSON.parse(files[0].body).tables.tasks[0].due_min).toBe(17 * 60)
  })

  it('asks for a new token once when Google refuses the old one, and finds a removed file', async () => {
    const phone = await device('phone')
    await phone.createProject({ title: 'One' })
    for (const r of [phone, phone]) await sync(r)
    refuse = 1
    expect((await sync(phone)).calls).toEqual(['look'])
    files = []
    expect((await sync(phone)).calls).toEqual(['look', 'look', 'create'])
  })

  it('compares everything again after a backup is restored', async () => {
    const phone = await device('phone')
    await phone.createProject({ title: 'Old' })
    const backup = JSON.parse(JSON.stringify(await phone.exportAll()))
    await phone.createProject({ title: 'New' })
    for (const r of [phone, phone]) await sync(r)
    await phone.importAll(backup)
    expect((await sync(phone)).calls).toEqual(['look', 'download'])
    expect(await titles(phone)).toEqual(['New', 'Old'])
  })
})
