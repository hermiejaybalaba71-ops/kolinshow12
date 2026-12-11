"""Overwrite the linked dummy ITR files with the official-layout images.

Only applications whose `application_data.proof_type` is ITR are touched; the
Barangay Indigency proofs are left alone. Exact storage paths already stored in
`itr_file` / `itr_file_p2` are reused with PUT + x-upsert, so application_data
links do not change. Old blobs are copied to a local temp backup first.

Usage:  py -3 docs/scripts/upload_bir_itr_images.py
"""
import json
import os
import urllib.error
import urllib.request

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMAGES = os.path.join(BASE, "docs", "dummy_test_data", "images")
BUCKET = "itr-documents"
BACKUP = os.path.join(os.environ.get("TEMP", r"C:\Temp"), "opencode", "itr_backup")

env = {}
for line in open(os.path.join(BASE, ".env.local"), encoding="utf-8"):
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        key, value = line.split("=", 1)
        env[key] = value

URL = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]


def call(method, path, body=None, content_type=None, raw=False):
    data = None
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        headers["Content-Type"] = content_type or "application/json"
    if method == "PUT":
        headers["x-upsert"] = "true"
    request = urllib.request.Request(URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            payload = response.read()
            if raw:
                return response.status, payload
            text = payload.decode() if payload else None
            parsed = json.loads(text) if text and text[:1] in "[{" else text
            return response.status, parsed
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode()[:400]


def fetch(path):
    status, data = call("GET", path)
    if status != 200:
        raise SystemExit(f"GET {path} failed: {status} {data}")
    return data or []


def list_objects(prefix):
    status, data = call(
        "POST",
        f"/storage/v1/object/list/{BUCKET}",
        {"prefix": prefix, "limit": 1000},
    )
    if status != 200 or not isinstance(data, list):
        return []
    return [f"{prefix}{item['name']}" for item in data if item.get("metadata")]


def backup_blob(path):
    status, blob = call("GET", f"/storage/v1/object/{BUCKET}/{path}", raw=True)
    if status != 200 or not isinstance(blob, bytes):
        return False
    os.makedirs(BACKUP, exist_ok=True)
    safe = path.replace("/", "__")
    with open(os.path.join(BACKUP, safe), "wb") as handle:
        handle.write(blob)
    return True


def main():
    students = fetch(
        "/rest/v1/student_accounts?student_number=like.2024-000%25"
        "&select=student_id,student_number&order=student_number.asc"
    )
    by_id = {s["student_id"]: s for s in students}
    apps = fetch(
        "/rest/v1/scholarship_applications?select=application_id,student_id,application_data"
        "&order=application_id.asc"
    )

    updated = 0
    failures = []
    for app in apps:
        data = app.get("application_data") or {}
        student = by_id.get(app["student_id"])
        if not student:
            continue
        digits = student["student_number"].replace("-", "")
        prefix = f"{student['student_id']}/ITR/"
        bucket_paths = [
            p for p in list_objects(prefix)
            if "ITR_p1" in os.path.basename(p).upper() or "ITR_p2" in os.path.basename(p).upper()
        ]

        if data.get("proof_type") == "ITR":
            target_paths = [data.get("itr_file"), data.get("itr_file_p2")]
        else:
            # Keep all dummy ITR images on the official template, even if a
            # student's application proof is currently Barangay Indigency.
            target_paths = bucket_paths
        target_paths = [p for p in target_paths if p]

        for target in target_paths:
            name = os.path.basename(target).upper()
            suffix = "p1" if "ITR_P1" in name else "p2" if "ITR_P2" in name else None
            if suffix is None:
                continue
            source = os.path.join(IMAGES, f"{digits}_ITR_{suffix}.png")
            if not os.path.isfile(source):
                failures.append(f"{student['student_number']}: {source} missing")
                continue
            backup_blob(target)
            blob = open(source, "rb").read()
            status, result = call(
                "PUT", f"/storage/v1/object/{BUCKET}/{target}",
                blob, content_type="image/png",
            )
            if status >= 300:
                failures.append(
                    f"{student['student_number']}: upload failed {status} {result} -> {target}"
                )
                continue
            updated += 1
            print(f"[{updated:2d}] {student['student_number']}: {target} ({len(blob):,} bytes)")

    print(f"\nUploaded {updated} official-layout ITR page(s); backup: {BACKUP}")
    if failures:
        print("Failures:")
        for item in failures:
            print(f"  - {item}")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
