import { useEffect, useState } from 'react'
import Clock from '../../components/live/Clock'
import FittedText from '../../components/stage/FittedText'
import { useLiveState } from '../../context/LiveStateProvider'
import { nextAfter, usePlanOutline } from '../../hooks/usePlanOutline'
import type { SlideContent } from '../../types'

const W = 1920
const H = 1080
const FONT = "'Inter Variable', system-ui, sans-serif"

function useScale() {
  const [scale, setScale] = useState(() => Math.min(window.innerWidth / W, window.innerHeight / H))
  useEffect(() => {
    const onResize = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return scale
}

function describe(slide: SlideContent | null | undefined): string {
  if (!slide) return ''
  if (slide.media_type) return `[${slide.media_type === 'video' ? 'Video' : 'Image'} — ${slide.title ?? ''}]`
  return slide.text
}

/**
 * Confidence monitor for the sanctuary / choir: what's on screen now in big
 * plain type, what's coming next, and the time. Open it on any extra screen
 * (or a laptop/tablet on the same network) from the Screens page.
 */
export default function StagePage() {
  const { liveState, connected } = useLiveState()
  const scale = useScale()
  const { outline } = usePlanOutline(liveState?.mass_plan_id)
  const next = nextAfter(outline, liveState)
  const slide = liveState?.item_id != null ? liveState.slide : null

  useEffect(() => {
    document.title = 'Mass Display — Stage'
  }, [])

  const currentText = describe(slide)
  const nextText = next ? describe(next.slide) || (next.entry.item.content_type === 'blank' ? '(blank)' : '') : ''
  const nextHeading = next
    ? next.entry.item.id !== liveState?.item_id
      ? `${next.entry.item.mass_part.name}${next.slide?.title ? ` — ${next.slide.title}` : ''}`
      : (next.slide?.label ?? '')
    : 'End of the Mass'

  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-white" style={{ cursor: 'none' }}>
      <div
        className="absolute"
        style={{
          width: W,
          height: H,
          left: (window.innerWidth - W * scale) / 2,
          top: (window.innerHeight - H * scale) / 2,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontFamily: FONT,
        }}
      >
        {/* top bar */}
        <div className="absolute left-12 right-12 top-8 flex items-center justify-between" style={{ height: 70 }}>
          <div className="flex min-w-0 items-center gap-5">
            {liveState?.is_blank ? (
              <span className="rounded px-4 py-1 text-3xl font-semibold" style={{ background: '#b08948', color: '#14100d' }}>
                SCREEN {liveState.blank_mode === 'black' ? 'BLACK' : liveState.blank_mode === 'clear' ? 'CLEARED' : 'LOGO'}
              </span>
            ) : slide ? (
              <span className="rounded bg-red-600 px-4 py-1 text-3xl font-semibold">LIVE</span>
            ) : null}
            <span className="truncate text-4xl text-white/80">
              {slide ? `${slide.part_name}${slide.title ? ` — ${slide.title}` : ''}` : 'Nothing live'}
            </span>
          </div>
          <div className="flex items-center gap-8">
            {slide && slide.total > 0 && (
              <span className="text-4xl tabular-nums text-white/60">
                {slide.label} · {slide.index + 1}/{slide.total}
              </span>
            )}
            <Clock className="text-6xl font-semibold" />
          </div>
        </div>

        {/* current */}
        <div className="absolute flex items-center" style={{ left: 48, top: 130, width: W - 96, height: 600 }}>
          {currentText && (
            <FittedText
              text={currentText}
              boxWidth={W - 96}
              boxHeight={600}
              fontFamily={FONT}
              fontWeight={600}
              lineHeight={1.2}
              uppercase={false}
              align="left"
              color={liveState?.is_blank ? 'rgba(255,255,255,0.45)' : '#ffffff'}
              shadow={false}
              minSize={36}
              maxSize={110}
              mode="preserve"
            />
          )}
        </div>

        {/* next */}
        <div className="absolute border-t-4 border-amber-500/70" style={{ left: 48, top: 760, width: W - 96, height: 290 }}>
          <div className="mt-4 text-3xl font-semibold uppercase tracking-wider text-amber-400">
            Next <span className="ml-3 normal-case tracking-normal text-amber-200/80">{nextHeading}</span>
          </div>
          <div className="mt-3 flex items-start" style={{ height: 200 }}>
            {nextText && (
              <FittedText
                text={nextText}
                boxWidth={W - 96}
                boxHeight={200}
                fontFamily={FONT}
                fontWeight={500}
                lineHeight={1.2}
                uppercase={false}
                align="left"
                color="rgba(255,255,255,0.7)"
                shadow={false}
                minSize={28}
                maxSize={60}
                mode="reflow"
              />
            )}
          </div>
        </div>

        {!connected && <div className="absolute right-6 top-6 h-4 w-4 rounded-full bg-red-600" />}
      </div>
    </div>
  )
}
