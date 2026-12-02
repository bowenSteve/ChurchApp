import { resolveImageUrl } from '../../lib/api'
import type { MediaType } from '../../types'

interface Props {
  url: string
  mediaType: MediaType
  className?: string
}

/** Small preview of an image or video. Videos show a frame from half a
 *  second in (the very first frame is often black) with a play badge. */
export default function MediaThumb({ url, mediaType, className }: Props) {
  const src = resolveImageUrl(url)
  return (
    <div className={`relative overflow-hidden bg-black ${className ?? ''}`}>
      {mediaType === 'video' ? (
        <video src={`${src}#t=0.5`} muted preload="metadata" playsInline className="h-full w-full object-cover" />
      ) : (
        <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      )}
      {mediaType === 'video' && (
        <span className="absolute bottom-1 left-1 rounded-[2px] bg-black/75 px-1 font-mono text-[9px] leading-4 text-white">
          ▶ VIDEO
        </span>
      )}
    </div>
  )
}

export function mediaSummary(items: { media_type: MediaType }[]): string {
  const images = items.filter((m) => m.media_type !== 'video').length
  const videos = items.length - images
  const parts = []
  if (images) parts.push(`${images} image${images === 1 ? '' : 's'}`)
  if (videos) parts.push(`${videos} video${videos === 1 ? '' : 's'}`)
  return parts.join(', ') || 'empty'
}
