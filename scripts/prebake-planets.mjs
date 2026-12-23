// Bakes the textures of every catalogue planet ahead of time, so phones don't have to (see
// src/planet3d/prebaked.ts). Run it after changing a planet or the bake shader:
//   node scripts/prebake-planets.mjs
// It serves scripts/prebake/ with Vite, opens it in headless Chrome (on the real GPU), and writes
// public/planets/<id>-<hash>.webp (512 wide) and <id>-<hash>-hd.webp (1024). Old files are removed. Needs Google Chrome installed.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root, withPage } from './chrome-page.mjs'

const out = join(root, 'public', 'planets')
const SIZES = [[512, 0.92], [1024, 0.8]]

await withPage('scripts/prebake/index.html', async (ev) => {
  const n = await ev('window.planetCount')
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) if (f.endsWith('.webp') && !f.startsWith('art-')) rmSync(join(out, f))
  const total = [0, 0]
  for (let i = 0; i < n; i++)
    for (const [k, [width, quality]] of SIZES.entries()) {
      const { name, data } = await ev(`prebake(${i}, ${width}, ${quality})`)
      const buf = Buffer.from(data, 'base64')
      writeFileSync(join(out, name), buf)
      total[k] += buf.length
      console.log(`${String(i + 1).padStart(2)}/${n} ${name} ${(buf.length / 1024).toFixed(0)} KB`)
    }
  console.log(`${n} planets: ${total.map((t, k) => `${(t / 1024 / 1024).toFixed(2)} MB at ${SIZES[k][0]}`).join(', ')}, in public/planets`)
})
process.exit(0)
