# Handoff: prediction/SOP versioning + Copilot golden evaluation (MDIP backend)

Written 2026-12-13. Repo: `D:\pasti_berhasil\codee\Kuliah\Lombadll\Lomba\youngprenur`, branch `main`, HEAD `e7d255d`.
The user approved the plan below ("Yes, implement it"), then stopped the work because their quota was running out.

## 1. Where it stands

| Step | State |
|---|---|
| Baseline checked | Done: 82 tests pass |
| `backend/tests/__init__.py` blanks Supabase and AI keys | **Done, on disk**, suite passes with it |
| Extract `rank_sops()`; handle out-of-scope questions | Draft only (`handoff/1_extract_rank_sops.py`), never run |
| Golden fixture and evaluation test | Draft only (`handoff/copilot_golden.json`, `handoff/test_copilot_eval.py`), never run |
| Versioning module, SQLite table, Supabase migration | Not started, design in section 5 |
| API triggers, `/api/v1/ml/history`, tests | Not started, design in section 5 |

Nothing from this task is committed.

### Uncommitted changes that are NOT from this task (keep them)
- `README.md`
- `backend/app/services/copilot.py` (TF-IDF to BM25 rewrite; this task edits on top of it)
- `backend/ml/train.py` and the three files in `backend/ml/artifacts/` (retrained model)
- `.vibe-wise/` (untracked)

## 2. Rules from the user
- Commit only when asked; push is a separate ask. Never commit secrets.
- Use ponytail: smallest complete change, no extras, reuse existing patterns, short "why" comments only.
- Backend only. No frontend UI changes in this phase.
- No partner names (BINUS, RTT, D1521, IMAJIN) on the website.
- Do not undo other sessions' changes. Keep `.agents/`, `.codex/`, `skills-lock.json`, `web/scripts/`, `demo-video/`, `presentation/` and this `handoff/` folder out of commits.
- Website roles stay as they are (user said "Keep as is").

## 3. Commands (run from `backend/`)
Use the project venv. The system Python lacks `defusedxml` and `jwt`.

```bash
.venv/Scripts/python.exe -m unittest discover -s tests -p "test_*.py" -t .
.venv/Scripts/python.exe -m pyflakes app database schedule_parser ml tests scripts main.py seed_data.py
.venv/Scripts/python.exe -m unittest tests.test_copilot_eval -v
```

- `-t .` is required: it imports `tests/__init__.py` first, which keeps tests offline. These match `.github/workflows/ci.yml`.
- `backend/.env` has a real `DEEPSEEK_API_KEY`. `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are empty there. Never print values.
- Do not start a shell command with `cat > /dev/null`: it waits for input forever. That is what hung the last run.

## 4. Step A: Copilot ranking, scope and evaluation

### Apply the drafts
From `backend/`:
1. `.venv/Scripts/python.exe ../handoff/1_extract_rank_sops.py`. It moves the inline BM25 code into `rank_sops(query, sops) -> [(score, clause)]`, meant to be behaviour-preserving. Review the diff.
2. Copy `copilot_golden.json` to `tests/fixtures/` and `test_copilot_eval.py` to `tests/`.
3. Run the evaluation and `tests.test_copilot`. Expect the out-of-scope tests to fail until the fix below.

The fixture has 4 seeded clauses + 16 look-alike distractors and 26 questions (English and Indonesian): 13 SOP, 5 schedule, 4 shop-floor, 4 out-of-scope.
The floors in the draft (hit@1 0.85, hit@3 0.90, MRR 0.88) are **guesses**. Measure first, then set them just below the measured score. Do not reword questions only to make them pass.

### Fix: out-of-scope questions
Today `_run_grounded_copilot` always returns `is_grounded: True`. With no SOP match it still cites a fallback SOP at confidence 0.89. Common words cause false matches too: "is" and "of" are not stopwords, and task/material/machine/drawing matching uses plain substring checks.

Agreed behaviour when nothing matches: `citations: []`, `confidence: 0.0`, `is_grounded: False`, a short English/Indonesian reply saying what can be asked, and **no AI provider call**.

Suggested implementation:
- Extend `_STOPWORDS` with short words (is, of, to, in, on, at, me, do, di, ke, ...).
- Add `_mentions(text, tokens)`: whole-word match, or substring only for tokens of 4+ characters. Use it for tasks, materials, operations and drawings.
- In scope = an SOP match, a task/shop-floor/uploaded-document mention, or a general project word (risk, late, delay, schedule, priority, address, first, status, critical / risiko, telat, terlambat, jadwal, prioritas, ...).
- Out-of-scope words may still score slightly on an SOP. Measure, then add a minimum score if needed.
- For follow-ups ("Can you explain more?"), also check the last user message in `history`.
- Rows shown only because they are in alert (stock <= 48 h, vibration not NORMAL, unapproved critical drawing) must not count as a mention.

Likely failures to expect, from reading the code:
- Material matching keeps only the first match (`[:1]`), and the 36 h aluminium row is always included. The question about `FASTENER-TI-M6` will probably get the wrong row. Put mentioned rows before alert-only rows. Same for drawing `DWG-2026-07-REV-A`.
- Tasks show only the first two matches (`matched_tasks[:2]`) in schedule order. Put tasks whose code is in the question first.

Must keep working (`tests/test_copilot.py`, `tests/test_system.py`): general questions such as "What should I address first?" and "What is at risk?" stay grounded and have citations.

## 5. Step B: versioning

### `backend/database/versions.py` (new), same style as `decisions.py` / `plant_data.py`
- `compute_schedule_hash(tasks)`: first 16 hex characters of SHA-256 over canonical JSON of code, task, planned_days, actual_days, float_days, critical, predecessors, `pred_links`, work_center, resource_utilization. Normalise numbers to float.
- `compute_sop_hash(sops)`: same, over sorted (doc_code, clause, title, excerpt, sorted keywords). **Not `updated_at`**: `get_sops()` does not return it, and reloading the same SOPs must give the same hash.
- `record_prediction_version(trigger, analysis, workspace=None, sop_hash=None)`: never raises. Log the exception and return None, so an upload never fails because of the audit row. Compute the SOP hash when not given.
- `get_prediction_versions(workspace=None, limit=50)`: newest first, strictly one workspace (None = baseline).
- A helper for SOP changes that skips recording when the SOP hash equals the workspace's latest one (no rows yet counts as the empty-list hash).

Row fields: version_id (`VER-` + 12 hex), created_at, trigger, workspace, project_name, schedule_hash, model_version, model_trained_at, sop_version_hash, task_count, high_risk_count, overall_delay_probability, p50_slippage_days (`estimated_project_slippage_days`), p80_slippage_days.
Triggers: `upload`, `reset`, `retrain`, `sop_change`.

Storage: always write SQLite, also write Supabase when a key is set (log failures clearly). Read Supabase first, fall back to SQLite. On Vercel SQLite is in `/tmp` and is wiped, so durable history needs the migration applied.

### Hashes that need care
- **Schedule:** `analyze_schedule` rounds planned/actual days in its output. Hash the parsed tasks before scoring and store it as `analysis["schedule_hash"]` in `upload_scheduler_v1` and `_analyze_default_schedule_file`. Carry it through `state._re_score`. Older saved analyses lack it: fall back to hashing their tasks.
- **Model:** `trained_at` is only a timestamp and `ml/finetune.py` does not write it. Add a cached `model_version()` in `ml/predictor.py`: SHA-256 prefix over the classifier, regressor and model card files, with `\r\n` normalised to `\n` so Windows and Linux agree. Clear it in `reload_models()`. Add it to `analysis["model"]["version"]`. Leave it null for older analyses rather than guessing.

### Schema
- `database/setup.py` `init_db()`: create the table, an index on (workspace, id), and triggers that abort UPDATE and DELETE. Use an autoincrement id for ordering, because timestamps only have second precision.
- New `supabase/migrations/<timestamp later than 20261122000000>_prediction_versions.sql`: `id bigint generated always as identity primary key`, `version_id text unique not null`, a check on trigger, timestamptz created_at, index `(workspace, id desc)`, RLS enabled, `revoke all ... from anon, authenticated, service_role`, then `grant select, insert ... to service_role`. Do not apply it to the hosted database without asking.
- Export the functions in `database/__init__.py` and `__all__`.

### API
- `app/api/scheduler.py`: after the state change, record `upload`, or `reset` when no file was sent.
- `app/api/ml.py` retrain: record `retrain` for the baseline and for each user schedule that `state.re_score_all()` re-scored (make it return those (user_id, analysis) pairs).
- `GET /api/v1/ml/history?limit=50` (1 to 200, `require_user`): `{"versions": [this user's], "baseline_versions": [baseline retrains]}`. Never expose another user's rows.
- `app/api/knowledge.py`: ingest, ingest-batch, load-sample and clear each record at most **one** `sop_change` per request.

### Tests: `backend/tests/test_prediction_versioning.py`
Reuse `SecurityTestBase` from `tests/test_api_security.py` (users alice and bob, temporary DB). Cover:
- Hashes are deterministic, ignore SOP order, and change with durations, links, excerpts and keywords.
- Upload records matching hash, model version, P50 and P80; no-file upload records `reset`.
- A batch ingest records one `sop_change`; re-ingesting the same content records none; clearing records one.
- `/ml/history` returns 401 without sign-in, is newest first, and bob cannot see alice's rows.
- UPDATE and DELETE on the SQLite table fail; a failing version write does not fail the upload.
- Also add `/api/v1/ml/history` to `PROTECTED_GETS` in `test_api_security.py`.

## 6. Finish
Run lint and the full suite, review the diff, then report the measured evaluation scores to the user. Suggest two commits (evaluation, then versioning), but wait for them to ask.

## 7. Other open points for the user
- The uncommitted retrained model card shows ROC-AUC 0.7948 (CNC 0.766, DSLIB 0.8254). The deck says 0,78 (0,75 / 0,81). If that model is kept, the deck and website numbers need updating.
- The deck `presentation/MDIP-Presentasi.pptx` is finished (19 slides, built by `presentation/build-deck.js`). Figures on the Latar belakang slide were not checked against their original sources.

## 8. Full history
`C:\Users\kenta\.claude\projects\D--pasti-berhasil-codee-Kuliah-Lombadll-Lomba-youngprenur\ca3b5e75-49c1-41e0-8a02-e68cac845c7a.jsonl`
