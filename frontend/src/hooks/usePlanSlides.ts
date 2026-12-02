import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { SlideContent } from '../types'

/** Every slide of every part of a plan, keyed by item id — exactly what the
 *  display will step through (same server-side pagination). */
export function usePlanSlides(planId: number | null | undefined) {
  return useQuery({
    // Under the 'mass-plans' prefix so every plan edit refreshes it too.
    queryKey: ['mass-plans', 'slides', planId],
    queryFn: () => api.get<Record<string, SlideContent[]>>(`/api/mass-plans/${planId}/slides`),
    enabled: planId != null,
  })
}
