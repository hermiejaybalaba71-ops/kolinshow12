"""Replace the live simulated support images with the locally regenerated ones.

The Barangay Certificate of Indigency images now carry the labelled
``Income Threshold (Annual Family Income)`` row read by OCR. Supabase Storage
paths already referenced by scholarship_applications are overwritten in place
(PUT), so no application_data link has to change.

Usage:  py -3 docs/scripts/upload_support_images.py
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
    # Supabase returns only the file name; the prefix is part of the object path.
    return [f"{prefix}{item['name']}" for item in data] if status == 200 and isinstance(data, list) else []


def delete_object(path):
    return call("DELETE", f"/storage/v1/object/{BUCKET}/{path}")[0]


def main():
    status, students = call("GET", "/rest/v1/student_accounts"
                                   "?student_number=like.2024-000%25"
                                   "&select=student_id,student_number&order=student_number.asc")
    if status != 200 or not isinstance(students, list):
        raise SystemExit(f"student lookup failed: {students}")

    updated = 0
    missing = []
    for student in students:
        sid = student["student_id"]
        digits = student["student_number"].replace("-", "")
        source = os.path.join(IMAGES, f"{digits}_BARANGAY.png")
        if not os.path.exists(source):
            missing.append(f"{student['student_number']}: local image missing")
            continue
        blob = open(source, "rb").read()
        prefix = f"{sid}/support_documents/"
        names = list_objects(prefix)
        target = next((name for name in names if "BARANGAY" in name.upper()), None)
        if target is None:
            target = prefix + "barangay_indigency.png"
        status, result = call("PUT", f"/storage/v1/object/{BUCKET}/{target}",
                              blob, content_type="image/png")
        if status >= 300:
            missing.append(f"{student['student_number']}: upload failed {status} {result}")
            continue
        updated += 1
        print(f"[{updated:2d}] {student['student_number']}: {target} ({len(blob)} bytes)")

    # Earlier runs wrote filename-only keys at the bucket root because the
    # storage list helper dropped the folder prefix. Remove those stray copies.
    root_strays = [name for name in list_objects("") if "/" not in name and name.upper().endswith("_BARANGAY.PNG")]
    for path in root_strays:
        delete_object(path)
    if root_strays:
        print(f"Removed {len(root_strays)} stray root-level Barangay image(s).")

    print(f"\nUpdated {updated}/{len(students)} Barangay Indigency images in {BUCKET}.")
    if missing:
        print("Failures:")
        for item in missing:
            print(f"  - {item}")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
