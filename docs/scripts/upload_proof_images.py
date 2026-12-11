"""Overwrite the simulated Barangay images in Supabase Storage.

The regenerated Barangay Certificate of Indigency images carry an explicit
``NAME:`` line and ``INCOME THRESHOLD (ANNUAL FAMILY INCOME)`` row so OCR can
verify the dummy applicant and read the certified income.

Existing storage paths referenced by scholarship_applications are overwritten
in place (PUT with x-upsert), so application_data links do not change.

Usage:  py -3 docs/scripts/upload_proof_images.py
"""
import json
import os
import urllib.error
import urllib.request

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
env = {}
for line in open(os.path.join(BASE, ".env.local"), encoding="utf-8"):
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        key, value = line.split("=", 1)
        env[key] = value

URL = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
BUCKET = "support-documents"
IMAGES = os.path.join(BASE, "docs", "dummy_test_data", "images")
TYPES = (("BARANGAY", "barangay_indigency.png"),)


def call(method, path, body=None, content_type=None):
    data = None
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        headers["Content-Type"] = content_type or "application/json"
    if method == "PUT":
        headers["x-upsert"] = "true"
    request = urllib.request.Request(URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            payload = response.read()
            text = payload.decode() if payload else None
            return response.status, (json.loads(text) if text and text[:1] in "[{" else text)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode()[:400]


def list_objects(prefix):
    status, data = call("POST", f"/storage/v1/object/list/{BUCKET}",
                        {"prefix": prefix, "limit": 100,
                         "sortBy": {"column": "name", "order": "asc"}})
    return [f"{prefix}{item['name']}" for item in data] if status == 200 and isinstance(data, list) else []


def main():
    status, students = call("GET", "/rest/v1/student_accounts"
                                   "?student_number=like.2024-000%25"
                                   "&select=student_id,student_number&order=student_number.asc")
    if status != 200 or not isinstance(students, list):
        raise SystemExit(f"student lookup failed: {students}")

    updated = 0
    failures = []
    for student in students:
        sid = student["student_id"]
        digits = student["student_number"].replace("-", "")
        prefix = f"{sid}/support_documents/"
        names = list_objects(prefix)
        for token, fallback in TYPES:
            source = os.path.join(IMAGES, f"{digits}_{token}.png")
            if not os.path.exists(source):
                failures.append(f"{student['student_number']}: local {token} image missing")
                continue
            target = next((name for name in names if token in name.upper()), None)
            if target is None:
                target = prefix + fallback
            blob = open(source, "rb").read()
            status, result = call("PUT", f"/storage/v1/object/{BUCKET}/{target}",
                                  blob, content_type="image/png")
            if status >= 300:
                failures.append(f"{student['student_number']}: {token} upload failed {status} {result}")
                continue
            updated += 1
            print(f"[{updated:2d}] {student['student_number']}: {token} {target} ({len(blob)} bytes)")

    print(f"\nUploaded {updated}/{len(students) * len(TYPES)} simulated proof images.")
    if failures:
        print("Failures:")
        for item in failures:
            print(f"  - {item}")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
