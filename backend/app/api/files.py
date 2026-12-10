"""Shared upload endpoint: read a file into a draft for the user to review (/api/v1/files/...)."""

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile

from app.security import file_extractions, require_user
from app.services.file_intake import MAX_UPLOAD_BYTES, IntakeError, draft, read_upload_bytes
from schedule_parser import ScheduleParseError

router = APIRouter()


@router.post("/api/v1/files/extract")
async def extract_file(
    purpose: str = Query(..., max_length=32),
    file: UploadFile = File(...),
    user: dict = Depends(require_user),
):
    """Read the file and return a draft; nothing is saved until the user confirms it elsewhere."""
    file_extractions.check(user["id"])
    try:
        content = await read_upload_bytes(file, MAX_UPLOAD_BYTES, "File")
    except IntakeError as e:
        raise HTTPException(status_code=e.status, detail=str(e))
    file_extractions.hit(user["id"])
    try:
        return draft(purpose, content, (file.filename or "upload").strip()[:200])
    except IntakeError as e:
        raise HTTPException(status_code=e.status, detail=str(e))
    except ScheduleParseError as e:
        raise HTTPException(status_code=422, detail=str(e))
