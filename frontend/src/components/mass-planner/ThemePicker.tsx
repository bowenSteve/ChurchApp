import { useRef, useState } from 'react'
import { useLiveState } from '../../context/LiveStateProvider'
import { useUpdateMassPlan } from '../../hooks/useMassPlans'
import type { MassPlan, SlideContent } from '../../types'
import UploadField from '../shared/UploadField'
import { ScaledStage, stageWidthFor } from '../stage/Stage'

// The Church's liturgical colours, tuned to read well as a projected
// background behind light (or, for white feasts, dark) lettering.
const LITURGICAL: { name: string; season: string; bg: string; text: string | null }[] = [
  { name: 'Green', season: 'Ordinary Time', bg: '#183d27', text: null },
  { name: 'Violet', season: 'Advent · Lent', bg: '#3b1950', text: null },
  { name: 'White', season: 'Christmas · Easter · feasts', bg: '#f3eee2', text: '#2b2216' },
  { name: 'Gold', season: 'Solemnities', bg: '#5a4413', text: '#fff6dc' },
  { name: 'Red', season: 'Pentecost · Passion · martyrs', bg: '#6d1420', text: null },
  { name: 'Rose', season: 'Gaudete · Laetare', bg: '#8a3a5c', text: null },
]

const SAMPLE: SlideContent = {
  label: 'Preview',
  text: 'Glory to God in the highest,\nand on earth peace to people of good will.',
  index: 0,
  total: 1,
  font_family: null,
  media_url: null,
  media_type: null,
  media_fit: null,
  video_loop: false,
  autoslide_seconds: null,
  part_name: 'Gloria',
  title: null,
  sub_index: 0,
  sub_total: 1,
}

export default function ThemePicker({ plan }: { plan: MassPlan }) {
  const updatePlan = useUpdateMassPlan()
  const { settings, liveState } = useLiveState()
  const [open, setOpen] = useState(false)

  const save = (input: Partial<MassPlan>) => updatePlan.mutate({ id: plan.id, input })
  // Colour pickers fire continuously while dragging; only save once it settles.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [draft, setDraft] = useState<Partial<MassPlan>>({})
  const saveSoon = (input: Partial<MassPlan>) => {
    setDraft((d) => ({ ...d, ...input }))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      save(input)
      setDraft({})
    }, 350)
  }
  const isThemed = !!(plan.theme_color || plan.theme_background_url || plan.theme_text_color)
  const preset = LITURGICAL.find((p) => p.bg === plan.theme_color)

  return (
    <div className="panel">
      <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen((v) => !v)}>
        <span className="eyebrow" style={{ color: 'var(--color-brass)' }}>
          Look for this Mass
        </span>
        <span
          className="h-4 w-4 rounded-full border border-hairline"
          style={{ background: plan.theme_color ?? settings?.background_color ?? '#000' }}
        />
        <span className="text-sm text-paper-dim">
          {preset ? `${preset.name} — ${preset.season}` : isThemed ? 'Custom' : 'Same as Settings'}
          {plan.theme_background_url ? ' · with background' : ''}
        </span>
        <span className="ml-auto text-xs text-paper-faint">{open ? 'Close' : 'Change'}</span>
      </button>

      {open && (
        <div className="grid gap-5 border-t border-hairline p-4 md:grid-cols-[1fr_260px]">
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-xs text-paper-faint">Liturgical colour</div>
              <div className="flex flex-wrap gap-2">
                {LITURGICAL.map((p) => (
                  <button
                    key={p.name}
                    className={`flex items-center gap-2 rounded-[3px] border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      plan.theme_color === p.bg ? 'border-brass bg-ink-800 text-paper' : 'border-hairline text-paper-dim hover:text-paper'
                    }`}
                    onClick={() => save({ theme_color: p.bg, theme_text_color: p.text })}
                    title={p.season}
                  >
                    <span className="h-4 w-4 rounded-full border border-white/20" style={{ background: p.bg }} />
                    {p.name}
                  </button>
                ))}
                <button
                  className="rounded-[3px] border border-hairline px-2.5 py-1.5 text-xs text-paper-dim hover:text-paper"
                  onClick={() => save({ theme_color: null, theme_text_color: null, theme_background_url: null })}
                >
                  Use Settings
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="space-y-1 text-xs text-paper-faint">
                <span className="block">Background colour</span>
                <input
                  type="color"
                  className="h-8 w-12"
                  value={draft.theme_color ?? plan.theme_color ?? settings?.background_color ?? '#000000'}
                  onChange={(e) => saveSoon({ theme_color: e.target.value })}
                />
              </label>
              <label className="space-y-1 text-xs text-paper-faint">
                <span className="block">Text colour</span>
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    className="h-8 w-12"
                    value={draft.theme_text_color ?? plan.theme_text_color ?? settings?.text_color ?? '#ffffff'}
                    onChange={(e) => saveSoon({ theme_text_color: e.target.value })}
                  />
                  {plan.theme_text_color && (
                    <button className="link-btn link-edit" onClick={() => save({ theme_text_color: null })}>
                      default
                    </button>
                  )}
                </span>
              </label>
            </div>

            <div>
              <div className="mb-2 text-xs text-paper-faint">Background image or looping video for this Mass</div>
              <UploadField value={plan.theme_background_url} onChange={(url) => save({ theme_background_url: url })} />
            </div>
          </div>

          <ScaledStage
            variant="thumb"
            width={stageWidthFor(liveState?.display_width, liveState?.display_height)}
            settings={settings}
            theme={{
              background_color: plan.theme_color,
              background_url: plan.theme_background_url,
              text_color: plan.theme_text_color,
            }}
            slide={SAMPLE}
            className="self-start rounded-[3px] ring-1 ring-hairline"
          />
        </div>
      )}
    </div>
  )
}
