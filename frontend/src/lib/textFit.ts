import type { LineBreakMode } from '../types'
import { normalizeForDisplay } from './richText'

/**
 * Text fitting for the display.
 *
 * Everything is measured on the virtual stage (1080 units tall), never on
 * the real screen, so a slide fits the same way in the operator's thumbnail,
 * the preview, the stage monitor and the projector.
 *
 * The goal is "as large as comfortably possible, never overflowing, never
 * absurd":
 *  - short text ("Alleluia!") stops at the configured maximum, instead of
 *    growing to fill the whole screen with one giant word;
 *  - long text shrinks only down to the configured minimum — the server has
 *    already split long passages into several slides, so the minimum is rarely
 *    reached. If it is, the text keeps shrinking rather than spill off screen;
 *  - typed line breaks (lyric lines) are kept when they still allow a size
 *    close to the reflowed one; otherwise the text reflows into a paragraph
 *    so a dozen short lines don't force a tiny font.
 */

export interface FitParams {
  text: string
  fontFamily: string
  fontWeight: number
  lineHeight: number // unitless multiplier, e.g. 1.3
  uppercase: boolean
  boxWidth: number
  boxHeight: number
  minSize: number
  maxSize: number
  mode: LineBreakMode
}

export interface FitResult {
  fontSize: number
  text: string
  preserveBreaks: boolean
  // True when even the minimum size couldn't fit, so we went below it.
  belowMinimum: boolean
}

// Never go below this, even to avoid overflow — at that point clipping a
// line is better than an unreadable smear.
const ABSOLUTE_FLOOR = 18
// Typed line breaks (lyric lines) help a congregation sing, so they're kept
// whenever every line fits on one screen line at a size that is
//  - comfortably above the configured minimum, and
//  - not drastically smaller than reflowing would allow.
const PRESERVE_MIN_RATIO = 0.62
const PRESERVE_OVER_MINIMUM = 1.2

let measurer: HTMLDivElement | null = null

function getMeasurer(): HTMLDivElement {
  if (measurer && document.body.contains(measurer)) return measurer
  measurer = document.createElement('div')
  measurer.setAttribute('aria-hidden', 'true')
  Object.assign(measurer.style, {
    position: 'absolute',
    left: '-100000px',
    top: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    overflowWrap: 'break-word',
    wordBreak: 'normal',
    contain: 'layout style',
  } satisfies Partial<CSSStyleDeclaration>)
  document.body.appendChild(measurer)
  return measurer
}

// Measuring needs the same markup the display renders: bold/italic spans
// are wider than plain text. Escape everything else.
function toMeasureHtml(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return escaped
    .replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>')
    .replace(/__(.+?)__/gs, '<u>$1</u>')
    .replace(/_(.+?)_/gs, '<em>$1</em>')
    .replace(/\*\*|__/g, '')
}

type Wrap = 'reflow' | 'preserve' | 'preserve-nowrap'

function largestFittingSize(p: FitParams, text: string, wrap: Wrap): number {
  const el = getMeasurer()
  el.style.width = `${p.boxWidth}px`
  el.style.fontFamily = p.fontFamily
  el.style.fontWeight = String(p.fontWeight)
  el.style.lineHeight = String(p.lineHeight)
  el.style.textTransform = p.uppercase ? 'uppercase' : 'none'
  // preserve-nowrap: every typed line must fit on one screen line — a lyric
  // line that wraps leaves an orphaned word underneath and reads badly.
  el.style.whiteSpace = wrap === 'reflow' ? 'normal' : wrap === 'preserve' ? 'pre-line' : 'pre'
  // text-wrap-style only — the text-wrap shorthand would reset the wrap mode
  // that white-space just set, silently re-enabling wrapping for 'pre'.
  el.style.setProperty('text-wrap-style', 'balance')
  el.innerHTML = toMeasureHtml(text)

  const fits = (size: number) => {
    el.style.fontSize = `${size}px`
    return el.scrollHeight <= p.boxHeight && el.scrollWidth <= p.boxWidth + 0.5
  }

  if (fits(p.maxSize)) return p.maxSize
  let low = ABSOLUTE_FLOOR
  let high = p.maxSize - 1
  let best = ABSOLUTE_FLOOR
  while (low <= high) {
    const mid = Math.floor((low + high) / 2)
    if (fits(mid)) {
      best = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return best
}

const cache = new Map<string, FitResult>()

export function fitText(p: FitParams): FitResult {
  const key = JSON.stringify(p)
  const cached = cache.get(key)
  if (cached) return cached

  const reflowed = normalizeForDisplay(p.text)
  const hasBreaks = /\n/.test(p.text.trim())

  let result: FitResult
  const reflowSize = () => largestFittingSize(p, reflowed, 'reflow')
  const preserveSize = () => largestFittingSize(p, p.text.trim(), 'preserve')
  const unwrappedSize = () => largestFittingSize(p, p.text.trim(), 'preserve-nowrap')

  if (!hasBreaks || p.mode === 'reflow') {
    const size = reflowSize()
    result = { fontSize: size, text: reflowed, preserveBreaks: false, belowMinimum: size < p.minSize }
  } else if (p.mode === 'preserve') {
    const size = preserveSize()
    result = { fontSize: size, text: p.text.trim(), preserveBreaks: true, belowMinimum: size < p.minSize }
  } else {
    const keep = unwrappedSize()
    const flow = reflowSize()
    const comfortable = Math.min(p.minSize * PRESERVE_OVER_MINIMUM, p.maxSize)
    if (keep >= flow * PRESERVE_MIN_RATIO && keep >= comfortable) {
      result = { fontSize: keep, text: p.text.trim(), preserveBreaks: true, belowMinimum: keep < p.minSize }
    } else {
      result = { fontSize: flow, text: reflowed, preserveBreaks: false, belowMinimum: flow < p.minSize }
    }
  }

  if (cache.size > 2000) cache.clear()
  cache.set(key, result)
  return result
}

export function clearFitCache() {
  cache.clear()
}
