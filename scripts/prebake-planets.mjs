// Bakes the textures of every catalogue planet ahead of time, so phones don't have to (see
// src/planet3d/prebaked.ts). Run it after changing a planet or the bake shader:
//   node scripts/prebake-planets.mjs
// It serves scripts/prebake/ with Vite, opens it in headless Chrome (on the real GPU), and writes
// public/planets/<id>-<hash>.webp. Old files are removed. Needs Google Chrome installed.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'public', 'planets')
const QUALITY = Number(process.env.QUALITY ?? 0.92)
const CHROME = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync)
if (!CHROME) throw new Error('Google Chrome not found: set CHROME to its path')

const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 5197, strictPort: true } })
await server.listen()
const profile = join(tmpdir(), 'nous-prebake-profile')
rmSync(profile, { recursive: true, force: true })
const port = 9363
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  let info
  for (let i = 0; i < 50 && !info; i++) {
    await sleep(200)
    try {
      info = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    } catch {}
  }
  const ws = new WebSocket(info.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pending = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    }
  }
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text)
    return r.result.result.value
  }
  await send('Page.navigate', { url: 'http://localhost:5197/scripts/prebake/index.html' })
  let n = 0
  for (let i = 0; i < 100 && !n; i++) {
    await sleep(300)
    n = await ev('window.planetCount ?? 0').catch(() => 0)
  }
  if (!n) throw new Error('the bake page did not load')
  console.log('GPU:', await ev(`(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) })()`))
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) if (f.endsWith('.webp')) rmSync(join(out, f))
  let total = 0
  for (let i = 0; i < n; i++) {
    const { name, data } = await ev(`prebake(${i}, ${QUALITY})`)
    const buf = Buffer.from(data, 'base64')
    writeFileSync(join(out, name), buf)
    total += buf.length
    console.log(`${String(i + 1).padStart(2)}/${n} ${name} ${(buf.length / 1024).toFixed(0)} KB`)
  }
  console.log(`${n} planets, ${(total / 1024 / 1024).toFixed(2)} MB in public/planets`)
} finally {
  chrome.kill()
  await server.close()
}
process.exit(0)
