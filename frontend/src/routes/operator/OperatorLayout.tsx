import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import LiveControlBar from '../../components/live-controls/LiveControlBar'
import Clock from '../../components/live/Clock'
import ShortcutsHelp from '../../components/live/ShortcutsHelp'
import { useLiveState } from '../../context/LiveStateProvider'
import { useLiveShortcuts } from '../../hooks/useLiveShortcuts'

const navItems = [
  { to: 'live', label: 'Live' },
  { to: 'mass-planner', label: 'Planner' },
  { to: 'library', label: 'Library' },
  { to: 'screens', label: 'Screens' },
  { to: 'settings', label: 'Settings' },
]

export default function OperatorLayout() {
  const { connected } = useLiveState()
  const [showHelp, setShowHelp] = useState(false)
  const location = useLocation()
  const isLive = location.pathname.endsWith('/live')
  useLiveShortcuts(() => setShowHelp((v) => !v))

  return (
    <div className="flex h-screen flex-col bg-ink-950 text-paper">
      <header className="flex shrink-0 items-center gap-6 border-b border-hairline px-5">
        <h1 className="py-3 font-display text-lg tracking-tight whitespace-nowrap">
          Mass Display <em className="font-normal italic text-brass">console</em>
        </h1>
        <nav className="flex gap-1 self-stretch">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center border-b-2 px-3.5 text-sm font-medium transition-colors ${
                  isActive ? 'border-ember text-paper' : 'border-transparent text-paper-dim hover:text-paper'
                }`
              }
            >
              {item.to === 'live' && <span className="dot dot-live mr-2" />}
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-xs text-paper-dim">
          {!connected && <span className="banner-error py-1">Not connected to the display server</span>}
          <button className="flex items-center gap-1.5 hover:text-paper" onClick={() => setShowHelp(true)} title="Keyboard shortcuts">
            <span className="kbd">?</span> Shortcuts
          </button>
          <Clock className="font-mono text-sm text-paper" />
        </div>
      </header>

      {isLive ? (
        <main className="min-h-0 flex-1">
          <Outlet />
        </main>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-20 border-b border-hairline bg-ink-950/95 px-8 py-2 backdrop-blur">
            <div className="mx-auto max-w-6xl">
              <LiveControlBar />
            </div>
          </div>
          <main className="mx-auto max-w-6xl space-y-6 px-8 py-8">
            <Outlet />
          </main>
        </div>
      )}

      {showHelp && <ShortcutsHelp onClose={() => setShowHelp(false)} />}
    </div>
  )
}
