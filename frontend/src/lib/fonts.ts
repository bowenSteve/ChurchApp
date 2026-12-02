export type FontGroup = 'Bundled serif' | 'Bundled sans' | 'System'

export interface FontOption {
  value: string
  label: string
  group: FontGroup
  note?: string
}

// Bundled fonts (see fontImports.ts) are guaranteed to look the same on
// every machine. System fonts depend on what's installed — fine on the
// church's Windows PC, but they may fall back to something else elsewhere.
export const FONT_OPTIONS: FontOption[] = [
  { value: "'EB Garamond Variable', Georgia, serif", label: 'EB Garamond', group: 'Bundled serif', note: 'Classic, liturgical' },
  { value: "'Cormorant Garamond Variable', Georgia, serif", label: 'Cormorant Garamond', group: 'Bundled serif', note: 'Elegant, best large' },
  { value: "'Lora Variable', Georgia, serif", label: 'Lora', group: 'Bundled serif', note: 'Warm, very readable' },
  { value: "'Merriweather', Georgia, serif", label: 'Merriweather', group: 'Bundled serif', note: 'Sturdy at a distance' },
  { value: "'Source Serif 4 Variable', Georgia, serif", label: 'Source Serif', group: 'Bundled serif' },
  { value: "'Crimson Pro Variable', Georgia, serif", label: 'Crimson Pro', group: 'Bundled serif' },
  { value: "'Libre Baskerville', Georgia, serif", label: 'Libre Baskerville', group: 'Bundled serif' },
  { value: "'Playfair Display Variable', Georgia, serif", label: 'Playfair Display', group: 'Bundled serif', note: 'Titles' },
  { value: "'Cinzel Variable', Georgia, serif", label: 'Cinzel', group: 'Bundled serif', note: 'Capitals only — titles' },
  { value: "'Fraunces Variable', Georgia, serif", label: 'Fraunces', group: 'Bundled serif' },
  { value: "'Inter Variable', system-ui, sans-serif", label: 'Inter', group: 'Bundled sans', note: 'Clean, neutral' },
  { value: "'Open Sans Variable', system-ui, sans-serif", label: 'Open Sans', group: 'Bundled sans', note: 'Very readable' },
  { value: "'Lato', system-ui, sans-serif", label: 'Lato', group: 'Bundled sans' },
  { value: "'Nunito Sans Variable', system-ui, sans-serif", label: 'Nunito Sans', group: 'Bundled sans', note: 'Friendly' },
  { value: "'Montserrat Variable', system-ui, sans-serif", label: 'Montserrat', group: 'Bundled sans', note: 'Modern, wide' },
  { value: "'Poppins', system-ui, sans-serif", label: 'Poppins', group: 'Bundled sans' },
  { value: "'Work Sans Variable', system-ui, sans-serif", label: 'Work Sans', group: 'Bundled sans' },
  { value: "'Raleway Variable', system-ui, sans-serif", label: 'Raleway', group: 'Bundled sans' },
  { value: "'Oswald Variable', system-ui, sans-serif", label: 'Oswald', group: 'Bundled sans', note: 'Condensed — fits long text' },
  { value: 'Georgia, serif', label: 'Georgia', group: 'System' },
  { value: 'Times New Roman, serif', label: 'Times New Roman', group: 'System' },
  { value: 'Garamond, serif', label: 'Garamond', group: 'System' },
  { value: 'Palatino Linotype, serif', label: 'Palatino Linotype', group: 'System' },
  { value: 'Book Antiqua, serif', label: 'Book Antiqua', group: 'System' },
  { value: 'Cambria, serif', label: 'Cambria', group: 'System' },
  { value: 'Constantia, serif', label: 'Constantia', group: 'System' },
  { value: 'Arial, sans-serif', label: 'Arial', group: 'System' },
  { value: 'Helvetica, sans-serif', label: 'Helvetica', group: 'System' },
  { value: 'Verdana, sans-serif', label: 'Verdana', group: 'System' },
  { value: 'Tahoma, sans-serif', label: 'Tahoma', group: 'System' },
  { value: 'Trebuchet MS, sans-serif', label: 'Trebuchet MS', group: 'System' },
  { value: 'Segoe UI, sans-serif', label: 'Segoe UI', group: 'System' },
  { value: 'Calibri, sans-serif', label: 'Calibri', group: 'System' },
  { value: 'Century Gothic, sans-serif', label: 'Century Gothic', group: 'System' },
  { value: 'Franklin Gothic Medium, sans-serif', label: 'Franklin Gothic', group: 'System' },
  { value: 'Gill Sans, sans-serif', label: 'Gill Sans', group: 'System' },
  { value: 'Impact, fantasy', label: 'Impact', group: 'System' },
]

export const AVAILABLE_FONTS: string[] = FONT_OPTIONS.map((f) => f.value)

export const DEFAULT_FONT = FONT_OPTIONS[0].value

export function fontLabel(fontFamily: string): string {
  const known = FONT_OPTIONS.find((f) => f.value === fontFamily)
  if (known) return known.label
  return fontFamily.split(',')[0].replace(/['"]/g, '').replace(/ Variable$/, '').trim()
}

/** Resolves once the font's files are actually loaded, so text can be
 *  measured with real glyph widths rather than a fallback font's. */
export async function ensureFontLoaded(fontFamily: string, weight = 400): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const primary = fontFamily.split(',')[0].trim()
  try {
    await Promise.all([
      document.fonts.load(`${weight} 64px ${primary}`, 'AaGg'),
      document.fonts.load(`italic ${weight} 64px ${primary}`, 'AaGg'),
      document.fonts.load(`700 64px ${primary}`, 'AaGg'),
    ])
  } catch {
    // Unknown/system font — nothing to wait for.
  }
}
