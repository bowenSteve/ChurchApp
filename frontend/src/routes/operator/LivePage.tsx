import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ProgramMonitor from '../../components/live/ProgramMonitor'
import SlideThumb from '../../components/live/SlideThumb'
import Transport from '../../components/live/Transport'
import { ScaledStage, stageWidthFor } from '../../components/stage/Stage'
import { useLiveState } from '../../context/LiveStateProvider'
import { liveApi } from '../../hooks/useLiveControls'
import { useMassPlans } from '../../hooks/useMassPlans'
import { itemTitle, nextAfter, usePlanOutline, type OutlineEntry } from '../../hooks/usePlanOutline'
import { localToday, planLabel } from '../../lib/dates'
import type { ContentType, MassPlan } from '../../types'

const TYPE_ICON: Record<ContentType, string> = { song: '♪', text: '¶', gallery: '▣', blank: '○' }

function defaultPlan(plans: MassPlan[], livePlanId: number | null | undefined): number | null {
  if (livePlanId != null && plans.some((p) => p.id === livePlanId)) return livePlanId
  const today = localToday()
  const todays = plans.find((p) => p.date === today)
  if (todays) return todays.id
  // Nearest upcoming Mass, else the most recent one.
  const upcoming = [...plans].filter((p) => p.date > today).sort((a, b) => a.date.localeCompare(b.date))[0]
  return upcoming?.id ?? plans[0]?.id ?? null
}

export default function LivePage() {
  const { liveState, settings, connected } = useLiveState()
  const { data: plans } = useMassPlans()
  const [planId, setPlanId] = useState<number | null>(null)
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null)

  useEffect(() => {
    if (planId == null && plans && plans.length > 0) setPlanId(defaultPlan(plans, liveState?.mass_plan_id))
  }, [plans, planId, liveState?.mass_plan_id])

  // Follow the live plan / part: when something new goes live (from a
  // clicker, another window, the planner), the console jumps to it.
  useEffect(() => {
    if (liveState?.mass_plan_id != null) setPlanId(liveState.mass_plan_id)
  }, [liveState?.mass_plan_id])
  useEffect(() => {
    if (liveState?.item_id != null) setSelectedItemId(liveState.item_id)
  }, [liveState?.item_id])

  const { plan, outline } = usePlanOutline(planId)
  const isLivePlan = liveState?.mass_plan_id === planId && planId != null
  const selected: OutlineEntry | undefined =
    outline.find((e) => e.item.id === selectedItemId) ?? outline[0]
  const next = useMemo(() => (isLivePlan ? nextAfter(outline, liveState) : null), [outline, liveState, isLivePlan])
  const stageWidth = stageWidthFor(liveState?.display_width, liveState?.display_height)

  function goLive(itemId: number, verseIndex = 0) {
    if (planId == null) return
    liveApi.goLive({ mass_plan_id: planId, item_id: itemId, verse_index: verseIndex }).catch(() => {})
  }

  const liveEntryIndex = isLivePlan ? outline.findIndex((e) => e.item.id === liveState?.item_id) : -1

  if (plans && plans.length === 0) {
    return (
      <div className="mx-auto max-w-xl p-10">
        <div className="empty-state">
          <p className="empty-title">No Masses planned yet</p>
          <p>
            Build today&rsquo;s order of Mass in the <Link to="/operator/mass-planner" className="text-brass underline">Planner</Link>,
            then come back here to run it.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[280px_minmax(0,1fr)_minmax(340px,440px)] gap-0">
      {/* ------------------------------------------------ running order */}
      <aside className="flex min-h-0 flex-col border-r border-hairline">
        <div className="space-y-2 border-b border-hairline p-3">
          <span className="eyebrow">Mass</span>
          <select
            className="field w-full py-2 text-sm"
            value={planId ?? ''}
            onChange={(e) => {
              setPlanId(Number(e.target.value))
              setSelectedItemId(null)
            }}
          >
            {(plans ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {planLabel(p)}
                {p.id === liveState?.mass_plan_id ? '  ● live' : ''}
              </option>
            ))}
          </select>
        </div>
        <ol className="min-h-0 flex-1 overflow-y-auto py-1">
          {outline.map((entry, i) => {
            const isLive = isLivePlan && entry.item.id === liveState?.item_id
            const isSel = entry.item.id === selected?.item.id
            const done = liveEntryIndex > -1 && i < liveEntryIndex
            return (
              <li key={entry.item.id}>
                <button
                  className={`flex w-full items-center gap-2.5 border-l-[3px] px-3 py-2 text-left transition-colors ${
                    isLive
                      ? 'border-error bg-error/10'
                      : isSel
                        ? 'border-brass bg-ink-800'
                        : 'border-transparent hover:bg-ink-900'
                  }`}
                  onClick={() => setSelectedItemId(entry.item.id)}
                  onDoubleClick={() => goLive(entry.item.id)}
                  title="Click to see its slides · double-click to put it live"
                >
                  <span className={`w-5 shrink-0 text-center font-mono text-[11px] ${done ? 'text-paper-faint' : 'text-paper-dim'}`}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13.5px] font-medium ${done ? 'text-paper-dim' : 'text-paper'}`}>
                      {entry.item.mass_part.name}
                    </span>
                    <span className="block truncate text-xs text-paper-faint">
                      <span className="mr-1">{TYPE_ICON[entry.item.content_type]}</span>
                      {itemTitle(entry.item)}
                    </span>
                  </span>
                  {isLive ? (
                    <span className="badge-live">LIVE</span>
                  ) : (
                    <span className="font-mono text-[10px] text-paper-faint">{entry.slides.length || ''}</span>
                  )}
                </button>
              </li>
            )
          })}
        </ol>
        <div className="border-t border-hairline p-3 text-xs text-paper-faint">
          <Link to="/operator/mass-planner" className="hover:text-paper">
            Edit this Mass in the Planner →
          </Link>
        </div>
      </aside>

      {/* ------------------------------------------------ slides of the selected part */}
      <section className="flex min-h-0 flex-col">
        {selected ? (
          <>
            <header className="flex items-center gap-3 border-b border-hairline px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="eyebrow">{selected.item.mass_part.name}</div>
                <h2 className="truncate font-display text-xl">{itemTitle(selected.item)}</h2>
              </div>
              <span className="text-xs text-paper-faint">
                {selected.slides.length} slide{selected.slides.length === 1 ? '' : 's'}
              </span>
              <button className="btn btn-go-live" onClick={() => goLive(selected.item.id)}>
                {isLivePlan && liveState?.item_id === selected.item.id ? 'Restart from top' : 'Go live'}
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {selected.slides.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-title">
                    {selected.item.content_type === 'blank' ? 'A blank slide' : 'Nothing to show yet'}
                  </p>
                  <p>
                    {selected.item.content_type === 'blank'
                      ? 'This part shows only the background. Going live clears the words from the screen.'
                      : 'Add content to this part in the Planner.'}
                  </p>
                </div>
              ) : (
                <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
                  {selected.slides.map((slide, i) => {
                    const isLive =
                      isLivePlan && liveState?.item_id === selected.item.id && liveState.verse_index === i
                    const isNext = !!next && next.entry.item.id === selected.item.id && next.verseIndex === i
                    return (
                      <SlideThumb
                        key={i}
                        slide={slide}
                        settings={settings}
                        theme={plan ? { background_color: plan.theme_color, background_url: plan.theme_background_url, text_color: plan.theme_text_color } : null}
                        width={stageWidth}
                        isLive={isLive}
                        isNext={isNext}
                        shortcut={isLivePlan && liveState?.item_id === selected.item.id ? i + 1 : undefined}
                        onClick={() => goLive(selected.item.id, i)}
                      />
                    )
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="p-6 text-sm text-paper-faint">This Mass has no parts yet.</div>
        )}
      </section>

      {/* ------------------------------------------------ output + controls */}
      <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto border-l border-hairline p-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className={`dot ${connected ? 'dot-live' : ''}`} style={connected ? undefined : { background: 'var(--color-paper-faint)' }} />
              <span className="eyebrow" style={{ color: 'var(--color-paper)' }}>
                On screen
              </span>
            </span>
            <span className="font-mono text-xs text-paper-faint">
              {liveState?.slide && liveState.item_id != null && liveState.slide.total > 0
                ? `${liveState.slide.label} · ${liveState.slide.index + 1}/${liveState.slide.total}`
                : ''}
            </span>
          </div>
          <ProgramMonitor />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="eyebrow">Up next</span>
            <span className="truncate pl-2 font-mono text-xs text-paper-faint">
              {next ? (next.entry.item.id !== liveState?.item_id ? `${next.entry.item.mass_part.name} · ` : '') + (next.slide?.label ?? 'Blank') : ''}
            </span>
          </div>
          {next ? (
            <button className="block w-full opacity-80 transition-opacity hover:opacity-100" onClick={() => liveApi.next().catch(() => {})}>
              <ScaledStage
                variant="thumb"
                width={stageWidth}
                slide={next.slide}
                settings={settings}
                theme={plan ? { background_color: plan.theme_color, background_url: plan.theme_background_url, text_color: plan.theme_text_color } : null}
                className="rounded-[3px] ring-1 ring-hairline"
              />
            </button>
          ) : (
            <div className="flex aspect-video items-center justify-center rounded-[3px] border border-dashed border-hairline text-xs text-paper-faint">
              {liveState?.item_id != null ? 'End of the Mass' : 'Go live on a part to begin'}
            </div>
          )}
        </div>

        <Transport />

        <div className="mt-auto flex items-center justify-between border-t border-hairline pt-3 text-xs text-paper-faint">
          <span>{liveState?.item_id != null && liveState.slide?.title ? liveState.slide.title : ""}</span>
          <button className="link-btn link-edit text-xs" onClick={() => liveApi.clear().catch(() => {})} disabled={liveState?.item_id == null}>
            Take everything off screen
          </button>
        </div>
      </aside>
    </div>
  )
}
