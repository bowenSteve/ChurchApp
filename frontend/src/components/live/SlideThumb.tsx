import { memo } from 'react'
import type { Settings, SlideContent, Theme } from '../../types'
import { ScaledStage } from '../stage/Stage'

interface Props {
  slide: SlideContent | null
  settings: Settings | null
  theme: Theme | null
  width: number
  isLive: boolean
  isNext: boolean
  shortcut?: number
  onClick: () => void
}

function slideCaption(slide: SlideContent | null): string {
  if (!slide) return 'Blank'
  const sub = slide.sub_total > 1 ? ` · ${slide.sub_index + 1}/${slide.sub_total}` : ''
  return `${slide.label}${sub}`
}

function SlideThumb({ slide, settings, theme, width, isLive, isNext, shortcut, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group block w-full rounded-[3px] text-left transition-transform hover:-translate-y-0.5 ${
        isLive ? 'ring-live' : isNext ? 'ring-next' : 'ring-1 ring-hairline hover:ring-paper-faint'
      }`}
      title={isLive ? 'On screen now' : 'Click to show this slide'}
    >
      <div className="relative">
        <ScaledStage variant="thumb" width={width} slide={slide} settings={settings} theme={theme} className="rounded-t-[3px]" />
        {isLive && <span className="badge-live absolute left-1.5 top-1.5">LIVE</span>}
        {!isLive && isNext && (
          <span className="badge-live absolute left-1.5 top-1.5" style={{ background: 'var(--color-brass)', color: '#14100d' }}>
            NEXT
          </span>
        )}
        {slide?.media_type === 'video' && (
          <span className="absolute bottom-1.5 right-1.5 rounded-[2px] bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white">
            ▶ VIDEO
          </span>
        )}
      </div>
      <div
        className={`flex items-center justify-between gap-2 rounded-b-[3px] px-2 py-1.5 text-xs ${
          isLive ? 'bg-error/20 text-paper' : 'bg-ink-800 text-paper-dim group-hover:text-paper'
        }`}
      >
        <span className="truncate">
          {slide?.kind === 'chorus' && <span className="mr-1.5 text-brass">↻</span>}
          {slideCaption(slide)}
        </span>
        {shortcut != null && shortcut <= 9 && <span className="font-mono text-[10px] text-paper-faint">{shortcut}</span>}
      </div>
    </button>
  )
}

export default memo(SlideThumb)
