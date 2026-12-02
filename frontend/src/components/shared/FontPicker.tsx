import { useMemo, useRef, useState } from 'react'
import { useDropdownDirection } from '../../hooks/useDropdownDirection'
import { FONT_OPTIONS, fontLabel, type FontGroup } from '../../lib/fonts'

interface Props {
  value: string | null
  onChange: (value: string | null) => void
  /** Settings needs a font; per-verse pickers allow "use the default". */
  allowDefault?: boolean
  wide?: boolean
}

const GROUPS: FontGroup[] = ['Bundled serif', 'Bundled sans', 'System']
const GROUP_LABEL: Record<FontGroup, string> = {
  'Bundled serif': 'Serif — built in',
  'Bundled sans': 'Sans-serif — built in',
  System: 'Installed on this computer',
}

export default function FontPicker({ value, onChange, allowDefault = true, wide = false }: Props) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const direction = useDropdownDirection(containerRef, isOpen)

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? FONT_OPTIONS.filter((f) => f.label.toLowerCase().includes(q)) : FONT_OPTIONS
  }, [query])

  function select(font: string | null) {
    onChange(font)
    setQuery('')
    setIsOpen(false)
  }

  return (
    <div className="relative" ref={containerRef}>
      <input
        className={`field py-1.5 text-sm ${wide ? 'w-full' : 'w-48'}`}
        placeholder={value ? fontLabel(value) : allowDefault ? 'Default font' : 'Choose a font'}
        style={value && !isOpen ? { fontFamily: value } : undefined}
        value={isOpen ? query : value ? fontLabel(value) : ''}
        onChange={(e) => {
          setQuery(e.target.value)
          setIsOpen(true)
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setTimeout(() => setIsOpen(false), 120)}
      />
      {isOpen && (
        <div
          className={`dropdown-panel absolute z-30 max-h-80 w-72 overflow-y-auto ${
            direction === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {allowDefault && value && (
            <button type="button" className="dropdown-item text-paper-faint" onMouseDown={(e) => e.preventDefault()} onClick={() => select(null)}>
              ✕ Use the default font
            </button>
          )}
          {results.length === 0 && <div className="px-3 py-2 text-sm text-paper-faint">No fonts match.</div>}
          {GROUPS.map((group) => {
            const fonts = results.filter((f) => f.group === group)
            if (fonts.length === 0) return null
            return (
              <div key={group}>
                <div className="eyebrow sticky top-0 bg-ink-900 px-3.5 pb-1 pt-2.5">{GROUP_LABEL[group]}</div>
                {fonts.map((font) => (
                  <button
                    key={font.value}
                    type="button"
                    className={`dropdown-item flex items-baseline justify-between gap-3 ${font.value === value ? 'text-paper' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => select(font.value)}
                  >
                    <span style={{ fontFamily: font.value, fontSize: 17 }}>{font.label}</span>
                    {font.note && <span className="shrink-0 font-sans text-[11px] text-paper-faint">{font.note}</span>}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
