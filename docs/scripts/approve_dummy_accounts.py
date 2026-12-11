"""Approve (verify) the 25 dummy student accounts so they can apply.

This is the same end-state produced by the User Management "Approve" button
(src/app/admin/users/page.tsx -> /api/admin/approve-student): it sets
registration_status = 'Verified' on student_accounts. The simulated registrar
records, enrollment, subjects, grades and GPA were already created during
provisioning, so only the verification flag remains.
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
    s, accts = call("GET", "/rest/v1/student_accounts?student_number=like.2024-000%25"
                           "&select=student_id,student_number,registration_status&order=student_number.asc")
    if s != 200:
        raise SystemExit(f"lookup failed: {accts}")
    print(f"Found {len(accts)} dummy accounts")
    approved = 0
    for a in accts:
        if a["registration_status"] == "Verified":
            continue
        s2, _ = call("PATCH", f"/rest/v1/student_accounts?student_id=eq.{a['student_id']}",
                     {"registration_status": "Verified", "account_status": "Active"})
        if s2 < 300:
            approved += 1
            print(f"  Approved {a['student_number']} (student_id={a['student_id']})")
        else:
            print(f"  FAILED {a['student_number']}: {s2}")
    s3, after = call("GET", "/rest/v1/student_accounts?student_number=like.2024-000%25&select=registration_status")
    from collections import Counter
    print(f"\nApproved {approved} account(s).")
    print("Status now:", dict(Counter(x["registration_status"] for x in after)))


if __name__ == "__main__":
    main()
