import asyncio
import time

from . import models
from .database import SessionLocal
from .live_state import live_state
from .slide_resolver import build_slides

TICK_SECONDS = 0.5


async def _tick() -> None:
    if live_state.is_blank or live_state.item_id is None:
        return
    # Imported here to avoid a circular import (the live router imports the
    # modules this one does).
    from .routers.live import max_chars_per_slide, publish

    db = SessionLocal()
    try:
        item = db.get(models.MassPlanItem, live_state.item_id)
        if item is None or item.content_type != "gallery" or item.gallery_item is None:
            return
        interval = item.gallery_item.autoslide_seconds
        if not interval:
            return
        slides = build_slides(item, max_chars_per_slide(db))
        if len(slides) <= 1:
            return
        current = slides[min(live_state.verse_index, len(slides) - 1)]
        # Videos advance when they finish playing (reported by the display via
        # /api/live/media-ended), not on the image timer — and a paused one
        # holds the slideshow until the operator resumes it.
        if current.media_type == "video" or live_state.media_paused:
            return
        if time.monotonic() - live_state.last_advance < interval:
            return
        live_state.verse_index = (live_state.verse_index + 1) % len(slides)
        live_state.last_advance = time.monotonic()
        await publish(db)
    finally:
        db.close()


async def autoslide_loop() -> None:
    """Advances a live gallery's image automatically on its configured
    interval and broadcasts the change, so every connected window (operator
    preview and the actual display) stays in sync without drifting apart."""
    while True:
        await asyncio.sleep(TICK_SECONDS)
        try:
            await _tick()
        except Exception:
            # Never let one bad tick kill the whole background loop.
            pass
