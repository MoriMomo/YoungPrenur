# MDIP (YoungPrenur)

MDIP reads a factory's project schedule, flags tasks likely to run late, explains why, and lets a named supervisor approve or override the suggested fix. Live site: https://mdip.sclassbinus.com

This repository is public. Never put strategy, pricing plans, partner details, mentor feedback or secrets in a tracked file.

Read these before larger changes: `PRODUCT.md` (audience, honesty rules), `DESIGN.md` (visual system), `README.md` (setup, deploy).

## Layout
- `backend/`: FastAPI. Routers in `app/api/`, copilot in `app/services/copilot.py`, schedule parsing and critical path in `schedule_parser/`, model in `ml/`, storage in `database/` (Supabase when keys are set, otherwise SQLite).
- `web/`: Next.js App Router. Landing page in `src/app/page.tsx`, dashboard in `src/app/dashboard/`, shared API client in `src/lib/api/`.
- `supabase/migrations/`: Postgres schema.

## Commands
Backend, run from `backend/` with the project venv (the system Python lacks some packages):
```bash
.venv/Scripts/python.exe -m unittest discover -s tests -p "test_*.py" -t .
.venv/Scripts/python.exe -m pyflakes app database schedule_parser ml tests scripts main.py seed_data.py
```
`-t .` is required: it loads `tests/__init__.py` first, which keeps tests offline.

Web, run from `web/`:
```bash
npm run dev
npm run lint && npm run typecheck
```

## Working rules
- Commit only when asked. Pushing is a separate ask.
- Pushing to `main` redeploys the live site, so treat a push as a release.
- Run `git status` first. Uncommitted work from other sessions is normal here: do not revert, stash or overwrite it.
- Never print or commit values from `backend/.env` or `web/.env.local`.
- Do not apply a migration to the hosted database without asking.
- No partner, university or company names on the public site.
- Make the smallest complete change and reuse existing patterns.

## Numbers
- `backend/ml/artifacts/model_card.json` is the source of truth for model metrics. Quote the `real_validation_metrics` block (51 held-out real projects), never the mixed or synthetic test scores.
- ROC-AUC measures ranking. It is not accuracy or precision, so do not describe it that way.
- `SAMPLE_ROWS` in `web/src/components/landing/inspection.ts` holds hand-written illustrative risks. They differ from what the model returns for `web/public/sample_master_schedule_wbs.csv`. Do not present them as model output.
- IRoom records, telemetry and KPIs are sample data.
- The training data (DSLIB, 4TU) was shared for research. Commercial use needs written permission from its owners.

## Extra instructions
@web/AGENTS.md
@.mdip-private/konteks.md
