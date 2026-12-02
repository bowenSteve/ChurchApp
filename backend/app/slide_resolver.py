"""Turns a Mass plan item into the ordered list of slides the display steps
through.

Every live action (go-live, next, prev, autoslide) addresses slides by their
flat index into this list, so the operator console, the projector and the
stage display always agree on what "slide 3 of 7" means.

Long passages are split automatically (see paginate_text) so the display never
has to shrink a reading down to an unreadable size just to fit it on one
screen. The split is purely text-based, so it's deterministic and cheap; the
display then fine-tunes the font size within the configured min/max range.
"""

import math
import re

from .models import MassPlanItem
from .schemas import SlideContent, ThemeOut

# A page may run this much over the limit before it's worth splitting — so a
# 440-character verse with a 420 limit stays one slide instead of becoming a
# full slide plus an awkward one-line orphan.
SPLIT_TOLERANCE = 1.2

_MARKER_RE = re.compile(r"\*\*|__")
# Sentence-ish boundaries: after . ! ? ; : (plus closing quotes/brackets), or
# at an explicit line break. The lookbehind keeps the punctuation with the
# sentence it ends.
_SENTENCE_RE = re.compile(r"(?<=[.!?;:])[\"'”’)\]]*\s+|\n")
_CLAUSE_RE = re.compile(r"(?<=[,—–])\s+")


def plain_length(text: str) -> int:
    return len(_MARKER_RE.sub("", text).replace("_", "").strip())


def _split_keep(text: str, pattern: re.Pattern) -> list[str]:
    """Split at pattern matches, keeping each separator attached to the piece
    before it, so joining the pieces gives back the original text exactly."""
    pieces: list[str] = []
    last = 0
    for match in pattern.finditer(text):
        end = match.end()
        if end > last:
            pieces.append(text[last:end])
            last = end
    if last < len(text):
        pieces.append(text[last:])
    return [p for p in pieces if p]


def _split_words(text: str, size: int) -> list[str]:
    words = re.findall(r"\S+\s*", text)
    chunks: list[str] = []
    current = ""
    for word in words:
        if current and plain_length(current + word) > size:
            chunks.append(current)
            current = ""
        current += word
    if current:
        chunks.append(current)
    return chunks


def _units(text: str, target: int) -> list[str]:
    """Break text into the smallest natural units no longer than `target`:
    sentences, then clauses, then words as a last resort."""
    units: list[str] = []
    for sentence in _split_keep(text, _SENTENCE_RE):
        if plain_length(sentence) <= target:
            units.append(sentence)
            continue
        for clause in _split_keep(sentence, _CLAUSE_RE):
            if plain_length(clause) <= target:
                units.append(clause)
            else:
                units.extend(_split_words(clause, target))
    return units


def _balance_markers(pages: list[str]) -> list[str]:
    """If a **bold** or __underline__ span was cut across a page break, close
    it at the end of one page and reopen it at the start of the next."""
    result: list[str] = []
    carry: list[str] = []
    for page in pages:
        page = "".join(carry) + page
        carry = []
        open_markers = [m for m in ("**", "__") if page.count(m) % 2 == 1]
        for marker in open_markers:
            page = page.rstrip() + marker
            carry.append(marker)
        result.append(page)
    return result


def paginate_text(text: str, max_chars: int) -> list[str]:
    """Split one section into evenly sized pages of at most ~max_chars.

    Balanced rather than greedy: 900 characters with a 420 limit becomes
    three pages of ~300, not 420 + 420 + 60 — so the font size stays
    consistent from one slide to the next instead of jumping on the last one.
    """
    text = text.strip()
    if not text:
        return []
    total = plain_length(text)
    if max_chars <= 0 or total <= max_chars * SPLIT_TOLERANCE:
        return [text]

    page_count = math.ceil(total / max_chars)
    target = total / page_count
    units = _units(text, max(int(target), 1))

    # Cumulative length at each unit boundary; pick the boundary closest to
    # each ideal break point (k * target), always moving forward.
    cumulative: list[int] = []
    running = 0
    for unit in units:
        running += plain_length(unit)
        cumulative.append(running)

    breaks: list[int] = []
    start = 0
    for k in range(1, page_count):
        ideal = k * target
        best = None
        for i in range(start, len(units) - 1):
            if best is None or abs(cumulative[i] - ideal) < abs(cumulative[best] - ideal):
                best = i
            if cumulative[i] > ideal:
                break
        if best is None:
            break
        breaks.append(best)
        start = best + 1

    pages: list[str] = []
    prev = 0
    for b in breaks + [len(units) - 1]:
        page = "".join(units[prev : b + 1]).strip()
        if page:
            pages.append(page)
        prev = b + 1
    return _balance_markers(pages)


def item_theme(item: MassPlanItem) -> ThemeOut:
    plan = item.mass_plan
    if plan is None:
        return ThemeOut()
    return ThemeOut(
        background_color=plan.theme_color,
        background_url=plan.theme_background_url,
        text_color=plan.theme_text_color,
    )


def build_slides(item: MassPlanItem, max_chars: int) -> list[SlideContent]:
    part_name = item.mass_part.name if item.mass_part is not None else ""
    slides: list[SlideContent] = []

    def add_sections(sections: list[tuple[str, str]], font_family: str | None, title: str | None) -> None:
        for label, body in sections:
            pages = paginate_text(body, max_chars) or [""]
            for sub_index, page in enumerate(pages):
                slides.append(
                    SlideContent(
                        label=label,
                        text=page,
                        index=0,
                        total=0,
                        font_family=font_family,
                        part_name=part_name,
                        title=title,
                        sub_index=sub_index,
                        sub_total=len(pages),
                    )
                )

    if item.content_type == "song" and item.song is not None:
        verses = sorted(item.song.verses, key=lambda v: v.order_index)
        for verse in verses:
            if not verse.content.strip():
                continue
            pages = paginate_text(verse.content, max_chars)
            for sub_index, page in enumerate(pages):
                slides.append(
                    SlideContent(
                        label=verse.label,
                        text=page,
                        index=0,
                        total=0,
                        font_family=verse.font_family,
                        part_name=part_name,
                        title=item.song.title,
                        sub_index=sub_index,
                        sub_total=len(pages),
                        kind=verse.kind or "verse",
                    )
                )

    elif item.content_type == "text":
        if item.text_item is not None:
            raw_text = item.text_item.content
            font_family = item.text_item.font_family
            title = item.text_item.title
        else:
            raw_text = item.text_content or ""
            font_family = item.font_family
            title = None
        # A blank line is the operator's explicit "new slide here".
        sections = [p.strip() for p in re.split(r"\n\s*\n", raw_text) if p.strip()]
        multi = len(sections) > 1
        add_sections(
            [(f"{part_name} {i + 1}" if multi else part_name, body) for i, body in enumerate(sections)],
            font_family,
            title,
        )

    elif item.content_type == "gallery" and item.gallery_item is not None:
        gallery = item.gallery_item
        media = sorted(gallery.images, key=lambda m: m.order_index)
        counts = {"image": 0, "video": 0}
        for entry in media:
            kind = entry.media_type or "image"
            counts[kind] = counts.get(kind, 0) + 1
            slides.append(
                SlideContent(
                    label=f"{'Video' if kind == 'video' else 'Image'} {counts[kind]}",
                    text="",
                    index=0,
                    total=0,
                    media_url=entry.url,
                    media_type=kind,
                    media_fit=entry.fit or "contain",
                    video_loop=bool(gallery.video_loop),
                    autoslide_seconds=gallery.autoslide_seconds if len(media) > 1 else None,
                    part_name=part_name,
                    title=gallery.title,
                )
            )

    total = len(slides)
    for index, slide in enumerate(slides):
        slide.index = index
        slide.total = total
    return slides


def _clamp(value: int, low: int, high: int) -> int:
    return max(low, min(value, high))


def resolve_slide(item: MassPlanItem, verse_index: int, max_chars: int) -> SlideContent:
    slides = build_slides(item, max_chars)
    if not slides:
        # Blank part, or content with nothing in it: a deliberately empty
        # slide that still carries the part name for the operator's status bar.
        title = None
        if item.content_type == "song" and item.song is not None:
            title = item.song.title
        part_name = item.mass_part.name if item.mass_part is not None else ""
        return SlideContent(label=part_name, text="", index=0, total=0, part_name=part_name, title=title)
    return slides[_clamp(verse_index, 0, len(slides) - 1)]
