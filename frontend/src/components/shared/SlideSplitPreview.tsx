import { useEffect, useState } from 'react'
import { useLiveState } from '../../context/LiveStateProvider'
import { api } from '../../lib/api'
import type { SlideContent } from '../../types'
import { ScaledStage, stageWidthFor } from '../stage/Stage'

function asSlide(text: string, index: number, total: number, fontFamily: string | null): SlideContent {
  return {
    label: `Slide ${index + 1}`,
    text,
    index,
    total,
    font_family: fontFamily,
    media_url: null,
    media_type: null,
    media_fit: null,
    video_loop: false,
    autoslide_seconds: null,
    part_name: '',
    title: null,
    sub_index: index,
    sub_total: total,
  }
}

/** Live "this is how it'll look" strip under a text editor: the real
 *  server-side split into slides, each rendered exactly as on the projector. */
export default function SlideSplitPreview({ text, fontFamily }: { text: string; fontFamily: string | null }) {
  const { settings, liveState } = useLiveState()
  const [pages, setPages] = useState<string[]>([])

  useEffect(() => {
    if (!text.trim()) {
      setPages([])
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      api
        .post<string[]>('/api/live/paginate', { text })
        .then((p) => !cancelled && setPages(p))
        .catch(() => {})
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [text])

  if (pages.length === 0) return null
  const width = stageWidthFor(liveState?.display_width, liveState?.display_height)

  return (
    <div className="space-y-1.5">
      <div className="text-xs text-paper-faint">
        On screen as <span className="text-paper">{pages.length} slide{pages.length === 1 ? '' : 's'}</span>
        {pages.length > 1 ? ' — long passages are split at sentence ends; a blank line forces a new slide.' : ''}
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {pages.map((page, i) => (
          <ScaledStage
            key={i}
            variant="thumb"
            width={width}
            settings={settings}
            slide={asSlide(page, i, pages.length, fontFamily)}
            className="rounded-[2px] ring-1 ring-hairline"
          />
        ))}
      </div>
    </div>
  )
}
