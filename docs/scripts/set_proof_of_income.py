"""Assign one proof-of-income type per dummy student's application.

Distribution (25 students):
  1-15  ITR (page 1 + page 2)              -> two proof slots
  16-25 Barangay Certificate of Indigency  -> one OCR-readable slot

The Barangay images carry a labelled "Income Threshold (Annual Family Income)"
and the applicant name so OCR can read the certified income as the alternative
to ITR.

All documents remain uploaded in storage for every student; only the
application's generic "proof of income" slot(s) are pointed at the assigned
type. This demonstrates that the upload UI accepts one OR two files of any
proof type (no longer hard-coded to ITR page 1 / page 2).
"""
import json, os, urllib.request, urllib.error

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
env = {}
for line in open(os.path.join(BASE, ".env.local"), encoding="utf-8"):
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        k, v = line.split("=", 1)
        env[k] = v

MAIN = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    r = urllib.request.Request(MAIN + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=40) as resp:
            text = resp.read().decode()
            return resp.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:400]


def list_objects(bucket, prefix):
    status, data = call("POST", f"/storage/v1/object/list/{bucket}",
                        {"prefix": prefix, "limit": 100, "sortBy": {"column": "name", "order": "asc"}})
    if status != 200:
        return []
    # Supabase returns only the file name; the prefix is part of the object path.
    return [f"{prefix}{o['name']}" for o in data]


def assigned(idx):
    if idx <= 15:
        return "ITR", 2
    return "Barangay Certificate of Indigency", 1


def main():
    status, students = call("GET", "/rest/v1/student_accounts?student_number=like.2024-000%25"
                                   "&select=student_id,student_number&order=student_number.asc")
    if status != 200:
        raise SystemExit(f"student lookup failed: {students}")
    print(f"Students: {len(students)}")

    updated = 0
    for idx, stu in enumerate(students, start=1):
        sid = stu["student_id"]
        s, apps = call("GET", f"/rest/v1/scholarship_applications?student_id=eq.{sid}"
                              f"&select=application_id,application_data&order=application_date.desc&limit=1")
        if s != 200 or not apps:
            print(f"[{idx}] no application for {stu['student_number']}")
            continue
        app = apps[0]
        data = dict(app["application_data"] or {})
        income = data.get("annual_income_family")
        family = data.get("family_size")

        itr_paths = list_objects("itr-documents", f"{sid}/ITR/")
        sup_paths = list_objects("support-documents", f"{sid}/support_documents/")
        proof_type, slots = assigned(idx)

        if proof_type == "ITR":
            p1 = next((p for p in itr_paths if "ITR_p1" in p), itr_paths[0] if itr_paths else None)
            p2 = next((p for p in itr_paths if "ITR_p2" in p and p != p1),
                      itr_paths[1] if len(itr_paths) > 1 else None)
            file1, file2 = p1, p2
        else:
            token = {"COE": "COE",
                     "Barangay Certificate of Indigency": "BARANGAY"}[proof_type]
            file1 = next((p for p in sup_paths if token in p.upper()), sup_paths[0] if sup_paths else None)
            file2 = None

        if not file1:
            print(f"[{idx}] {stu['student_number']}: no file found for {proof_type}")
            continue

        # Generic proof-of-income slots (legacy field names kept for compatibility).
        data["itr_file"] = file1
        if file2:
            data["itr_file_p2"] = file2
        else:
            data.pop("itr_file_p2", None)
        data["proof_type"] = proof_type
        data["proof_file_count"] = 2 if file2 else 1
        data["annual_income_family"] = income
        data["family_size"] = family

        s2, _ = call("PATCH", f"/rest/v1/scholarship_applications?application_id=eq.{app['application_id']}",
                     {"application_data": data})
        if s2 >= 300:
            print(f"[{idx}] UPDATE FAILED {stu['student_number']}: {s2}")
            continue
        updated += 1
        print(f"[{idx:2d}] {stu['student_number']}: {proof_type} ({2 if file2 else 1} file(s))")

    print(f"\nUpdated {updated}/{len(students)} applications.")
    counts = {}
    for i in range(1, len(students) + 1):
        t, _ = assigned(i)
        counts[t] = counts.get(t, 0) + 1
    print("Distribution:", json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
