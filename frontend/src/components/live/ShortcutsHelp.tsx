import { SHORTCUTS } from '../../hooks/useLiveShortcuts'

export default function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-label="Keyboard shortcuts"
    >
      <div className="panel w-full max-w-lg p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-display text-xl">Keyboard &amp; clicker</h2>
          <button className="link-btn link-edit text-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="mb-4 text-sm text-paper-dim">
          Work anywhere in the console (except while typing). A presentation clicker&rsquo;s forward/back buttons
          send Page Down / Page Up, so it drives the whole Mass.
        </p>
        <dl className="space-y-2">
          {SHORTCUTS.map((s) => (
            <div key={s.label} className="flex items-center justify-between gap-4 text-sm">
              <dt className="text-paper-dim">{s.label}</dt>
              <dd className="flex shrink-0 gap-1">
                {s.keys.map((k) => (
                  <kbd key={k} className="kbd">
                    {k}
                  </kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
