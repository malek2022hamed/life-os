// NOUS (formerly Life OS) for Windows: one window showing the app's own files from inside the program (no server,
// no browser), served on a private secure scheme so the database (SQLite in OPFS) works offline.
// Links to other sites open in the normal browser.
const { app, BrowserWindow, protocol, net, shell, Menu, Notification, Tray, nativeImage, powerMonitor, safeStorage, session, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const google = require('./google.cjs')
const { clock } = require('./reminders.cjs')

const WEB = path.join(__dirname, 'web')
// Google knows this site; its page signs in for the program (google.cjs). NOUS_* only work in development.
const dev = (name) => (app.isPackaged ? undefined : process.env[name])
const SITE = dev('NOUS_SITE') || 'https://life-os-six-orcin-22.vercel.app'
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

// The app was called Life OS before: keep its data folder, so the rename loses nothing.
app.setPath('userData', dev('NOUS_DATA') || path.join(app.getPath('appData'), 'Life OS'))
const kept = (name) => path.join(app.getPath('userData'), name)

// Windows shows notifications under this name: the installer's shortcut carries it (package.json, appId).
// The portable program has no shortcut, so it goes by its own file.
const PORTABLE = process.env.PORTABLE_EXECUTABLE_FILE
app.setAppUserModelId(app.isPackaged && !PORTABLE ? 'app.lifeos.desktop' : process.execPath)

// Opened again while it runs: the running one comes to the front (second-instance), this one stops at once.
if (!app.requestSingleInstanceLock()) app.exit(0)

let win = null
let quitting = false

function open(hidden) {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    show: !hidden,
    backgroundColor: '#070a14',
    autoHideMenuBar: true,
    title: 'NOUS',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, preload: path.join(__dirname, 'preload.cjs') },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) {
      e.preventDefault()
      if (/^https?:/.test(url)) shell.openExternal(url)
    }
  })
  // Settings live in the page's storage, which Chromium writes to disk lazily: write it out often, so a
  // forced close (Task Manager, power loss) doesn't lose them. The database (OPFS) writes at once anyway.
  const flush = () => session.defaultSession.flushStorageData()
  const timer = setInterval(flush, 5000)
  win.on('blur', flush)
  win.on('close', (e) => {
    flush()
    if (tray && !quitting) {
      e.preventDefault()
      win.hide()
    } else clearInterval(timer)
  })
  // The origin stays app://life-os: the browser keeps the database per origin.
  win.loadURL('app://life-os/index.html')
}
function show() {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
app.on('second-instance', show)
app.on('before-quit', () => (quitting = true))

// Only the app's own page may ask, and only for what follows.
const ours = (e) => e.senderFrame?.url.startsWith('app://life-os/')
const answer = (name, fn) => ipcMain.handle(name, (e, ...a) => (ours(e) ? fn(...a) : { error: 'refused' }))

// ---- Google ----
const keeper = google.keeper({ file: kept('google-session'), box: safeStorage, site: SITE, fetch: (url, init) => net.fetch(url, { ...init, credentials: 'omit' }) })
answer('google-sign-in', async (o) => {
  const hint = typeof o?.hint === 'string' ? o.hint.slice(0, 320) : ''
  try {
    const { session: lasting, ...grant } = await google.signIn({ site: SITE, open: (url) => shell.openExternal(url), hint, lang: o?.lang === 'en' ? 'en' : 'ar' })
    keeper.keep(lasting)
    show()
    return grant
  } catch (err) {
    return { error: String(err?.message ?? err) }
  }
})
answer('google-token', () => keeper.token())
answer('google-forget', () => keeper.forget())
ipcMain.on('google-sign-in-cancel', (e) => ours(e) && google.cancel())

// ---- reminders ----
const onScreen = new Set() // kept while shown: a collected notification loses its click
const tell = (id, action) => win && !win.isDestroyed() && win.webContents.send('reminder', { id, action })
const reminders = clock({
  show({ id, title, body }) {
    const n = new Notification({ title, body, icon: path.join(WEB, 'icon-192.png') })
    const gone = () => onScreen.delete(n)
    onScreen.add(n)
    n.on('click', () => {
      gone()
      show()
      tell(id, 'open')
    })
    n.on('close', gone)
    n.on('failed', (_, why) => (gone(), console.error('notification', why)))
    n.show()
    tell(id, 'shown')
  },
})
ipcMain.on('remind', (e, list, lang) => {
  if (!ours(e)) return
  reminders.set(list)
  speak(lang)
})

// ---- in the background: next to the clock when the window is closed, and started with Windows ----
const BACKGROUND = kept('background.json')
const HIDDEN = '--hidden'
let tray = null
let words = 'ar'
const inBackground = () => {
  try {
    return JSON.parse(fs.readFileSync(BACKGROUND, 'utf8'))
  } catch {
    return { on: false }
  }
}
function speak(lang) {
  if (lang === 'ar' || lang === 'en') words = lang
  const [openIt, quit] = words === 'en' ? ['Open NOUS', 'Quit'] : ['افتح NOUS', 'اقفل البرنامج']
  tray?.setContextMenu(Menu.buildFromTemplate([{ label: openIt, click: show }, { type: 'separator' }, { label: quit, click: () => app.quit() }]))
}
function setTray(on) {
  if (!on) {
    tray?.destroy()
    tray = null
  } else if (!tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(WEB, 'icon-192.png')).resize({ width: 32, height: 32, quality: 'best' }))
    tray.setToolTip('NOUS')
    tray.on('click', show)
  }
}
answer('background', (on, lang) => {
  if (typeof on === 'boolean') {
    fs.writeFileSync(BACKGROUND, JSON.stringify({ on, lang }))
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, path: PORTABLE || process.execPath, args: [HIDDEN] })
    setTray(on)
    speak(lang)
  }
  return inBackground().on
})

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html'
    const file = path.normalize(path.join(WEB, rel))
    if (!file.startsWith(WEB)) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
  const b = inBackground()
  setTray(b.on)
  speak(b.lang)
  open(b.on && process.argv.includes(HIDDEN))
  powerMonitor.on('resume', reminders.tick)
})

app.on('window-all-closed', () => app.quit())
