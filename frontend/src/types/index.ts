export interface SongVerse {
  id: number
  order_index: number
  label: string
  content: string
  font_family: string | null
  kind: VerseKind
}

export type VerseKind = 'verse' | 'chorus' | 'bridge'

export interface Song {
  id: number
  title: string
  category: string
  created_at: string
  updated_at: string
  verses: SongVerse[]
}

export type SongInput = {
  title: string
  category: string
  verses: { order_index: number; label: string; content: string; font_family: string | null; kind: VerseKind }[]
}

export interface TextItem {
  id: number
  title: string
  category: string
  content: string
  font_family: string | null
  created_at: string
  updated_at: string
}

export type TextItemInput = {
  title: string
  category: string
  content: string
  font_family: string | null
}

export type MediaType = 'image' | 'video'
export type MediaFit = 'contain' | 'cover'

export interface GalleryImage {
  id: number
  order_index: number
  url: string
  media_type: MediaType
  fit: MediaFit
}

export interface GalleryItem {
  id: number
  title: string
  category: string
  autoslide_seconds: number | null
  video_loop: boolean
  created_at: string
  updated_at: string
  images: GalleryImage[]
}

export type GalleryItemInput = {
  title: string
  category: string
  autoslide_seconds: number | null
  video_loop: boolean
  images: { order_index: number; url: string; media_type: MediaType; fit: MediaFit }[]
}

export interface MassPart {
  id: number
  name: string
  default_order: number | null
  is_active: boolean
}

export type ContentType = 'song' | 'text' | 'gallery' | 'blank'

export interface MassPlanItem {
  id: number
  mass_plan_id: number
  mass_part_id: number
  order_index: number
  content_type: ContentType
  song_id: number | null
  text_item_id: number | null
  gallery_item_id: number | null
  text_content: string | null
  font_family: string | null
  notes: string | null
  mass_part: MassPart
  song: Song | null
  text_item: TextItem | null
  gallery_item: GalleryItem | null
}

export interface MassPlan {
  id: number
  date: string
  label: string | null
  theme_color: string | null
  theme_background_url: string | null
  theme_text_color: string | null
  created_at: string
  updated_at: string
  items: MassPlanItem[]
}

export type LineBreakMode = 'auto' | 'preserve' | 'reflow'
export type BlankMode = 'black' | 'clear' | 'logo'

export interface Settings {
  id: number
  font_family: string
  font_size_px: number
  text_align: 'left' | 'center' | 'right'
  text_color: string
  background_color: string
  background_image_url: string | null
  auto_fullscreen: boolean
  min_font_size_px: number
  max_font_size_px: number
  line_height_pct: number
  line_break_mode: LineBreakMode
  max_chars_per_slide: number
  text_shadow: boolean
  font_weight: number
  uppercase: boolean
  safe_margin_pct: number
  overlay_opacity_pct: number
  transition: 'fade' | 'none'
  transition_ms: number
  show_footer: boolean
  logo_url: string | null
  updated_at: string
}

export interface SlideContent {
  label: string
  text: string
  index: number
  total: number
  font_family: string | null
  media_url: string | null
  media_type: MediaType | null
  media_fit: MediaFit | null
  video_loop: boolean
  autoslide_seconds: number | null
  part_name: string
  title: string | null
  sub_index: number
  sub_total: number
  kind?: VerseKind | null
}

export interface Theme {
  background_color: string | null
  background_url: string | null
  text_color: string | null
}

export interface LiveState {
  mass_plan_id: number | null
  item_id: number | null
  verse_index: number
  is_blank: boolean
  blank_mode: BlankMode
  media_paused: boolean
  media_restart_token: number
  return_index: number | null
  display_width: number
  display_height: number
  slide: SlideContent | null
  theme: Theme | null
}
