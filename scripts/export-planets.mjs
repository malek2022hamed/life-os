// Writes the app's planets as ordinary files, to repaint or remodel them in any program:
//   node scripts/export-planets.mjs                    the 11 spaces, into ../planet-kit/original
//   node scripts/export-planets.mjs ember ocean        these world looks as well as, or instead of, spaces
// Each planet gets a folder: albedo/normal/orm/emissive/clouds PNG, model.glb, preview.png, planet.json.
// The way back is import-planets.mjs. Needs Google Chrome.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root, withPage } from './chrome-page.mjs'

const SPACES = ['projects', 'learning', 'fitness', 'calendar', 'focus', 'hobbies', 'library', 'insights', 'notes', 'tasks', 'settings']
const want = process.argv.slice(2)
const out = join(process.env.KIT ?? join(root, '..', 'planet-kit'), 'original')
const WIDTH = Number(process.env.WIDTH ?? 2048)

await withPage('scripts/planet-kit/index.html', async (ev) => {
  for (const s of want.length ? want : SPACES) {
    const { names, title } = await ev(`make(${JSON.stringify(s)}, ${WIDTH})`)
    const dir = join(out, s)
    mkdirSync(dir, { recursive: true })
    let size = 0
    for (const n of names) {
      const buf = Buffer.from(await ev(`file(${JSON.stringify(n)})`), 'base64')
      size += buf.length
      writeFileSync(join(dir, n), buf)
    }
    console.log(`${s.padEnd(10)} ${title.en.padEnd(18)} ${(size / 1048576).toFixed(1)} MB  ${names.join(' ')}`)
  }
})
process.exit(0)
