import { getElectronBridge, type OutputRole } from './electronBridge'

export interface ScreenInfo {
  id: string
  label: string
  left: number
  top: number
  width: number
  height: number
  isPrimary: boolean
}

export interface ScreenProvider {
  isSupported(): boolean
  getScreens(): Promise<ScreenInfo[]>
  openDisplayWindow(screen: ScreenInfo, url: string, role?: OutputRole): Promise<void>
}

// Minimal shape of the experimental Window Management API, not yet in lib.dom.d.ts.
interface ScreenDetailed {
  label: string
  left: number
  top: number
  width: number
  height: number
  isPrimary: boolean
}
interface ScreenDetails {
  screens: ScreenDetailed[]
}
interface WindowWithScreenDetails extends Window {
  getScreenDetails?: () => Promise<ScreenDetails>
}

export const webScreenProvider: ScreenProvider = {
  isSupported() {
    return typeof (window as WindowWithScreenDetails).getScreenDetails === 'function'
  },

  async getScreens() {
    const getScreenDetails = (window as WindowWithScreenDetails).getScreenDetails
    if (!getScreenDetails) return []
    const details = await getScreenDetails()
    return details.screens.map((s, index) => ({
      id: String(index),
      label: s.label || `Screen ${index + 1}`,
      left: s.left,
      top: s.top,
      width: s.width,
      height: s.height,
      isPrimary: s.isPrimary,
    }))
  },

  async openDisplayWindow(screen, url, role = 'display') {
    const features = `left=${screen.left},top=${screen.top},width=${screen.width},height=${screen.height}`
    window.open(url, role === 'stage' ? 'church-stage' : 'church-display', features)
  },
}

// Electron build: the renderer has no direct access to monitor info or the
// ability to place a window on one — both go through the main process via
// the narrow API exposed in electron/preload.js. Real, unconditional
// fullscreen works here (no browser gesture restriction), unlike the web
// provider's window.open, which the display page still nudges into
// fullscreen itself on first click.
export const electronScreenProvider: ScreenProvider = {
  isSupported() {
    return getElectronBridge() !== null
  },

  async getScreens() {
    const electron = getElectronBridge()
    if (!electron) return []
    return electron.getScreens()
  },

  async openDisplayWindow(screen, url, role = 'display') {
    const electron = getElectronBridge()
    if (!electron) return
    await electron.openDisplayWindow(screen.id, url, role)
  },
}

export function getScreenProvider(): ScreenProvider {
  return getElectronBridge() !== null ? electronScreenProvider : webScreenProvider
}

const STORAGE_KEYS: Record<OutputRole, string> = {
  display: 'church-display-screen-id',
  stage: 'church-stage-screen-id',
}

export function getSavedScreenId(role: OutputRole = 'display'): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS[role])
  } catch {
    return null
  }
}

export function saveScreenId(id: string, role: OutputRole = 'display') {
  try {
    localStorage.setItem(STORAGE_KEYS[role], id)
  } catch {
    // localStorage unavailable — screen assignment just won't persist across reloads
  }
}
