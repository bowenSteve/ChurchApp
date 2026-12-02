import { Link } from 'react-router-dom'
import { useLiveState } from '../../context/LiveStateProvider'
import { liveApi } from '../../hooks/useLiveControls'
import { normalizeForDisplay, stripFormattingMarkers } from '../../lib/richText'
import ProgramMonitor from '../live/ProgramMonitor'

/** Compact live strip shown above every non-Live page, so the operator can
 *  keep the Mass moving while editing in the Planner or Library. */
export default function LiveControlBar() {
  const { liveState } = useLiveState()
  const slide = liveState?.slide
  const hasLive = liveState?.item_id != null
  const isBlank = liveState?.is_blank ?? false
  const call = (fn: () => Promise<unknown>) => () => {
    fn().catch(() => {})
  }

  return (
    <div className="flex items-center gap-4">
      <Link to="/operator/live" className="block w-28 shrink-0" title="Open the Live console">
        <ProgramMonitor />
      </Link>
      <div className="min-w-0 flex-1 text-sm">
        {hasLive && slide ? (
          <>
            <div className="flex items-baseline gap-2">
              <span className="badge-live">{isBlank ? liveState?.blank_mode.toUpperCase() : 'LIVE'}</span>
              <span className="truncate font-medium text-paper">
                {slide.part_name}
                {slide.title ? ` — ${slide.title}` : ''}
              </span>
              {slide.total > 0 && (
                <span className="shrink-0 font-mono text-xs tabular-nums text-paper-dim">
                  {slide.label} · {slide.index + 1}/{slide.total}
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-xs text-paper-faint">
              {slide.media_type ? `${slide.media_type === 'video' ? 'Video' : 'Image'} on screen` : stripFormattingMarkers(normalizeForDisplay(slide.text)).slice(0, 120)}
            </div>
          </>
        ) : (
          <span className="text-paper-faint">Nothing live — open the Live console to start.</span>
        )}
      </div>
      <div className="flex shrink-0 gap-1.5">
        <button className="btn btn-neutral btn-sm" onClick={call(liveApi.prev)} disabled={!hasLive} title="Previous slide (←)">
          ◀
        </button>
        <button className="btn btn-go-live btn-sm" onClick={call(liveApi.next)} disabled={!hasLive} title="Next slide (Space)">
          Next ▶
        </button>
        <button
          className={`btn btn-sm ${isBlank ? 'btn-toggle-on' : 'btn-neutral'}`}
          onClick={call(() => liveApi.blank(!isBlank, 'black'))}
          title="Black screen (B)"
        >
          {isBlank ? 'Unblank' : 'Black'}
        </button>
      </div>
    </div>
  )
}
