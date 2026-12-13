"""Backend tests. Importing this package first keeps them offline."""

import os

# backend/.env fills only *unset* variables, so blank ones stop the tests from reaching the hosted database
# or a paid AI provider. MDIP_RUN_LIVE_EVAL=1 keeps the AI keys for the live Copilot evaluation.
_OFFLINE = ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_KEY", "SUPABASE_ANON_KEY"]
if os.environ.get("MDIP_RUN_LIVE_EVAL") != "1":
    _OFFLINE += ["DEEPSEEK_API_KEY", "GEMINI_API_KEY"]
for _name in _OFFLINE:
    os.environ[_name] = ""
