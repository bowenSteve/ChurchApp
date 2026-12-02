import { useRef, useState } from 'react'
import { uploadWithProgress } from '../../lib/api'
import { isVideoUrl } from '../../lib/media'
import MediaThumb from './MediaThumb'

interface Props {
  value: string | null
  onChange: (url: string | null) => void
  accept?: string
  hint?: string
}

/** Pick/replace/remove a single uploaded image or video. */
export default function UploadField({ value, onChange, accept = 'image/*,video/*', hint }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  function upload(file: File) {
    setError(null)
    setProgress(0)
    uploadWithProgress('/api/uploads', file, setProgress)
      .then((r) => onChange(r.url))
      .catch((e: Error) => setError(e.message))
      .finally(() => setProgress(null))
  }

  return (
    <div className="flex items-center gap-3">
      {value ? (
        <MediaThumb url={value} mediaType={isVideoUrl(value) ? 'video' : 'image'} className="h-14 w-24 shrink-0 rounded-[2px] border border-hairline" />
      ) : (
        <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-[2px] border border-dashed border-hairline text-[11px] text-paper-faint">
          None
        </div>
      )}
      <div className="min-w-0 space-y-1">
        <div className="flex gap-2">
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => inputRef.current?.click()} disabled={progress != null}>
            {progress != null ? `Uploading ${Math.round(progress * 100)}%` : value ? 'Replace…' : 'Upload…'}
          </button>
          {value && (
            <button type="button" className="link-btn link-danger text-xs" onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </div>
        {hint && !error && <p className="text-[11px] text-paper-faint">{hint}</p>}
        {error && <p className="text-[11px] text-error">{error}</p>}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) upload(file)
        }}
      />
    </div>
  )
}
