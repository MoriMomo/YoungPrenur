"""
Live inference for the delay-risk models.

- Per-task late probability (XGBClassifier) and expected slip days (XGBRegressor).
- Per-task root-cause drivers from XGBoost's built-in SHAP contributions (pred_contribs).
- Project-level risk via Monte Carlo simulation of slips propagated through the CPM network.
"""

import hashlib
import json
import os
from functools import lru_cache
from typing import Any, Dict, List

import numpy as np
import xgboost as xgb

from ml.features import EXTERNAL_CATEGORIES, FEATURE_NAMES, feature_label, feature_matrix, infer_category

ART_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "artifacts")
N_SIMULATIONS = 2000
# Committed due date = CPM baseline + project buffer (Critical Chain convention).
DEFAULT_PROJECT_BUFFER_RATIO = 0.15


@lru_cache(maxsize=1)
def _models():
    clf = xgb.Booster()
    clf.load_model(os.path.join(ART_DIR, "delay_risk_classifier.json"))
    reg = xgb.Booster()
    reg.load_model(os.path.join(ART_DIR, "delay_slip_regressor.json"))
    with open(os.path.join(ART_DIR, "model_card.json"), encoding="utf-8") as f:
        card = json.load(f)
    return clf, reg, card


def model_card() -> Dict[str, Any]:
    return _models()[2]


@lru_cache(maxsize=1)
def model_version() -> str:
    """Content hash of the active XGBoost artifacts (CRLF-normalized so Windows and Linux agree)."""
    h = hashlib.sha256()
    for name in ("delay_risk_classifier.json", "delay_slip_regressor.json", "model_card.json"):
        path = os.path.join(ART_DIR, name)
        with open(path, "rb") as f:
            h.update(f.read().replace(b"\r\n", b"\n"))
    return h.hexdigest()[:16]


def reload_models() -> Dict[str, Any]:
    """Clear the cached XGBoost boosters and reload updated artifacts from disk."""
    _models.cache_clear()
    model_version.cache_clear()
    return _models()[2]


COMPLETED_WORDS = ("completed", "complete", "done", "closed", "finished", "selesai")


def is_completed(t: Dict[str, Any]) -> bool:
    status = str(t.get("status_declared") or t.get("status") or "").lower()
    return any(w in status for w in COMPLETED_WORDS)


HIGH_RISK = 0.6
FALLBACK_WATCH = 0.35


def watch_threshold() -> float:
    """Lower edge of the watch band: the model card's tuned late/not-late cut-off (capped at HIGH_RISK).

    Tasks at or above it are the ones the model predicts will run late.
    """
    try:
        return min(float(model_card().get("decision_threshold", FALLBACK_WATCH)), HIGH_RISK)
    except Exception:
        return FALLBACK_WATCH


def _risk_level(p: float) -> str:
    return "HIGH" if p >= HIGH_RISK else ("MEDIUM" if p >= watch_threshold() else "LOW")


def _slip_caps(
    tasks: List[Dict[str, Any]],
    planned_arr: np.ndarray,
    actual_arr: np.ndarray,
) -> np.ndarray:
    """Cap predicted conditional slip at 0.75 * planned for internal work, relaxing for overrunning external tasks."""
    base_cap = np.where(planned_arr > 0.0, np.maximum(0.25, planned_arr * 0.75), 0.0)
    is_ext = np.array(
        [
            bool(t.get("external_dependency"))
            or (t.get("category") or infer_category(t.get("task", ""), t.get("work_center", ""))) in EXTERNAL_CATEGORIES
            for t in tasks
        ],
        dtype=bool,
    )
    overrun = np.maximum(0.0, actual_arr - planned_arr)
    ext_cap = np.maximum(base_cap, np.maximum(overrun * 1.25, np.minimum(10.0, planned_arr * 1.5)))
    return np.where((planned_arr > 0.0) & is_ext & (overrun > 0.0), ext_cap, base_cap)


def score_tasks(tasks: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Adds delay_risk, risk_level, expected_slip_days and drivers to each CPM-processed task."""
    if not tasks:
        return tasks
    clf, reg, card = _models()
    X_own = np.array(feature_matrix(tasks), dtype=float)
    upstream_idx = FEATURE_NAMES.index("upstream_slip_days")
    util_idx = FEATURE_NAMES.index("resource_utilization")
    for i, t in enumerate(tasks):
        if is_completed(t):
            continue
        variance = float(t["actual_days"]) - float(t["planned_days"])
        # Upstream delay already shifts downstream Early Start in Monte Carlo CPM; smoothly dampen
        # upstream_slip_days on zero-variance downstream tasks to avoid double-counting or cliffs.
        if variance <= 0.0:
            util = float(X_own[i, util_idx])
            scale = max(0.0, min(1.0, (util - 0.65) / 0.25))
            X_own[i, upstream_idx] *= scale

    dm = xgb.DMatrix(X_own, feature_names=FEATURE_NAMES)
    cal = card.get("platt_calibration")
    if isinstance(cal, dict) and "slope" in cal and "intercept" in cal:
        margins = clf.predict(dm, output_margin=True)
        proba = 1.0 / (1.0 + np.exp(-np.clip(float(cal["slope"]) * margins + float(cal["intercept"]), -40.0, 40.0)))
    else:
        proba = clf.predict(dm)
    planned_arr = np.array([max(0.0, float(t["planned_days"])) for t in tasks], dtype=float)
    actual_arr = np.array([max(0.0, float(t["actual_days"])) for t in tasks], dtype=float)
    max_prop_slip = _slip_caps(tasks, planned_arr, actual_arr)
    cond_slip = np.where(
        planned_arr > 0.0,
        np.clip(reg.predict(dm), 0.25, max_prop_slip),
        0.0,
    )
    contribs = clf.predict(dm, pred_contribs=True)[:, :-1]  # drop bias column

    for i, t in enumerate(tasks):
        if is_completed(t):
            # Outcome already known: no remaining risk, actual duration is final.
            realized = round(max(0.0, t["actual_days"] - t["planned_days"]), 2)
            t.update(delay_risk=0.0, risk_level="LOW", drivers=[], completed=True,
                     conditional_slip_days=realized, expected_slip_days=realized)
            t["_contribs"] = np.zeros(len(FEATURE_NAMES))
            continue
        if float(t["planned_days"]) <= 0.0:
            t.update(delay_risk=0.0, risk_level="LOW", drivers=[], completed=False,
                     conditional_slip_days=0.0, expected_slip_days=0.0)
            t["_contribs"] = np.zeros(len(FEATURE_NAMES))
            continue
        p = float(proba[i])
        cs = float(cond_slip[i])
        positive = sorted(
            ((FEATURE_NAMES[j], float(c)) for j, c in enumerate(contribs[i]) if c > 0.05),
            key=lambda x: x[1], reverse=True)
        t["delay_risk"] = round(p, 3)
        t["risk_level"] = _risk_level(p)
        t["conditional_slip_days"] = round(cs, 2)
        t["expected_slip_days"] = round(p * cs, 2)
        t["completed"] = False
        t["drivers"] = [{"feature": f, "label": feature_label(f), "contribution": round(c, 3)} for f, c in positive[:3]]
        t["_contribs"] = contribs[i]
    return tasks


def _derive_status(t: Dict[str, Any]) -> str:
    declared = t.get("status_declared") or t.get("status")
    if declared:
        return declared
    if t["variance_days"] > 0:
        return f"Delayed (+{int(t['variance_days'])}d)"
    if t["delay_risk"] >= HIGH_RISK:
        return "At Risk"
    return "On Track" if t["start_day"] == 0 else "Scheduled"


def _topo_order(tasks: List[Dict[str, Any]], index: Dict[str, int]) -> List[int]:
    n = len(tasks)
    indeg = [0] * n
    succ: List[List[int]] = [[] for _ in range(n)]
    for i, t in enumerate(tasks):
        for c in t.get("predecessors", []):
            if c in index and index[c] != i:
                succ[index[c]].append(i)
                indeg[i] += 1
    queue = [i for i in range(n) if indeg[i] == 0]
    order: List[int] = []
    while queue:
        u = queue.pop(0)
        order.append(u)
        for v in succ[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                queue.append(v)
    if len(order) != n:
        return sorted(range(n), key=lambda i: tasks[i].get("start_day", 0))
    return order


def simulate_project(
    tasks: List[Dict[str, Any]],
    buffer_days: float | None = None,
    seed: int = 7,
    buffer_ratio: float = DEFAULT_PROJECT_BUFFER_RATIO,
) -> Dict[str, float]:
    """
    Monte Carlo: sample correlated late events + conditional slips, re-run PDM forward pass.
    Combines plant-wide and per-work-center/vendor gamma frailty shocks across each run.
    delay_probability = P(finish later than the committed due date = baseline + project buffer).
    """
    rng = np.random.default_rng(seed)
    index = {t["code"]: i for i, t in enumerate(tasks)}
    order = _topo_order(tasks, index)
    planned = np.array([max(0.0, float(t["planned_days"])) for t in tasks], dtype=float)
    actual = np.array([max(0.0, float(t["actual_days"])) for t in tasks], dtype=float)
    p = np.array([t["delay_risk"] for t in tasks], dtype=float)
    max_prop_slip = _slip_caps(tasks, planned, actual)
    cond_mean = np.where(
        planned > 0.0,
        np.clip(np.array([
            float(t["conditional_slip_days"]) if t.get("conditional_slip_days") is not None
            else max(0.25, float(t.get("expected_slip_days", 0.5)) / max(float(t.get("delay_risk", 0.15)), 0.15))
            for t in tasks
        ], dtype=float), 0.25, max_prop_slip),
        0.0,
    )

    group_keys = [
        (t.get("work_center") or "").strip().lower()
        or t.get("category")
        or infer_category(t.get("task", ""), t.get("work_center", ""))
        for t in tasks
    ]
    unique_groups = {k: idx for idx, k in enumerate(dict.fromkeys(group_keys))}
    task_group_idx = np.array([unique_groups[k] for k in group_keys], dtype=int)

    plant_shock = rng.gamma(2.0, 0.5, size=(N_SIMULATIONS, 1))
    group_shocks = rng.gamma(2.0, 0.5, size=(N_SIMULATIONS, max(1, len(unique_groups))))
    shock = 0.5 * plant_shock + 0.5 * group_shocks[:, task_group_idx]

    p_eff = np.clip(1.0 - np.power(np.clip(1.0 - p[None, :], 1e-6, 1.0), shock), 0.0, 0.99)
    late = rng.random((N_SIMULATIONS, len(tasks))) < p_eff
    scale = (cond_mean[None, :] * (0.75 + 0.25 * shock)) / 2.0
    size = rng.gamma(2.0, np.maximum(scale, 1e-6)) * (cond_mean[None, :] > 0.0)
    base_dur = np.minimum(planned[None, :], actual[None, :])
    durations = np.maximum(actual[None, :], base_dur + late * size)
    for i, t in enumerate(tasks):
        if t.get("completed") or planned[i] <= 0.0:
            durations[:, i] = actual[i]

    task_links: List[List[tuple]] = []
    for i, t in enumerate(tasks):
        raw_links = t.get("pred_links") or [{"code": c, "rel": "FS", "lag_days": 0.0} for c in t.get("predecessors", [])]
        task_links.append([
            (index[l["code"]], str(l.get("rel", "FS")).upper(), float(l.get("lag_days", 0.0)))
            for l in raw_links
            if l["code"] in index and index[l["code"]] != i
        ])

    def finish(dur: np.ndarray) -> np.ndarray:
        es = np.zeros_like(dur)
        ef = np.zeros_like(dur)
        for i in order:
            floor = float(tasks[i].get("date_es_floor", 0.0))
            cur_es = np.full(dur.shape[0], floor, dtype=float)
            for p_idx, rel, lag in task_links[i]:
                if rel == "SS":
                    cand = es[:, p_idx] + lag
                elif rel == "FF":
                    cand = ef[:, p_idx] - dur[:, i] + lag
                elif rel == "SF":
                    cand = es[:, p_idx] - dur[:, i] + lag
                else:
                    cand = ef[:, p_idx] + lag
                cur_es = np.maximum(cur_es, cand)
            es[:, i] = np.maximum(0.0, cur_es)
            ef[:, i] = es[:, i] + dur[:, i]
        return ef.max(axis=1)

    baseline_end = float(finish(planned[None, :])[0])
    project_slip = finish(durations) - baseline_end
    if buffer_days is None:
        buffer_days = round(baseline_end * buffer_ratio, 1)
    return {
        "baseline_duration_days": round(baseline_end, 1),
        "project_buffer_days": float(buffer_days),
        "delay_probability": round(float((project_slip > buffer_days).mean()), 4),
        "any_slip_probability": round(float((project_slip > 0.5).mean()), 4),
        "expected_slip_days": round(float(project_slip.mean()), 2),
        "p50_slip_days": round(float(np.percentile(project_slip, 50)), 2),
        "p80_slip_days": round(float(np.percentile(project_slip, 80)), 2),
        "simulations": N_SIMULATIONS,
    }


def project_risk_drivers(tasks: List[Dict[str, Any]], total_slip: float, top_n: int = 4) -> List[Dict[str, Any]]:
    """Aggregate positive SHAP contributions across tasks (weighted by risk) into project drivers."""
    totals: Dict[str, float] = {}
    for t in tasks:
        for j, c in enumerate(t["_contribs"]):
            if c > 0:
                label = feature_label(FEATURE_NAMES[j])
                totals[label] = totals.get(label, 0.0) + float(c) * t["delay_risk"]
    s = sum(totals.values()) or 1.0
    ranked = sorted(totals.items(), key=lambda kv: kv[1], reverse=True)[:top_n]
    drivers = []
    for label, v in ranked:
        share = v / s
        days = share * total_slip
        drivers.append({
            "factor": label,
            "weight": f"{share:.0%}",
            "impact": f"{'High' if share >= 0.2 else 'Medium'} (+{days:.1f}d)",
        })
    return drivers


def _validation_phrase(card: Dict[str, Any]) -> str:
    """Quote the real held-out validation when it exists; it is the claim the product makes publicly."""
    real = card.get("real_validation_metrics") or {}
    if isinstance(real.get("roc_auc"), (int, float)):
        projects = real.get("n_projects")
        where = f"{projects} held-out real projects" if projects else "held-out real projects"
        return f"ROC-AUC {real['roc_auc']:.2f} on {where}"
    return f"test ROC-AUC {card['test_metrics']['roc_auc']:.2f}"


def analyze_schedule(
    tasks: List[Dict[str, Any]],
    project_name: str,
    buffer_days: float | None = None,
    buffer_ratio: float = DEFAULT_PROJECT_BUFFER_RATIO,
) -> Dict[str, Any]:
    """Score CPM-processed tasks and build the /risks/prediction payload."""
    score_tasks(tasks)
    sim = simulate_project(tasks, buffer_days, buffer_ratio=buffer_ratio)
    drivers = project_risk_drivers(tasks, sim["expected_slip_days"])
    card = model_card()
    out_tasks = []
    for t in tasks:
        out_tasks.append({
            "code": t["code"],
            "task": t["task"],
            "start_day": t["start_day"],
            "planned_days": int(round(t["planned_days"])),
            "actual_days": int(round(t["actual_days"])),
            "float_days": t["float_days"],
            "critical": t["critical"],
            "delay_risk": t["delay_risk"],
            "risk_level": t["risk_level"],
            "conditional_slip_days": t.get("conditional_slip_days", t["expected_slip_days"]),
            "expected_slip_days": t["expected_slip_days"],
            "status": _derive_status(t),
            "variance_days": max(0, int(round(t["variance_days"]))),
            "upstream_slip_days": t["upstream_slip_days"],
            "predecessors": t.get("predecessors", []),
            "pred_links": t.get("pred_links", [{"code": c, "rel": "FS", "lag_days": 0.0} for c in t.get("predecessors", [])]),
            "work_center": t.get("work_center", ""),
            "resource_utilization": t.get("resource_utilization"),
            "owner": t.get("owner", ""),
            "drivers": t["drivers"],
        })
    return {
        "project_name": project_name,
        "overall_delay_probability": round(sim["delay_probability"] * 100, 1),
        "critical_path_tasks_count": sum(1 for t in tasks if t["critical"]),
        "high_risk_tasks_count": sum(1 for t in tasks if t["delay_risk"] >= HIGH_RISK),
        "watch_threshold": watch_threshold(),
        "high_risk_threshold": HIGH_RISK,
        "estimated_project_slippage_days": sim["p50_slip_days"],
        "p80_slippage_days": sim["p80_slip_days"],
        "baseline_duration_days": sim["baseline_duration_days"],
        "project_buffer_days": sim["project_buffer_days"],
        "any_slip_probability": round(sim["any_slip_probability"] * 100, 1),
        "simulations": sim["simulations"],
        "risk_drivers": drivers,
        "tasks": out_tasks,
        "methodology": (
            f"CPM + XGBoost delay-risk model ({_validation_phrase(card)}) "
            f"+ Monte Carlo ({sim['simulations']:,} runs vs. {sim['project_buffer_days']:.1f}d project buffer)"
        ),
        "model": {
            "name": card["model"],
            "version": model_version(),
            "trained_at": card["trained_at"],
            "training_data": card["training_data"],
            "test_metrics": card["test_metrics"],
        },
    }
