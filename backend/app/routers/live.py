import re
import json
import time

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import SessionLocal, get_db
from ..live_state import connection_manager, live_state
from ..slide_resolver import build_slides, item_theme, paginate_text, resolve_slide

router = APIRouter(tags=["live"])

DEFAULT_MAX_CHARS = 420


def max_chars_per_slide(db: Session) -> int:
    settings = db.get(models.Settings, 1)
    if settings is None or settings.max_chars_per_slide is None:
        return DEFAULT_MAX_CHARS
    return settings.max_chars_per_slide


def _current_item(db: Session) -> models.MassPlanItem | None:
    if live_state.item_id is None:
        return None
    return db.get(models.MassPlanItem, live_state.item_id)


def _current_slide(db: Session) -> schemas.SlideContent | None:
    # Still resolved while blanked: "clear" and "logo" keep the theme
    # background up, and the operator console shows what will come back.
    item = _current_item(db)
    if item is None:
        return None
    return resolve_slide(item, live_state.verse_index, max_chars_per_slide(db))


def _current_theme(db: Session) -> schemas.ThemeOut | None:
    item = _current_item(db)
    return item_theme(item) if item is not None else None


def snapshot(db: Session) -> schemas.LiveStateOut:
    return live_state.to_out(slide=_current_slide(db), theme=_current_theme(db))


async def publish(db: Session) -> schemas.LiveStateOut:
    out = snapshot(db)
    await connection_manager.broadcast({"type": "live_state", "payload": out.model_dump(mode="json")})
    return out


def _mark_changed() -> None:
    live_state.last_advance = time.monotonic()
    # Every new slide starts playing; a pause only applies to the slide it
    # was pressed on.
    live_state.media_paused = False


@router.get("/api/live/state", response_model=schemas.LiveStateOut)
def get_live_state(db: Session = Depends(get_db)):
    return snapshot(db)


@router.post("/api/live/go-live", response_model=schemas.LiveStateOut)
async def go_live(payload: schemas.GoLiveRequest, db: Session = Depends(get_db)):
    item = db.get(models.MassPlanItem, payload.item_id)
    if item is None or item.mass_plan_id != payload.mass_plan_id:
        raise HTTPException(status_code=404, detail="Mass plan item not found")
    live_state.mass_plan_id = payload.mass_plan_id
    live_state.item_id = payload.item_id
    live_state.verse_index = max(payload.verse_index, 0)
    live_state.return_index = None
    live_state.is_blank = False
    _mark_changed()
    return await publish(db)


def _plan_items(db: Session) -> list[models.MassPlanItem]:
    if live_state.mass_plan_id is None:
        return []
    plan = db.get(models.MassPlan, live_state.mass_plan_id)
    if plan is None:
        return []
    return sorted(plan.items, key=lambda i: i.order_index)


def _slide_count(item: models.MassPlanItem, db: Session) -> int:
    return len(build_slides(item, max_chars_per_slide(db)))


def _resume_target(slides: list[schemas.SlideContent], return_index: int) -> int:
    """Where to continue after an out-of-order chorus: the slide after the
    stanza we left — skipping a chorus written out right there, so we don't
    sing it twice."""
    target = return_index + 1
    while target < len(slides) and slides[target].kind == "chorus":
        target += 1
    return target


async def _step_slide(db: Session, delta: int) -> schemas.LiveStateOut:
    """Next/previous slide — flowing across part boundaries.

    Stepping past the last slide of a part continues into the first slide of
    the next part (and back from the first into the previous part's last), so
    a single clicker button walks the whole Mass without the operator having
    to think about where one part ends.

    After the Chorus button, Next walks through the chorus and then resumes
    at the stanza after the one that was showing; Back returns to it.
    """
    item = _current_item(db)
    if item is None:
        raise HTTPException(status_code=400, detail="Nothing is live")

    slides = build_slides(item, max_chars_per_slide(db))
    count = len(slides)
    target = live_state.verse_index + delta

    returning = live_state.return_index
    if returning is not None and 0 <= live_state.verse_index < count:
        current = slides[live_state.verse_index]
        in_chorus = current.kind == "chorus"
        if not in_chorus:
            live_state.return_index = None
        elif delta > 0 and current.sub_index + 1 >= current.sub_total:
            # Finished the chorus: pick up where we left off.
            live_state.return_index = None
            target = _resume_target(slides, returning)
        elif delta < 0 and current.sub_index == 0:
            live_state.return_index = None
            target = returning

    if 0 <= target < count:
        live_state.verse_index = target
    else:
        live_state.return_index = None
        items = _plan_items(db)
        ids = [i.id for i in items]
        position = ids.index(item.id) if item.id in ids else -1
        neighbour = position + (1 if delta > 0 else -1)
        if position == -1 or not 0 <= neighbour < len(items):
            # Already at the very start or end of the Mass: stay put.
            live_state.verse_index = max(0, min(live_state.verse_index, max(count - 1, 0)))
        else:
            next_item = items[neighbour]
            live_state.item_id = next_item.id
            live_state.verse_index = 0 if delta > 0 else max(_slide_count(next_item, db) - 1, 0)

    live_state.is_blank = False
    _mark_changed()
    return await publish(db)


@router.post("/api/live/chorus", response_model=schemas.LiveStateOut)
async def show_chorus(db: Session = Depends(get_db)):
    """Bring up the live song's chorus now, remembering where we were so the
    next Next continues with the following stanza."""
    item = _current_item(db)
    if item is None:
        raise HTTPException(status_code=400, detail="Nothing is live")
    slides = build_slides(item, max_chars_per_slide(db))
    first_chorus = next((i for i, s in enumerate(slides) if s.kind == "chorus"), None)
    if first_chorus is None:
        raise HTTPException(status_code=400, detail="This part has no chorus")
    current = slides[live_state.verse_index] if 0 <= live_state.verse_index < len(slides) else None
    if current is None or current.kind != "chorus":
        live_state.return_index = live_state.verse_index
    live_state.verse_index = first_chorus
    live_state.is_blank = False
    _mark_changed()
    return await publish(db)


@router.post("/api/live/next-verse", response_model=schemas.LiveStateOut)
async def next_verse(db: Session = Depends(get_db)):
    return await _step_slide(db, 1)


@router.post("/api/live/prev-verse", response_model=schemas.LiveStateOut)
async def prev_verse(db: Session = Depends(get_db)):
    return await _step_slide(db, -1)


async def _step_item(db: Session, delta: int) -> schemas.LiveStateOut:
    if live_state.mass_plan_id is None:
        raise HTTPException(status_code=400, detail="No mass plan is live")
    items = _plan_items(db)
    if not items:
        raise HTTPException(status_code=404, detail="Mass plan has no parts")
    ids = [i.id for i in items]
    try:
        current_index = ids.index(live_state.item_id)
    except ValueError:
        current_index = 0
    new_index = max(0, min(current_index + delta, len(ids) - 1))
    live_state.item_id = ids[new_index]
    live_state.verse_index = 0
    live_state.return_index = None
    live_state.is_blank = False
    _mark_changed()
    return await publish(db)


@router.post("/api/live/next-item", response_model=schemas.LiveStateOut)
async def next_item(db: Session = Depends(get_db)):
    return await _step_item(db, 1)


@router.post("/api/live/prev-item", response_model=schemas.LiveStateOut)
async def prev_item(db: Session = Depends(get_db)):
    return await _step_item(db, -1)


@router.post("/api/live/blank", response_model=schemas.LiveStateOut)
async def set_blank(payload: schemas.BlankRequest, db: Session = Depends(get_db)):
    live_state.is_blank = payload.blank
    if payload.blank:
        live_state.blank_mode = payload.mode
    live_state.last_advance = time.monotonic()
    return await publish(db)


@router.post("/api/live/clear", response_model=schemas.LiveStateOut)
async def clear_live(db: Session = Depends(get_db)):
    """Take everything off the screen and forget what was live."""
    live_state.mass_plan_id = None
    live_state.item_id = None
    live_state.verse_index = 0
    live_state.return_index = None
    live_state.is_blank = False
    _mark_changed()
    return await publish(db)


@router.post("/api/live/media", response_model=schemas.LiveStateOut)
async def control_media(payload: schemas.MediaControlRequest, db: Session = Depends(get_db)):
    if payload.action == "play":
        live_state.media_paused = False
    elif payload.action == "pause":
        live_state.media_paused = True
    elif payload.action == "toggle":
        live_state.media_paused = not live_state.media_paused
    elif payload.action == "restart":
        live_state.media_paused = False
        live_state.media_restart_token += 1
    live_state.last_advance = time.monotonic()
    return await publish(db)


@router.post("/api/live/display-info", response_model=schemas.LiveStateOut)
async def display_info(payload: schemas.DisplayInfoRequest, db: Session = Depends(get_db)):
    if payload.width > 0 and payload.height > 0:
        if (payload.width, payload.height) != (live_state.display_width, live_state.display_height):
            live_state.display_width = payload.width
            live_state.display_height = payload.height
            return await publish(db)
    return snapshot(db)


@router.post("/api/live/media-ended", response_model=schemas.LiveStateOut)
async def media_ended(payload: schemas.MediaEndedRequest, db: Session = Depends(get_db)):
    """A non-looping video finished on the display. If its gallery
    auto-advances, move on — but only if that video is still what's live, so
    a late or duplicate report (two display windows) can't skip a slide."""
    if (
        live_state.is_blank
        or live_state.item_id != payload.item_id
        or live_state.verse_index != payload.verse_index
    ):
        return snapshot(db)
    item = _current_item(db)
    if item is None or item.content_type != "gallery" or item.gallery_item is None:
        return snapshot(db)
    if not item.gallery_item.autoslide_seconds:
        return snapshot(db)
    count = _slide_count(item, db)
    if count > 1:
        live_state.verse_index = (live_state.verse_index + 1) % count
        _mark_changed()
        return await publish(db)
    return snapshot(db)


@router.post("/api/live/paginate", response_model=list[str])
def paginate_preview(payload: schemas.PaginateRequest, db: Session = Depends(get_db)):
    """How a block of text would be split into slides — lets editors and the
    Settings preview show the real result before anything goes live."""
    max_chars = payload.max_chars if payload.max_chars is not None else max_chars_per_slide(db)
    pages: list[str] = []
    # Same rule as build_slides: a blank line is an explicit slide break.
    for section in [p for p in re.split(r"\n\s*\n", payload.text) if p.strip()]:
        pages.extend(paginate_text(section, max_chars))
    return pages


@router.websocket("/ws/display")
async def display_socket(websocket: WebSocket):
    await connection_manager.connect(websocket)
    try:
        # Short-lived session just for the initial snapshot — a websocket can
        # stay open for hours, and holding a DB session that long is wasteful.
        db = SessionLocal()
        try:
            await websocket.send_json({"type": "live_state", "payload": snapshot(db).model_dump(mode="json")})
            settings = db.get(models.Settings, 1)
            if settings is not None:
                await websocket.send_json(
                    {
                        "type": "settings",
                        "payload": schemas.SettingsOut.model_validate(settings).model_dump(mode="json"),
                    }
                )
        finally:
            db.close()
        while True:
            raw = await websocket.receive_text()
            # Clients may ping to keep the connection alive through idle
            # periods; nothing else is accepted over the socket.
            try:
                if json.loads(raw).get("type") == "ping":
                    await websocket.send_json({"type": "pong"})
            except (ValueError, AttributeError):
                pass
    except WebSocketDisconnect:
        pass
    finally:
        connection_manager.disconnect(websocket)
