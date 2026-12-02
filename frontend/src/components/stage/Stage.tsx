import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { resolveImageUrl } from '../../lib/api'
import { isVideoUrl } from '../../lib/media'
import type { BlankMode, Settings, SlideContent, Theme } from '../../types'
import FittedText from './FittedText'
import { ImageView, VideoView } from './MediaView'

/** Every screen renders onto this virtual canvas height and is scaled to
 *  fit, so sizes in Settings mean the same thing on any resolution. */
export const STAGE_HEIGHT = 1080

export function stageWidthFor(displayWidth: number | undefined, displayHeight: number | undefined): number {
  if (!displayWidth || !displayHeight) return 1920
  const aspect = Math.min(Math.max(displayWidth / displayHeight, 1), 3.6)
  return Math.round(STAGE_HEIGHT * aspect)
}

export const DEFAULT_STAGE_SETTINGS: Settings = {
  id: 1,
  font_family: "'EB Garamond Variable', Georgia, serif",
  font_size_px: 48,
  text_align: 'center',
  text_color: '#FFFFFF',
  background_color: '#000000',
  background_image_url: null,
  auto_fullscreen: true,
  min_font_size_px: 48,
  max_font_size_px: 104,
  line_height_pct: 130,
  line_break_mode: 'auto',
  max_chars_per_slide: 420,
  text_shadow: true,
  font_weight: 400,
  uppercase: false,
  safe_margin_pct: 6,
  overlay_opacity_pct: 35,
  transition: 'fade',
  transition_ms: 450,
  show_footer: false,
  logo_url: null,
  updated_at: '',
}

export type StageVariant = 'display' | 'preview' | 'thumb'

export interface StageProps {
  slide: SlideContent | null
  settings: Settings | null
  theme?: Theme | null
  isBlank?: boolean
  blankMode?: BlankMode
  width?: number
  variant: StageVariant
  mediaPaused?: boolean
  mediaRestartToken?: number
  /** Changes whenever a different slide goes live — drives the crossfade. */
  slideKey?: string
  onVideoEnded?: () => void
}

// ---------------------------------------------------------------- backdrop

function Backdrop({ url, color, overlay, variant }: { url: string | null; color: string; overlay: number; variant: StageVariant }) {
  return (
    <div className="absolute inset-0" style={{ backgroundColor: color }}>
      {url &&
        (isVideoUrl(url) ? (
          variant === 'thumb' ? (
            <video src={resolveImageUrl(url) + '#t=0.5'} muted preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <video src={resolveImageUrl(url)} autoPlay loop muted playsInline className="absolute inset-0 h-full w-full object-cover" />
          )
        ) : (
          <img src={resolveImageUrl(url)} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        ))}
      {url && overlay > 0 && <div className="absolute inset-0" style={{ backgroundColor: `rgba(0,0,0,${overlay / 100})` }} />}
    </div>
  )
}

// ---------------------------------------------------------------- crossfade

interface Layer {
  key: string
  node: ReactNode
}

/** Fades the outgoing slide out, then the incoming one in, over the steady
 *  background. */
function Crossfade({ layerKey, durationMs, children }: { layerKey: string; durationMs: number; children: ReactNode }) {
  const [currentKey, setCurrentKey] = useState(layerKey)
  const [outgoing, setOutgoing] = useState<Layer | null>(null)
  // Last *committed* content, so the outgoing layer is exactly what was on
  // screen — not whatever this render would draw.
  const committed = useRef<ReactNode>(children)

  if (currentKey !== layerKey) {
    // "Adjusting state on prop change" pattern: safe under StrictMode's
    // double render since both passes see the same state.
    setCurrentKey(layerKey)
    setOutgoing(durationMs > 0 ? { key: currentKey, node: committed.current } : null)
  }

  useEffect(() => {
    committed.current = children
  })

  const half = Math.round(durationMs / 2)

  useEffect(() => {
    if (!outgoing) return
    const timer = setTimeout(() => setOutgoing(null), durationMs + 60)
    return () => clearTimeout(timer)
  }, [outgoing, durationMs])

  return (
    <>
      {/* Out first, then in — never two sets of words on screen at once
          (overlapping lyrics are unreadable). The background lives outside
          this component, so it stays steady through the change. */}
      {outgoing && (
        <div
          key={`out-${outgoing.key}`}
          className="absolute inset-0"
          style={{ animation: `stage-fade-out ${half}ms ease-in both` }}
        >
          {outgoing.node}
        </div>
      )}
      <div
        key={`in-${layerKey}`}
        className="absolute inset-0"
        style={outgoing ? { animation: `stage-fade-in ${half}ms ease-out ${half}ms both` } : undefined}
      >
        {children}
      </div>
    </>
  )
}

// ---------------------------------------------------------------- stage

export default function Stage(props: StageProps) {
  const settings = props.settings ?? DEFAULT_STAGE_SETTINGS
  const width = props.width ?? 1920
  const height = STAGE_HEIGHT
  const { slide, theme, variant } = props
  const isBlank = props.isBlank ?? false
  const blankMode = props.blankMode ?? 'black'

  const bgColor = theme?.background_color ?? settings.background_color
  const bgUrl = theme?.background_url ?? settings.background_image_url
  const textColor = theme?.text_color ?? settings.text_color

  const margin = Math.round((Math.min(width, height) * settings.safe_margin_pct) / 100)
  const footerSpace = settings.show_footer ? 64 : 0
  const boxWidth = width - margin * 2
  const boxHeight = height - margin * 2 - footerSpace

  const hasMedia = !!slide?.media_url
  const hasText = !!slide?.text?.trim()

  let content: ReactNode = null
  let contentKey = 'empty'

  if (isBlank && blankMode === 'black') {
    contentKey = 'black'
    content = <div className="absolute inset-0 bg-black" />
  } else if (isBlank && blankMode === 'logo') {
    contentKey = 'logo'
    content = settings.logo_url ? (
      <div className="absolute inset-0 flex items-center justify-center">
        <img
          src={resolveImageUrl(settings.logo_url)}
          alt=""
          style={{ maxWidth: '42%', maxHeight: '48%', objectFit: 'contain', filter: 'drop-shadow(0 12px 40px rgba(0,0,0,0.5))' }}
        />
      </div>
    ) : null
  } else if (isBlank) {
    contentKey = 'clear'
  } else if (hasMedia && slide?.media_url) {
    contentKey = `${props.slideKey ?? ''}|media|${slide.media_url}`
    content =
      slide.media_type === 'video' ? (
        <VideoView
          url={slide.media_url}
          fit={slide.media_fit ?? 'contain'}
          loop={slide.video_loop}
          paused={props.mediaPaused ?? false}
          restartToken={props.mediaRestartToken ?? 0}
          muted={variant !== 'display'}
          still={variant === 'thumb'}
          onEnded={props.onVideoEnded}
        />
      ) : (
        <ImageView url={slide.media_url} fit={slide.media_fit ?? 'contain'} stageWidth={width} stageHeight={height} />
      )
  } else if (hasText && slide) {
    contentKey = `${props.slideKey ?? ''}|text`
    content = (
      <>
        <div
          className="absolute flex items-center justify-center"
          style={{ left: margin, top: margin, width: boxWidth, height: boxHeight }}
        >
          <FittedText
            text={slide.text}
            boxWidth={boxWidth}
            boxHeight={boxHeight}
            fontFamily={slide.font_family ?? settings.font_family}
            fontWeight={settings.font_weight}
            lineHeight={settings.line_height_pct / 100}
            uppercase={settings.uppercase}
            align={settings.text_align}
            color={textColor}
            shadow={settings.text_shadow}
            minSize={settings.min_font_size_px}
            maxSize={settings.max_font_size_px}
            mode={settings.line_break_mode}
          />
        </div>
        {settings.show_footer && (
          <div
            className="absolute flex items-center justify-between gap-8"
            style={{
              left: margin,
              right: margin,
              bottom: Math.round(margin * 0.6),
              height: 40,
              color: textColor,
              opacity: 0.6,
              fontFamily: settings.font_family,
              fontSize: 26,
              letterSpacing: '0.04em',
              textShadow: settings.text_shadow ? '0 1px 6px rgba(0,0,0,0.8)' : undefined,
            }}
          >
            <span className="truncate">{slide.title ?? slide.part_name}</span>
            <span className="shrink-0 tabular-nums">
              {slide.label !== (slide.title ?? slide.part_name) ? slide.label : ''}
              {slide.total > 1 ? `  ${slide.index + 1}/${slide.total}` : ''}
            </span>
          </div>
        )}
      </>
    )
  }

  // Full-bleed media replaces the background; text and logos sit on it.
  const showBackdrop = !(isBlank && blankMode === 'black')
  const fadeMs = variant === 'thumb' || settings.transition === 'none' ? 0 : settings.transition_ms

  return (
    <div className="relative overflow-hidden" style={{ width, height, backgroundColor: '#000' }}>
      {showBackdrop && <Backdrop url={bgUrl} color={bgColor} overlay={settings.overlay_opacity_pct} variant={variant} />}
      {variant === 'thumb' ? (
        <div className="absolute inset-0">{content}</div>
      ) : (
        <Crossfade layerKey={contentKey} durationMs={fadeMs}>
          {content}
        </Crossfade>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- scaling

/** Renders the fixed-size stage scaled down (or up) to fill its container's
 *  width, preserving the display's aspect ratio. */
export function ScaledStage({ className, ...props }: StageProps & { className?: string }) {
  const width = props.width ?? 1920
  const outer = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)

  useLayoutEffect(() => {
    const el = outer.current
    if (!el) return
    const update = () => setScale(el.clientWidth / width)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [width])

  return (
    <div
      ref={outer}
      className={`relative w-full overflow-hidden ${className ?? ''}`}
      style={{ aspectRatio: `${width} / ${STAGE_HEIGHT}`, backgroundColor: '#000' }}
    >
      {scale > 0 && (
        <div style={{ position: 'absolute', left: 0, top: 0, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <Stage {...props} />
        </div>
      )}
    </div>
  )
}
