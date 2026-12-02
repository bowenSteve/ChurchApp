import { useMemo } from 'react'
import type { LiveState, MassPlanItem, SlideContent } from '../types'
import { useMassPlan } from './useMassPlans'
import { usePlanSlides } from './usePlanSlides'

export interface OutlineEntry {
  item: MassPlanItem
  slides: SlideContent[]
}

/** A plan's parts in running order, each with the exact slides the display
 *  will show. (The slides endpoint is keyed by item id, and JS objects sort
 *  numeric keys — so order always comes from the plan, never the object.) */
export function usePlanOutline(planId: number | null | undefined) {
  const { data: plan } = useMassPlan(planId ?? null)
  const { data: slidesById } = usePlanSlides(planId)

  const outline = useMemo<OutlineEntry[]>(() => {
    if (!plan) return []
    return [...plan.items]
      .sort((a, b) => a.order_index - b.order_index)
      .map((item) => ({ item, slides: slidesById?.[String(item.id)] ?? [] }))
  }, [plan, slidesById])

  return { plan, outline, loaded: !!plan && !!slidesById }
}

export interface SlidePointer {
  entry: OutlineEntry
  slide: SlideContent | null
  verseIndex: number
}

/** What pressing "Next" will show — mirrors the server's flow rule: past
 *  the last slide of a part it continues into the next part. */
export function nextAfter(outline: OutlineEntry[], live: LiveState | null): SlidePointer | null {
  if (!live || live.item_id == null) return null
  const at = outline.findIndex((e) => e.item.id === live.item_id)
  if (at === -1) return null
  const current = outline[at]
  // Mirrors the server: after the Chorus button, Next finishes the chorus
  // and then resumes after the interrupted stanza (skipping a written-out
  // chorus right there).
  const here = current.slides[live.verse_index]
  if (live.return_index != null && here?.kind === 'chorus' && here.sub_index + 1 >= here.sub_total) {
    let target = live.return_index + 1
    while (target < current.slides.length && current.slides[target].kind === 'chorus') target += 1
    if (target < current.slides.length) return { entry: current, slide: current.slides[target], verseIndex: target }
    const following = outline[at + 1]
    return following ? { entry: following, slide: following.slides[0] ?? null, verseIndex: 0 } : null
  }
  if (live.verse_index + 1 < current.slides.length) {
    return { entry: current, slide: current.slides[live.verse_index + 1], verseIndex: live.verse_index + 1 }
  }
  const following = outline[at + 1]
  if (!following) return null
  return { entry: following, slide: following.slides[0] ?? null, verseIndex: 0 }
}

export function hasChorus(entry: OutlineEntry | undefined): boolean {
  return !!entry?.slides.some((s) => s.kind === 'chorus')
}

export function itemTitle(item: MassPlanItem): string {
  if (item.content_type === 'song') return item.song?.title ?? 'No song chosen'
  if (item.content_type === 'text') return item.text_item?.title ?? (item.text_content ? 'Custom text' : 'No text yet')
  if (item.content_type === 'gallery') return item.gallery_item?.title ?? 'No media chosen'
  return 'Blank'
}
