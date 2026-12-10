"""
MDIP backend entrypoint: creates the FastAPI app and mounts the routers in app/api/.
Run with:  uvicorn main:app --reload --port 8000   (from backend/)

Access: auth, system and public routers are open; every other router requires a signed-in
user (see app/security.py). Retraining additionally requires the admin key.
"""

import logging
import os
import sys

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app.api import files, iroom, knowledge, ml, public, risks, scheduler, system  # noqa: E402
from app.security import cors_origin_regex, cors_origins, require_user  # noqa: E402

logging.basicConfig(
    level=os.environ.get("MDIP_LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

app = FastAPI(
    title="MDIP Manufacturing Decision Intelligence Platform API",
    description=(
        "Backend API serving SQLite-persisted IRoom System Connectors, CPM Scheduler, "
        "XGBoost Delay-Risk + SHAP + Monte Carlo Engine, and Grounded Copilot RAG."
    ),
    version="1.3.0",
)

# Bearer tokens travel in the Authorization header, so no cookies or credentials are needed cross-origin.
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_origin_regex=cors_origin_regex(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Admin-Key", "X-MDIP-Deployment", "X-MDIP-Role"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Cache-Control", "no-store")
    return response

# Open: health, the public model card and the anonymous schedule inspection preview.
for _module in (system, public):
    app.include_router(_module.router)

# Signed-in users only.
for _module in (iroom, scheduler, risks, knowledge, files):
    app.include_router(_module.router, dependencies=[Depends(require_user)])

# Retraining keeps its own admin-key check; the model card inside it is public on purpose.
app.include_router(ml.router)
