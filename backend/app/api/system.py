"""Health and database status endpoints.
"""

from fastapi import APIRouter, Depends

import database
from app import state
from app.security import require_user

router = APIRouter()


@router.get("/health")
def health_check():
    status = database.db_status()
    return {
        "status": "ok",
        "engine": "MDIP PoC v1.2 (Supabase/SQLite + CPM + XGBoost Delay-Risk + Grounded SOP RAG)",
        "deployment": "Hybrid SaaS / Internal Enterprise",
        "database": status["active_engine"],
        "supabase_project_ref": status["supabase_project_ref"],
    }


@router.get("/api/health")
def api_health_check():
    status = database.db_status()
    return {
        "status": "ok",
        "engine": "MDIP PoC v1.2 (Supabase/SQLite + CPM + XGBoost Delay-Risk + Grounded SOP RAG)",
        "live": True,
        "baseline_filename": state.BASELINE_ANALYSIS.get("filename"),
        "database": status["active_engine"],
        "supabase_project_ref": status["supabase_project_ref"],
    }


@router.get("/api/v1/db/status")
def get_db_status(user: dict = Depends(require_user)):
    """Report active database persistence engine (Supabase Postgres or local SQLite fallback)."""
    raw = database.db_status()
    return {
        "active_engine": raw.get("active_engine"),
        "supabase_configured": raw.get("supabase_key_configured"),
        "supabase_reachable": raw.get("supabase_connected"),
        "supabase_project_ref": raw.get("supabase_project_ref"),
    }
