import uuid
from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile

from .. import schemas
from ..database import APP_DIR

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

UPLOAD_DIR = APP_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".bmp", ".svg"}
VIDEO_EXTENSIONS = {".mp4", ".m4v", ".webm", ".mov", ".ogv", ".ogg", ".mkv"}
CHUNK_BYTES = 1024 * 1024


def media_type_for(filename: str) -> str | None:
    ext = Path(filename).suffix.lower()
    if ext in IMAGE_EXTENSIONS:
        return "image"
    if ext in VIDEO_EXTENSIONS:
        return "video"
    return None


@router.post("", response_model=schemas.UploadOut)
async def upload_media(file: UploadFile):
    """Stores an image or video. No size cap — files are streamed to disk in
    1 MB chunks rather than read into memory, so a multi-gigabyte video is as
    safe to upload as a small photo."""
    ext = Path(file.filename or "").suffix.lower()
    media_type = media_type_for(file.filename or "")
    if media_type is None:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext or '?'}'. Use an image "
            f"({', '.join(sorted(IMAGE_EXTENSIONS))}) or a video ({', '.join(sorted(VIDEO_EXTENSIONS))}).",
        )

    filename = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / filename
    size = 0
    try:
        with dest.open("wb") as out:
            while chunk := await file.read(CHUNK_BYTES):
                out.write(chunk)
                size += len(chunk)
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    return schemas.UploadOut(url=f"/uploads/{filename}", media_type=media_type, size_bytes=size)
