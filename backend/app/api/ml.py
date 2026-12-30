"""Model card and admin-only retraining (/api/v1/ml/...).
"""

import hmac
import logging
import os
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Request, UploadFile

import database
from app import state
from app.security import client_ip, ml_retrains, require_user
from app.services.file_intake import IntakeError, read_upload_bytes, validate_schedule_bytes
from ml.predictor import model_card, reload_models
from schedule_parser import ScheduleParseError

log = logging.getLogger("mdip.ml")

router = APIRouter()


@router.get("/api/v1/ml/model-card")
def get_model_card():
    """Training provenance, held-out metrics, and global feature importance of the delay-risk model."""
    return model_card()


@router.get("/api/v1/ml/history")
def get_ml_history(
    limit: int = Query(50, ge=1, le=200),
    user: Dict[str, Any] = Depends(require_user),
):
    """Newest-first prediction and SOP version history for this user's workspace (plus baseline retrains)."""
    return {
        "versions": database.get_prediction_versions(workspace=user["id"], limit=limit),
        "baseline_versions": database.get_prediction_versions(workspace=None, limit=limit),
    }


@router.get("/api/v1/ml/history/{version_id}")
def get_ml_history_version(version_id: str, user: Dict[str, Any] = Depends(require_user)):
    """One recorded version with its per-task predictions, next to the version before it for comparison."""
    found = database.get_prediction_version(version_id, workspace=user["id"])
    if not found:
        raise HTTPException(status_code=404, detail="Version not found.")
    return {"version": found[0], "previous": found[1]}


def _require_admin_key(provided: Optional[str]) -> None:
    """Model retraining changes what every user sees, so it needs MDIP_ADMIN_KEY (sent as X-Admin-Key)."""
    expected = os.environ.get("MDIP_ADMIN_KEY", "")
    if not expected:
        raise HTTPException(status_code=403, detail="Retraining is disabled: set MDIP_ADMIN_KEY on the server to enable it.")
    if not provided or not hmac.compare_digest(provided.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Missing or invalid X-Admin-Key header.")


@router.post("/api/v1/ml/retrain")
async def retrain_ml_models(
    request: Request,
    file: Optional[UploadFile] = File(None),
    project_id: Optional[str] = Query(None, description="Optional unique historical project identifier"),
    x_admin_key: Optional[str] = Header(None),
):
    """
    Ingest a COMPLETED CSV/XLSX schedule (planned vs. actual) into historical training data,
    retrain XGBoost, and hot-reload. Requires the X-Admin-Key header.
    The live (in-progress) schedule is never used as training data: its "actual" days are forecasts.
    """
    _require_admin_key(x_admin_key)
    ip = client_ip(request)
    ml_retrains.check(ip)
    try:
        from ml.train import ingest_historical_schedule, train_models
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Model retraining is disabled in this serverless runtime; run offline with requirements-dev.txt.",
        )

    if file is None or not file.filename:
        raise HTTPException(
            status_code=422,
            detail="Upload a completed historical schedule (CSV/XLSX with planned and actual durations) to retrain.",
        )
    try:
        content = await read_upload_bytes(file, 5 * 1024 * 1024, "Training schedule file")
        validate_schedule_bytes(content, file.filename, allow_documents=False)
    except IntakeError as e:
        raise HTTPException(status_code=e.status, detail=str(e))
    ml_retrains.hit(ip)
    try:
        df_new = ingest_historical_schedule(content, file.filename, project_id=project_id)
        ingested_rows = len(df_new)
    except ScheduleParseError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception:
        log.warning("Could not ingest training file %s", file.filename, exc_info=True)
        raise HTTPException(status_code=422, detail=f"Could not ingest training file {file.filename}.")

    card = train_models()
    reload_models()
    rescored = state.re_score_all()
    database.record_prediction_version("retrain", state.BASELINE_ANALYSIS, workspace=None)
    for uid, user_analysis in rescored:
        database.record_prediction_version("retrain", user_analysis, workspace=uid)
    return {
        "success": True,
        "ingested_tasks": ingested_rows,
        "model_card": card,
        "updated_prediction_summary": {
            "project_name": state.BASELINE_ANALYSIS.get("project_name"),
            "overall_delay_probability": state.BASELINE_ANALYSIS.get("overall_delay_probability"),
            "estimated_project_slippage_days": state.BASELINE_ANALYSIS.get("estimated_project_slippage_days"),
        },
    }
