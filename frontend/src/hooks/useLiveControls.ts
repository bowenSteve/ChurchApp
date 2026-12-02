import { useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { BlankMode, LiveState } from '../types'

export const liveApi = {
  goLive: (input: { mass_plan_id: number; item_id: number; verse_index?: number }) =>
    api.post<LiveState>('/api/live/go-live', input),
  next: () => api.post<LiveState>('/api/live/next-verse'),
  prev: () => api.post<LiveState>('/api/live/prev-verse'),
  nextItem: () => api.post<LiveState>('/api/live/next-item'),
  prevItem: () => api.post<LiveState>('/api/live/prev-item'),
  blank: (blank: boolean, mode: BlankMode = 'black') => api.post<LiveState>('/api/live/blank', { blank, mode }),
  chorus: () => api.post<LiveState>('/api/live/chorus'),
  clear: () => api.post<LiveState>('/api/live/clear'),
  media: (action: 'play' | 'pause' | 'toggle' | 'restart') => api.post<LiveState>('/api/live/media', { action }),
  displayInfo: (width: number, height: number) => api.post<LiveState>('/api/live/display-info', { width, height }),
  mediaEnded: (item_id: number, verse_index: number) =>
    api.post<LiveState>('/api/live/media-ended', { item_id, verse_index }),
}

export function useGoLive() {
  return useMutation({ mutationFn: liveApi.goLive })
}

export function useNextVerse() {
  return useMutation({ mutationFn: liveApi.next })
}

export function usePrevVerse() {
  return useMutation({ mutationFn: liveApi.prev })
}

export function useNextItem() {
  return useMutation({ mutationFn: liveApi.nextItem })
}

export function usePrevItem() {
  return useMutation({ mutationFn: liveApi.prevItem })
}

export function useSetBlank() {
  return useMutation({
    mutationFn: (input: boolean | { blank: boolean; mode?: BlankMode }) =>
      typeof input === 'boolean' ? liveApi.blank(input) : liveApi.blank(input.blank, input.mode),
  })
}
