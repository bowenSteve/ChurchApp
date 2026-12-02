import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { uploadWithProgress } from '../../lib/api'
import { formatBytes } from '../../lib/media'
import type { GalleryItemInput } from '../../types'
import MediaThumb from '../shared/MediaThumb'

type Media = GalleryItemInput['images'][number]

interface Props {
  media: Media[]
  onChange: (media: Media[]) => void
}

interface PendingUpload {
  id: string
  name: string
  size: number
  progress: number
  error?: string
}

const ACCEPT = 'image/*,video/*,.mkv,.mov,.m4v'

function reindex(items: Media[]): Media[] {
  return items.map((m, i) => ({ ...m, order_index: i }))
}

function SortableCard({
  item,
  index,
  onFit,
  onRemove,
}: {
  item: Media
  index: number
  onFit: (fit: Media['fit']) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.url })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="overflow-hidden rounded-[3px] border border-hairline bg-ink-900"
    >
      <div className="relative cursor-grab active:cursor-grabbing" {...attributes} {...listeners} title="Drag to reorder">
        <MediaThumb url={item.url} mediaType={item.media_type} className="aspect-video w-full" />
        <span className="absolute left-1 top-1 rounded-[2px] bg-black/70 px-1.5 font-mono text-[10px] leading-5 text-white">
          {index + 1}
        </span>
      </div>
      <div className="flex items-center gap-1 px-1.5 py-1.5">
        {(['contain', 'cover'] as const).map((fit) => (
          <button
            key={fit}
            type="button"
            className={`chip px-2 py-0.5 text-[11px] ${item.fit === fit ? 'chip-active' : ''}`}
            onClick={() => onFit(fit)}
            title={
              fit === 'contain'
                ? 'Show the whole picture (small images are never stretched blurry)'
                : 'Fill the screen edge to edge (crops the edges)'
            }
          >
            {fit === 'contain' ? 'Fit' : 'Fill'}
          </button>
        ))}
        <button type="button" className="link-btn link-danger ml-auto text-xs" onClick={onRemove}>
          Remove
        </button>
      </div>
    </div>
  )
}

export default function MediaEditor({ media, onChange }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<PendingUpload[]>([])
  const [dragOver, setDragOver] = useState(false)
  // Always append to the newest list, even when several uploads finish at
  // once (each callback would otherwise close over a stale `media`).
  const mediaRef = useRef(media)
  mediaRef.current = media

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  function uploadFiles(files: File[]) {
    for (const file of files) {
      const id = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`
      setPending((p) => [...p, { id, name: file.name, size: file.size, progress: 0 }])
      uploadWithProgress('/api/uploads', file, (progress) =>
        setPending((p) => p.map((u) => (u.id === id ? { ...u, progress } : u))),
      )
        .then((result) => {
          onChange(
            reindex([
              ...mediaRef.current,
              { order_index: 0, url: result.url, media_type: result.media_type, fit: 'contain' },
            ]),
          )
          setPending((p) => p.filter((u) => u.id !== id))
        })
        .catch((err: Error) => setPending((p) => p.map((u) => (u.id === id ? { ...u, error: err.message } : u))))
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = media.findIndex((m) => m.url === active.id)
    const to = media.findIndex((m) => m.url === over.id)
    if (from === -1 || to === -1) return
    onChange(reindex(arrayMove(media, from, to)))
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setDragOver(true)
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          uploadFiles(Array.from(e.dataTransfer.files))
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[3px] border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragOver ? 'border-brass bg-brass/10' : 'border-hairline hover:border-paper-faint'
        }`}
      >
        <span className="text-sm text-paper">Drop images or videos here, or click to choose</span>
        <span className="text-xs text-paper-faint">
          JPG, PNG, WebP, GIF, AVIF · MP4, WebM, MOV — any size, any resolution
        </span>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          uploadFiles(files)
        }}
      />

      {pending.length > 0 && (
        <ul className="space-y-1.5">
          {pending.map((u) => (
            <li key={u.id} className="text-xs">
              <div className="flex justify-between gap-3 text-paper-dim">
                <span className="truncate">{u.name}</span>
                <span className="shrink-0 font-mono">
                  {u.error ? (
                    <button
                      type="button"
                      className="link-btn link-danger"
                      onClick={() => setPending((p) => p.filter((x) => x.id !== u.id))}
                    >
                      {u.error} ✕
                    </button>
                  ) : (
                    `${Math.round(u.progress * 100)}% of ${formatBytes(u.size)}`
                  )}
                </span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded bg-ink-800">
                <div
                  className={`h-full transition-[width] ${u.error ? 'bg-error' : 'bg-brass'}`}
                  style={{ width: `${Math.max(u.progress * 100, u.error ? 100 : 2)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {media.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={media.map((m) => m.url)} strategy={rectSortingStrategy}>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
              {media.map((item, index) => (
                <SortableCard
                  key={item.url}
                  item={item}
                  index={index}
                  onFit={(fit) => onChange(media.map((m) => (m.url === item.url ? { ...m, fit } : m)))}
                  onRemove={() => onChange(reindex(media.filter((m) => m.url !== item.url)))}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  )
}
