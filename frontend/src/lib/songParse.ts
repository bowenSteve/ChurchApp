import type { SongInput } from '../types'

type Verse = SongInput['verses'][number]

// Headings people type above a stanza, in English, Swahili and Latin.
const CHORUS_RE = /^(chorus|refrain|response|resp\.?|kiitikio|kiit\.?|kibwagizo|antiphon|r\.?|℟)\s*[:.\-–—]?\s*$/i
const LABEL_RE = /^(verse|v\.?|stanza|ubeti|chorus|refrain|kiitikio|bridge|antiphon)\s*(\d+)?\s*[:.\-–—]?\s*$/i
const NUMBERED_RE = /^\(?(\d{1,2})[.)]\s+/

export function isChorus(v: { label: string; kind?: string }): boolean {
  return v.kind === 'chorus' || (!v.kind && isChorusLabel(v.label))
}

export function isChorusLabel(label: string): boolean {
  return /chorus|refrain|kiitikio|kibwagizo|antiphon|response/i.test(label)
}

/**
 * Turns a whole pasted song into verses. Blank lines separate stanzas. A
 * stanza whose first line is just a heading ("Chorus", "Kiitikio:",
 * "Verse 2") uses it as its label; "1. …" numbering becomes "Verse 1".
 */
export function parseSong(raw: string): Verse[] {
  const stanzas = raw
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)

  let verseNo = 0
  return stanzas.map((stanza, index) => {
    const lines = stanza.split('\n')
    let label: string | null = null
    const first = lines[0].trim()
    if (CHORUS_RE.test(first)) {
      label = 'Chorus'
      lines.shift()
    } else {
      const m = LABEL_RE.exec(first)
      if (m) {
        const word = m[1].toLowerCase()
        label = isChorusLabel(word) ? 'Chorus' : word === 'bridge' ? 'Bridge' : `Verse ${m[2] ?? verseNo + 1}`
        lines.shift()
      }
    }
    if (!label) {
      const numbered = NUMBERED_RE.exec(first)
      label = numbered ? `Verse ${numbered[1]}` : `Verse ${verseNo + 1}`
    }
    if (label.startsWith('Verse')) verseNo = Number(label.split(' ')[1]) || verseNo + 1
    const kind: Verse['kind'] = label === 'Chorus' ? 'chorus' : label === 'Bridge' ? 'bridge' : 'verse'
    return { order_index: index, label, content: lines.join('\n').trim(), font_family: null, kind }
  })
}

/** V1, C, V2, C, V3, C — the order a hymn with a refrain is actually sung. */
export function withChorusRepeated(verses: Verse[]): Verse[] {
  const chorus = verses.find(isChorus)
  if (!chorus) return verses
  const stanzas = verses.filter((v) => !isChorus(v))
  const out: Verse[] = []
  // A song that opens with its chorus keeps it at the start too.
  if (verses[0] && isChorus(verses[0])) out.push({ ...chorus })
  for (const v of stanzas) {
    out.push({ ...v })
    out.push({ ...chorus })
  }
  return out.map((v, i) => ({ ...v, order_index: i }))
}
