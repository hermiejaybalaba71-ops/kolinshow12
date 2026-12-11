"""Provision the 25 synthetic students into the LIVE system.

Creates: Auth user -> users -> student_accounts -> simulated registrar student,
enrollment, subjects + GPA -> scholarship application (with both ITR paths) ->
ched_form_input -> support documents (COE / Payslip / Certificate of Indigency)
-> early-warning alerts for at-risk students.

Every value is synthetic. Run with --limit 1 to test, then without for all 25.
"""
import csv, json, os, sys, time, urllib.request, urllib.error

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
env = {}
for line in open(os.path.join(BASE, ".env.local"), encoding="utf-8"):
    line = line.strip()
    if "=" in line and not line.startswith("#"):
        k, v = line.split("=", 1)
        env[k] = v

MAIN = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
MAIN_KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
REG = env["NEXT_PUBLIC_REGISTRAR_SUPABASE_URL"].rstrip("/")
REG_KEY = env["NEXT_PUBLIC_REGISTRAR_SUPABASE_ANON_KEY"]
PROGRAM_FULL = {
    "BS Computer Science": "Bachelor of Science in Computer Science",
    "BS Information Technology": "Bachelor of Science in Information Technology",
}
SCHOLARSHIP_ID = 2  # Financial Assistance Grant (need-based)


def req(url, key, method="GET", path="", body=None, raw=False, content_type=None):
    data = None
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    if body is not None:
        data = body if raw else json.dumps(body).encode()
        headers["Content-Type"] = content_type or "application/json"
    if method == "POST" and "/rest/v1/" in path:
        headers["Prefer"] = "return=representation"
    r = urllib.request.Request(url + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=45) as resp:
            text = resp.read().decode()
            return resp.status, (text if text else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:600]


def post_rest(url, key, table, payload, prefer="return=representation"):
    status, text = req(url, key, "POST", f"/rest/v1/{table}", payload)
    if status >= 300:
        return None, f"{status} {text}"
    try:
        return json.loads(text)[0], None
    except Exception:
        return None, None


def patch_rest(url, key, table, col, value, payload):
    status, text = req(url, key, "PATCH", f"/rest/v1/{table}?{col}=eq.{value}", payload)
    return status < 300, text


def auth_create(email, password, metadata):
    status, text = req(MAIN, MAIN_KEY, "POST", "/auth/v1/admin/users", {
        "email": email, "password": password, "email_confirm": True,
        "user_metadata": metadata,
    })
    if status >= 300:
        # Idempotent: if the email already exists, fetch that user instead.
        if "email_exists" in text or "already been registered" in text.lower():
            s2, t2 = req(MAIN, MAIN_KEY, "GET", "/auth/v1/admin/users?per_page=1000")
            if s2 == 200:
                for candidate in json.loads(t2).get("users", []):
                    if str(candidate.get("email", "")).lower() == email.lower():
                        return candidate, None
        return None, f"{status} {text}"
    payload = json.loads(text)
    # Supabase Auth admin can return either { user: {...} } or the user itself.
    return payload.get("user", payload), None


def upload(bucket, path, file_path):
    data = open(file_path, "rb").read()
    status, text = req(MAIN, MAIN_KEY, "POST", f"/storage/v1/object/{bucket}/{path}",
                       data, raw=True, content_type="image/png")
    if status >= 300:
        return False, f"{status} {text}"
    return True, None


def main():
    limit = None
    if "--limit" in sys.argv:
        limit = int(sys.argv[sys.argv.index("--limit") + 1])
    rows = list(csv.DictReader(open(os.path.join(BASE, "docs", "dummy_test_data", "students.csv"), encoding="utf-8")))
    if limit:
        rows = rows[:limit]
    print(f"Provisioning {len(rows)} synthetic student(s)...")

    results = []
    for i, row in enumerate(rows, start=1):
        no = row["student_no"]
        digits = no.replace("-", "")
        full = row["student_name"]
        parts = full.split()
        given, last = parts[0], parts[-1]
        middle = " ".join(parts[1:-1]) or None
        itr_name = row["itr_item8_name"]
        income = int(row["declared_annual_income"])
        family_size = int(row["family_size"])
        program = PROGRAM_FULL.get(row["program"], row["program"])
        year = "1st Year" if i % 2 else "2nd Year"
        sex = "Female" if i % 2 else "Male"
        birthdate = f"200{4 + i % 2}-{i % 12 + 1:02d}-{i % 27 + 1:02d}"
        email = row["email"]
        password = row["password"]
        username = f"demo{digits}"

        # 1) Auth user (email already confirmed -> can log in immediately).
        user, err = auth_create(email, password, {
            "role": "Student", "username": username, "student_number": no,
            "given_name": given, "middle_name": middle, "last_name": last,
            "ext_name": None, "sex": sex, "birthdate": birthdate,
            "program_name": program, "year_level": year, "applicant_type": "Freshman",
        })
        if err and "already exists" not in err.lower() and "already registered" not in err.lower():
            print(f"[{i}] AUTH FAILED {no}: {err}")
            results.append((no, "auth_failed", err)); continue
        auth_id = user["id"] if user else None
        if not auth_id and user is None:
            results.append((no, "auth_exists", "")); print(f"[{i}] {no}: auth user already exists")

        # 2) Wait for the DB trigger to create users/student_accounts.
        account = None
        for _ in range(10):
            status, text = req(MAIN, MAIN_KEY, "GET", f"/rest/v1/student_accounts?student_number=eq.{no}&select=student_id,user_id&limit=1")
            if status == 200 and text and "[]" not in text:
                account = json.loads(text)[0]; break
            time.sleep(0.4)
        if not account:
            # Fallback: create users + student_accounts rows explicitly.
            urow, uerr = post_rest(MAIN, MAIN_KEY, "users", {
                "username": username, "role": "Student", "email": email, "status": "Active",
                "auth_user_id": auth_id,
            })
            if uerr and "duplicate" not in uerr.lower():
                print(f"[{i}] USERS FAILED {no}: {uerr}")
                results.append((no, "users_failed", uerr)); continue
            status, text = req(MAIN, MAIN_KEY, "GET", f"/rest/v1/users?email=eq.{email}&select=user_id&limit=1")
            uid = json.loads(text)[0]["user_id"] if status == 200 and text and "[]" not in text else None
            account, aerr = post_rest(MAIN, MAIN_KEY, "student_accounts", {
                "user_id": uid, "student_number": no, "given_name": given,
                "middle_name": middle, "last_name": last, "ext_name": None,
                "sex": sex, "birthdate": birthdate, "program_name": program,
                "year_level": year, "registration_status": "Verified", "account_status": "Active",
            })
            if aerr:
                print(f"[{i}] STUDENT_ACCOUNT FAILED {no}: {aerr}")
                results.append((no, "account_failed", aerr)); continue
        sid = account["student_id"]

        # 3) Simulated registrar record (separate project, anon policies permit writes).
        rstatus, rtext = req(REG, REG_KEY, "GET", f"/rest/v1/registrar_students?student_number=eq.{no}&select=student_id&limit=1")
        reg_id = json.loads(rtext)[0]["student_id"] if rstatus == 200 and rtext and "[]" not in rtext else None
        if not reg_id:
            regrow, regerr = post_rest(REG, REG_KEY, "registrar_students", {
                "student_number": no, "last_name": last, "given_name": given,
                "middle_name": middle, "ext_name": None, "sex": sex,
                "birthdate": birthdate, "program_name": program, "year_level": year,
                "registration_status": "Enrolled",
            })
            reg_id = regrow.get("student_id") if regrow else None
        if reg_id:
            req(REG, REG_KEY, "POST", "/rest/v1/registrar_enrollment", {
                "student_id": reg_id, "academic_year": "2026-2027",
                "semester": "1st Semester", "enrollment_status": "Enrolled",
            })
            s, t = req(REG, REG_KEY, "GET", f"/rest/v1/registrar_student_subjects?student_id=eq.{reg_id}&select=subject_id&limit=1")
            if not (s == 200 and t and "[]" not in t):
                at_risk = i % 4 == 0  # 25% below 93% -> early-warning demo data
                subjects = [
                    ("IT101", "Introduction to Computing", 3),
                    ("IT102", "Computer Programming 1", 3),
                    ("GE101", "Purposive Communication", 3),
                    ("GE102", "Mathematics in the Modern World", 3),
                    ("GE103", "Understanding the Self", 3),
                    ("GE104", "Ethics", 3),
                    ("PE101", "Physical Fitness", 2),
                    ("PE102", "Rhythmic Activities", 2),
                ]
                for code, name, units in subjects:
                    grade = 2.00 if at_risk else 1.00
                    req(REG, REG_KEY, "POST", "/rest/v1/registrar_student_subjects", {
                        "student_id": reg_id, "subject_code": code,
                        "subject_name": name, "grade": grade, "units": units,
                    })
                gpa = 2.00 if at_risk else 1.00
                pct = (5 - gpa) / 4 * 100
                req(REG, REG_KEY, "POST", "/rest/v1/registrar_student_gpa", {
                    "student_id": reg_id, "academic_year": "2026-2027",
                    "semester": "1st Semester", "total_subjects": len(subjects),
                    "total_units": sum(s[2] for s in subjects),
                    "weighted_points": gpa * sum(s[2] for s in subjects),
                    "gpa": gpa, "percentage": pct, "at_risk": at_risk,
                    "maintained": not at_risk,
                })

        # 4) Upload ITR pages + supporting documents.
        ts = int(time.time() * 1000)
        p1 = os.path.join(BASE, row["itr_page1"].replace("/", os.sep))
        p2 = os.path.join(BASE, row["itr_page2"].replace("/", os.sep))
        itr1 = f"{sid}/ITR/{ts}_ITR_p1.png"
        itr2 = f"{sid}/ITR/{ts + 1}_ITR_p2.png"
        ok1, e1 = upload("itr-documents", itr1, p1)
        ok2, e2 = upload("itr-documents", itr2, p2)
        if not ok1 or not ok2:
            print(f"[{i}] UPLOAD ITR FAILED {no}: {e1 or e2}")

        s_app, t_app = req(MAIN, MAIN_KEY, "GET", f"/rest/v1/scholarship_applications?student_id=eq.{sid}&scholarship_id=eq.{SCHOLARSHIP_ID}&select=application_id&order=application_date.desc&limit=1")
        existing_app = json.loads(t_app)[0] if s_app == 200 and t_app and "[]" not in t_app else None
        if existing_app:
            app, aerr = existing_app, None
            patch_rest(MAIN, MAIN_KEY, "scholarship_applications", "application_id", app["application_id"], {
                "application_data": {
                    "itr_file": itr1, "itr_file_p2": itr2,
                    "annual_income_family": income, "family_size": family_size,
                },
            })
        else:
            app, aerr = post_rest(MAIN, MAIN_KEY, "scholarship_applications", {
                "student_id": sid, "scholarship_id": SCHOLARSHIP_ID,
                "application_data": {
                    "itr_file": itr1, "itr_file_p2": itr2,
                    "annual_income_family": income, "family_size": family_size,
                },
                "application_status": "Pending",
            })
        if aerr or not app:
            print(f"[{i}] APPLICATION FAILED {no}: {aerr or 'no row returned (check RLS / NOT NULL columns)'}")
            s, t = req(MAIN, MAIN_KEY, "GET", f"/rest/v1/scholarship_applications?student_id=eq.{sid}&select=application_id&order=application_date.desc&limit=1")
            app = json.loads(t)[0] if s == 200 and t and "[]" not in t else None
            if not app:
                results.append((no, "application_failed", aerr)); continue
        app_id = app["application_id"]

        post_rest(MAIN, MAIN_KEY, "ched_form_input", {
            "application_id": app_id, "student_id": no,
            "last_name": last, "given_name": given, "middle_name": middle,
            "ext_name": None, "sex": sex, "birthdate": birthdate,
            "complete_program_name": program, "year_level": year,
            "father_name": f"{last} Sr.", "mother_name": f"Maria {last}",
            "street_barangay": "Blk 12 Lot 8, Green Valley Subdivision",
            "zipcode": "6000", "disability": None,
            "contact_number": f"09{100000000 + i:09d}"[:11],
            "email_address": email, "indigenous_people_group": None,
            "income_tax_return": itr1, "annual_income_family": income,
        })

        for label, fname in (
            ("Certificate of Enrollment", "COE"),
            ("Payslip", "PAYSLIP"),
            ("Certificate of Indigency", "BARANGAY"),
        ):
            src = os.path.join(BASE, "docs", "dummy_test_data", "images", f"{digits}_{fname}.png")
            if not os.path.exists(src):
                continue
            dest = f"{sid}/support_documents/{ts}_{fname}.png"
            ok, ue = upload("support-documents", dest, src)
            if ok:
                post_rest(MAIN, MAIN_KEY, "support_documents", {
                    "application_id": app_id, "document_type": label, "file_path": dest,
                })
            else:
                print(f"[{i}] SUPPORT UPLOAD FAILED {no} {label}: {ue}")

        # 5) Early-warning alert for at-risk students (prelim/midterm style).
        if i % 4 == 0:
            post_rest(MAIN, MAIN_KEY, "early_warning_alerts", {
                "student_id": sid, "status": "Active", "risk_level": "Medium",
                "warning_message": "Preliminary average of 75.0% is below the 93% maintaining grade requirement. Early intervention recommended before final grades are posted.",
                "gpa": 2.00, "average_grade": 75.0,
            })
            post_rest(MAIN, MAIN_KEY, "notifications_announcements", {
                "student_id": sid, "title": "Early Warning - Below Maintaining Grade",
                "message": "Your preliminary average is below the 93% maintaining grade. Please coordinate with your faculty adviser.",
                "notification_type": "Warning", "status": "Unread",
            })

        results.append((no, "ok", f"student_id={sid}, app={app_id}, income={income}"))
        print(f"[{i}/{len(rows)}] {no} {full}: OK (student_id={sid}, app={app_id})")

    ok = sum(1 for r in results if r[1] == "ok")
    print(f"\nDONE: {ok}/{len(rows)} students fully provisioned")
    with open(os.path.join(BASE, "docs", "dummy_test_data", "provision_results.json"), "w", encoding="utf-8") as fh:
        json.dump([{"student_no": a, "status": b, "detail": c} for a, b, c in results], fh, indent=2)


if __name__ == "__main__":
    main()
