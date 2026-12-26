// NOUS (formerly Life OS) for Windows: one window showing the app's own files from inside the program (no server,
// no browser), served on a private secure scheme so the database (SQLite in OPFS) works offline.
// Links to other sites open in the normal browser.
const { app, BrowserWindow, protocol, net, shell, Menu, session, ipcMain } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const google = require('./google.cjs')

const WEB = path.join(__dirname, 'web')
// Google knows this site; its page signs in for the program (google.cjs). NOUS_* only work in development.
const dev = (name) => (app.isPackaged ? undefined : process.env[name])
const SITE = dev('NOUS_SITE') || 'https://life-os-six-orcin-22.vercel.app'
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

// The app was called Life OS before: keep its data folder, so the rename loses nothing.
app.setPath('userData', dev('NOUS_DATA') || path.join(app.getPath('appData'), 'Life OS'))

if (!app.requestSingleInstanceLock()) app.quit()

function open() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 560,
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
  win.on('close', () => {
    clearInterval(timer)
    flush()
  })
  // The origin stays app://life-os: the browser keeps the database per origin.
  win.loadURL('app://life-os/index.html')
  return win
}

app.on('second-instance', () => {
  const [w] = BrowserWindow.getAllWindows()
  if (w) {
    if (w.isMinimized()) w.restore()
    w.focus()
  }
})

// Only the app's own page may ask, and only for this.
const ours = (e) => e.senderFrame?.url.startsWith('app://life-os/')
ipcMain.handle('google-sign-in', async (e, o) => {
  if (!ours(e)) return { error: 'refused' }
  const hint = typeof o?.hint === 'string' ? o.hint.slice(0, 320) : ''
  try {
    const grant = await google.signIn({ site: SITE, open: (url) => shell.openExternal(url), hint, lang: o?.lang === 'en' ? 'en' : 'ar' })
    const win = BrowserWindow.fromWebContents(e.sender)
    if (win?.isMinimized()) win.restore()
    win?.focus()
    return grant
  } catch (err) {
    return { error: String(err?.message ?? err) }
  }
})
ipcMain.on('google-sign-in-cancel', (e) => ours(e) && google.cancel())

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html'
    const file = path.normalize(path.join(WEB, rel))
    if (!file.startsWith(WEB)) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
  open()
})

app.on('window-all-closed', () => app.quit())
