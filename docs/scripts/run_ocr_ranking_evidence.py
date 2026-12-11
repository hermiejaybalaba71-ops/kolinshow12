"""Run the live OCR + Random Forest pipeline over the 25 dummy applications.

This is the scripted equivalent of the admin Ranking page's "Execute AI
Ranking" run. It saves the NDJSON trace and a readable summary under
``docs/evidence/`` and (by default) stores the resulting ranking_result rows so
the admin page shows the same proof/OCR breakdown after a refresh.

Usage:  py -3 docs/scripts/run_ocr_ranking_evidence.py
        py -3 docs/scripts/run_ocr_ranking_evidence.py --no-save
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
env = {}
for line in open(BASE / ".env.local", encoding="utf-8"):
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        key, value = line.split("=", 1)
        env[key] = value

URL = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
PIPELINE = BASE / "backend" / "ml" / "pipeline.py"
EVIDENCE = BASE / "docs" / "evidence"


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            text = response.read().decode()
            return response.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode()[:500]


def fetch(path):
    status, data = call("GET", path)
    if status != 200:
        raise SystemExit(f"GET {path} failed: {data}")
    return data


def applicants():
    students = fetch("/rest/v1/student_accounts?student_number=like.2024-000%25"
                     "&select=student_id,student_number,last_name,given_name,program_name,year_level,sex,birthdate"
                     "&order=student_number.asc")
    applications = fetch("/rest/v1/scholarship_applications?select=application_id,student_id,scholarship_id,"
                         "application_data,application_date&order=application_date.desc&limit=1000")
    forms = fetch("/rest/v1/ched_form_input?select=application_id,income_tax_return,annual_income_family,"
                  "disability,indigenous_people_group,birthdate,sex,year_level"
                  "&limit=1000")
    programs = {row["scholarship_id"]: row["scholarship_name"]
                for row in fetch("/rest/v1/scholarship_programs?select=scholarship_id,scholarship_name")}
    latest = {}
    for app in applications:
        latest.setdefault(app["student_id"], app)
    form_by_app = {row["application_id"]: row for row in forms}

    result = []
    for student in students:
        app = latest.get(student["student_id"])
        if not app:
            continue
        data = app.get("application_data") or {}
        form = form_by_app.get(app["application_id"]) or {}
        income = data.get("annual_income_family")
        if income is None:
            income = form.get("annual_income_family")
        result.append({
            "application_id": app["application_id"],
            "student_name": f"{student.get('last_name') or ''}, {student.get('given_name') or ''}".strip(", "),
            "student_number": student.get("student_number") or "",
            "scholarship": programs.get(app.get("scholarship_id"), ""),
            "program": student.get("program_name"),
            "declared_income": income,
            "family_size": data.get("family_size"),
            "itr_path": data.get("itr_file") or form.get("income_tax_return"),
            "itr_path_p2": data.get("itr_file_p2"),
            "proof_type": data.get("proof_type"),
            "year_level": form.get("year_level") or student.get("year_level"),
            "sex": form.get("sex") or student.get("sex"),
            "shs_gwa": None,
            "college_gpa": None,
            "disability": form.get("disability"),
            "indigenous_people_group": form.get("indigenous_people_group"),
            "solo_parent": None,
            "first_gen": None,
            "is_4ps": None,
            "birthdate": form.get("birthdate") or student.get("birthdate"),
        })
    return result


def run_pipeline(rows):
    payload = {
        "mode": "full",
        "seed": 2026,
        "n_trees": 100,
        "n_synth": 800,
        "max_depth": 8,
        "min_samples_leaf": 2,
        "applicants": rows,
    }
    result = subprocess.run(
        [sys.executable, str(PIPELINE)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=900,
    )
    events = []
    for line in result.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            events.append(json.loads(line))
        except ValueError:
            continue
    return result.returncode, result.stderr, events


def save_rankings(rows):
    if not rows:
        return 0
    ids = ",".join(str(row["application_id"]) for row in rows)
    call("DELETE", f"/rest/v1/ranking_result?application_id=in.({ids})")
    now = datetime.now(timezone.utc).isoformat()
    saved = 0
    for position, row in enumerate(rows, start=1):
        payload = {
            "application_id": row["application_id"],
            "ranking_position": position,
            "priority_score": row.get("priority_score"),
            "prediction_result": row.get("prediction"),
            "generated_date": now,
            "declared_income": row.get("declared_income") or row.get("annual_income_family"),
            "ocr_income": row.get("ocr_income"),
            "ocr_match_pct": row.get("ocr_match_pct"),
            "income_used": row.get("income_used"),
            "income_need_pct": row.get("income_need_pct"),
            "ocr_match_score": row.get("ocr_match_score"),
            "rank_score": row.get("rank_score"),
            "itr_status": row.get("itr_trust"),
            "itr_name": row.get("itr_name"),
            "itr_name_status": row.get("itr_name_status"),
            "details": {
                "rank_score": row.get("rank_score"),
                "priority_score": row.get("priority_score"),
                "income_need_pct": row.get("income_need_pct"),
                "ocr_match_score": row.get("ocr_match_score"),
                "income_source": row.get("income_source"),
                "proof_type": row.get("proof_type"),
                "proof_category": row.get("proof_category"),
                "document_type": row.get("document_type"),
                "ocr_document_status": row.get("ocr_document_status"),
                "itr_name": row.get("itr_name"),
                "itr_name_status": row.get("itr_name_status"),
                "itr_name_matched_part": row.get("itr_name_matched_part"),
                "itr_status": row.get("itr_trust"),
            },
        }
        status, result = call("POST", "/rest/v1/ranking_result", payload)
        saved += status < 300
        if status >= 300:
            print(f"  ranking save failed app {row['application_id']}: {status} {result}")
    return saved


def money(value):
    return "\u2014" if value is None else f"{float(value):,.2f}"


def summary_markdown(rows, docs, ranked, save_count):
    by_app = {}
    for event in docs:
        record = event.get("record") or {}
        if record.get("application_id") is not None:
            by_app[int(record["application_id"])] = record
    by_rank = {int(row["application_id"]): (index, row)
               for index, row in enumerate(ranked, start=1)}
    proof_counts = Counter(str(row.get("proof_type") or "ITR") for row in rows)
    sources = Counter(str((by_app.get(row["application_id"]) or {}).get("income_source") or "none")
                      for row in rows)
    comparable = [r for r in by_app.values()
                  if r.get("ocr_value") is not None and r.get("declared_income") is not None]
    exact = sum(1 for r in comparable if (r.get("match") or {}).get("exact_match"))
    mismatch = len(comparable) - exact
    ocr_ms = sum(float((r.get("ocr_ms") or 0)) for r in by_app.values())

    lines = [
        "# Live OCR + ranking evidence: 25 dummy applications",
        "",
        f"Generated: {datetime.now(timezone.utc).isoformat()}",
        "",
        f"- Proof mix: {', '.join(f'{name}={count}' for name, count in sorted(proof_counts.items()))}",
        f"- Income source used by model: {', '.join(f'{name}={count}' for name, count in sorted(sources.items()))}",
        f"- Comparable declared-vs-OCR rows: {len(comparable)} (exact {exact}, mismatch {mismatch})",
        f"- Total OCR time: {ocr_ms:.1f} ms",
        f"- Ranking rows stored in Supabase: {save_count}",
        "",
        "| Rank | App | Student | Proof | Declared | OCR income | Match | Income source | Name | Rank score |",
        "| ---: | ---: | --- | --- | ---: | ---: | ---: | --- | --- | ---: |",
    ]
    for row in rows:
        app_id = row["application_id"]
        record = by_app.get(app_id) or {}
        position, ranked_row = by_rank.get(app_id, (None, {}))
        match = record.get("match") or {}
        name = record.get("name_match") or {}
        lines.append(
            "| {rank} | {app} | {name} | {proof} | {declared} | {ocr} | {pct} | {source} | {name_status} | {score} |".format(
                rank=position if position is not None else "\u2014",
                app=app_id,
                name=row["student_name"].replace("|", "/"),
                proof=row.get("proof_type") or "ITR",
                declared=money(record.get("declared_income", row.get("declared_income"))),
                ocr=money(record.get("ocr_value")),
                pct=f"{float(match.get('align_pct') or 0):.1f}%" if match.get("status") != "not_comparable" else "\u2014",
                source=record.get("income_source") or "\u2014",
                name_status=name.get("status") or "\u2014",
                score=f"{float(ranked_row.get('rank_score')):.2f}" if ranked_row.get("rank_score") is not None else "\u2014",
            )
        )
    return "\n".join(lines) + "\n"


def main():
    do_save = "--no-save" not in sys.argv
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    rows = applicants()
    print(f"Loaded {len(rows)} dummy applications.")
    code, stderr, events = run_pipeline(rows)
    raw = "".join(json.dumps(event, ensure_ascii=False, default=str) + "\n" for event in events)
    (EVIDENCE / "ocr_ranking_live.ndjson").write_text(raw, encoding="utf-8")
    if code != 0:
        print(stderr[-3000:])
        raise SystemExit(f"pipeline exited with {code}")
    error = next((event for event in events if event.get("type") == "error"), None)
    if error:
        raise SystemExit(f"pipeline error: {error}")

    docs = [event for event in events if event.get("type") == "doc_result"]
    ranked = []
    for event in events:
        if event.get("type") == "rank":
            ranked = event.get("rows") or []
    if not ranked:
        raise SystemExit("pipeline produced no ranking rows")
    saved = save_rankings(ranked) if do_save else 0
    summary = summary_markdown(rows, docs, ranked, saved)
    (EVIDENCE / "ocr_ranking_summary.md").write_text(summary, encoding="utf-8")
    print(summary)
    print(f"Trace: {EVIDENCE / 'ocr_ranking_live.ndjson'}")


if __name__ == "__main__":
    main()
