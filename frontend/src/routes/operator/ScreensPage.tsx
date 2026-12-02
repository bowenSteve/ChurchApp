import { useCallback, useEffect, useState } from 'react'
import ProgramMonitor from '../../components/live/ProgramMonitor'
import { useLiveState } from '../../context/LiveStateProvider'
import { getElectronBridge, type OutputRole } from '../../lib/electronBridge'
import { getSavedScreenId, getScreenProvider, saveScreenId, type ScreenInfo } from '../../lib/screenManagement'

const screenProvider = getScreenProvider()

const ROLES: { role: OutputRole; title: string; path: string; blurb: string }[] = [
  {
    role: 'display',
    title: 'Projector',
    path: '/display',
    blurb: 'What the congregation sees: the words, images and videos, full screen.',
  },
  {
    role: 'stage',
    title: 'Stage display',
    path: '/stage',
    blurb: 'For the priest, choir or musicians: the current words in big plain type, what comes next, and the time.',
  },
]

/** Proportional sketch of how the monitors are arranged. */
function ScreenMap({
  screens,
  assigned,
  onPick,
  pickingRole,
}: {
  screens: ScreenInfo[]
  assigned: Record<OutputRole, string | null>
  onPick: (s: ScreenInfo) => void
  pickingRole: OutputRole
}) {
  if (screens.length === 0) return null
  const minX = Math.min(...screens.map((s) => s.left))
  const minY = Math.min(...screens.map((s) => s.top))
  const maxX = Math.max(...screens.map((s) => s.left + s.width))
  const maxY = Math.max(...screens.map((s) => s.top + s.height))
  const W = 560
  const scale = W / (maxX - minX)
  const H = (maxY - minY) * scale

  return (
    <div className="relative mx-auto" style={{ width: W, height: H }}>
      {screens.map((s, i) => {
        const roles = (Object.keys(assigned) as OutputRole[]).filter((r) => assigned[r] === s.id)
        return (
          <button
            key={s.id}
            onClick={() => onPick(s)}
            className={`absolute flex flex-col items-center justify-center gap-1 rounded-[3px] border-2 text-center transition-colors ${
              roles.length ? 'border-brass bg-brass/15' : 'border-hairline bg-ink-800 hover:border-paper-faint'
            }`}
            style={{
              left: (s.left - minX) * scale + 3,
              top: (s.top - minY) * scale + 3,
              width: s.width * scale - 6,
              height: s.height * scale - 6,
            }}
            title={`Use for the ${pickingRole === 'stage' ? 'stage display' : 'projector'}`}
          >
            <span className="font-display text-2xl text-paper">{i + 1}</span>
            <span className="text-[11px] text-paper-dim">
              {s.width}×{s.height}
              {s.isPrimary ? ' · this screen' : ''}
            </span>
            {roles.map((r) => (
              <span key={r} className="badge-live" style={{ background: 'var(--color-brass)', color: '#14100d' }}>
                {r === 'display' ? 'PROJECTOR' : 'STAGE'}
              </span>
            ))}
          </button>
        )
      })}
    </div>
  )
}

export default function ScreensPage() {
  const { liveState } = useLiveState()
  const [screens, setScreens] = useState<ScreenInfo[]>([])
  const [assigned, setAssigned] = useState<Record<OutputRole, string | null>>({
    display: getSavedScreenId('display'),
    stage: getSavedScreenId('stage'),
  })
  const [pickingRole, setPickingRole] = useState<OutputRole>('display')
  const [error, setError] = useState<string | null>(null)
  const supported = screenProvider.isSupported()
  const isDesktopApp = getElectronBridge() !== null

  const detect = useCallback(async () => {
    setError(null)
    try {
      const found = await screenProvider.getScreens()
      setScreens(found)
      // First run: put the projector on the first screen that isn't this one.
      setAssigned((prev) => {
        if (prev.display && found.some((s) => s.id === prev.display)) return prev
        const external = found.find((s) => !s.isPrimary) ?? found[0]
        return external ? { ...prev, display: external.id } : prev
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(
        /activation|gesture/i.test(message)
          ? 'Click “Detect screens” to let the browser list your screens.'
          : /denied|permission/i.test(message)
            ? 'The browser was refused permission to see your screens. Allow “Window management” for this site in the address bar, then try again.'
            : message || 'Could not detect screens.',
      )
    }
  }, [])

  useEffect(() => {
    // Browsers only list screens in response to a click, so the web build
    // waits for the button; the desktop app can look straight away.
    if (!supported || !isDesktopApp) return
    detect()
    return getElectronBridge()?.onScreensChanged?.(() => detect())
  }, [supported, isDesktopApp, detect])

  function pick(screen: ScreenInfo) {
    setAssigned((prev) => ({ ...prev, [pickingRole]: screen.id }))
    saveScreenId(screen.id, pickingRole)
  }

  function launch(role: OutputRole, path: string) {
    const screen = screens.find((s) => s.id === assigned[role])
    const url = `${window.location.origin}${path}`
    if (screen) {
      screenProvider.openDisplayWindow(screen, url, role)
    } else {
      window.open(url, role === 'stage' ? 'church-stage' : 'church-display')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl">Screens</h2>
        <p className="mt-1 text-sm text-paper-dim">
          Choose which screen shows what, then open the windows. Everything stays in sync with the console.
        </p>
      </div>

      {!supported && (
        <p className="banner-warn">
          Screen detection needs the desktop app or Chrome/Edge. You can still open each window below and drag it
          onto the right screen — it will go fullscreen on the first click.
        </p>
      )}

      {supported && (
        <div className="panel space-y-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-paper-dim">
              Click a screen to use it for the
              {ROLES.map((r) => (
                <button key={r.role} className={`chip ${pickingRole === r.role ? 'chip-active' : ''}`} onClick={() => setPickingRole(r.role)}>
                  {r.title}
                </button>
              ))}
            </div>
            <button className={`btn btn-sm ${screens.length ? 'btn-neutral' : 'btn-primary'}`} onClick={detect}>
              {screens.length ? 'Detect again' : 'Detect screens'}
            </button>
          </div>
          {error && <p className="banner-warn inline-block">{error}</p>}
          <ScreenMap screens={screens} assigned={assigned} onPick={pick} pickingRole={pickingRole} />
          {screens.length === 1 && (
            <p className="text-center text-xs text-paper-faint">
              Only one screen found. Plug in the projector (set it to <em>extend</em>, not <em>duplicate</em>) — it
              will appear here automatically{isDesktopApp ? '' : ' after you click Detect again'}.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {ROLES.map((r) => {
          const screen = screens.find((s) => s.id === assigned[r.role])
          return (
            <div key={r.role} className="panel flex flex-col gap-3 p-5">
              <div className="flex items-baseline justify-between">
                <h3 className="font-display text-lg">{r.title}</h3>
                <span className="text-xs text-paper-faint">
                  {screen ? `Screen ${screens.indexOf(screen) + 1} · ${screen.width}×${screen.height}` : 'Not assigned'}
                </span>
              </div>
              <p className="text-sm text-paper-dim">{r.blurb}</p>
              {r.role === 'display' && <ProgramMonitor className="w-full" />}
              <div className="mt-auto flex flex-wrap items-center gap-2">
                <button className="btn btn-primary" onClick={() => launch(r.role, r.path)}>
                  Open {r.title.toLowerCase()}
                </button>
                {isDesktopApp && (
                  <button className="btn btn-neutral" onClick={() => getElectronBridge()?.closeDisplayWindow?.(r.role)}>
                    Close
                  </button>
                )}
                <span className="ml-auto font-mono text-[11px] text-paper-faint">
                  {window.location.origin}
                  {r.path}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {liveState && (
        <p className="text-xs text-paper-faint">
          The projector reports its size as {liveState.display_width}×{liveState.display_height}; previews and thumbnails
          in the console use that shape.
        </p>
      )}
    </div>
  )
}
