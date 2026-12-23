// Opens a page of this project in headless Chrome, on the real GPU, for scripts that need the app's own
// planet code (prebake-planets.mjs, export-planets.mjs, import-planets.mjs). Needs Google Chrome.
import { spawn } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

export const root = resolve(import.meta.dirname, '..')

/** Runs `work(ev)`, where `ev(js)` evaluates an expression in the page `url` once `window.ready` is set. */
export async function withPage(url, work) {
  const CHROME = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync)
  if (!CHROME) throw new Error('Google Chrome not found: set CHROME to its path')

  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 5197, strictPort: true, hmr: false } })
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
    await send('Page.navigate', { url: `http://localhost:5197/${url}` })
    let ok = false
    for (let i = 0; i < 100 && !ok; i++) {
      await sleep(300)
      ok = await ev('!!window.ready').catch(() => false)
    }
    if (!ok) throw new Error('the page did not load')
    console.log('GPU:', await ev(`(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) })()`))
    return await work(ev)
  } finally {
    chrome.kill()
    await server.close()
  }
}
