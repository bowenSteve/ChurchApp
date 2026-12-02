import { useEffect, useMemo, useState, type ReactNode } from 'react'
import UpdateChecker from '../../components/settings/UpdateChecker'
import FontPicker from '../../components/shared/FontPicker'
import UploadField from '../../components/shared/UploadField'
import { DEFAULT_STAGE_SETTINGS, ScaledStage, stageWidthFor } from '../../components/stage/Stage'
import { useLiveState } from '../../context/LiveStateProvider'
import { useSettings, useUpdateSettings } from '../../hooks/useSettings'
import { api } from '../../lib/api'
import type { Settings, SlideContent } from '../../types'

// ---------------------------------------------------------------- samples

const SAMPLES: { id: string; label: string; text: string }[] = [
  { id: 'short', label: 'Short', text: 'Alleluia!' },
  {
    id: 'lyric',
    label: 'Hymn verse',
    text: 'Holy, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to thee;\nHoly, holy, holy! Merciful and mighty!\nGod in three persons, blessed Trinity!',
  },
  {
    id: 'response',
    label: 'Response',
    text: '**Lord, have mercy.**\n_Christ, have mercy._',
  },
  {
    id: 'reading',
    label: 'Long reading',
    text:
      'A reading from the holy Gospel according to John. In the beginning was the Word, and the Word was with God, and the Word was God. ' +
      'He was in the beginning with God. All things came to be through him, and without him nothing came to be. What came to be through him was life, ' +
      'and this life was the light of the human race; the light shines in the darkness, and the darkness has not overcome it. A man named John was sent from God. ' +
      'He came for testimony, to testify to the light, so that all might believe through him. He was not the light, but came to testify to the light. ' +
      'The true light, which enlightens everyone, was coming into the world. He was in the world, and the world came to be through him, but the world did not know him. ' +
      'He came to what was his own, but his own people did not accept him. But to those who did accept him he gave power to become children of God, ' +
      'to those who believe in his name, who were born not by natural generation nor by human choice nor by a man’s decision but of God.',
  },
]

function sampleSlide(text: string, index: number, total: number): SlideContent {
  return {
    label: 'Preview',
    text,
    index,
    total,
    font_family: null,
    media_url: null,
    media_type: null,
    media_fit: null,
    video_loop: false,
    autoslide_seconds: null,
    part_name: 'Gospel',
    title: 'Sample text',
    sub_index: index,
    sub_total: total,
  }
}

// ---------------------------------------------------------------- controls

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[170px_1fr] items-start gap-4 py-3">
      <div>
        <div className="text-sm text-paper">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] leading-snug text-paper-faint">{hint}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel px-5 py-2">
      <h3 className="eyebrow pt-3" style={{ color: 'var(--color-brass)' }}>
        {title}
      </h3>
      <div className="divide-y divide-hairline">{children}</div>
    </section>
  )
}

function Slider(props: { value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        className="range flex-1"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      <span className="w-16 text-right font-mono text-xs tabular-nums text-paper-dim">
        {props.format ? props.format(props.value) : `${props.value}${props.unit ?? ''}`}
      </span>
    </div>
  )
}

function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex gap-1">
      {props.options.map((o) => (
        <button key={o.value} type="button" className={`chip ${props.value === o.value ? 'chip-active' : ''}`} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-paper-dim">
      <input type="checkbox" className="h-4 w-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

function ColorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input type="color" className="h-8 w-12" value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="font-mono text-xs uppercase text-paper-faint">{value}</span>
    </div>
  )
}

// ---------------------------------------------------------------- page

type Form = Omit<Settings, 'id' | 'updated_at'>

function toForm(s: Settings): Form {
  const rest: Partial<Settings> = { ...s }
  delete rest.id
  delete rest.updated_at
  return rest as Form
}

export default function SettingsPage() {
  const { data: settings, isLoading } = useSettings()
  const updateSettings = useUpdateSettings()
  const { liveState } = useLiveState()
  const [form, setForm] = useState<Form | null>(null)
  const [sampleId, setSampleId] = useState('lyric')
  const [pages, setPages] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  useEffect(() => {
    if (settings && !form) setForm(toForm(settings))
  }, [settings, form])

  const sample = SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0]
  const maxChars = form?.max_chars_per_slide

  // Ask the server how the sample will be split, with the *unsaved* limit.
  useEffect(() => {
    if (maxChars == null) return
    let cancelled = false
    const timer = setTimeout(() => {
      api
        .post<string[]>('/api/live/paginate', { text: sample.text, max_chars: maxChars })
        .then((result) => {
          if (cancelled) return
          setPages(result)
          setPage((p) => Math.min(p, Math.max(result.length - 1, 0)))
        })
        .catch(() => setPages([sample.text]))
    }, 150)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [sample.text, maxChars])

  const dirty = useMemo(() => {
    if (!form || !settings) return false
    return JSON.stringify(form) !== JSON.stringify(toForm(settings))
  }, [form, settings])

  if (isLoading || !form || !settings) return <p className="text-paper-dim">Loading…</p>

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((prev) => (prev ? { ...prev, [key]: value } : prev))

  function save() {
    if (!form) return
    updateSettings.mutate(form, { onSuccess: () => setSavedAt(Date.now()) })
  }

  const previewSettings: Settings = { ...settings, ...form }
  const stageWidth = stageWidthFor(liveState?.display_width, liveState?.display_height)
  const shownPage = pages[page] ?? sample.text

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl">Display settings</h2>
          <p className="mt-1 text-sm text-paper-dim">
            Changes show in the preview immediately and reach the projector when you save.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="space-y-5">
          <Section title="Words">
            <Row label="Font">
              <FontPicker value={form.font_family} onChange={(v) => v && set('font_family', v)} allowDefault={false} wide />
            </Row>
            <Row label="Weight">
              <Segmented
                value={String(form.font_weight)}
                options={[
                  { value: '300', label: 'Light' },
                  { value: '400', label: 'Regular' },
                  { value: '500', label: 'Medium' },
                  { value: '600', label: 'Semibold' },
                  { value: '700', label: 'Bold' },
                ]}
                onChange={(v) => set('font_weight', Number(v))}
              />
            </Row>
            <Row label="Size range" hint="Short lines grow up to the largest size; long passages shrink no smaller than the smallest.">
              <div className="space-y-2">
                <div className="grid grid-cols-[56px_1fr] items-center gap-2 text-xs text-paper-faint">
                  Largest
                  <Slider value={form.max_font_size_px} min={40} max={300} unit="px" onChange={(v) => {
                    set('max_font_size_px', v)
                    if (v < form.min_font_size_px) set('min_font_size_px', v)
                  }} />
                  Smallest
                  <Slider value={form.min_font_size_px} min={20} max={200} unit="px" onChange={(v) => {
                    set('min_font_size_px', v)
                    if (v > form.max_font_size_px) set('max_font_size_px', v)
                  }} />
                </div>
                <p className="text-[11px] text-paper-faint">Measured on a 1080-line screen; scales with the projector’s real resolution.</p>
              </div>
            </Row>
            <Row label="Line spacing">
              <Slider value={form.line_height_pct} min={100} max={200} step={5} format={(v) => (v / 100).toFixed(2)} onChange={(v) => set('line_height_pct', v)} />
            </Row>
            <Row label="Line breaks" hint="Auto keeps each typed lyric line on its own line when it fits comfortably, and reflows otherwise.">
              <Segmented
                value={form.line_break_mode}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'preserve', label: 'Always keep' },
                  { value: 'reflow', label: 'Always reflow' },
                ]}
                onChange={(v) => set('line_break_mode', v)}
              />
            </Row>
            <Row label="Alignment">
              <Segmented
                value={form.text_align}
                options={[
                  { value: 'left', label: 'Left' },
                  { value: 'center', label: 'Centre' },
                  { value: 'right', label: 'Right' },
                ]}
                onChange={(v) => set('text_align', v)}
              />
            </Row>
            <Row label="Colour">
              <ColorInput value={form.text_color} onChange={(v) => set('text_color', v)} />
            </Row>
            <Row label="Style">
              <div className="space-y-1.5">
                <Toggle checked={form.text_shadow} onChange={(v) => set('text_shadow', v)} label="Soft shadow — keeps words legible over photos" />
                <Toggle checked={form.uppercase} onChange={(v) => set('uppercase', v)} label="ALL CAPITALS" />
              </div>
            </Row>
          </Section>

          <Section title="Slides">
            <Row label="Split long texts" hint="Readings longer than this become several evenly sized slides, split at sentence ends.">
              <div className="space-y-1.5">
                <Toggle
                  checked={form.max_chars_per_slide > 0}
                  onChange={(v) => set('max_chars_per_slide', v ? 420 : 0)}
                  label="Split automatically"
                />
                {form.max_chars_per_slide > 0 && (
                  <Slider value={form.max_chars_per_slide} min={120} max={1200} step={20} format={(v) => `${v} ch`} onChange={(v) => set('max_chars_per_slide', v)} />
                )}
              </div>
            </Row>
            <Row label="Margin" hint="Keeps words clear of projector edges that get cropped.">
              <Slider value={form.safe_margin_pct} min={0} max={20} unit="%" onChange={(v) => set('safe_margin_pct', v)} />
            </Row>
            <Row label="Footer">
              <Toggle checked={form.show_footer} onChange={(v) => set('show_footer', v)} label="Show song title and verse in small type at the bottom" />
            </Row>
          </Section>

          <Section title="Background">
            <Row label="Colour">
              <ColorInput value={form.background_color} onChange={(v) => set('background_color', v)} />
            </Row>
            <Row label="Image or video" hint="A still image or a silent looping video behind the words. Each Mass can override this in the Planner.">
              <UploadField value={form.background_image_url} onChange={(v) => set('background_image_url', v)} />
            </Row>
            <Row label="Darken background" hint="Dims busy pictures so the words stand out.">
              <Slider value={form.overlay_opacity_pct} min={0} max={90} unit="%" onChange={(v) => set('overlay_opacity_pct', v)} />
            </Row>
            <Row label="Logo" hint="Shown when you press Logo (L) — e.g. between parts of the Mass.">
              <UploadField value={form.logo_url} onChange={(v) => set('logo_url', v)} accept="image/*" hint="A PNG with a transparent background looks best." />
            </Row>
          </Section>

          <Section title="Motion &amp; screen">
            <Row label="Transition">
              <div className="space-y-2">
                <Segmented
                  value={form.transition}
                  options={[
                    { value: 'fade', label: 'Dissolve' },
                    { value: 'none', label: 'Cut' },
                  ]}
                  onChange={(v) => set('transition', v)}
                />
                {form.transition === 'fade' && (
                  <Slider value={form.transition_ms} min={100} max={2000} step={50} format={(v) => `${(v / 1000).toFixed(2)}s`} onChange={(v) => set('transition_ms', v)} />
                )}
              </div>
            </Row>
            <Row label="Fullscreen">
              <Toggle checked={form.auto_fullscreen} onChange={(v) => set('auto_fullscreen', v)} label="Display window enters fullscreen by itself" />
            </Row>
          </Section>

          <UpdateChecker />
        </div>

        {/* ---------------------------------------------- live preview */}
        <div className="xl:sticky xl:top-28 xl:self-start">
          <div className="panel space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow" style={{ color: 'var(--color-brass)' }}>
                Preview
              </span>
              <div className="flex flex-wrap gap-1">
                {SAMPLES.map((s) => (
                  <button
                    key={s.id}
                    className={`chip ${sampleId === s.id ? 'chip-active' : ''}`}
                    onClick={() => {
                      setSampleId(s.id)
                      setPage(0)
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <ScaledStage
              variant="preview"
              width={stageWidth}
              settings={previewSettings}
              slide={sampleSlide(shownPage, page, pages.length || 1)}
              slideKey={`${sampleId}:${page}`}
              className="rounded-[3px] ring-1 ring-hairline"
            />
            <div className="flex items-center justify-between text-xs text-paper-faint">
              <span>
                {pages.length > 1 ? (
                  <>
                    This text becomes <span className="text-paper">{pages.length} slides</span>
                  </>
                ) : (
                  'Fits on one slide'
                )}
              </span>
              {pages.length > 1 && (
                <span className="flex gap-1">
                  {pages.map((_, i) => (
                    <button key={i} className={`chip px-2 py-0.5 ${i === page ? 'chip-active' : ''}`} onClick={() => setPage(i)}>
                      {i + 1}
                    </button>
                  ))}
                </span>
              )}
            </div>
            <p className="text-[11px] text-paper-faint">
              Shown at your projector’s shape ({liveState?.display_width ?? 1920}×{liveState?.display_height ?? 1080}
              {liveState?.display_width ? '' : ', until a display window connects'}).
            </p>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------- save bar */}
      <div className="sticky bottom-0 z-10 -mx-8 flex items-center justify-end gap-3 border-t border-hairline bg-ink-950/95 px-8 py-3 backdrop-blur">
        <span className="mr-auto text-xs text-paper-faint">
          {dirty ? 'Unsaved changes — the projector still shows the old look.' : savedAt ? 'Saved. The projector is up to date.' : ''}
        </span>
        <button
          className="btn btn-neutral"
          onClick={() => {
            if (confirm('Reset every display setting to the defaults? (Not saved until you click Save.)')) {
              setForm(toForm({ ...DEFAULT_STAGE_SETTINGS, logo_url: form.logo_url, background_image_url: null }))
            }
          }}
        >
          Reset to defaults
        </button>
        <button className="btn btn-neutral" disabled={!dirty} onClick={() => setForm(toForm(settings))}>
          Discard
        </button>
        <button className="btn btn-primary" disabled={!dirty || updateSettings.isPending} onClick={save}>
          {updateSettings.isPending ? 'Saving…' : 'Save & apply'}
        </button>
      </div>
    </div>
  )
}
