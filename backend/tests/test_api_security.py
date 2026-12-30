"""Access-control tests: which routes need a signed-in user, rate limits, CORS and secret handling."""

import io
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

_TMP_DIR = tempfile.TemporaryDirectory()
os.environ.setdefault("MDIP_DB_PATH", os.path.join(_TMP_DIR.name, "test_security.db"))

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from fastapi.testclient import TestClient  # noqa: E402

import database  # noqa: E402
from app import security, state  # noqa: E402
from main import app  # noqa: E402

ALICE_USER = {
    "id": "usr-alice",
    "supabase_uid": "11111111-1111-1111-1111-111111111111",
    "email": "ops.lead@mdip.id",
    "name": "Budi Santoso",
    "role": "Operations Manager",
}
BOB_USER = {
    "id": "usr-bob",
    "supabase_uid": "22222222-2222-2222-2222-222222222222",
    "email": "plant.manager@mdip.id",
    "name": "Hendra Wijaya",
    "role": "Plant Manager",
}
DEMO_ROLE = ALICE_USER["role"]

PROTECTED_GETS = [
    "/api/v1/risks/prediction",
    "/api/v1/risks/decisions",
    "/api/v1/risks/audit-log",
    "/api/v1/scheduler/wbs",
    "/api/v1/iroom/materials",
    "/api/v1/knowledge/docs",
    "/api/v1/copilot/status",
    "/api/v1/ml/history",
]
PROTECTED_POSTS = [
    ("/api/v1/risks/decisions/flag", {"action_id": "ACT-1"}),
    ("/api/v1/copilot/chat", {"query": "status", "role": "Operations Manager"}),
    ("/api/v1/knowledge/ingest", {"doc_code": "SOP-X", "title": "x", "content": "x"}),
    ("/api/v1/iroom/materials", {}),
]
PUBLIC_GETS = ["/health", "/api/health", "/api/v1/ml/model-card"]

SAMPLE_CSV = (
    "Task Code,Task Name,Planned Duration,Actual Duration,Predecessors\n"
    "T1,Cut plate,2,3,\n"
    "T2,Weld frame,3,4,T1\n"
    "T3,Leak test,1,1,T2\n"
).encode("utf-8")


class SecurityTestBase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._env = patch.dict(os.environ, {}, clear=False)
        cls._env.start()
        for key in ("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_KEY", "SUPABASE_ANON_KEY", "GEMINI_API_KEY"):
            os.environ.pop(key, None)
        cls._orig_db = database.DB_PATH
        cls._tmp = tempfile.TemporaryDirectory()
        database.DB_PATH = os.path.join(cls._tmp.name, "security.db")
        database.init_db()
        cls._auth_patch = patch(
            "app.security.supabase_user",
            side_effect=lambda tok: {"token-alice": ALICE_USER, "token-bob": BOB_USER}.get(tok),
        )
        cls._auth_patch.start()
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls._auth_patch.stop()
        database.DB_PATH = cls._orig_db
        cls._env.stop()
        cls._tmp.cleanup()

    def setUp(self):
        for limiter in (
            security.inspections,
            security.copilot_chats,
            security.file_extractions,
            security.schedule_uploads,
            security.ml_retrains,
            security.iroom_writes,
        ):
            limiter.reset()

    def login(self, who="alice"):
        return {"Authorization": f"Bearer token-{who}"}


class TestProtectedRoutes(SecurityTestBase):
    def test_anonymous_requests_are_rejected(self):
        for path in PROTECTED_GETS:
            with self.subTest(path=path):
                res = self.client.get(path)
                self.assertEqual(res.status_code, 401)
                self.assertEqual(res.headers.get("www-authenticate"), "Bearer")
        for path, body in PROTECTED_POSTS:
            with self.subTest(path=path):
                self.assertEqual(self.client.post(path, json=body).status_code, 401)

    def test_anonymous_upload_is_rejected(self):
        files = {"file": ("plan.csv", io.BytesIO(SAMPLE_CSV), "text/csv")}
        self.assertEqual(self.client.post("/api/v1/scheduler/upload", files=files).status_code, 401)

    def test_bad_or_tampered_tokens_are_rejected(self):
        headers = self.login()
        tampered = headers["Authorization"][:-2] + ("aa" if not headers["Authorization"].endswith("aa") else "bb")
        for value in ("Bearer not-a-token", tampered, "Basic abc", headers["Authorization"].replace("Bearer ", "")):
            with self.subTest(value=value[:20]):
                res = self.client.get("/api/v1/risks/prediction", headers={"Authorization": value})
                self.assertEqual(res.status_code, 401)

    def test_signed_in_requests_succeed(self):
        headers = self.login()
        for path in PROTECTED_GETS:
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path, headers=headers).status_code, 200)

    def test_public_routes_stay_open(self):
        for path in PUBLIC_GETS:
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 200)


class TestDecisionSignOff(SecurityTestBase):
    def test_failed_audit_insert_rolls_back_status(self):
        from database._core import _connect

        headers = self.login()
        actions_url = "/api/v1/risks/decisions"
        action_id = self.client.get(actions_url, headers=headers).json()[0]["id"]
        with _connect() as conn:
            conn.execute(
                "CREATE TRIGGER fail_audit BEFORE INSERT ON audit_log "
                "BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END"
            )
        try:
            res = self.client.post(f"{actions_url}/flag", headers=headers, json={"action_id": action_id})
            self.assertEqual(res.status_code, 503, res.text)
            actions = self.client.get(actions_url, headers=headers).json()
            self.assertFalse(next(action for action in actions if action["id"] == action_id)["flagged"])
        finally:
            with _connect() as conn:
                conn.execute("DROP TRIGGER fail_audit")

    def test_reviewer_role_comes_from_the_token(self):
        headers = self.login()
        action_id = self.client.get("/api/v1/risks/decisions", headers=headers).json()[0]["id"]
        res = self.client.post(
            "/api/v1/risks/decisions/flag",
            headers=headers,
            json={"action_id": action_id, "reviewer_role": "Plant Manager", "decision": "authorized"},
        )
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["reviewer"], DEMO_ROLE)
        self.assertEqual(res.json()["decision"], "AUTHORIZED")
        log = self.client.get("/api/v1/risks/audit-log", headers=headers).json()
        entry = next(e for e in log if e["action_id"] == action_id)
        self.assertEqual(entry["reviewer_role"], DEMO_ROLE)

    def test_unknown_action_is_rejected(self):
        headers = self.login()
        res = self.client.post(
            "/api/v1/risks/decisions/flag", headers=headers, json={"action_id": "missing"},
        )
        self.assertEqual(res.status_code, 404, res.text)

    def test_unknown_decision_is_rejected(self):
        res = self.client.post(
            "/api/v1/risks/decisions/flag",
            headers=self.login(),
            json={"action_id": "ACT-SEC-2", "decision": "DELETE"},
        )
        self.assertEqual(res.status_code, 422)


class TestPublicInspection(SecurityTestBase):
    def test_inspection_scores_without_storing(self):
        before = dict(state.BASELINE_ANALYSIS)
        files = {"file": ("plan.csv", io.BytesIO(SAMPLE_CSV), "text/csv")}
        res = self.client.post("/api/v1/scheduler/inspect", files=files)
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertFalse(body["stored"])
        self.assertEqual(body["tasks_extracted"], 3)
        self.assertEqual(state.BASELINE_ANALYSIS, before)

    def test_invalid_dependencies_are_rejected(self):
        header = b"Code,Activity Name,Planned Duration,Predecessors\n"
        schedules = [
            (b"A,Cut,2,B\nB,Drill,1,A\n", "Circular task dependencies"),
            (b"A,Cut,2,A\n", "Circular task dependencies"),
            (b"A,Cut,2,missing\n", "unknown predecessor missing"),
            (b"A,Cut,2,\nA,Drill,1,\n", "Duplicate task IDs"),
        ]
        for rows, expected in schedules:
            with self.subTest(expected=expected):
                files = {"file": ("bad.csv", io.BytesIO(header + rows), "text/csv")}
                response = self.client.post("/api/v1/scheduler/inspect", files=files)
                self.assertEqual(response.status_code, 422, response.text)
                self.assertIn(expected, response.json()["detail"])

    def test_inspection_refuses_documents(self):
        for name in ("plan.pdf", "plan.docx"):
            with self.subTest(name=name):
                files = {"file": (name, io.BytesIO(b"%PDF-1.4 fake"), "application/octet-stream")}
                self.assertEqual(self.client.post("/api/v1/scheduler/inspect", files=files).status_code, 415)

    def test_inspection_size_limit(self):
        big = SAMPLE_CSV + b"x" * (2 * 1024 * 1024)
        files = {"file": ("plan.csv", io.BytesIO(big), "text/csv")}
        self.assertEqual(self.client.post("/api/v1/scheduler/inspect", files=files).status_code, 413)


class TestPerUserSchedules(SecurityTestBase):
    """One user's upload must not change what anyone else sees."""

    def _upload(self, headers, name="private_plan.csv"):
        files = {"file": (name, io.BytesIO(SAMPLE_CSV), "text/csv")}
        res = self.client.post("/api/v1/scheduler/upload", files=files, headers=headers)
        self.assertEqual(res.status_code, 200, res.text)

    def test_upload_is_private_to_the_uploader(self):
        alice = self.login("alice")
        bob = self.login("bob")
        baseline_tasks = len(self.client.get("/api/v1/scheduler/wbs", headers=bob).json())

        self._upload(alice)
        self.assertEqual(len(self.client.get("/api/v1/scheduler/wbs", headers=alice).json()), 3)
        self.assertEqual(len(self.client.get("/api/v1/scheduler/wbs", headers=bob).json()), baseline_tasks)
        self.assertEqual(self.client.get("/api/v1/risks/prediction", headers=alice).json()["filename"], "private_plan.csv")
        self.assertNotEqual(self.client.get("/api/v1/risks/prediction", headers=bob).json()["filename"], "private_plan.csv")

        alice_projects = [p["id"] for p in self.client.get("/api/v1/iroom/progress", headers=alice).json()]
        bob_projects = [p["id"] for p in self.client.get("/api/v1/iroom/progress", headers=bob).json()]
        self.assertIn("prj-active", alice_projects)
        self.assertNotIn("prj-active", bob_projects)

    def test_reload_without_file_returns_to_baseline(self):
        alice = self.login("alice")
        self._upload(alice)
        res = self.client.post("/api/v1/scheduler/upload", headers=alice)
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["filename"], state.BASELINE_ANALYSIS["filename"])
        self.assertIsNone(database.load_user_analysis(ALICE_USER["id"]))

    def test_sign_offs_are_scoped_to_the_user(self):
        alice = self.login("alice")
        bob = self.login("bob")
        decisions = self.client.get("/api/v1/risks/decisions", headers=alice).json()
        self.assertTrue(decisions)
        action_id = decisions[0]["id"]
        res = self.client.post("/api/v1/risks/decisions/flag", headers=alice, json={"action_id": action_id})
        self.assertEqual(res.status_code, 200, res.text)
        alice_view = {d["id"]: d["flagged"] for d in self.client.get("/api/v1/risks/decisions", headers=alice).json()}
        bob_view = {d["id"]: d["flagged"] for d in self.client.get("/api/v1/risks/decisions", headers=bob).json()}
        self.assertTrue(alice_view[action_id])
        self.assertFalse(bob_view[action_id])
        self.assertEqual(self.client.get("/api/v1/risks/audit-log", headers=bob).json(), [])
        audit = self.client.get("/api/v1/risks/audit-log", headers=alice).json()
        self.assertEqual([entry["action_id"] for entry in audit], [action_id])


class TestOnPremisesHeader(SecurityTestBase):
    def test_header_turns_external_ai_off(self):
        self.assertFalse(security.external_ai_allowed("internal"))
        self.assertTrue(security.external_ai_allowed(None))
        self.assertTrue(security.external_ai_allowed("saas"))

    def test_chat_in_on_premises_mode_skips_gemini(self):
        headers = {**self.login(), "X-MDIP-Deployment": "internal"}
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-gemini-key"}):
            with patch("app.services.copilot.urllib.request.urlopen") as urlopen:
                res = self.client.post("/api/v1/copilot/chat", headers=headers, json={"message": "What is at risk?"})
                urlopen.assert_not_called()
        self.assertEqual(res.status_code, 200, res.text)
        self.assertFalse(res.json()["external_ai_allowed"])


class TestCors(SecurityTestBase):
    def _preflight(self, origin):
        return self.client.options(
            "/api/v1/risks/prediction",
            headers={"Origin": origin, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "Authorization"},
        )

    def test_listed_origin_is_allowed(self):
        res = self._preflight("http://localhost:3000")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("access-control-allow-origin"), "http://localhost:3000")

    def test_preview_regex_requires_explicit_env(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("MDIP_CORS_ORIGIN_REGEX", None)
            self.assertIsNone(security.cors_origin_regex())
        with patch.dict(os.environ, {"MDIP_CORS_ORIGIN_REGEX": r"^https://preview\.example$"}):
            self.assertEqual(security.cors_origin_regex(), r"^https://preview\.example$")

    def test_unlisted_origin_is_refused(self):
        res = self._preflight("https://evil.example")
        self.assertNotEqual(res.headers.get("access-control-allow-origin"), "https://evil.example")
        self.assertNotEqual(res.headers.get("access-control-allow-origin"), "*")

    def test_origin_override_from_env(self):
        with patch.dict(os.environ, {"MDIP_CORS_ORIGINS": "https://a.example, https://b.example/"}):
            self.assertEqual(security.cors_origins(), [security.PUBLIC_SITE_ORIGIN, "https://a.example", "https://b.example"])


class TestClientIp(unittest.TestCase):
    def test_forwarded_for_is_ignored_outside_production(self):
        request = type("R", (), {"headers": {"x-forwarded-for": "1.2.3.4"}, "client": type("C", (), {"host": "127.0.0.1"})()})()
        with patch.object(security, "PRODUCTION", False):
            self.assertEqual(security.client_ip(request), "127.0.0.1")
        with patch.object(security, "PRODUCTION", True):
            self.assertEqual(security.client_ip(request), "1.2.3.4")


class TestCyberHardening(SecurityTestBase):
    def test_magic_byte_spoofing_is_rejected(self):
        files = {"file": ("fake.csv", io.BytesIO(b"MZ\x90\x00\x00\x00binary"), "text/csv")}
        res = self.client.post("/api/v1/scheduler/inspect", files=files)
        self.assertEqual(res.status_code, 415)

    def test_xml_entity_expansion_is_rejected(self):
        xxe = b'<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe "boom">]><Project><Tasks><Task><UID>1</UID><Name>&xxe;</Name></Task></Tasks></Project>'
        files = {"file": ("xxe.xml", io.BytesIO(xxe), "application/xml")}
        res = self.client.post("/api/v1/scheduler/inspect", files=files)
        self.assertEqual(res.status_code, 422)

    def test_xlsx_zip_bomb_is_rejected(self):
        import zipfile
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("xl/workbook.xml", b"<workbook/>")
            zf.writestr("xl/sharedStrings.xml", b"A" * (41 * 1024 * 1024))
        files = {"file": ("bomb.xlsx", io.BytesIO(buf.getvalue()), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        res = self.client.post("/api/v1/scheduler/inspect", files=files)
        self.assertEqual(res.status_code, 413)

    def test_copilot_chat_is_rate_limited(self):
        headers = self.login()
        for _ in range(security.copilot_chats.max_events):
            res = self.client.post("/api/v1/copilot/chat", headers=headers, json={"message": "status"})
            self.assertEqual(res.status_code, 200)
        res = self.client.post("/api/v1/copilot/chat", headers=headers, json={"message": "status"})
        self.assertEqual(res.status_code, 429)

    def test_db_status_requires_auth_and_hides_paths(self):
        self.assertEqual(self.client.get("/api/v1/db/status").status_code, 401)
        res = self.client.get("/api/v1/db/status", headers=self.login())
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertNotIn("sqlite_path", body)
        self.assertNotIn("error", body)

    def test_retrain_returns_501_when_sklearn_missing(self):
        headers = {"X-Admin-Key": "test-admin-key"}
        with patch.dict(os.environ, {"MDIP_ADMIN_KEY": "test-admin-key"}), patch.dict(sys.modules, {"ml.train": None}):
            files = {"file": ("hist.csv", io.BytesIO(SAMPLE_CSV), "text/csv")}
            res = self.client.post("/api/v1/ml/retrain", headers=headers, files=files)
        self.assertEqual(res.status_code, 501)


if __name__ == "__main__":
    unittest.main()
