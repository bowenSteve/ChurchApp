import { useLiveState } from '../../context/LiveStateProvider'
import { ScaledStage, stageWidthFor } from '../stage/Stage'

/** Exactly what the projector is showing — same renderer, same fit, same
 *  aspect ratio (reported by the display window itself). */
export default function ProgramMonitor({ className }: { className?: string }) {
  const { liveState, settings } = useLiveState()
  const width = stageWidthFor(liveState?.display_width, liveState?.display_height)
  const hasLive = liveState?.item_id != null

  return (
    <div className={`relative ${className ?? ''}`}>
      <ScaledStage
        variant="preview"
        width={width}
        slide={hasLive ? (liveState?.slide ?? null) : null}
        settings={settings}
        theme={liveState?.theme}
        isBlank={liveState?.is_blank}
        blankMode={liveState?.blank_mode}
        mediaPaused={liveState?.media_paused}
        mediaRestartToken={liveState?.media_restart_token}
        slideKey={liveState ? `${liveState.item_id}:${liveState.slide?.index ?? 0}` : 'none'}
        className="rounded-[3px]"
      />
      {liveState?.is_blank && (
        <span className="badge-live absolute left-2 top-2" style={{ background: 'var(--color-brass)', color: '#14100d' }}>
          {liveState.blank_mode === 'black' ? 'BLACK' : liveState.blank_mode === 'clear' ? 'CLEARED' : 'LOGO'}
        </span>
      )}
      {!hasLive && (
        <span className="absolute inset-0 flex items-center justify-center text-xs text-paper-faint">
          Nothing live
        </span>
      )}
    </div>
  )
}
