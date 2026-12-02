import { useState } from 'react'
import { useCreateMassPart } from '../../hooks/useMassParts'
import type { GalleryItem, GalleryItemInput } from '../../types'
import CategorySelect from './CategorySelect'
import MediaEditor from './MediaEditor'

interface Props {
  initial?: GalleryItem
  categories: string[]
  onSubmit: (input: GalleryItemInput) => void
  onCancel: () => void
}

export default function GalleryForm({ initial, categories, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [autoslideSeconds, setAutoslideSeconds] = useState(initial?.autoslide_seconds ?? 8)
  const [autoAdvance, setAutoAdvance] = useState(initial ? initial.autoslide_seconds != null : true)
  const [videoLoop, setVideoLoop] = useState(initial?.video_loop ?? false)
  const [images, setImages] = useState<GalleryItemInput['images']>(
    initial?.images.map((img) => ({
      order_index: img.order_index,
      url: img.url,
      media_type: img.media_type ?? 'image',
      fit: img.fit ?? 'contain',
    })) ?? [],
  )
  const hasVideo = images.some((m) => m.media_type === 'video')
  const createMassPart = useCreateMassPart()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || images.length === 0) return
    const finalCategory = category.trim() || 'Uncategorized'
    if (!categories.includes(finalCategory)) {
      createMassPart.mutate({ name: finalCategory })
    }
    onSubmit({
      title: title.trim(),
      category: finalCategory,
      autoslide_seconds: images.length > 1 && autoAdvance ? autoslideSeconds : null,
      video_loop: videoLoop,
      images,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="panel space-y-4 p-4">
      <div className="flex gap-3">
        <input
          className="field flex-1"
          placeholder="Title (e.g. Parish Picnic 2026, Advent loop)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <CategorySelect categories={categories} value={category} onChange={setCategory} />
      </div>

      <MediaEditor media={images} onChange={setImages} />

      {(images.length > 1 || hasVideo) && (
        <div className="space-y-2 rounded-[3px] border border-hairline p-3">
          {images.length > 1 && (
            <label className="flex flex-wrap items-center gap-2 text-sm text-paper-dim">
              <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} />
              Advance automatically — each image stays up for
              <input
                type="number"
                min={1}
                className="field w-16 py-1"
                value={autoslideSeconds}
                disabled={!autoAdvance}
                onChange={(e) => setAutoslideSeconds(Math.max(1, Number(e.target.value)))}
              />
              seconds{hasVideo ? '; videos move on when they finish' : ''}
            </label>
          )}
          {hasVideo && (
            <label className="flex items-center gap-2 text-sm text-paper-dim">
              <input type="checkbox" checked={videoLoop} onChange={(e) => setVideoLoop(e.target.checked)} />
              Loop videos (for background/ambient loops — otherwise they play once and hold the last frame)
            </label>
          )}
        </div>
      )}

      {images.length === 0 && <p className="text-xs text-paper-faint">Add at least one image or video before saving.</p>}

      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={images.length === 0}>
          Save
        </button>
        <button type="button" className="btn btn-neutral" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
