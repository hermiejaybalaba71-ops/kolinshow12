"""Refresh live early-warning alerts to the simulated-database-GPA rule.

No faculty-encoded grades and no projected period grades. The 93% is a
percentage derived from registrar_student_gpa.gpa with
((5 - GPA) / 4) * 100. Idempotent: safe to run repeatedly.

Usage:  py -3 docs/scripts/refresh_gpa_based_alerts.py
"""
import json
import os
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
env = {}
for line in (BASE / ".env.local").read_text(encoding="utf-8").splitlines():
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        k, v = line.split("=", 1)
        env[k] = v

MAIN = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
MAIN_KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
REG = env["NEXT_PUBLIC_REGISTRAR_SUPABASE_URL"].rstrip("/")
REG_KEY = env["SUPABASE_REGISTRAR_SERVICE_ROLE_KEY"]

GRADE_SOURCE = "Simulated database GPA (1.00–5.00 scale)"
MAINTAINING_PCT = 93
MAX_GWA = 1.28


def request(url, key, path, method="GET", body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url + path,
        data=data,
        method=method,
        headers={
            "apikey": key,
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else []


def q(path, key=MAIN_KEY):
    return request(url=MAIN if key == MAIN_KEY else REG, key=key, path=path)


def patch(path, body, key=MAIN_KEY):
    return request(
        url=MAIN if key == MAIN_KEY else REG,
        key=key,
        path=path,
        method="PATCH",
        body=body,
    )


def round2(value):
    return round(value + 1e-9, 2)


def message(gwa, pct):
    return (
        f"Simulated database GPA {gwa:.2f} on the 1.00–5.00 scale converts to "
        f"{pct:.1f}% using ((5 − GPA) / 4) × 100, which is below the "
        f"{MAINTAINING_PCT}% CHED maintaining-grade requirement "
        f"(GPA must be {MAX_GWA:.2f} or better). Source: {GRADE_SOURCE}. "
        "Early intervention is recommended before final grades are posted; "
        "applications to CHED programs requiring the 93% maintaining grade "
        "are blocked while this alert is active."
    )


alerts = q("/rest/v1/early_warning_alerts?select=warning_id,student_id,status&status=eq.Active&order=warning_id")
if not alerts:
    print("No active alerts to refresh.")
else:
    numbers = {
        s["student_id"]: s.get("student_number")
        for s in q("/rest/v1/student_accounts?select=student_id,student_number")
    }
    refreshed = resolved = skipped = 0
    for alert in alerts:
        sid = alert["student_id"]
        number = numbers.get(sid)
        if not number:
            skipped += 1
            continue
        escaped = urllib.parse.quote(number, safe="")
        reg_students = q(
            f"/rest/v1/registrar_students?select=student_id&student_number=eq.{escaped}",
            REG_KEY,
        )
        if not reg_students:
            skipped += 1
            continue
        rid = reg_students[0]["student_id"]
        gpa_rows = q(
            f"/rest/v1/registrar_student_gpa?select=gpa,grading_period&student_id=eq.{rid}"
            "&order=computed_at.desc&limit=1",
            REG_KEY,
        )
        if not gpa_rows:
            skipped += 1
            continue
        # Round first so the stored GPA, displayed GPA and percentage agree.
        gwa = round2(float(gpa_rows[0]["gpa"]))
        pct = round2(((5 - gwa) / 4) * 100)
        if pct >= MAINTAINING_PCT:
            patch(
                f"/rest/v1/early_warning_alerts?warning_id=eq.{alert['warning_id']}",
                {"status": "Resolved"},
            )
            resolved += 1
            continue
        period = gpa_rows[0].get("grading_period") or "Prelim"
        risk = "High" if pct < 80 else "Medium" if pct < 90 else "Low"
        text = message(gwa, pct)
        patch(
            f"/rest/v1/early_warning_alerts?warning_id=eq.{alert['warning_id']}",
            {
                "status": "Active",
                "gpa": round2(gwa),
                "average_grade": pct,
                "risk_level": risk,
                "grading_period": period,
                "grade_source": GRADE_SOURCE,
                "warning_message": text,
                "projected_final_grade": None,
                "intervention_status": "Pending",
            },
        )
        patch(
            f"/rest/v1/notifications_announcements?student_id=eq.{sid}"
            "&notification_type=eq.Warning&title=ilike.*Early%20Warning*",
            {
                "title": f"Early Warning - Below {MAINTAINING_PCT}% Maintaining Grade",
                "message": text + " Please coordinate with your faculty adviser / Scholarship Office.",
            },
        )
        # Source-of-truth wording in the registrar simulation as well.
        patch(
            f"/rest/v1/registrar_student_gpa?student_id=eq.{rid}",
            {"grade_source": GRADE_SOURCE, "is_projected": False},
            REG_KEY,
        )
        patch(
            f"/rest/v1/registrar_student_subjects?student_id=eq.{rid}",
            {"grade_source": GRADE_SOURCE},
            REG_KEY,
        )
        refreshed += 1

    print(
        f"Alerts refreshed: {refreshed}; resolved (now >=93%): {resolved}; "
        f"skipped: {skipped}; grade_source: {GRADE_SOURCE}"
    )

# Keep all registrar grade-source labels consistent, even for students with
# no alert, and clear legacy projection flags.
for row in q("/rest/v1/registrar_student_gpa?select=student_id", REG_KEY):
    patch(
        f"/rest/v1/registrar_student_gpa?student_id=eq.{row['student_id']}",
        {"grade_source": GRADE_SOURCE, "is_projected": False},
        REG_KEY,
    )
for row in q("/rest/v1/registrar_student_subjects?select=student_id", REG_KEY):
    patch(
        f"/rest/v1/registrar_student_subjects?student_id=eq.{row['student_id']}",
        {"grade_source": GRADE_SOURCE},
        REG_KEY,
    )
print("Registrar grade_source labels normalized to simulated database GPA.")
