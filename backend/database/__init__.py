"""
Dual-engine persistence layer for MDIP backend: Supabase Postgres (PostgREST) + SQLite fallback.

Reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `backend/.env` or environment variables.
When Supabase credentials and schema are available, operational state is persisted to Supabase
Postgres and mirrored to local SQLite (`backend/data/mdip.db`). Otherwise it runs against SQLite alone.

Modules: _core (connections, Supabase requests), setup (schema and seeding), schedules (baseline and
per-user analyses), plant_data (IRoom streams and SOPs), decisions (sign-off statuses and the audit log).

`DB_PATH` lives here so tests and scripts can repoint it with `database.DB_PATH = ...`.
"""

import os

from database._core import (  # noqa: E402
    BASE_DIR,
    DATA_DIR,
    DEFAULT_SUPABASE_URL,
    SUPABASE_PROJECT_REF,
    VALID_STREAMS,
    db_status,
)

# The SQLite file; tests and scripts repoint it with `database.DB_PATH = ...` (see _core._db_path).
# On Vercel only /tmp is writable (and is wiped between cold starts); set SUPABASE_SERVICE_ROLE_KEY to keep data.
DB_PATH = os.environ.get("MDIP_DB_PATH") or os.path.join("/tmp" if os.environ.get("VERCEL") else DATA_DIR, "mdip.db")

from database.decisions import (  # noqa: E402
    clear_decision_statuses,
    get_audit_log,
    get_decision_statuses,
    record_decision_flag,
)
from database.plant_data import (  # noqa: E402
    clear_sops,
    clear_stream_records,
    get_sops,
    get_stream,
    upsert_sop,
    upsert_stream_records,
)
from database.schedules import (  # noqa: E402
    delete_user_analysis,
    load_active_analysis,
    load_user_analysis,
    save_active_analysis,
    save_user_analysis,
)
from database.setup import (  # noqa: E402
    init_db,
)
from database.versions import (  # noqa: E402
    compute_schedule_hash,
    compute_sop_hash,
    get_prediction_version,
    get_prediction_versions,
    record_prediction_version,
    record_sop_change_version,
)
from seed_data import INITIAL_IROOM_DATA, INITIAL_SOPS  # noqa: E402

__all__ = [
    "BASE_DIR",
    "DATA_DIR",
    "DB_PATH",
    "DEFAULT_SUPABASE_URL",
    "INITIAL_IROOM_DATA",
    "INITIAL_SOPS",
    "SUPABASE_PROJECT_REF",
    "VALID_STREAMS",
    "clear_decision_statuses",
    "clear_sops",
    "clear_stream_records",
    "compute_schedule_hash",
    "compute_sop_hash",
    "db_status",
    "delete_user_analysis",
    "get_audit_log",
    "get_decision_statuses",
    "get_prediction_version",
    "get_prediction_versions",
    "get_sops",
    "get_stream",
    "init_db",
    "load_active_analysis",
    "load_user_analysis",
    "record_decision_flag",
    "record_prediction_version",
    "record_sop_change_version",
    "save_active_analysis",
    "save_user_analysis",
    "upsert_sop",
    "upsert_stream_records",
]
