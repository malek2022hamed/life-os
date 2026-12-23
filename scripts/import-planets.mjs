// Brings repainted planets back into the app as one theme's own planets:
//   node scripts/import-planets.mjs <theme> [folder]     folder: ../planet-kit/<theme> by default
// Every folder in it named after a space or world look needs albedo.png, normal.png, orm.png and
// planet.json; emissive.png and clouds.png are used when they are there. Writes public/planets/art-*.webp
// and src/planet3d/themed.json; planets of that theme that are not in the folder are taken out.
// Only the maps and planet.json count: a changed shape in model.glb is not read. Needs Google Chrome.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { root, withPage } from './chrome-page.mjs'

const [theme, folder] = process.argv.slice(2)
if (!/^[a-z0-9]+$/.test(theme ?? '')) throw new Error('usage: node scripts/import-planets.mjs <theme> [folder]')
const kit = resolve(folder ?? join(root, '..', 'planet-kit', theme))
const planets = join(root, 'public', 'planets')
const list = join(root, 'src', 'planet3d', 'themed.json')
const WIDTH = Number(process.env.WIDTH ?? 1024)
const QUALITY = Number(process.env.QUALITY ?? 0.92)
const MAPS = ['albedo', 'normal', 'orm', 'emissive', 'clouds']

const spaces = readdirSync(kit, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(kit, d.name, 'planet.json'))).map((d) => d.name)
if (!spaces.length) throw new Error(`no planet folders in ${kit}`)

const made = {}
const images = []
await withPage('scripts/planet-kit/index.html', async (ev) => {
  for (const s of spaces) {
    if (!/^[a-z]+$/.test(s)) throw new Error(`${s}: name the folder after a space, e.g. projects`)
    const dir = join(kit, s)
    const { glow, planet } = JSON.parse(readFileSync(join(dir, 'planet.json'), 'utf8'))
    const maps = MAPS.filter((m) => existsSync(join(dir, `${m}.png`)))
    for (const m of MAPS.slice(0, 3)) if (!maps.includes(m)) throw new Error(`${s}: ${m}.png is missing`)
    if (maps.includes('clouds') && !planet.clouds) throw new Error(`${s}: clouds.png needs "clouds" in planet.json`)
    const urls = maps.map((m) => `data:image/png;base64,${readFileSync(join(dir, `${m}.png`)).toString('base64')}`)
    const buf = Buffer.from(await ev(`pack(${JSON.stringify(urls)}, ${WIDTH}, ${QUALITY}).catch((e) => { throw new Error(${JSON.stringify(s)} + ': ' + e.message) })`), 'base64')
    const id = `art-${theme}-${s}`
    const file = `${id}-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`
    images.push([file, buf])
    made[s] = { ...planet, id, art: { file, width: WIDTH, maps, glow: maps.includes('emissive') ? glow || 1 : 0, tones: await ev(`tones(${JSON.stringify(urls[0])})`) } }
    console.log(`${s.padEnd(10)} ${file} ${(buf.length / 1024).toFixed(0)} KB`)
  }
})
// only now, with every planet good, replace the theme's old ones
for (const f of readdirSync(planets)) if (f.startsWith(`art-${theme}-`)) rmSync(join(planets, f))
for (const [f, buf] of images) writeFileSync(join(planets, f), buf)
const all = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {}
all[theme] = made
writeFileSync(list, JSON.stringify(all, null, 1) + '\n')
console.log(`${spaces.length} planets for the theme "${theme}". It must be one of THEMES in src/state/prefs.ts to show.`)
process.exit(0)
