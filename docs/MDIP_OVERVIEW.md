# MDIP — Manufacturing Decision Intelligence Platform

**Early-warning schedule delay-risk prediction, explainable root causes, and human-in-the-loop (HITL) governance for project-based manufacturing.**

---

## 1. What MDIP Solves

Project-based manufacturers (CNC machining, tool & die, precision fabrication, and sub-assembly plants) manage schedules in Excel, MS Project, or Primavera P6. Traditional spreadsheets and rule-of-thumb checks catch delays only after a work center stalls.

MDIP sits on top of existing schedule exports—with **zero ERP rip-and-replace**—and answers three questions in under a second:
1. **Which tasks will slip?** Every incomplete task receives a calibrated delay probability and expected slip days.
2. **Why is it at risk?** Exact TreeSHAP drivers pinpoint whether the issue is forecast overrun, thin float buffer, upstream predecessor slippage, subcontract lead time, or work-center load.
3. **What should the supervisor do?** A grounded SOP Copilot cites the matching plant procedure, and a named supervisor authorizes or overrides the action into an immutable ISO 9001-ready audit log.

---

## 2. System Architecture

```mermaid
flowchart LR
  User["Plant User / Public Inspector"] --> Web["Next.js 16 Frontend (Vercel)"]
  Web -->|"Supabase Auth (Email / Google OAuth)"| SB["Supabase Auth & Postgres"]
  Web -->|"Bearer JWT + REST"| API["FastAPI Backend (Vercel / Python)"]
  API --> Parser["Schedule Parser (.csv, .xlsx, .xer, .xml, .pdf, .docx)"]
  Parser --> CPM["Deterministic PDM / CPM Engine"]
  CPM --> ML["XGBoost Hurdle Model + TreeSHAP"]
  ML --> MC["2,000-Run Correlated Monte Carlo"]
  API --> Copilot["Grounded SOP Copilot (IDF + Optional LLM)"]
  API --> DB["Supabase Postgres (SQLite Fallback)"]
```

---

## 3. How the Machine Learning & Simulation Pipeline Works

### A. Deterministic Schedule Parsing & CPM (`backend/schedule_parser/`)
- **Supported formats**: `.csv`, `.xlsx`/`.xlsm`/`.xls`, Primavera P6 `.xer`, MS Project `.xml` (plus `.pdf` and `.docx` in authenticated workspaces).
- **PDM / CPM Network (`cpm.py`)**: Topological sort with cycle detection, `FS` / `SS` / `FF` / `SF` dependencies with lags, connected-component float isolation (prevents fake float across unrelated work orders), and time-weighted work-center concurrency.

### B. 18-Feature Engineering (`backend/ml/features.py`)
Each task is mapped to **9 numeric signals** (`planned_days`, `float_days`, `on_critical_path`, `forecast_variance_days`, `upstream_slip_days`, `external_dependency`, `n_predecessors`, `resource_utilization`, `drawing_revisions`) and **9 one-hot work-center categories** (`subcontract`, `procurement`, `engineering`, `stamping`, `machining`, `assembly`, `quality`, `logistics`, `other`).

### C. Two-Stage XGBoost Hurdle Model (`backend/ml/predictor.py`)
1. **Stage 1 — Late Classifier**: Predicts $P(\text{late})$ (chance the task finishes beyond its CPM total float + `0.5d` tolerance).
   - **PASS**: `< 0.25` (or completed tasks)
   - **WATCH (`MEDIUM`)**: `0.25` to `< 0.60` (threshold `0.25` tuned for max F1 on held-out real projects)
   - **HOLD (`HIGH`)**: `>= 0.60`
2. **Stage 2 — Conditional Slip Regressor**: Trained on late tasks (`late == 1`) to predict expected slip days, bounded by task-type guardrails (`_slip_caps`).
3. **Explainability (TreeSHAP)**: Computes exact `pred_contribs` per task, surfacing the top 3 positive risk drivers in plain shop-floor language.

### D. 2,000-Run Correlated Monte Carlo (`simulate_project`)
Samples nested Gamma frailty shocks (plant-wide + per work center/vendor) across **2,000** topological forward passes to produce `P50` / `P80` project slippage and `P(finish > baseline + 15% buffer)`.

### E. Verified Model Performance (`backend/ml/artifacts/model_card.json`)
- **Training corpus**: `12,004` tasks across `1,151` projects (`4,149` real historical tasks from `251` projects at `5x` weight + `7,855` synthetic tasks from `900` projects).
- **Held-out validation (`51` unseen real projects, `936` tasks, threshold `0.25`)**:
  - **ROC-AUC**: **`0.7833`** vs. **`0.5277`** rule-based baseline
  - **Accuracy**: **`0.8237`** | **Precision**: `0.3553` | **Recall**: `0.4463` | **F1**: `0.3956`
  - **Slip MAE**: **`0.69` days** overall (`2.989` days conditional on late tasks)

---

## 4. Core Platform Capabilities

- **Public Schedule Inspector**: Instant anonymous scoring on `/api/v1/scheduler/inspect` (`2 MB` cap, rate-limited, nothing stored).
- **Role-Scoped Operations Cockpit (`/dashboard`)**: Bilingual (`EN` / `ID`) workspace for 6 plant roles (Operations Manager, Plant Manager, Production Supervisor, Maintenance Lead, Quality Manager, Supply Chain Lead).
- **Grounded SOP Copilot**: IDF-weighted retrieval over indexed plant SOPs with clause-level citations and optional DeepSeek/Gemini synthesis. Includes an **On-Premise mode** (`X-MDIP-Deployment: internal`) that disables all external LLM calls.
- **HITL Decision Sign-Off & Audit Log**: Supervisors must `Authorize` or `Override` (with mandatory reason notes) every flagged decision; all sign-offs are bound to the authenticated user token and written to an exportable audit log.
- **IRoom System Connectors**: 5 plant telemetry streams (`materials`, `progress`, `drawings`, `quotations`, `operations`) scoped per user workspace.

---

## 5. Security, Sanitization & Deployment Architecture

- **Authentication & Isolation**: Supabase Auth (Email + Google OAuth) verified via JWKS (`ES256`/`RS256`) on every protected FastAPI route. User schedules, SOPs, IRoom records, and audit logs are isolated per workspace.
- **Upload & Parser Defense**:
  - Bounded chunked reads (`read_upload_bytes`) and magic-byte `sniff()` verification (prevents extension spoofing).
  - XLSX/DOCX ZIP-bomb protection (`<= 40 MB` unpacked, `<= 200` entries).
  - `defusedxml` for MS Project `.xml` and `.docx` parsing (blocks XXE/entity expansion) and `100`-page PDF cap.
  - CSV formula-injection neutralization (`'`, `=`, `+`, `-`, `@`) on historical ingestion.
- **API & LLM Protection**:
  - Per-IP and per-user rate limiters across public inspection, Copilot chat, file extraction, schedule uploads, IRoom writes, and ML retraining.
  - Strict Pydantic payload length limits and XML-delimited `<untrusted_schedule_document>` / `<untrusted_plant_data>` prompt boundaries.
  - Security headers: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Cache-Control: no-store` on API responses.
- **Serverless Footprint**: Training-only `scikit-learn` (`~174 MB` with `scipy`) is separated into `backend/requirements-dev.txt` with lazy import in `/api/v1/ml/retrain` and `backend/.vercelignore` excluding local `.venv/`, tests, and raw datasets.

---

## 6. Verification Status

- **Backend**: `pyflakes` (`0` issues), `unittest` (**82 tests passing** covering security, auth isolation, CPM, ML pipeline, Copilot, and file intake).
- **Frontend**: `tsc --noEmit` (`0` errors), `eslint` (`0` issues), `next build` (all 16 routes compiled cleanly).
