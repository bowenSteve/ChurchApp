import { useEffect, useRef, useState } from 'react'
import { resolveImageUrl } from '../../lib/api'
import type { MediaFit } from '../../types'

interface ImageProps {
  url: string
  fit: MediaFit
  stageWidth: number
  stageHeight: number
}

// Small images (a 400px logo, a phone screenshot) are never blown up past
// twice their real size — beyond that they turn into a blurry smear. They sit
// centred over a soft, blurred copy of themselves instead of a black void.
const MAX_UPSCALE = 2

export function ImageView({ url, fit, stageWidth, stageHeight }: ImageProps) {
  const src = resolveImageUrl(url)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)

  let frameStyle: React.CSSProperties = { width: '100%', height: '100%', objectFit: fit }
  if (fit === 'contain' && natural) {
    const scale = Math.min(stageWidth / natural.w, stageHeight / natural.h, MAX_UPSCALE)
    frameStyle = { width: natural.w * scale, height: natural.h * scale, objectFit: 'contain' }
  }

  return (
    <div className="absolute inset-0 overflow-hidden">
      {fit === 'contain' && (
        <img
          src={src}
          alt=""
          aria-hidden
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ filter: 'blur(48px) brightness(0.55) saturate(1.2)', transform: 'scale(1.15)' }}
        />
      )}
      <div className="absolute inset-0 flex items-center justify-center">
        <img
          src={src}
          alt=""
          decoding="async"
          draggable={false}
          onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={{ ...frameStyle, boxShadow: fit === 'contain' ? '0 20px 60px rgba(0,0,0,0.45)' : undefined }}
        />
      </div>
    </div>
  )
}

interface VideoProps {
  url: string
  fit: MediaFit
  loop: boolean
  paused: boolean
  restartToken: number
  muted: boolean
  // Thumbnails show a still frame and never play.
  still?: boolean
  onEnded?: () => void
}

export function VideoView({ url, fit, loop, paused, restartToken, muted, still, onEnded }: VideoProps) {
  const ref = useRef<HTMLVideoElement>(null)
  const lastRestart = useRef(restartToken)
  const [forcedMute, setForcedMute] = useState(false)

  useEffect(() => {
    const video = ref.current
    if (!video || still) return
    if (paused) {
      video.pause()
      return
    }
    video.play().catch(() => {
      // Autoplay with sound blocked (plain browser, no prior click in this
      // window) — fall back to muted playback rather than a frozen frame.
      if (!video.muted) {
        setForcedMute(true)
        video.muted = true
        video.play().catch(() => {})
      }
    })
  }, [paused, still, url])

  useEffect(() => {
    const video = ref.current
    if (!video || still || restartToken === lastRestart.current) return
    lastRestart.current = restartToken
    video.currentTime = 0
    video.play().catch(() => {})
  }, [restartToken, still])

  const src = resolveImageUrl(url) + (still ? '#t=0.5' : '')

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <video
        ref={ref}
        src={src}
        className="h-full w-full"
        style={{ objectFit: fit }}
        loop={loop && !still}
        muted={muted || forcedMute || still}
        playsInline
        preload={still ? 'metadata' : 'auto'}
        onEnded={onEnded}
      />
    </div>
  )
}
