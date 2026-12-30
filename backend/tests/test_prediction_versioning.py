"""Tests for prediction/SOP versioning, hashes, append-only SQLite rules, and /api/v1/ml/history."""

import io
import os
import sqlite3
import sys
from contextlib import closing
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from test_api_security import ALICE_USER, SAMPLE_CSV, SecurityTestBase  # noqa: E402

import database  # noqa: E402
from app import state  # noqa: E402
from ml import predictor  # noqa: E402
from schedule_parser import parse_schedule_file  # noqa: E402


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


class TestPredictionVersioning(SecurityTestBase):
    def setUp(self):
        super().setUp()
        state.reset_analysis(ALICE_USER["id"])
        state.reset_analysis("usr-bob")
        with closing(sqlite3.connect(database.DB_PATH)) as conn, conn:
            conn.execute("DROP TRIGGER IF EXISTS trg_prediction_versions_no_delete")
            if conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='prediction_versions'"
            ).fetchone():
                conn.execute("DELETE FROM prediction_versions")
        database.init_db()

    def test_schedule_hash_is_deterministic_and_sensitive_to_durations_and_links(self):
        base = [
            {
                "code": "T1",
                "task": "Cut",
                "planned_days": 2,
                "actual_days": 3,
                "float_days": 0,
                "critical": True,
                "predecessors": [],
                "pred_links": [],
                "work_center": "machining",
                "resource_utilization": 0.8,
            },
            {
                "code": "T2",
                "task": "Weld",
                "planned_days": 4,
                "actual_days": 4,
                "float_days": 1,
                "critical": False,
                "predecessors": ["T1"],
                "pred_links": [{"code": "T1", "rel": "FS", "lag_days": 0}],
                "work_center": "assembly",
                "resource_utilization": None,
            },
        ]
        float_norm = [
            {**base[0], "planned_days": 2.0, "actual_days": 3.0, "float_days": 0.0},
            {**base[1], "pred_links": [{"code": "T1", "rel": "FS", "lag_days": 0.0}]},
        ]
        h1 = database.compute_schedule_hash(base)
        h2 = database.compute_schedule_hash(float_norm)
        self.assertEqual(len(h1), 16)
        self.assertEqual(h1, h2)

        changed_dur = [{**base[0], "planned_days": 5.0}, base[1]]
        changed_link = [base[0], {**base[1], "pred_links": [{"code": "T1", "rel": "SS", "lag_days": 1.0}]}]
        self.assertNotEqual(h1, database.compute_schedule_hash(changed_dur))
        self.assertNotEqual(h1, database.compute_schedule_hash(changed_link))

    def test_sop_hash_ignores_order_and_updated_at_but_detects_content_changes(self):
        s1 = {"doc_code": "SOP-A", "clause": "1.0", "title": "Alpha", "excerpt": "Check oil.", "keywords": ["oil", "check"], "updated_at": "2026-01-01"}
        s2 = {"doc_code": "SOP-B", "clause": "2.0", "title": "Beta", "excerpt": "Lock die.", "keywords": ["die", "lock"], "updated_at": "2026-01-01"}
        h1 = database.compute_sop_hash([s1, s2])
        reordered = [
            {**s2, "keywords": ["lock", "die"], "updated_at": "2026-12-12"},
            {**s1, "keywords": ["check", "oil"], "updated_at": "2026-12-12"},
        ]
        self.assertEqual(len(h1), 16)
        self.assertEqual(h1, database.compute_sop_hash(reordered))

        changed_excerpt = [{**s1, "excerpt": "Check hydraulic oil."}, s2]
        changed_kw = [{**s1, "keywords": ["oil", "pressure"]}, s2]
        self.assertNotEqual(h1, database.compute_sop_hash(changed_excerpt))
        self.assertNotEqual(h1, database.compute_sop_hash(changed_kw))

    def test_upload_and_reset_record_versions_with_matching_hashes_and_metrics(self):
        resp = self.client.post(
            "/api/v1/scheduler/upload",
            headers=_auth("token-alice"),
            files={"file": ("plant.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
        )
        self.assertEqual(resp.status_code, 200, resp.text)

        expected_hash = database.compute_schedule_hash(parse_schedule_file(SAMPLE_CSV, "plant.csv"))
        alice_analysis = state.get_analysis(ALICE_USER["id"])
        self.assertEqual(alice_analysis.get("schedule_hash"), expected_hash)
        self.assertEqual(len(alice_analysis["model"].get("version", "")), 16)

        versions = database.get_prediction_versions(workspace=ALICE_USER["id"])
        self.assertEqual(len(versions), 1)
        v = versions[0]
        self.assertEqual(v["trigger"], "upload")
        self.assertEqual(v["schedule_hash"], expected_hash)
        self.assertEqual(v["model_version"], predictor.model_version())
        self.assertEqual(v["model_trained_at"], alice_analysis["model"]["trained_at"])
        self.assertEqual(v["p50_slippage_days"], alice_analysis["estimated_project_slippage_days"])
        self.assertEqual(v["p80_slippage_days"], alice_analysis["p80_slippage_days"])

        reset_resp = self.client.post("/api/v1/scheduler/upload", headers=_auth("token-alice"))
        self.assertEqual(reset_resp.status_code, 200)
        versions_after = database.get_prediction_versions(workspace=ALICE_USER["id"])
        self.assertEqual(len(versions_after), 2)
        self.assertEqual(versions_after[0]["trigger"], "reset")

    def test_sop_batch_dedup_and_clear_record_single_versions(self):
        docs = [
            {"doc_code": "SOP-V1", "title": "Press Check", "clause": "C1", "keywords": ["press"], "excerpt": "Inspect seals."},
            {"doc_code": "SOP-V1", "title": "Press Check", "clause": "C2", "keywords": ["bearings"], "excerpt": "Check bearings."},
        ]
        r1 = self.client.post("/api/v1/knowledge/ingest-batch", headers=_auth("token-alice"), json=docs)
        self.assertEqual(r1.status_code, 200)
        v1 = database.get_prediction_versions(workspace=ALICE_USER["id"])
        self.assertEqual(len(v1), 1)
        self.assertEqual(v1[0]["trigger"], "sop_change")

        # Re-ingesting identical SOP content must not record a duplicate version.
        r2 = self.client.post("/api/v1/knowledge/ingest-batch", headers=_auth("token-alice"), json=docs)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(len(database.get_prediction_versions(workspace=ALICE_USER["id"])), 1)

        r3 = self.client.delete("/api/v1/knowledge/docs", headers=_auth("token-alice"))
        self.assertEqual(r3.status_code, 200)
        v3 = database.get_prediction_versions(workspace=ALICE_USER["id"])
        self.assertEqual(len(v3), 2)
        self.assertEqual(v3[0]["trigger"], "sop_change")

    def test_history_endpoint_auth_ordering_and_user_isolation(self):
        unauth = self.client.get("/api/v1/ml/history")
        self.assertEqual(unauth.status_code, 401)

        self.client.post(
            "/api/v1/scheduler/upload",
            headers=_auth("token-alice"),
            files={"file": ("a1.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
        )
        self.client.post("/api/v1/scheduler/upload", headers=_auth("token-alice"))
        self.client.post(
            "/api/v1/scheduler/upload",
            headers=_auth("token-bob"),
            files={"file": ("b1.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
        )

        alice_hist = self.client.get("/api/v1/ml/history", headers=_auth("token-alice"))
        self.assertEqual(alice_hist.status_code, 200)
        alice_versions = alice_hist.json()["versions"]
        self.assertEqual([v["trigger"] for v in alice_versions], ["reset", "upload"])
        self.assertTrue(all(v["workspace"] == ALICE_USER["id"] for v in alice_versions))

        bob_hist = self.client.get("/api/v1/ml/history", headers=_auth("token-bob"))
        self.assertEqual(bob_hist.status_code, 200)
        bob_versions = bob_hist.json()["versions"]
        self.assertEqual(len(bob_versions), 1)
        self.assertEqual(bob_versions[0]["workspace"], "usr-bob")

    def test_version_detail_compares_tasks_with_the_previous_version(self):
        for days in (b"3", b"9"):
            csv = b"Task Code,Task Name,Planned Duration,Actual Duration,Predecessors\nT1,Cut plate,2," + days + b",\nT2,Weld frame,3,4,T1\n"
            resp = self.client.post(
                "/api/v1/scheduler/upload",
                headers=_auth("token-alice"),
                files={"file": ("p.csv", io.BytesIO(csv), "text/csv")},
            )
            self.assertEqual(resp.status_code, 200, resp.text)
        newest, oldest = self.client.get("/api/v1/ml/history", headers=_auth("token-alice")).json()["versions"]
        self.assertNotIn("tasks", newest)

        url = f"/api/v1/ml/history/{newest['version_id']}"
        detail = self.client.get(url, headers=_auth("token-alice")).json()
        self.assertEqual(detail["previous"]["version_id"], oldest["version_id"])
        scored = state.get_analysis(ALICE_USER["id"])["tasks"]
        self.assertEqual(
            [(t["code"], t["delay_risk"], t["expected_slip_days"]) for t in detail["version"]["tasks"]],
            [(t["code"], t["delay_risk"], t["expected_slip_days"]) for t in scored],
        )
        self.assertNotEqual(detail["version"]["tasks"], detail["previous"]["tasks"])

        first = self.client.get(f"/api/v1/ml/history/{oldest['version_id']}", headers=_auth("token-alice")).json()
        self.assertIsNone(first["previous"])
        self.assertEqual(self.client.get(url, headers=_auth("token-bob")).status_code, 404)
        self.assertEqual(self.client.get(url).status_code, 401)

    def test_supabase_detail_reads_stay_inside_the_workspace(self):
        rows = [[{"id": 7, "version_id": "VER-b", "tasks": []}], [{"id": 5, "version_id": "VER-a", "tasks": None}]]
        with patch("database.versions._supabase_key", return_value="k"), patch(
            "database.versions._sb_request", side_effect=rows
        ) as request:
            version, previous = database.get_prediction_version("VER-b", workspace="usr-1")
        self.assertEqual((version["version_id"], previous["version_id"]), ("VER-b", "VER-a"))
        queries = [call.kwargs["query"] for call in request.call_args_list]
        self.assertTrue(all("workspace=eq.usr-1" in q for q in queries))
        self.assertIn("id=lt.7", queries[1])

    def test_older_database_gains_the_tasks_column(self):
        with closing(sqlite3.connect(database.DB_PATH)) as conn, conn:
            conn.execute("ALTER TABLE prediction_versions DROP COLUMN tasks")
        database.init_db()
        self.assertIsNotNone(
            database.record_prediction_version("upload", state.get_analysis(ALICE_USER["id"]), workspace=ALICE_USER["id"])
        )

    def test_sqlite_table_is_append_only_and_write_failure_does_not_fail_upload(self):
        self.client.post(
            "/api/v1/scheduler/upload",
            headers=_auth("token-alice"),
            files={"file": ("a.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
        )
        with closing(sqlite3.connect(database.DB_PATH)) as conn:
            with self.assertRaises(sqlite3.DatabaseError):
                conn.execute("UPDATE prediction_versions SET trigger = 'reset'")
            with self.assertRaises(sqlite3.DatabaseError):
                conn.execute("DELETE FROM prediction_versions")

        with patch("database.versions._connect", side_effect=RuntimeError("disk full")):
            resp = self.client.post(
                "/api/v1/scheduler/upload",
                headers=_auth("token-alice"),
                files={"file": ("b.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
            )
            self.assertEqual(resp.status_code, 200)

    def test_retrain_records_versions_for_baseline_and_rescored_users(self):
        self.client.post(
            "/api/v1/scheduler/upload",
            headers=_auth("token-alice"),
            files={"file": ("a.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
        )
        with patch.dict(os.environ, {"MDIP_ADMIN_KEY": "secret-key"}), patch(
            "ml.train.ingest_historical_schedule", return_value=[1, 2, 3]
        ), patch("ml.train.train_models", return_value=predictor.model_card()):
            resp = self.client.post(
                "/api/v1/ml/retrain",
                headers={"X-Admin-Key": "secret-key"},
                files={"file": ("hist.csv", io.BytesIO(SAMPLE_CSV), "text/csv")},
            )
        self.assertEqual(resp.status_code, 200, resp.text)
        baseline_versions = database.get_prediction_versions(workspace=None)
        self.assertEqual(baseline_versions[0]["trigger"], "retrain")
        alice_versions = database.get_prediction_versions(workspace=ALICE_USER["id"])
        self.assertEqual(alice_versions[0]["trigger"], "retrain")
