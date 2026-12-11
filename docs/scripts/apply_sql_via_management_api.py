"""Apply the two panel-critique SQL files through the Supabase Management API.

Reads credentials from .env.local; no secrets are printed.
"""
import json
import os
import urllib.error
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
env = {}
for line in (BASE / ".env.local").read_text(encoding="utf-8").splitlines():
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        k, v = line.split("=", 1)
        env[k] = v

JOBS = [
    (
        "main-schema",
        "pifsplvkezlelahnxocz",
        env["SUPABASE_ACCESS_TOKEN"],
        BASE / "docs/scripts/sql/panel_critique_fixes_schema.sql",
    ),
    (
        "main-data",
        "pifsplvkezlelahnxocz",
        env["SUPABASE_ACCESS_TOKEN"],
        BASE / "docs/scripts/sql/panel_critique_fixes_data.sql",
    ),
    (
        "registrar",
        "zcnqxuydwagecdvitdva",
        env["SUPABASE_REGISTRAR_ACCESS_TOKEN"],
        BASE / "docs/scripts/sql/registrar_prelim_grades.sql",
    ),
    (
        "main-93-flag",
        "pifsplvkezlelahnxocz",
        env["SUPABASE_ACCESS_TOKEN"],
        BASE / "docs/scripts/sql/maintaining_grade_program_flag.sql",
    ),
]

for name, ref, token, sql_path in JOBS:
    query = sql_path.read_text(encoding="utf-8")
    payload = json.dumps({"query": query}).encode("utf-8")
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=payload,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = resp.read().decode("utf-8", "replace")
            print(f"[{name}] HTTP {resp.status} OK")
            if body.strip():
                print(f"[{name}] response: {body[:500]}")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        print(f"[{name}] HTTP {e.code} FAILED")
        print(f"[{name}] error: {body[:1000]}")
    except Exception as e:
        print(f"[{name}] ERROR: {type(e).__name__}: {e}")
