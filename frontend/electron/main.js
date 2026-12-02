const { app, BrowserWindow, ipcMain, screen } = require('electron')
const path = require('path')
const { spawn } = require('child_process')
const { autoUpdater } = require('electron-updater')

const isDev = !app.isPackaged

// Videos on the projector must start with sound the moment they go live —
// nobody is going to click on the projector window first.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
const BACKEND_PORT = process.env.CHURCH_PORT || '8001'
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`

let backendProcess = null
let operatorWindow = null
// One output window per role: the audience projector and the stage
// (confidence) monitor can live on different screens at the same time.
const outputWindows = { display: null, stage: null }

// ── Auto-update ──────────────────────────────────────────────────────────
// Only ever finds a *published GitHub Release* (created by the release-tag
// workflow) — an ordinary push to main has nothing for this to see, since
// that workflow only uploads a CI artifact, not a release. autoDownload is
// off so an update never lands on the church's machine without the operator
// choosing to install it.
autoUpdater.autoDownload = false
autoUpdater.autoInstallOnAppQuit = false

function sendUpdateStatus(type, payload = {}) {
  BrowserWindow.getAllWindows().forEach((win) => win.webContents.send('update-status', { type, ...payload }))
}

if (!isDev) {
  autoUpdater.on('checking-for-update', () => sendUpdateStatus('checking'))
  autoUpdater.on('update-available', (info) => sendUpdateStatus('available', { version: info.version }))
  autoUpdater.on('update-not-available', () => sendUpdateStatus('not-available'))
  autoUpdater.on('download-progress', (p) => sendUpdateStatus('downloading', { percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (info) => sendUpdateStatus('downloaded', { version: info.version }))
  autoUpdater.on('error', (err) => sendUpdateStatus('error', { message: err.message }))
}

// In dev, the backend is already running via the normal `uvicorn --reload`
// workflow (see start.txt) — only a packaged build needs Electron to manage
// its own copy, since there's no developer around to have started one.
function startBackend() {
  if (isDev) return

  const exeName = process.platform === 'win32' ? 'church_server.exe' : 'church_server'
  const exePath = path.join(process.resourcesPath, exeName)

  backendProcess = spawn(exePath, [], {
    env: {
      ...process.env,
      // Keep the database and uploaded images in the per-user data folder,
      // never inside the app's own install directory — an auto-update
      // replaces that directory wholesale and would wipe them otherwise.
      CHURCH_DATA_DIR: app.getPath('userData'),
      CHURCH_PORT: BACKEND_PORT,
    },
  })

  backendProcess.stdout?.on('data', (chunk) => console.log('[backend]', chunk.toString().trim()))
  backendProcess.stderr?.on('data', (chunk) => console.error('[backend]', chunk.toString().trim()))
  backendProcess.on('exit', (code) => console.log('[backend] exited with code', code))
}

function stopBackend() {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill()
  }
  backendProcess = null
}

// The packaged backend takes a moment to boot (PyInstaller unpacks itself
// first). Loading the console before it answers shows a blank error page,
// so poll the health endpoint until it's up.
async function waitForBackend(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BACKEND_URL}/api/health`)
      if (res.ok) return true
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

function createOperatorWindow() {
  operatorWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#14100d',
    title: 'Mass Display',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  operatorWindow.loadURL(isDev ? 'http://localhost:5173' : BACKEND_URL)

  operatorWindow.on('closed', () => {
    operatorWindow = null
    // The console is the app: closing it closes the projector/stage too, so
    // nothing is left stranded fullscreen on a screen nobody can reach.
    Object.values(outputWindows).forEach((win) => win && !win.isDestroyed() && win.close())
  })
}

app.whenReady().then(async () => {
  startBackend()
  if (!isDev) await waitForBackend()
  createOperatorWindow()
})

app.on('window-all-closed', () => {
  stopBackend()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', stopBackend)

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createOperatorWindow()
})

// ── Updates ──────────────────────────────────────────────────────────────

ipcMain.handle('get-app-version', () => app.getVersion())

ipcMain.handle('check-for-updates', () => {
  if (isDev) {
    sendUpdateStatus('dev-mode')
    return
  }
  autoUpdater.checkForUpdates()
})

ipcMain.handle('download-update', () => {
  autoUpdater.downloadUpdate()
})

ipcMain.handle('install-update', () => {
  autoUpdater.quitAndInstall()
})

// ── Screens ──────────────────────────────────────────────────────────────
// The renderer has no direct access to monitor info or window placement —
// both are main-process-only, reached through preload.js's narrow bridge.

ipcMain.handle('get-screens', () => {
  const primaryId = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((display, index) => ({
    id: String(display.id),
    label: index === 0 ? 'Primary Display' : `Display ${index + 1}`,
    left: display.bounds.x,
    top: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    isPrimary: display.id === primaryId,
  }))
})

ipcMain.handle('open-display-window', (_event, { screenId, url, role = 'display' }) => {
  const key = role === 'stage' ? 'stage' : 'display'
  const displays = screen.getAllDisplays()
  const target = displays.find((d) => String(d.id) === String(screenId)) || screen.getPrimaryDisplay()
  const existing = outputWindows[key]

  if (existing && !existing.isDestroyed()) {
    existing.setFullScreen(false)
    existing.setBounds(target.bounds)
    existing.setFullScreen(true)
    existing.loadURL(url)
    existing.focus()
    return
  }

  const win = new BrowserWindow({
    x: target.bounds.x,
    y: target.bounds.y,
    width: target.bounds.width,
    height: target.bounds.height,
    frame: false,
    backgroundColor: '#000000',
    title: key === 'stage' ? 'Mass Display — Stage' : 'Mass Display — Projector',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  // Real, unconditional fullscreen — Electron has no browser-style gesture
  // restriction, unlike the web build's display page.
  win.setFullScreen(true)
  win.loadURL(url)
  win.on('closed', () => {
    outputWindows[key] = null
  })
  outputWindows[key] = win
})

ipcMain.handle('close-display-window', (_event, { role = 'display' } = {}) => {
  const win = outputWindows[role === 'stage' ? 'stage' : 'display']
  if (win && !win.isDestroyed()) win.close()
})

// Hot-plugging a projector mid-setup should show up without a restart.
app.whenReady().then(() => {
  const notify = () => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('screens-changed'))
  screen.on('display-added', notify)
  screen.on('display-removed', notify)
  screen.on('display-metrics-changed', notify)
})
