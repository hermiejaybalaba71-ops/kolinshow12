# -*- coding: utf-8 -*-
"""Create three Faculty accounts for the survey administration.

Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.
Idempotent: an account whose username or email already exists is reported and
skipped instead of being duplicated.

Run from the project root:
    py -3 docs/scripts/create_survey_faculty_accounts.py
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT / ".env.local"

ACCOUNTS = [
    {
        "username": "survey.faculty1",
        "email": "survey.faculty1@gmail.com",
        "password": "testpassword",
    },
    {
        "username": "survey.faculty2",
        "email": "survey.faculty2@gmail.com",
        "password": "testpassword",
    },
    {
        "username": "survey.faculty3",
        "email": "survey.faculty3@gmail.com",
        "password": "testpassword",
    },
]


def read_env():
    values = {}
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


ENV = read_env()
BASE_URL = ENV["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
SERVICE_KEY = ENV["SUPABASE_SERVICE_ROLE_KEY"]

HEADERS = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}


def request(method, path, payload=None, base=None):
    url = f"{base or BASE_URL}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=HEADERS, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            body = response.read().decode("utf-8")
            return response.status, json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8")
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = body
        return error.code, parsed


def rest(path):
    return request("GET", f"/rest/v1/{path}")


def find_user(field, value):
    status, rows = rest(f"users?select=user_id,username,email,role,status,auth_user_id&{field}=eq.{urllib.parse.quote(value)}")
    if status != 200:
        raise RuntimeError(f"Could not query users: {status} {rows}")
    return rows[0] if rows else None


def main():
    created = []
    skipped = []
    for account in ACCOUNTS:
        existing = find_user("username", account["username"]) or find_user("email", account["email"])
        if existing:
            skipped.append({**account, "user_id": existing["user_id"], "reason": "already exists"})
            print(f"SKIP  {account['username']} <{account['email']}> - already exists (user_id={existing['user_id']})")
            continue

        status, auth_user = request(
            "POST",
            "/admin/users",
            {
                "email": account["email"],
                "password": account["password"],
                "email_confirm": True,
                "user_metadata": {"username": account["username"], "role": "Faculty"},
            },
            base=f"{BASE_URL}/auth/v1",
        )
        if status not in (200, 201) or not isinstance(auth_user, dict) or "id" not in auth_user:
            print(f"FAIL  {account['username']} - auth creation failed: {status} {auth_user}")
            continue

        auth_user_id = auth_user["id"]
        existing = find_user("auth_user_id", auth_user_id)
        if existing:
            user_id = existing["user_id"]
            # The signup trigger may create a student_accounts row for every
            # new auth user; remove it so this stays a faculty-only account.
            request("DELETE", f"/rest/v1/student_accounts?user_id=eq.{user_id}")
            status, rows = request(
                "PATCH",
                f"/rest/v1/users?user_id=eq.{user_id}",
                {
                    "username": account["username"],
                    "email": account["email"],
                    "role": "Faculty",
                    "status": "Active",
                },
            )
            if status not in (200, 204):
                print(f"FAIL  {account['username']} - profile update failed: {status} {rows}")
                continue
        else:
            status, rows = request(
                "POST",
                "/rest/v1/users",
                {
                    "username": account["username"],
                    "email": account["email"],
                    "role": "Faculty",
                    "auth_user_id": auth_user_id,
                    "status": "Active",
                },
            )
            if status not in (200, 201):
                print(f"FAIL  {account['username']} - profile insert failed: {status} {rows}")
                continue
            user_id = rows[0]["user_id"]

        created.append({**account, "user_id": user_id, "auth_user_id": auth_user_id})
        print(f"OK    {account['username']} <{account['email']}> - user_id={user_id}")

    print("\nSummary")
    print(f"  created: {len(created)}")
    for item in created:
        print(f"    {item['username']} / {item['email']} / {item['password']} (user_id={item['user_id']})")
    print(f"  skipped: {len(skipped)}")
    for item in skipped:
        print(f"    {item['username']} / {item['email']} - {item['reason']}")


if __name__ == "__main__":
    main()
