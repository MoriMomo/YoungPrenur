# Project Map

## Purpose
MDIP ingests construction/industrial project schedules and predicts task delay risk, simulates P50/P80 project finish dates, explains drivers per task, and answers schedule/standard questions via a RAG copilot.

## Requirements
- Read schedules (CSV, Excel, Primavera P6 `.xer`, MS Project `.xml`).
- Predict which tasks are likely to slip and by how many days.
- Estimate project-level finish uncertainty (P50/P80) with correlated shocks.
- Retrieve relevant clauses/tasks for copilot Q&A with prompt-injection delimiting.

## Components
- Feature extraction (`backend/ml/features.py`): `CATEGORY_KEYWORDS`, `DEFAULT_UTILIZATION`, `NUMERIC_FEATURES`, `task_features()`, `feature_matrix()` (18 features: 9 numeric + 9 `wc_*` one-hot).
- Training (`backend/ml/train.py`): trains two-stage XGBoost models (`MODEL_PARAMS`: `max_depth=3, reg_alpha=0.5, reg_lambda=3.0, min_child_weight=3`); metrics recorded in `backend/ml/artifacts/model_card.json` (`51` projects, `936` tasks, `roc_auc: 0.7948` vs `baseline_rule_roc_auc: 0.5277`).
- Inference & simulation (`backend/ml/predictor.py`): `_models()`, `score_tasks()`, `watch_threshold()`, `HIGH_RISK=0.6`, TreeSHAP `pred_contribs=True`, `_slip_caps`, 2,000-run correlated Monte Carlo `simulate_project()`, `analyze_schedule()`.
- Copilot RAG (`backend/app/services/copilot.py`): `_tokenize` with `_STOPWORDS`, BM25 (`k1=1.5, b=0.75`), diversity reranking, task/IRoom matching, delimited prompt synthesis.
- API & Web (`backend/app/api/ml.py`, `backend/main.py`, `web/next.config.ts`): FastAPI backend and Next.js frontend.

## Main Flow
Implemented AI/ML pipeline:
`Schedule tasks` -> `task_features() / feature_matrix()` (18 features) -> `score_tasks()` (XGBoost Classifier `P(slip)` + XGBoost Regressor `E[slip days | slip]` + TreeSHAP drivers) -> `simulate_project()` (2,000-run Monte Carlo with Gamma frailty shocks) -> `analyze_schedule()` / `backend/app/api/ml.py`.

Implemented Copilot RAG flow:
`User query` -> `_tokenize()` -> `BM25 (k1=1.5, b=0.75)` + diversity rerank + task/IRoom match -> delimited prompt -> LLM response.

## Data and Trust Boundaries
- Backend API (`backend/main.py`, `backend/app/api/ml.py`) enforces rate limits, upload/XML/PDF protections, and XML-delimited prompt synthesis for copilot inputs.
- Storage, auth details, and external LLM provider wiring outside the AI/ML modules are marked uninspected here.

## Build and Deployment
- `python -m ml.train` (in `backend/`): retrains ML artifacts and updates `model_card.json`.
- `unittest discover -s tests -p "test_*.py"` (in `backend/`): 82 tests passing.

## Unknowns
- Exact runtime data-loading path inside `train.py` (synthetic vs real dataset split details not yet inspected in this learning session).
