import { useLiveState } from '../../context/LiveStateProvider'
import { liveApi } from '../../hooks/useLiveControls'
import { hasChorus, usePlanOutline } from '../../hooks/usePlanOutline'
import type { BlankMode } from '../../types'

/** The big buttons. Every one mirrors a keyboard shortcut (shown on it). */
export default function Transport() {
  const { liveState, settings } = useLiveState()
  const hasLive = liveState?.item_id != null
  const { outline } = usePlanOutline(liveState?.mass_plan_id)
  const liveEntry = outline.find((e) => e.item.id === liveState?.item_id)
  const chorusAvailable = hasChorus(liveEntry)
  const inChorus = liveState?.slide?.kind === 'chorus' && !liveState.is_blank
  const isVideo = liveState?.slide?.media_type === 'video' && !liveState.is_blank

  const call = (fn: () => Promise<unknown>) => () => {
    fn().catch(() => {})
  }
  const blankOn = (mode: BlankMode) => !!liveState?.is_blank && liveState.blank_mode === mode
  const toggleBlank = (mode: BlankMode) => call(() => liveApi.blank(!blankOn(mode), mode))

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <button className="transport-btn" onClick={call(liveApi.prev)} disabled={!hasLive}>
          <span className="text-base">◀ Back</span>
          <span className="kbd">←</span>
        </button>
        <button className="transport-btn transport-primary" onClick={call(liveApi.next)} disabled={!hasLive}>
          <span>Next ▶</span>
          <span className="kbd">Space</span>
        </button>
      </div>
      {chorusAvailable && (
        <button
          className={`transport-btn w-full ${inChorus ? 'is-on' : ''}`}
          onClick={call(liveApi.chorus)}
          title="Show the chorus now; Next then continues with the following verse"
        >
          <span className="text-[14px]">
            ↻ Chorus
            {inChorus && liveState?.return_index != null ? ' — Next resumes the song' : ''}
          </span>
          <span className="kbd">C</span>
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button className="transport-btn" onClick={call(liveApi.prevItem)} disabled={!hasLive}>
          <span>⏮ Previous part</span>
          <span className="kbd">↑</span>
        </button>
        <button className="transport-btn" onClick={call(liveApi.nextItem)} disabled={!hasLive}>
          <span>Next part ⏭</span>
          <span className="kbd">↓</span>
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button className={`transport-btn ${blankOn('black') ? 'is-on' : ''}`} onClick={toggleBlank('black')}>
          <span>Black</span>
          <span className="kbd">B</span>
        </button>
        <button className={`transport-btn ${blankOn('clear') ? 'is-on' : ''}`} onClick={toggleBlank('clear')}>
          <span>Clear text</span>
          <span className="kbd">X</span>
        </button>
        <button
          className={`transport-btn ${blankOn('logo') ? 'is-on' : ''}`}
          onClick={toggleBlank('logo')}
          title={settings?.logo_url ? undefined : 'Upload a logo in Settings first'}
        >
          <span>Logo</span>
          <span className="kbd">L</span>
        </button>
      </div>
      {isVideo && (
        <div className="grid grid-cols-2 gap-2">
          <button className={`transport-btn ${liveState?.media_paused ? 'is-on' : ''}`} onClick={call(() => liveApi.media('toggle'))}>
            <span>{liveState?.media_paused ? '▶ Play' : '❚❚ Pause'}</span>
            <span className="kbd">K</span>
          </button>
          <button className="transport-btn" onClick={call(() => liveApi.media('restart'))}>
            <span>↺ Restart video</span>
            <span className="kbd">R</span>
          </button>
        </div>
      )}
    </div>
  )
}
