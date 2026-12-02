import { Link } from 'react-router-dom'
import { useLiveState } from '../../context/LiveStateProvider'
import ProgramMonitor from '../live/ProgramMonitor'
import Transport from '../live/Transport'

/** Planner sidebar: the real output plus the full transport, so the Mass can
 *  be run from here too. The Live console has the slide grid and next-up. */
export default function LivePreview() {
  const { liveState } = useLiveState()
  const slide = liveState?.item_id != null ? liveState.slide : null
  return (
    <div className="panel space-y-3 p-3">
      <div className="flex items-center justify-between">
        <span className="eyebrow" style={{ color: 'var(--color-brass)' }}>
          On screen
        </span>
        {slide && slide.total > 0 && (
          <span className="font-mono text-xs tabular-nums text-paper-faint">
            {slide.label} · {slide.index + 1}/{slide.total}
          </span>
        )}
      </div>
      <ProgramMonitor />
      <Transport />
      <Link to="/operator/live" className="block text-center text-xs text-paper-dim hover:text-paper">
        Open the full Live console →
      </Link>
    </div>
  )
}
