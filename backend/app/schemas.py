from datetime import date as date_type, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


# ---------- Song ----------


class SongVerseBase(BaseModel):
    order_index: int
    label: str
    content: str = ""
    font_family: Optional[str] = None
    kind: Literal["verse", "chorus", "bridge"] = "verse"


class SongVerseOut(SongVerseBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class SongCreate(BaseModel):
    title: str
    category: str
    verses: list[SongVerseBase] = []


class SongUpdate(SongCreate):
    pass


class SongOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    category: str
    created_at: datetime
    updated_at: datetime
    verses: list[SongVerseOut] = []


# ---------- TextItem ----------


class TextItemCreate(BaseModel):
    title: str
    category: str
    content: str = ""
    font_family: Optional[str] = None


class TextItemUpdate(TextItemCreate):
    pass


class TextItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    category: str
    content: str
    font_family: Optional[str]
    created_at: datetime
    updated_at: datetime


# ---------- GalleryItem ----------


class GalleryImageBase(BaseModel):
    order_index: int
    url: str
    media_type: Literal["image", "video"] = "image"
    fit: Literal["contain", "cover"] = "contain"


class GalleryImageOut(GalleryImageBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class GalleryItemCreate(BaseModel):
    title: str
    category: str
    autoslide_seconds: Optional[int] = None
    video_loop: bool = False
    images: list[GalleryImageBase] = []


class GalleryItemUpdate(GalleryItemCreate):
    pass


class GalleryItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    category: str
    autoslide_seconds: Optional[int]
    video_loop: bool = False
    created_at: datetime
    updated_at: datetime
    images: list[GalleryImageOut] = []


class UploadOut(BaseModel):
    url: str
    media_type: Literal["image", "video"]
    size_bytes: int


# ---------- Library import/export ----------


class LibraryImportResult(BaseModel):
    songs_imported: int
    texts_imported: int
    gallery_items_imported: int


# ---------- MassPart ----------


class MassPartCreate(BaseModel):
    name: str
    default_order: Optional[int] = None


class MassPartUpdate(BaseModel):
    name: Optional[str] = None
    default_order: Optional[int] = None
    is_active: Optional[bool] = None


class MassPartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    default_order: Optional[int]
    is_active: bool


# ---------- MassPlanItem ----------


class MassPlanItemCreate(BaseModel):
    mass_part_id: int
    order_index: int
    content_type: Literal["song", "text", "gallery", "blank"] = "blank"
    song_id: Optional[int] = None
    text_item_id: Optional[int] = None
    gallery_item_id: Optional[int] = None
    text_content: Optional[str] = None
    font_family: Optional[str] = None
    notes: Optional[str] = None


class MassPlanItemUpdate(BaseModel):
    mass_part_id: Optional[int] = None
    order_index: Optional[int] = None
    content_type: Optional[Literal["song", "text", "gallery", "blank"]] = None
    song_id: Optional[int] = None
    text_item_id: Optional[int] = None
    gallery_item_id: Optional[int] = None
    text_content: Optional[str] = None
    font_family: Optional[str] = None
    notes: Optional[str] = None


class MassPlanItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    mass_plan_id: int
    mass_part_id: int
    order_index: int
    content_type: str
    song_id: Optional[int]
    text_item_id: Optional[int]
    gallery_item_id: Optional[int]
    text_content: Optional[str]
    font_family: Optional[str]
    notes: Optional[str]
    mass_part: MassPartOut
    song: Optional[SongOut] = None
    text_item: Optional[TextItemOut] = None
    gallery_item: Optional[GalleryItemOut] = None


class ReorderItem(BaseModel):
    id: int
    order_index: int


# ---------- MassPlan ----------


class MassPlanCreate(BaseModel):
    date: date_type
    label: Optional[str] = None
    theme_color: Optional[str] = None
    theme_background_url: Optional[str] = None
    theme_text_color: Optional[str] = None


class MassPlanUpdate(BaseModel):
    date: Optional[date_type] = None
    label: Optional[str] = None
    theme_color: Optional[str] = None
    theme_background_url: Optional[str] = None
    theme_text_color: Optional[str] = None


class MassPlanDuplicateRequest(BaseModel):
    date: date_type
    label: Optional[str] = None


class MassPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: date_type
    label: Optional[str]
    theme_color: Optional[str]
    theme_background_url: Optional[str]
    theme_text_color: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    items: list[MassPlanItemOut] = []


# ---------- Settings ----------


class _SettingsFields(BaseModel):
    font_family: str
    font_size_px: int
    text_align: Literal["left", "center", "right"]
    text_color: str
    background_color: str
    background_image_url: Optional[str]
    auto_fullscreen: bool
    min_font_size_px: int
    max_font_size_px: int
    line_height_pct: int
    line_break_mode: Literal["auto", "preserve", "reflow"]
    max_chars_per_slide: int
    text_shadow: bool
    font_weight: int
    uppercase: bool
    safe_margin_pct: int
    overlay_opacity_pct: int
    transition: Literal["fade", "none"]
    transition_ms: int
    show_footer: bool
    logo_url: Optional[str]


class SettingsUpdate(BaseModel):
    font_family: Optional[str] = None
    font_size_px: Optional[int] = None
    text_align: Optional[Literal["left", "center", "right"]] = None
    text_color: Optional[str] = None
    background_color: Optional[str] = None
    background_image_url: Optional[str] = None
    auto_fullscreen: Optional[bool] = None
    min_font_size_px: Optional[int] = Field(default=None, ge=12, le=400)
    max_font_size_px: Optional[int] = Field(default=None, ge=12, le=600)
    line_height_pct: Optional[int] = Field(default=None, ge=90, le=250)
    line_break_mode: Optional[Literal["auto", "preserve", "reflow"]] = None
    max_chars_per_slide: Optional[int] = Field(default=None, ge=0)
    text_shadow: Optional[bool] = None
    font_weight: Optional[int] = Field(default=None, ge=100, le=900)
    uppercase: Optional[bool] = None
    safe_margin_pct: Optional[int] = Field(default=None, ge=0, le=25)
    overlay_opacity_pct: Optional[int] = Field(default=None, ge=0, le=95)
    transition: Optional[Literal["fade", "none"]] = None
    transition_ms: Optional[int] = Field(default=None, ge=0, le=5000)
    show_footer: Optional[bool] = None
    logo_url: Optional[str] = None


class SettingsOut(_SettingsFields):
    model_config = ConfigDict(from_attributes=True)
    id: int
    updated_at: datetime


# ---------- Live ----------


class GoLiveRequest(BaseModel):
    mass_plan_id: int
    item_id: int
    verse_index: int = 0


BlankMode = Literal["black", "clear", "logo"]


class BlankRequest(BaseModel):
    blank: bool
    # black: nothing at all; clear: hide the words but keep the background;
    # logo: the parish logo over the background.
    mode: BlankMode = "black"


class MediaControlRequest(BaseModel):
    action: Literal["play", "pause", "toggle", "restart"]


class DisplayInfoRequest(BaseModel):
    width: int
    height: int


class MediaEndedRequest(BaseModel):
    item_id: int
    verse_index: int


class PaginateRequest(BaseModel):
    text: str
    max_chars: Optional[int] = None


class SlideContent(BaseModel):
    # Section name shown to the operator ("Verse 2", "First Reading").
    label: str
    text: str
    index: int
    total: int
    font_family: Optional[str] = None
    media_url: Optional[str] = None
    media_type: Optional[Literal["image", "video"]] = None
    media_fit: Optional[Literal["contain", "cover"]] = None
    video_loop: bool = False
    autoslide_seconds: Optional[int] = None
    # Which part of the Mass / which song this slide belongs to — used for
    # the optional on-screen footer and the operator's slide grid.
    part_name: str = ""
    title: Optional[str] = None
    # When one long verse/page was auto-split, "2/3" within that section.
    sub_index: int = 0
    sub_total: int = 1
    # Song sections only: verse | chorus | bridge.
    kind: Optional[str] = None


class ThemeOut(BaseModel):
    background_color: Optional[str] = None
    background_url: Optional[str] = None
    text_color: Optional[str] = None


class LiveStateOut(BaseModel):
    mass_plan_id: Optional[int] = None
    item_id: Optional[int] = None
    verse_index: int = 0
    is_blank: bool = False
    blank_mode: BlankMode = "black"
    media_paused: bool = False
    # Incremented on every "restart" so displays can tell a new restart
    # request from one they've already handled.
    media_restart_token: int = 0
    # Set while a chorus is shown out of order (the Chorus button): the slide
    # to continue from afterwards.
    return_index: Optional[int] = None
    display_width: int = 1920
    display_height: int = 1080
    slide: Optional[SlideContent] = None
    theme: Optional[ThemeOut] = None
