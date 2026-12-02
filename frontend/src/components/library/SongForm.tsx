import { useMemo, useState } from 'react'
import { useLiveState } from '../../context/LiveStateProvider'
import { isChorus, parseSong, withChorusRepeated } from '../../lib/songParse'
import { ScaledStage, stageWidthFor } from '../stage/Stage'
import { useCreateMassPart } from '../../hooks/useMassParts'
import type { Song, SongInput } from '../../types'
import CategorySelect from './CategorySelect'
import VerseEditor from './VerseEditor'

interface Props {
  initial?: Song
  categories: string[]
  onSubmit: (input: SongInput) => void
  onCancel: () => void
}

export default function SongForm({ initial, categories, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [verses, setVerses] = useState<SongInput['verses']>(
    initial?.verses.map((v) => ({
      order_index: v.order_index,
      label: v.label,
      content: v.content,
      font_family: v.font_family,
      kind: v.kind ?? 'verse',
    })) ?? [{ order_index: 0, label: 'Verse 1', content: '', font_family: null, kind: 'verse' }],
  )
  const createMassPart = useCreateMassPart()
  const { settings, liveState } = useLiveState()
  const [pasting, setPasting] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const stageWidth = stageWidthFor(liveState?.display_width, liveState?.display_height)

  const chorusCount = verses.filter(isChorus).length
  const verseCount = verses.length - chorusCount
  const canRepeatChorus = chorusCount === 1 && verseCount > 1
  const maxChars = settings?.max_chars_per_slide ?? 420

  const previews = useMemo(
    () =>
      verses
        .filter((v) => v.content.trim())
        .map((v, i) => ({
          verse: v,
          // Approximate — the server does the real split at sentence ends.
          splits: maxChars > 0 && v.content.length > maxChars * 1.2 ? Math.ceil(v.content.length / maxChars) : 1,
          slide: {
            label: v.label,
            text: v.content,
            index: i,
            total: verses.length,
            font_family: v.font_family,
            media_url: null,
            media_type: null,
            media_fit: null,
            video_loop: false,
            autoslide_seconds: null,
            part_name: '',
            title: title,
            sub_index: 0,
            sub_total: 1,
            kind: v.kind,
          },
        })),
    [verses, maxChars, title],
  )

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const finalCategory = category.trim() || 'Uncategorized'
    if (!categories.includes(finalCategory)) {
      createMassPart.mutate({ name: finalCategory })
    }
    onSubmit({ title: title.trim(), category: finalCategory, verses })
  }

  return (
    <form onSubmit={handleSubmit} className="panel space-y-4 p-4">
      <div className="flex gap-3">
        <input
          className="field flex-1"
          placeholder="Song title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <CategorySelect categories={categories} value={category} onChange={setCategory} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-neutral btn-sm" onClick={() => setPasting((v) => !v)}>
          {pasting ? 'Cancel paste' : 'Paste whole song…'}
        </button>
        {canRepeatChorus && (
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => setVerses(withChorusRepeated(verses))}>
            Repeat chorus after each verse
          </button>
        )}
        <span className="text-xs text-paper-faint">
          {verses.length} slide{verses.length === 1 ? '' : 's'}
          {chorusCount === 0
            ? ' · tip: mark the chorus (once) and the Live console gets a Chorus button'
            : ' · the Chorus button in the Live console can bring the chorus up between any verses'}
        </span>
      </div>

      {pasting && (
        <div className="space-y-2 rounded-[3px] border border-brass/50 bg-ink-950 p-3">
          <p className="text-xs text-paper-dim">
            Paste the full lyrics. Leave a blank line between verses. A line that just says{' '}
            <em>Chorus</em>, <em>Refrain</em> or <em>Kiitikio</em> labels the stanza under it; &ldquo;1.&rdquo; numbering
            becomes Verse 1.
          </p>
          <textarea
            className="field w-full font-mono text-sm"
            rows={10}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'1. Holy God, we praise thy name;\nLord of all, we bow before thee!\n\nChorus\nInfinite thy vast domain…'}
            autoFocus
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!pasteText.trim()}
            onClick={() => {
              const parsed = parseSong(pasteText)
              if (parsed.length === 0) return
              const hasContent = verses.some((v) => v.content.trim())
              if (hasContent && !confirm(`Replace the current ${verses.length} verse(s) with ${parsed.length} from the pasted text?`)) return
              setVerses(parsed)
              setPasting(false)
              setPasteText('')
            }}
          >
            Split into {parseSong(pasteText).length || ''} verses
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <VerseEditor verses={verses} onChange={setVerses} />
        {previews.length > 0 && (
          <div className="space-y-2 lg:sticky lg:top-28 lg:self-start">
            <div className="eyebrow">On screen</div>
            <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
              {previews.map((p, i) => (
                <div key={i}>
                  <ScaledStage variant="thumb" width={stageWidth} settings={settings} slide={p.slide} className="rounded-[2px] ring-1 ring-hairline" />
                  <div className="mt-0.5 flex justify-between text-[11px] text-paper-faint">
                    <span>{p.verse.label}</span>
                    {p.splits > 1 && <span className="text-brass">splits into ~{p.splits}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary">
          Save
        </button>
        <button type="button" className="btn btn-neutral" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
