"""Append-only prediction and SOP version snapshots for auditability."""

import hashlib
import json
import urllib.parse
from typing import Any, Dict, List, Optional, Tuple
from uuid import uuid4

from database._core import _connect, _from_jsonb, _now_iso, _sb_request, _supabase_key, log
from database.plant_data import get_sops


def _norm_links(task: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw = task.get("pred_links")
    if raw:
        return [
            {
                "code": str(link.get("code") or ""),
                "rel": str(link.get("rel") or "FS"),
                "lag_days": float(link.get("lag_days") or 0),
            }
            for link in raw
        ]
    return [
        {"code": str(code), "rel": "FS", "lag_days": 0.0}
        for code in (task.get("predecessors") or [])
    ]


def compute_schedule_hash(tasks: List[Dict[str, Any]]) -> str:
    """First 16 hex chars of SHA-256 over canonical schedule fields (numbers normalized to float)."""
    canonical = []
    for t in tasks or []:
        planned = float(t.get("planned_days") or 0)
        actual = float(t["actual_days"] if t.get("actual_days") is not None else planned)
        util = t.get("resource_utilization")
        canonical.append({
            "code": str(t.get("code") or ""),
            "task": str(t.get("task") or ""),
            "planned_days": planned,
            "actual_days": actual,
            "float_days": float(t.get("float_days") or 0),
            "critical": bool(t.get("critical", False)),
            "predecessors": [str(p) for p in (t.get("predecessors") or [])],
            "pred_links": _norm_links(t),
            "work_center": str(t.get("work_center") or ""),
            "resource_utilization": float(util) if util is not None else None,
        })
    payload = json.dumps(canonical, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


def compute_sop_hash(sops: List[Dict[str, Any]]) -> str:
    """First 16 hex chars of SHA-256 over sorted SOP clauses (ignoring updated_at)."""
    canonical = sorted(
        (
            {
                "doc_code": str(d.get("doc_code") or ""),
                "clause": str(d.get("clause") or ""),
                "title": str(d.get("title") or ""),
                "excerpt": str(d.get("excerpt") or ""),
                "keywords": sorted(str(k) for k in (d.get("keywords") or [])),
            }
            for d in (sops or [])
        ),
        key=lambda item: (item["doc_code"], item["clause"], item["title"]),
    )
    payload = json.dumps(canonical, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


_FIELDS = (
    "version_id,created_at,trigger,workspace,project_name,schedule_hash,"
    "model_version,model_trained_at,sop_version_hash,task_count,high_risk_count,"
    "overall_delay_probability,p50_slippage_days,p80_slippage_days"
)


def record_prediction_version(
    trigger: str,
    analysis: Dict[str, Any],
    workspace: Optional[str] = None,
    sop_hash: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Append a compact prediction/SOP version row. Never raises so caller workflows never fail."""
    try:
        tasks = analysis.get("tasks") or []
        model_info = analysis.get("model") or {}
        row = {
            "version_id": f"VER-{uuid4().hex[:12]}",
            "created_at": _now_iso(),
            "trigger": trigger,
            "workspace": workspace,
            "project_name": analysis.get("project_name"),
            "schedule_hash": analysis.get("schedule_hash") or compute_schedule_hash(tasks),
            "model_version": model_info.get("version"),
            "model_trained_at": model_info.get("trained_at"),
            "sop_version_hash": sop_hash if sop_hash is not None else compute_sop_hash(get_sops(workspace=workspace)),
            "task_count": len(tasks),
            "high_risk_count": int(analysis.get("high_risk_tasks_count") or 0),
            "overall_delay_probability": analysis.get("overall_delay_probability"),
            "p50_slippage_days": analysis.get("estimated_project_slippage_days"),
            "p80_slippage_days": analysis.get("p80_slippage_days"),
            "tasks": [
                {
                    "code": t.get("code"),
                    "task": t.get("task"),
                    "delay_risk": t.get("delay_risk"),
                    "expected_slip_days": t.get("expected_slip_days"),
                }
                for t in tasks
            ],
        }
        with _connect() as conn:
            conn.execute(
                """
                INSERT INTO prediction_versions (
                    version_id, created_at, trigger, workspace, project_name, schedule_hash,
                    model_version, model_trained_at, sop_version_hash, task_count, high_risk_count,
                    overall_delay_probability, p50_slippage_days, p80_slippage_days, tasks
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    row["version_id"], row["created_at"], row["trigger"], row["workspace"],
                    row["project_name"], row["schedule_hash"], row["model_version"],
                    row["model_trained_at"], row["sop_version_hash"], row["task_count"],
                    row["high_risk_count"], row["overall_delay_probability"],
                    row["p50_slippage_days"], row["p80_slippage_days"],
                    json.dumps(row["tasks"]),
                ),
            )
        if _supabase_key():
            try:
                _sb_request("POST", "prediction_versions", body=row, prefer="return=minimal")
            except Exception:
                log.warning("Supabase: failed to mirror prediction_version %s", row["version_id"], exc_info=True)
        return row
    except Exception:
        log.warning("Failed to record prediction_version (trigger=%s)", trigger, exc_info=True)
        return None


def get_prediction_versions(workspace: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    """Return newest-first version snapshots for one workspace (None = baseline)."""
    if _supabase_key():
        try:
            params = {
                "select": _FIELDS,
                "order": "id.desc",
                "limit": str(limit),
                "workspace": f"eq.{workspace}" if workspace else "is.null",
            }
            rows = _sb_request("GET", "prediction_versions", query=urllib.parse.urlencode(params))
            if isinstance(rows, list):
                return rows
        except Exception:
            log.warning("Supabase: failed to read prediction_versions; falling back to SQLite", exc_info=True)

    with _connect() as conn:
        if workspace is None:
            rows = conn.execute(
                f"SELECT {_FIELDS} FROM prediction_versions WHERE workspace IS NULL ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        else:
            rows = conn.execute(
                f"SELECT {_FIELDS} FROM prediction_versions WHERE workspace = ? ORDER BY id DESC LIMIT ?",
                (workspace, limit),
            ).fetchall()
    return [dict(row) for row in rows]


def get_prediction_version(
    version_id: str, workspace: str
) -> Optional[Tuple[Dict[str, Any], Optional[Dict[str, Any]]]]:
    """One version of this workspace with its per-task predictions, and the version before it."""
    if _supabase_key():
        def fetch(**filters: str) -> Optional[Dict[str, Any]]:
            params = {
                "select": f"id,{_FIELDS},tasks", "workspace": f"eq.{workspace}", "order": "id.desc", "limit": "1", **filters
            }
            rows = _sb_request("GET", "prediction_versions", query=urllib.parse.urlencode(params))
            return rows[0] if rows else None

        try:
            version = fetch(version_id=f"eq.{version_id}")
            return (version, fetch(id=f"lt.{version['id']}")) if version else None
        except Exception:
            log.warning("Supabase: failed to read prediction_version; falling back to SQLite", exc_info=True)

    with _connect() as conn:
        rows = conn.execute(
            f"""
            SELECT {_FIELDS}, tasks FROM prediction_versions
            WHERE workspace = ? AND id <= (SELECT id FROM prediction_versions WHERE version_id = ? AND workspace = ?)
            ORDER BY id DESC LIMIT 2
            """,
            (workspace, version_id, workspace),
        ).fetchall()
    found = [{**dict(row), "tasks": _from_jsonb(row["tasks"])} for row in rows]
    return (found[0], found[1] if len(found) > 1 else None) if found else None


def record_sop_change_version(
    analysis: Dict[str, Any],
    workspace: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Record a sop_change snapshot only when the workspace's SOP hash actually changed."""
    try:
        current_hash = compute_sop_hash(get_sops(workspace=workspace))
        latest = get_prediction_versions(workspace=workspace, limit=1)
        prior_hash = latest[0]["sop_version_hash"] if latest else compute_sop_hash([])
        if current_hash == prior_hash:
            return None
        return record_prediction_version("sop_change", analysis, workspace=workspace, sop_hash=current_hash)
    except Exception:
        log.warning("Failed to record sop_change version", exc_info=True)
        return None
