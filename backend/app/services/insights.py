"""Live decisions derived from the active analysis.
"""

import re
from typing import Any, Dict, List, Optional, Tuple

import database
from ml.features import infer_category
from ml.predictor import watch_threshold


CATEGORY_ROUTING: Dict[str, tuple[str, str, str]] = {
    "procurement": ("Supply Chain", "SOP-SCM-12", "Supply Chain Lead"),
    "engineering": ("Engineering & R&D", "SOP-ENG-02", "Engineering Lead"),
    "stamping": ("Maintenance", "SOP-PRS-04", "Maintenance Lead"),
    "machining": ("Production Planning", "SOP-LINE2-OPT", "Production Supervisor"),
    "assembly": ("Production Planning", "SOP-LINE2-OPT", "Production Supervisor"),
    "subcontract": ("Supply Chain", "SOP-SCM-12", "Supply Chain Lead"),
    "quality": ("Engineering & R&D", "SOP-ENG-02", "QA / Metrology Lead"),
    "logistics": ("Supply Chain", "SOP-SCM-12", "Logistics Coordinator"),
    "other": ("Production Planning", "SOP-LINE2-OPT", "Operations Manager"),
}


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "item"


def _infer_task_category(task: Dict[str, Any]) -> str:
    return infer_category(str(task.get("task", "")), str(task.get("work_center", "")))


def _stream_workspace(workspace: Optional[str]) -> Optional[str]:
    if not workspace:
        return None
    return workspace[:-7] if workspace.endswith(":upload") else workspace


def _match_sop_for_context(
    query_text: str,
    sops: List[Dict[str, Any]],
    preferred_code: str = "",
) -> Tuple[str, str]:
    """Match the best user-indexed SOP clause for a task/alert; returns ('', '') when user has no SOPs."""
    if not sops:
        return "", ""
    q_low = query_text.lower()
    q_tokens = set(re.findall(r"[a-z0-9\-]{2,}", q_low))
    best_score = -1.0
    best_doc = None
    for doc in sops:
        code = str(doc.get("doc_code", "")).strip()
        score = 0.0
        if code and code.lower() in q_low:
            score += 8.0
        if preferred_code and code.upper() == preferred_code.upper():
            score += 2.0
        for kw in doc.get("keywords", []):
            kw_low = str(kw).strip().lower()
            if kw_low and kw_low in q_low:
                score += 3.0
        hay = f"{doc.get('title', '')} {doc.get('clause', '')} {doc.get('excerpt', '')}".lower()
        hay_tokens = set(re.findall(r"[a-z0-9\-]{2,}", hay))
        score += float(len(q_tokens & hay_tokens))
        if score > best_score:
            best_score = score
            best_doc = doc
    if best_doc and best_score > 0:
        return str(best_doc["doc_code"]), str(best_doc.get("clause", ""))
    if preferred_code:
        for doc in sops:
            if str(doc.get("doc_code", "")).upper() == preferred_code.upper():
                return str(doc["doc_code"]), str(doc.get("clause", ""))
    return str(sops[0]["doc_code"]), str(sops[0].get("clause", ""))


def compute_live_decisions(analysis: Dict[str, Any], workspace: Optional[str] = None) -> List[Dict[str, Any]]:
    """Derive prioritized HITL decision briefs from a schedule analysis & IRoom telemetry.

    `workspace` scopes sign-off statuses and SOP references to one user's workspace.
    """
    statuses = database.get_decision_statuses(workspace)
    stream_ws = _stream_workspace(workspace)
    user_sops = database.get_sops(workspace=stream_ws)
    materials = database.get_stream("materials", workspace=stream_ws)
    operations = database.get_stream("operations", workspace=stream_ws)
    drawings = database.get_stream("drawings", workspace=stream_ws)

    decisions: List[Dict[str, Any]] = []

    # 1. Task-level XGBoost & SHAP risk recommendations from the active schedule
    risk_tasks = sorted(
        [
            t for t in analysis.get("tasks", [])
            if float(t.get("delay_risk", 0)) >= watch_threshold() or float(t.get("variance_days", 0)) > 0
        ],
        key=lambda t: (float(t.get("delay_risk", 0)), float(t.get("expected_slip_days", 0))),
        reverse=True,
    )

    for t in risk_tasks[:6]:
        risk = float(t.get("delay_risk", 0))
        cat = _infer_task_category(t)
        dept, preferred_sop, default_owner = CATEGORY_ROUTING.get(cat, CATEGORY_ROUTING["other"])
        drivers = [d.get("label", "") for d in t.get("drivers", []) if d.get("label")]
        driver_summary = ", ".join(drivers[:2]) if drivers else "critical-path schedule sensitivity"
        slip = float(t.get("expected_slip_days", 0))
        var_days = int(t.get("variance_days", 0))
        confidence = round(max(0.55, min(0.98, risk if risk >= 0.55 else 0.72)) * 100)

        sop_code, sop_clause = _match_sop_for_context(
            f"{t.get('code', '')} {t.get('task', '')} {t.get('work_center', '')} {cat} {dept} {driver_summary}",
            user_sops,
            preferred_code="" if stream_ws else preferred_sop,
        )
        sop_phrase = (
            f"{sop_code} ({sop_clause})" if sop_code and sop_clause else sop_code
        )

        if risk >= 0.75 or (t.get("critical") and var_days >= 2):
            urgency, badge = "Urgent", "red"
        elif risk >= 0.55:
            urgency, badge = "High", "warn"
        else:
            urgency, badge = "Medium", "warn"

        action_id = f"act-{_slug(str(t['code']))}"
        persisted = statuses.get(action_id, {})

        decisions.append({
            "id": action_id,
            "title": f"Mitigate {t['code']}: {t['task']}",
            "urgency": urgency,
            "urgency_badge": badge,
            "department": dept,
            "confidence": confidence,
            "description": (
                f"XGBoost scores {t['code']} ({t.get('work_center') or 'work center'}) at "
                f"{risk:.0%} late probability (+{slip:.1f}d expected slip, +{var_days}d variance). "
                f"Primary SHAP drivers: {driver_summary}."
            ),
            "impact": (
                f"Reduces expected +{slip:.1f}d slip on {'critical path' if t.get('critical') else 'WBS chain'} "
                f"(P50 project slip currently +{analysis.get('estimated_project_slippage_days', 0):.1f}d)"
            ),
            "owner": t.get("owner") or default_owner,
            "due": "Immediate (within 4 hours)" if urgency == "Urgent" else "Before next shift handover",
            "source_doc": sop_code,
            "flagged": bool(persisted.get("flagged", False)),
            "status": persisted.get("status", "pending"),
            "override_reason": persisted.get("notes") if persisted.get("status") == "overridden" else None,
            "checklist": [
                f"Verify field telemetry & actual progress on {t['code']} ({t.get('work_center') or dept})",
                f"Review primary SHAP driver: {driver_summary}",
                f"Apply mitigation protocol under {sop_phrase} and log sign-off"
                if sop_phrase
                else "Verify procedure in SOP Knowledge Base and log sign-off",
            ],
        })

    # 2. Live IRoom telemetry anomalies (baseline workspace only; uploaded user schedules stay isolated)
    if analysis.get("source") != "upload":
        for mat in materials:
            cover = float(mat.get("stockCoverHours", 999))
            if cover <= 48:
                action_id = f"act-iroom-{_slug(str(mat.get('id', mat.get('partNumber', 'mat'))))}"
                persisted = statuses.get(action_id, {})
                mat_sop, _ = _match_sop_for_context(
                    f"procurement inventory stock cover supplier freight {mat.get('partNumber', '')} {mat.get('description', '')}",
                    user_sops,
                    preferred_code="" if stream_ws else "SOP-SCM-12",
                )
                decisions.append({
                    "id": action_id,
                    "title": f"Expedite Stock Cover for {mat.get('partNumber', 'Material')}",
                    "urgency": "Urgent" if cover <= 36 else "High",
                    "urgency_badge": "red" if cover <= 36 else "warn",
                    "department": "Supply Chain",
                    "confidence": round(max(0.75, float(mat.get("riskScore", 0.85))) * 100),
                    "description": (
                        f"{mat.get('description', mat.get('partNumber'))} has {int(cover)}h buffer remaining vs "
                        f"{mat.get('supplierLeadDays', 3)}-day vendor lead time ({mat.get('supplier', 'Supplier')})."
                    ),
                    "impact": f"Safeguards open purchase order {mat.get('openPo', 'PO-ACTIVE')} against line stoppage",
                    "owner": "Supply Chain Lead",
                    "due": "Within 4 hours",
                    "source_doc": mat_sop,
                    "flagged": bool(persisted.get("flagged", False)),
                    "status": persisted.get("status", "pending"),
                    "override_reason": persisted.get("notes") if persisted.get("status") == "overridden" else None,
                    "checklist": [
                        f"Verify physical warehouse stock for {mat.get('partNumber')} ({int(cover)}h remaining)",
                        f"Confirm expedited freight clearance against {mat.get('openPo', 'open PO')}",
                        f"Log supplier ETA confirmation under {mat_sop}" if mat_sop else "Log supplier ETA confirmation and SOP check",
                    ],
                })

        for op in operations:
            vib = str(op.get("vibrationSensor", "NORMAL")).upper()
            oee = float(op.get("oeePercent", 100))
            if vib == "ELEVATED" or oee < 75.0:
                action_id = f"act-iroom-{_slug(str(op.get('id', op.get('machineId', 'op'))))}"
                persisted = statuses.get(action_id, {})
                pref_op_sop = "SOP-PRS-04" if "press" in str(op.get("workCenter", "")).lower() else "SOP-LINE2-OPT"
                op_sop, _ = _match_sop_for_context(
                    f"maintenance vibration oee {op.get('workCenter', '')} {op.get('machineId', '')}",
                    user_sops,
                    preferred_code="" if stream_ws else pref_op_sop,
                )
                decisions.append({
                    "id": action_id,
                    "title": f"Inspect {op.get('machineId', op.get('workCenter', 'Work Center'))} Anomaly",
                    "urgency": "High" if vib == "ELEVATED" else "Medium",
                    "urgency_badge": "warn",
                    "department": "Maintenance",
                    "confidence": 86 if vib == "ELEVATED" else 80,
                    "description": (
                        f"{op.get('workCenter', 'Work center')} telemetry reports vibrationSensor={vib} "
                        f"and OEE={oee:.1f}% on active job {op.get('activeJob', 'scheduled run')}."
                    ),
                    "impact": "Prevents unplanned mechanical downtime and tool collision on stamping/machining bay",
                    "owner": op.get("operator") or "Maintenance Lead",
                    "due": "Before next batch changeover",
                    "source_doc": op_sop,
                    "flagged": bool(persisted.get("flagged", False)),
                    "status": persisted.get("status", "pending"),
                    "override_reason": persisted.get("notes") if persisted.get("status") == "overridden" else None,
                    "checklist": [
                        f"Inspect transducer & mechanical clearances on {op.get('machineId', 'machine')}",
                        f"Verify operator load & cycle speed ({oee:.1f}% OEE)",
                        f"Record preventive sign-off under {op_sop}" if op_sop else "Record preventive sign-off per ISO 9001 Cl. 7.5",
                    ],
                })

        for dwg in drawings:
            if dwg.get("criticalDwg") and "approved" not in str(dwg.get("status", "")).lower():
                action_id = f"act-iroom-{_slug(str(dwg.get('id', dwg.get('dwgNumber', 'dwg'))))}"
                persisted = statuses.get(action_id, {})
                dwg_sop, _ = _match_sop_for_context(
                    f"drawing engineering revision approval {dwg.get('dwgNumber', '')} {dwg.get('title', '')}",
                    user_sops,
                    preferred_code="" if stream_ws else "SOP-ENG-02",
                )
                decisions.append({
                    "id": action_id,
                    "title": f"Expedite Critical Sign-off: {dwg.get('dwgNumber', 'Drawing')}",
                    "urgency": "Urgent",
                    "urgency_badge": "red",
                    "department": "Engineering & R&D",
                    "confidence": 89,
                    "description": (
                        f"{dwg.get('title', 'Engineering drawing')} ({dwg.get('revision', 'Rev')}) submitted "
                        f"{dwg.get('submittedDate', '')} remains '{dwg.get('status', 'Pending')}'."
                    ),
                    "impact": "Unblocks critical-path CAM toolpath release and machining prep",
                    "owner": dwg.get("engineer") or "Engineering Lead",
                    "due": "Within 4 working hours",
                    "source_doc": dwg_sop,
                    "flagged": bool(persisted.get("flagged", False)),
                    "status": persisted.get("status", "pending"),
                    "override_reason": persisted.get("notes") if persisted.get("status") == "overridden" else None,
                    "checklist": [
                        f"Validate GD&T tolerances on {dwg.get('dwgNumber')} ({dwg.get('revision', '')})",
                        f"Execute sign-off check under {dwg_sop}" if dwg_sop else "Execute SLA sign-off and record verification",
                        "Release approved drawing to shop floor",
                    ],
                })

    urgency_rank = {"Urgent": 0, "High": 1, "Medium": 2}
    decisions.sort(key=lambda d: (bool(d["flagged"]), urgency_rank.get(d["urgency"], 9), -int(d["confidence"])))
    return decisions
