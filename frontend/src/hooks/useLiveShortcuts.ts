import { useEffect, useRef } from 'react'
import { useLiveState } from '../context/LiveStateProvider'
import { liveApi } from './useLiveControls'

export interface Shortcut {
  keys: string[]
  label: string
}

export const SHORTCUTS: Shortcut[] = [
  { keys: ['→', 'Space', 'Page Down'], label: 'Next slide (continues into the next part)' },
  { keys: ['←', 'Page Up'], label: 'Previous slide' },
  { keys: ['↓'], label: 'Next part' },
  { keys: ['↑'], label: 'Previous part' },
  { keys: ['1–9'], label: 'Jump to slide n of the current part' },
  { keys: ['B', '.'], label: 'Black screen (toggle)' },
  { keys: ['C'], label: 'Chorus now — then Next continues with the following verse' },
  { keys: ['X'], label: 'Clear words, keep background (toggle)' },
  { keys: ['L'], label: 'Show logo (toggle)' },
  { keys: ['Esc'], label: 'Back to the slide (un-blank)' },
  { keys: ['K', 'P'], label: 'Play / pause video' },
  { keys: ['R'], label: 'Restart video' },
  { keys: ['?'], label: 'Show these shortcuts' },
]

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

/** Console-wide keyboard control. Presentation clickers send Page Up/Down
 *  (and sometimes "." for black screen), so a cheap wireless clicker drives
 *  the whole Mass. Ignored while typing in any field. */
export function useLiveShortcuts(onHelp: () => void) {
  const { liveState } = useLiveState()
  const stateRef = useRef(liveState)
  stateRef.current = liveState
  const helpRef = useRef(onHelp)
  helpRef.current = onHelp

  useEffect(() => {
    function toggleBlank(mode: 'black' | 'clear' | 'logo') {
      const s = stateRef.current
      const on = s?.is_blank && s.blank_mode === mode
      liveApi.blank(!on, mode).catch(() => {})
    }

    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      // A focused button would also "click" on Space/Enter — let shortcuts win.
      const s = stateRef.current
      const run = (fn: () => Promise<unknown>) => {
        e.preventDefault()
        fn().catch(() => {})
      }
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case ' ':
          return run(liveApi.next)
        case 'ArrowLeft':
        case 'PageUp':
          return run(liveApi.prev)
        case 'ArrowDown':
          return run(liveApi.nextItem)
        case 'ArrowUp':
          return run(liveApi.prevItem)
        case 'b':
        case 'B':
        case '.':
          e.preventDefault()
          return toggleBlank('black')
        case 'c':
        case 'C':
          return run(liveApi.chorus)
        case 'x':
        case 'X':
          e.preventDefault()
          return toggleBlank('clear')
        case 'l':
        case 'L':
          e.preventDefault()
          return toggleBlank('logo')
        case 'Escape':
          if (s?.is_blank) return run(() => liveApi.blank(false))
          return
        case 'k':
        case 'K':
        case 'p':
        case 'P':
          return run(() => liveApi.media('toggle'))
        case 'r':
        case 'R':
          return run(() => liveApi.media('restart'))
        case '?':
          e.preventDefault()
          return helpRef.current()
      }
      if (/^[1-9]$/.test(e.key) && s?.mass_plan_id != null && s.item_id != null) {
        const index = Number(e.key) - 1
        if (s.slide && index < s.slide.total) {
          run(() => liveApi.goLive({ mass_plan_id: s.mass_plan_id!, item_id: s.item_id!, verse_index: index }))
        }
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
