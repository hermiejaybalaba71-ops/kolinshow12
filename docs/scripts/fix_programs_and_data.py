"""Apply CHED-aligned program requirements and clean live test data.

Uses only columns that already exist, so this runs immediately (no DDL).
The slots / cut-off / tie-break / ranking_basis columns remain in
docs/scripts/sql/panel_critique_fixes.sql because they need an ALTER TABLE.
"""
import json, os, urllib.request, urllib.error

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
env = {}
for line in open(os.path.join(BASE, ".env.local"), encoding="utf-8"):
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        k, v = line.split("=", 1)
        env[k] = v

URL = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]

REQUIREMENTS = (
    "COR | Valid ID | Signature Form | Certificate of Enrollment | "
    "Income Tax Return (ITR) | BIR Certificate of No Income / Tax Exemption | "
    "Certificate of Indigency | Payslip / Payroll | 4Ps ID / DSWD Listahanan"
)

PROGRAMS = {
    1: {
        "scholarship_name": "SPC Merit Scholarship 2026",
        "description": "Merit-based scholarship. Ranked by academic performance (GWA/GPA); income proof and alternatives accepted for eligibility.",
    },
    2: {
        "scholarship_name": "Financial Assistance Grant AY 2026-2027",
        "description": "Need-based grant. Ranked by effective family income and family size; ITR or alternative proof accepted.",
    },
    3: {
        "scholarship_name": "CHED Educational Assistance Grant 2026-2027",
        "description": "Merit-based CHED assistance. Ranked by academic performance (GWA/GPA); income proof and alternatives accepted for eligibility.",
    },
    4: {
        "scholarship_name": "SPC Need-Based Financial Aid 2026-2027",
        "description": "Need-based aid. Ranked by effective family income and family size; ITR or alternative proof accepted.",
    },
}


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    r = urllib.request.Request(URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=40) as resp:
            text = resp.read().decode()
            return resp.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:400]


def main():
    # 1) Program requirements + realistic names.
    for pid, fields in PROGRAMS.items():
        payload = dict(fields)
        payload["requirements"] = REQUIREMENTS
        s, _ = call("PATCH", f"/rest/v1/scholarship_programs?scholarship_id=eq.{pid}", payload)
        print(f"Program {pid}: {'OK' if s < 300 else 'FAILED ' + str(s)} — {fields['scholarship_name']}")

    # 2) Remove the orphan application from the first failed provisioning run.
    for table in ("ranking_result", "ched_form_input", "support_documents"):
        call("DELETE", f"/rest/v1/{table}?application_id=eq.128")
    s, _ = call("DELETE", "/rest/v1/scholarship_applications?application_id=eq.128")
    print(f"Duplicate application 128: {'removed' if s < 300 else 'FAILED ' + str(s)}")

    # 3) Remove enum-probe rows (file paths containing 'test').
    s, _ = call("DELETE", "/rest/v1/support_documents?file_path=like.*test*.png")
    print(f"Enum-probe document rows: {'removed' if s < 300 else 'FAILED ' + str(s)}")

    # 4) Verify.
    _, programs = call("GET", "/rest/v1/scholarship_programs?select=scholarship_id,scholarship_name,requirements&order=scholarship_id")
    _, accts = call("GET", "/rest/v1/student_accounts?student_number=like.2024-000%25&select=registration_status")
    _, apps = call("GET", "/rest/v1/scholarship_applications?student_id=gte.128&select=application_id,application_data")
    from collections import Counter
    print("\n--- VERIFY ---")
    for p in programs:
        print(f"  {p['scholarship_id']}: {p['scholarship_name']} | {len(p['requirements'].split('|'))} requirements")
    print("  Accounts:", len(accts), dict(Counter(a["registration_status"] for a in accts)))
    print("  Applications:", len(apps))
    counts = Counter((a.get("application_data") or {}).get("proof_type", "legacy") for a in apps)
    print("  Proof types:", dict(counts))


if __name__ == "__main__":
    main()
