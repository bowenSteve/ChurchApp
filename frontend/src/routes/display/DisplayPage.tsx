import { useEffect, useMemo, useRef, useState } from 'react'
import Stage, { STAGE_HEIGHT, stageWidthFor } from '../../components/stage/Stage'
import { useLiveState } from '../../context/LiveStateProvider'
import { liveApi } from '../../hooks/useLiveControls'
import { usePlanOutline } from '../../hooks/usePlanOutline'
import { resolveImageUrl } from '../../lib/api'

const IDLE_MS = 2500

function useWindowSize() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

export default function DisplayPage() {
  const { liveState, settings, connected } = useLiveState()
  const { w, h } = useWindowSize()
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement))
  const [active, setActive] = useState(true)
  const armedFirstInteraction = useRef(false)

  const stageWidth = stageWidthFor(w, h)
  const scale = Math.min(w / stageWidth, h / STAGE_HEIGHT)

  useEffect(() => {
    document.title = 'Mass Display — Projector'
  }, [])

  // Tell the server our real size, so operator previews and thumbnails use
  // this screen's exact aspect ratio (16:9, 16:10, 4:3…).
  useEffect(() => {
    if (!connected) return
    const timer = setTimeout(() => {
      liveApi.displayInfo(w, h).catch(() => {})
    }, 300)
    return () => clearTimeout(timer)
  }, [w, h, connected])

  // Hide the cursor and the fullscreen hint when the mouse is idle — nothing
  // but the slide should ever be visible to the congregation.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const wake = () => {
      setActive(true)
      clearTimeout(timer)
      timer = setTimeout(() => setActive(false), IDLE_MS)
    }
    wake()
    window.addEventListener('mousemove', wake)
    window.addEventListener('pointerdown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('mousemove', wake)
      window.removeEventListener('pointerdown', wake)
    }
  }, [])

  function enterFullscreen() {
    document.documentElement.requestFullscreen().catch(() => {
      // Browser blocked it — the manual button stays available.
    })
  }

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // Browsers only allow fullscreen as the direct result of a click/keypress
  // in this window, so "automatic" means: on the first interaction.
  useEffect(() => {
    if (!settings?.auto_fullscreen || armedFirstInteraction.current) return
    armedFirstInteraction.current = true
    enterFullscreen()
    function onFirstInteraction() {
      if (!document.fullscreenElement) enterFullscreen()
      window.removeEventListener('pointerdown', onFirstInteraction)
      window.removeEventListener('keydown', onFirstInteraction)
    }
    window.addEventListener('pointerdown', onFirstInteraction)
    window.addEventListener('keydown', onFirstInteraction)
    return () => {
      window.removeEventListener('pointerdown', onFirstInteraction)
      window.removeEventListener('keydown', onFirstInteraction)
    }
  }, [settings])

  // Warm the browser cache with the images of the live part and the next
  // one, so even a 20 MB photo appears instantly when it goes live.
  const { outline } = usePlanOutline(liveState?.mass_plan_id)
  const preloadUrls = useMemo(() => {
    if (liveState?.item_id == null) return []
    const at = outline.findIndex((e) => e.item.id === liveState.item_id)
    if (at === -1) return []
    return outline
      .slice(at, at + 2)
      .flatMap((e) => e.slides)
      .filter((s) => s.media_type === 'image' && s.media_url)
      .map((s) => resolveImageUrl(s.media_url!))
  }, [outline, liveState?.item_id])

  useEffect(() => {
    const images = preloadUrls.map((url) => {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      return img
    })
    // Holding the Image objects until the next change keeps them cached.
    return () => void images
  }, [preloadUrls])

  const slideKey = liveState ? `${liveState.item_id}:${liveState.slide?.index ?? 0}` : 'none'

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-black"
      style={{ cursor: active ? 'default' : 'none' }}
    >
      <div
        className="absolute"
        style={{
          left: (w - stageWidth * scale) / 2,
          top: (h - STAGE_HEIGHT * scale) / 2,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <Stage
          variant="display"
          width={stageWidth}
          slide={liveState?.item_id != null ? (liveState.slide ?? null) : null}
          settings={settings}
          theme={liveState?.theme}
          isBlank={liveState?.is_blank}
          blankMode={liveState?.blank_mode}
          mediaPaused={liveState?.media_paused}
          mediaRestartToken={liveState?.media_restart_token}
          slideKey={slideKey}
          onVideoEnded={() => {
            if (liveState?.item_id != null) {
              liveApi.mediaEnded(liveState.item_id, liveState.verse_index).catch(() => {})
            }
          }}
        />
      </div>

      {!isFullscreen && active && (
        <button
          className="btn btn-neutral absolute bottom-4 right-4 opacity-90"
          onClick={enterFullscreen}
        >
          Enter fullscreen
        </button>
      )}
      {/* Deliberately subtle: the congregation shouldn't see an error banner.
          The last slide stays up while it reconnects. */}
      {!connected && (
        <div
          className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-error"
          style={{ opacity: active ? 1 : 0.35 }}
          title="Disconnected from the console — reconnecting…"
        />
      )}
    </div>
  )
}
