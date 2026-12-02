import { useEffect, useLayoutEffect, useState } from 'react'
import { ensureFontLoaded } from '../../lib/fonts'
import { parseFormattedText } from '../../lib/richText'
import { clearFitCache, fitText, type FitResult } from '../../lib/textFit'
import type { LineBreakMode } from '../../types'

export interface TextStyleOptions {
  fontFamily: string
  fontWeight: number
  lineHeight: number
  uppercase: boolean
  align: 'left' | 'center' | 'right'
  color: string
  shadow: boolean
  minSize: number
  maxSize: number
  mode: LineBreakMode
}

interface Props extends TextStyleOptions {
  text: string
  boxWidth: number
  boxHeight: number
}

function fontReady(fontFamily: string, weight: number): boolean {
  try {
    const primary = fontFamily.split(',')[0].trim()
    return document.fonts.check(`${weight} 64px ${primary}`)
  } catch {
    return true
  }
}

// Bumped whenever any web font finishes loading, so every fitted text block
// re-measures with real glyph widths instead of a fallback font's.
let fontEpoch = 0
const epochListeners = new Set<() => void>()
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.addEventListener('loadingdone', () => {
    fontEpoch += 1
    clearFitCache()
    epochListeners.forEach((fn) => fn())
  })
}

function useFontEpoch(): number {
  const [epoch, setEpoch] = useState(fontEpoch)
  useEffect(() => {
    const fn = () => setEpoch(fontEpoch)
    epochListeners.add(fn)
    return () => {
      epochListeners.delete(fn)
    }
  }, [])
  return epoch
}

export default function FittedText(props: Props) {
  const { text, fontFamily, fontWeight, lineHeight, uppercase, boxWidth, boxHeight, minSize, maxSize, mode } =
    props
  const epoch = useFontEpoch()
  const [fit, setFit] = useState<FitResult | null>(null)
  const [loaded, setLoaded] = useState(() => fontReady(fontFamily, fontWeight))

  useEffect(() => {
    if (fontReady(fontFamily, fontWeight)) {
      setLoaded(true)
      return
    }
    setLoaded(false)
    let cancelled = false
    ensureFontLoaded(fontFamily, fontWeight).then(() => {
      if (!cancelled) {
        clearFitCache()
        setLoaded(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [fontFamily, fontWeight])

  useLayoutEffect(() => {
    if (!loaded || boxWidth <= 0 || boxHeight <= 0) return
    setFit(
      fitText({
        text,
        fontFamily,
        fontWeight,
        lineHeight,
        uppercase,
        boxWidth,
        boxHeight,
        minSize: Math.min(minSize, maxSize),
        maxSize: Math.max(minSize, maxSize),
        mode,
      }),
    )
  }, [loaded, epoch, text, fontFamily, fontWeight, lineHeight, uppercase, boxWidth, boxHeight, minSize, maxSize, mode])

  const style: React.CSSProperties = {
    fontFamily,
    fontWeight,
    lineHeight,
    fontSize: fit ? `${fit.fontSize}px` : `${maxSize}px`,
    textAlign: props.align,
    color: props.color,
    textTransform: uppercase ? 'uppercase' : 'none',
    whiteSpace: fit?.preserveBreaks ? 'pre-line' : 'normal',
    textWrapStyle: 'balance',
    overflowWrap: 'break-word',
    width: '100%',
    textShadow: props.shadow
      ? '0 0.03em 0.08em rgba(0,0,0,0.85), 0 0.05em 0.35em rgba(0,0,0,0.55)'
      : undefined,
    // Hidden until measured, so the screen never flashes text at the wrong size.
    visibility: fit ? 'visible' : 'hidden',
  }

  return (
    <div style={style} data-fit-size={fit?.fontSize} data-fit-below-min={fit?.belowMinimum ? '1' : undefined}>
      {parseFormattedText(fit ? fit.text : text)}
    </div>
  )
}
