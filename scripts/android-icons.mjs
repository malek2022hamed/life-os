// Draws the Android launcher icons for every NOUS logo from src/brand/logos.ts, so the app icon
// can follow the logo picked in Settings (activity aliases in AndroidManifest.xml).
// Each logo is an adaptive icon: its own background colour, and the full logo in the middle two
// thirds of the foreground (the part every launcher mask shows).
// Usage: node scripts/android-icons.mjs   (needs Chrome: set CHROME to its path if it isn't the default)
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LOGOS, LOGO_BG, DEFAULT_LOGO, logoSvg } from '../src/brand/logos.ts'

const RES = 'android/app/src/main/res'
const DENSITY = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 }
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9361
const profile = join(tmpdir(), 'nous-icons-chrome')
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let info
for (let i = 0; i < 60 && !info; i++) { await sleep(200); try { info = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() } catch {} }
const ws = new WebSocket(info.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })

/** The PNG (base64) of `svg` drawn at `inner` px in the middle of a transparent `size` px square. */
async function draw(svg, size, inner) {
  const expr = `(async () => {
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svg)})
    await img.decode()
    const c = document.createElement('canvas')
    c.width = c.height = ${size}
    const o = (${size} - ${inner}) / 2
    c.getContext('2d').drawImage(img, o, o, ${inner}, ${inner})
    return c.toDataURL('image/png').split(',')[1]
  })()`
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description)
  return r.result.result.value
}

const colors = []
for (const logo of LOGOS) {
  // the default logo keeps the app's own ic_launcher resources
  if (logo === DEFAULT_LOGO) continue
  const name = `ic_logo_${logo}`
  const svg = logoSvg(logo, { prefix: logo })
  for (const [d, px] of Object.entries(DENSITY)) {
    mkdirSync(`${RES}/mipmap-${d}`, { recursive: true })
    writeFileSync(`${RES}/mipmap-${d}/${name}_foreground.png`, Buffer.from(await draw(svg, px, Math.round((px * 2) / 3)), 'base64'))
  }
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/android-icons.mjs from src/brand/logos.ts -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/logo_bg_${logo}"/>
    <foreground android:drawable="@mipmap/${name}_foreground"/>
</adaptive-icon>
`
  writeFileSync(`${RES}/mipmap-anydpi-v26/${name}.xml`, xml)
  colors.push(`    <color name="logo_bg_${logo}">${LOGO_BG[logo]}</color>`)
  console.log('drew', logo)
}
writeFileSync(`${RES}/values/logo_colors.xml`, `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/android-icons.mjs: the background of each logo's launcher icon. -->
<resources>
${colors.join('\n')}
</resources>
`)
chrome.kill()
await sleep(500)
rmSync(profile, { recursive: true, force: true })
process.exit(0)
