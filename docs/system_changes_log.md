# Applied System Changes — Complete Log

 Purpose: one place for **every change applied to the live system and code**, separated from (a) work that still needs the Supabase SQL Editor and (b) paper-only edits. Nothing from the paper narrative is mixed into the "applied" sections.

Last verified: 2026-11-27 — simulated-database-GPA rule applied end to end; Figure 2 and Figure 4 images plus the paper's Chapter 1–3 function/use-case narrative aligned to the implemented system. Program flag `requires_93_maintaining_grade` added through the Management API; `py -3 docs/scripts/refresh_gpa_based_alerts.py` refreshed **11/11 active alerts** twice (final run normalizes the rounded GPA and the percentage from the same value, and removes the `Prelim` prefix from warning text). A read-only live check returned **PASS** for program flags, alert wording/percentages, registrar labels and warning notifications. Paper scope verifier: **PASS** (14 stale checks absent, 42 required checks present, Figure 2 and Figure 4 embedded-image hashes match their generators). Post-edit re-runs: backend **88 tests OK**, frontend lint **0 errors / 11 warnings**, production build **passed (47 static pages + 20 API routes)**. Earlier 2026-11-26 panel-fix results remain valid for ranking, OCR, respondents and dummy data; the early-warning wording below has been superseded by §2a.

---

## 2a. Correction applied 2026-11-27 — simulated database GPA only (authoritative)

- **Source:** `registrar_student_gpa.gpa` (Philippine 1.00–5.00 scale, lower is better). No faculty-encoded subject grades, no Prelim/Midterm/Semi-final/Final projections.
- **Rule:** `percentage = ((5 − GPA) / 4) × 100`; alert when `percentage < 93` (GPA worse than **1.28**). Risk bands: `<80` High, `<90` Medium, `<93` Low.
- **Code:** `src/lib/maintaining-grade.ts` (single source of truth), `src/app/api/faculty/scan-alerts/route.ts`, `src/app/api/admin/approve-student/route.ts`.
- **Application gate:** `src/app/student/apply/page.tsx` validates **Student ID + full name + `registrar_enrollment.enrollment_status = "Enrolled"`** in the simulated Registrar DB, then blocks programs with `requires_93_maintaining_grade = true` when an active alert or sub-93% GPA exists. Currently only scholarship_id 3 (`CHED Educational Assistance Grant 2026-2027`) is flagged.
- **Admin UI:** `src/app/admin/programs/page.tsx` has the "Requires 93% CHED maintaining grade" checkbox in create/edit/preview.
- **Live data:** 11 active alerts refreshed with `grade_source = "Simulated database GPA (1.00–5.00 scale)"`, `projected_final_grade = null`; `average_grade` is recomputed from the **rounded** `gpa` shown in the card. Warning text starts `Simulated database GPA ...` (no period prefix, no faculty/projected wording). Registrar GPA/subject rows use the same label and `is_projected = false`; all 11 warning notifications carry the same message.
- **Framework wording:** Abstract + Chapters 1–3 and the presentation now describe the live **Next.js App Router route handlers** instead of FastAPI/Vite; `verify_paper_ch1_3_scope.py` treats FastAPI/Vite as stale.
- **DDL:** `docs/scripts/sql/maintaining_grade_program_flag.sql` (main project), applied via Management API.
- **Figure 2 labels (final textual specification):** title `...EARLY-WARNING MONITORING SYSTEM FOR HEIs`; Student #6 `RECEIVE 93% MAINTENANCE ALERTS`; Admin #3 `VIEW APPLICATION`; Central #2 `INTEGRATE GPA FROM SIMULATED REGISTRAR DATABASE`; Central #4 `VALIDATE APPLICANT DATA AND ENROLLMENT (SIMULATED REGISTRAR DATABASE)`; Central #5 `VERIFY NAME AND READ INCOME VIA OCR (ITR + BARANGAY CERTIFICATE OF INDIGENCY ONLY)`. Counts stay 9/7/14/5/5 = 40. The embedded PNG was regenerated and replaced in §2c below; this section remains the authoritative label source.

---

## 2b. Correction applied 2026-11-27 — Figure 4 / Use Case alignment (authoritative)

- **Figure 4 image regenerated:** `docs/diagrams/use_case_diagram_corrected.png`, deterministic Pillow output from `docs/scripts/generate_corrected_usecase_diagram.py`. The embedded paper image (relationship `rId13`) was replaced, and a standalone copy was saved as `C:\Users\Administrator\Downloads\The Customer (3)_CORRECTED.png`. OCR confirms the full title ending in `FOR HEIs` and both `<<include>>` / `<<extend>>` labels.
- **Applicant type:** `Select Applicant Type` is now a mandatory `<<include>>` of `Register Account`; `Freshman or Alumni` is no longer a separate use case. The applicant is **not optional**; only Freshman and Alumni exist in the live registration flow.
- **Relationships:** explicit dashed directed arrows for all includes. The only `<<extend>>` is `Refresh 93% Alerts` → `Receive 93% Maintenance Alerts`, because a manual GPA refresh is optional. Green/system-integration ovals cover `Validate Enrollment`, `Check 93% Grade`, `Verify Income via OCR` and `Integrate Simulated Registrar GPA`.
- **Paper tables:** Table 3 names/descriptions re-scoped to implemented actions (`View Imported Records`, `Validate and Export Approved List`, `View CHED Final List`, `Publish Scholarship Updates`, `Deactivate or Delete Accounts`, `Configure Program Requirements`); Table 4 uses concise names and mandatory-applicant-type wording; Table 5 says CHED manages applications, not programs; Table 6 now has five Faculty Member use cases including `Refresh 93% Alerts`.
- **Faculty naming:** user-facing actor standardized to `Faculty Member` in the diagram, definition of terms and all Table 6 actor cells. The internal role enum remains `Faculty`.
- **Table numbering:** duplicate Ch3 caption renamed to `Table 17A. FACULTY_INTERVENTIONS` and added to the List of Tables. `Table 18. Distribution...` and all later captions were left unchanged, so Chapters 4–5/appendix remain untouched.
- **Respondent table:** corrected to 25 students + 1 administrator + 1 simulated CHED reviewer + 3 faculty + 3 external non-developer IT experts = 33; population column redistributed to still total 50.
- **Scripts/backups:** `docs/scripts/fix_paper_usecase.py`, `docs/scripts/generate_corrected_usecase_diagram.py`; backups `magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx` and `magbar1-5_BACKUP_BEFORE_USECASE_IMAGE.docx`. Full issue/fix detail: `docs/usecase_fix_matrix.md`.
- **Verification:** `py -3 docs/scripts/verify_paper_ch1_3_scope.py` → **PASS** with 13 stale checks absent and 35 required checks present. Embedded Figure 4 hash matches the generated PNG. A body-text comparison from the `CHAPTER 4` marker to the end of the document against `magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx` returned **263 lines, identical**, confirming Chapters 4–5/appendix were untouched. Post-edit `py -3 -m unittest discover -s backend/tests` → **88 tests OK**; `npm.cmd run lint` → **0 errors / 11 warnings**; `npm.cmd run build` → **PASS**, Next.js 16.4.6 with 47 static pages + 20 API routes.

---

## 2c. Correction applied 2026-11-27 — Figure 2 image and narrative aligned to the system (authoritative)

- **Figure 2 image regenerated:** `docs/diagrams/system_architecture_figure2_corrected.png`, deterministic Pillow output from `docs/scripts/generate_corrected_figure2.py`. The embedded paper image (`rId11` / `word/media/image5.png`) was replaced, and a standalone copy was saved as `C:\Users\Administrator\Downloads\figure2_system_architecture_CORRECTED.png`.
- **Actor counts:** Student 9 / CHED 7 / Administrator 14 / Faculty Member 5 / Central 5 = **40 functions**, asserted in the generator. Admin #3 is `VIEW APPLICATION`; Student #6 is `RECEIVE 93% MAINTENANCE ALERTS`.
- **Central labels:** `RANKING USING RANDOM FOREST + INTEGRATED OCR`, `INTEGRATE GPA FROM SIMULATED REGISTRAR DATABASE`, `DETECT 93% MAINTENANCE ALERTS (RULE-BASED)`, `VALIDATE APPLICANT DATA AND ENROLLMENT (SIMULATED REGISTRAR DATABASE)`, and `VERIFY NAME AND READ INCOME VIA OCR (ITR + BARANGAY CERTIFICATE OF INDIGENCY ONLY)`.
- **Chapter 1 narrative aligned:** the `Each user role...` function list now matches the 40 figure functions. Stale items were removed/re-scoped: `Import and Export of Application Records` → `View Imported Records` (parsed rows are not imported and do not grant approval); `Get Final Approved list from CHED` → `View CHED Final List`; `Get Early-Warning Alerts` → `Receive 93% Maintenance Alerts`; CHED `Get Application Data` → `View and Export Application Data`; `Filter & Approve Scholarship Applicants` → `Approve or Reject Applicants`; `Export Application and Ranking Results` was folded into the aligned CHED export/view items. `simulated payslip` was corrected to user-facing `simulated Payslip`.
- **System notes drawn into the figure:** three-tier stack (Next.js/React → App Router route handlers → Supabase/PostgreSQL), 93% formula and GPA cut-off 1.28, OCR scope, enrollment validation, Random Forest financial-need-only scope, and synthetic proof data for RA 10173.
- **Scripts/backups:** `docs/scripts/generate_corrected_figure2.py`; backup `magbar1-5_BACKUP_BEFORE_FIGURE2_IMAGE.docx` created before any edit. `docs/scripts/verify_paper_ch1_3_scope.py` extended with Figure 2 stale/required checks and embedded-image hash checks for Figure 2 and Figure 4.
- **Verification:** OCR of the generated PNG confirms the title, all five module headers, and the corrected central labels. Embedded Figure 2 hash matches the generated PNG (`457c3f5d3bda90fca75dfec43e7b471b`). Paper verifier **PASS** — 14 stale checks absent, 42 required checks present, and both image hashes OK.

---

## 2d. One-page function / use-case list image (new deliverable, 2026-11-27)

- **Generator:** `docs/scripts/generate_onepage_usecase_list.py` (deterministic Pillow, A4 portrait at 300 DPI).
- **Outputs:** `docs/diagrams/use_case_list_onepage.png`, `C:\Users\Administrator\Downloads\use_case_list_onepage.png`, and `C:\Users\Administrator\Downloads\use_case_list_onepage.docx` (single page, image inserted at 7.7 in width).
- **Title used exactly as requested:** `INTELLIGENT SCHOLARSHIP APPLICATION, RANKING, AND EARLY-WARNING MONITORING SYSTEM FOR HEI` (singular `HEI`). The active paper and corrected Figure 2/Figure 4 retain `HEIs`; regenerate this one-page image with `HEIs` only if explicitly requested.
- **Structure preserved from the user list:** Student 9, CHED 7, Admin 14, Faculty 5, Central 5. Labels were system-aligned: no database-import claims, CHED returns the approved list, Faculty receives/refreshes 93% alerts, enrollment validation is against the simulated Registrar DB, and OCR is limited to ITR + Barangay Certificate of Indigency with Payslip manual-only.
- **Verification:** OCR confirms the exact title, `LIST OF FUNCTIONS / USE CASES`, all five section headers, and all five central process labels. This is a standalone deliverable; the active paper was not modified by this step. The final tagged version supersedes this first pass; see §2e.

---

## 2e. Correction applied 2026-11-27 — tagged use-case list and docs tables (authoritative)

- **User's exact list preserved:** `1. ACTORS AND USE CASES` — Student 9, CHED 7, Admin 14, Faculty 5, plus the 5 central system processes = 40 functions. Every item is tagged `base`, `<<include>>`, or `<<extend>>`.
- **Enrollment placement corrected:** `Validate Enrollment` is an `<<include>>` of `Register / Login`: the Student ID and full name must exist in the simulated Registrar DB **before the student can apply**. `Submit Scholarship Applications` keeps the `Enrolled` re-check as a safeguard and `<<include>>`s `Check 93% Grade`.
- **Relationship totals:** **12 `<<include>>`**, **1 `<<extend>>`**. The only extend is `Refresh 93% Alerts` → `View Early Warning Alerts` / `Receive 93% Maintenance Alerts`. `Select Applicant Type` remains mandatory `<<include>>` (Freshman/Alumni are values only).
- **Docs table updated:** `docs/usecase_relationship_tags.md` now has the exact user labels, sidebar/system equivalence mapping, per-actor tagged tables, and a consolidated 13-row relationship table.
- **One-page deliverable regenerated:** `docs/scripts/generate_onepage_usecase_list.py` completed the tags for Admin, Faculty, Central, and footer; outputs are `docs/diagrams/use_case_list_onepage.png`, `C:\Users\Administrator\Downloads\use_case_list_onepage.png`, and `C:\Users\Administrator\Downloads\use_case_list_onepage.docx`. The generator's overflow check passed and the exact single-line title was retained.
- **Scope:** no paper, Next.js, or backend code was changed; Abstract + Chapters 1–3 remain as verified in §2a–2c, and Chapters 4–5/appendix remain untouched. No commit, push, or PR was made.

---

## 0. Terminology — keep these separate (do not mix)

| Term | Meaning | Where it is stored |
|---|---|---|
| **GWA / GPA** | Authoritative GPA stored in the simulated Registrar DB on the **1.00–5.00** scale, **lower is better** | registrar `registrar_student_gpa.gpa`, mirrored in `early_warning_alerts.gpa` |
| **Percentage** | Converted from GPA: `((5 − GPA) ÷ 4) × 100` | `early_warning_alerts.average_grade` |
| **93% rule** | A **percentage** threshold, not a GPA number. Equivalent GPA cut-off = **1.28** | `MAINTAINING_GRADE_PCT = 93` in `src/lib/maintaining-grade.ts` |
| **Alert condition** | `percentage < 93` → create/keep an early-warning alert | `src/app/api/faculty/scan-alerts/route.ts` |
| **Grade source** | `Simulated database GPA (1.00–5.00 scale)` — no faculty encoding, no projected periods | `grade_source` column / alert `warning_message` |
| **Enrollment validation** | Student ID + full name matched in `registrar_students`; `registrar_enrollment.enrollment_status = "Enrolled"` | `src/app/student/apply/page.tsx` |

 Worked examples: GPA 2.00 → `(5 − 2) / 4 × 100 = 75%` → 75 < 93 → alert fires. GPA 1.52 → `(5 − 1.52) / 4 × 100 = 87%` → alert fires and applications to 93%-requiring programs are blocked. GPA 1.25 → 93.75% → no alert.

 The alert is **rule-based**, not ML. Random Forest is used **only for ranking**.

---

## 0a. Ranking analytics formula (applied 2026-11-26)

  `rank_score = Random Forest priority score (0-100) + income_need_pct (0-100)`
  where `income_need_pct = 100 × (income_max − income_used) / (income_max − income_min)` inside the program/run; the lowest income gets 100, so "pinaka gamay = rank 1".

  - `income_used` is the accepted OCR amount (ITR **or** Barangay Certificate of Indigency), falling back to declared income only when OCR is unusable.
  - Verification tiers decide the big ordering first: **0** = accepted proof + readable income, **1** = proof present but no readable income, **2** = no accepted proof / name mismatch / unrecognized certificate. Within a tier, higher `rank_score` wins, then lower income breaks ties.
  - `ocr_match_score` (declared vs OCR agreement) is **audit-only**: `W_OCR = 0.00`. It is displayed in the admin and CHED ranking breakdowns but is no longer added to `rank_score`.
  - Random Forest proof: 200 trees, depth 3, seed 42; accuracy 0.7273, precision 0.7208, recall 0.8244, F1 0.7691, AUC 0.7789; 5 active income features (grades rejected as features).

---

## 1. Reusable master fix script (new)

**File:** `docs/scripts/apply_all_panel_fixes.py`
**Run:** `py -3 docs/scripts/apply_all_panel_fixes.py`
**Behaviour:** idempotent — safe to run any number of times; re-applies every fix reachable through the Supabase REST API and reports anything that needs DDL as `PENDING`.

The nine steps:

1. Verify/approve the 25 dummy student accounts (`Verified`, `Active`).
2. Re-apply the proof-of-income mix (10 ITR / 10 Barangay Certificate of Indigency / 5 Payslip).
3. Apply CHED-aligned program names, descriptions and the 9-item requirements list.
4. Delete duplicate application `128` and enum-probe document rows.
5. Register uploaded documents in `support_documents` (only after the enum migration).
6. Backfill alert period/source fields (after `grading_period` exists).
7. Backfill notification recipients (`user_id`, `recipient_role`).
8. Seed `faculty_interventions` for active alerts (after the table exists).
9. De-duplicate ranking rows and set `model_version`.

**Final verified output (after the Management API SQL run):**

```
[OK]  1. Dummy accounts approved: 0 newly verified (total 25)
[OK]  2. Proof-of-income mix: 25 applications set: ITR=5, Payslip=5, Barangay=15
[OK]  3. CHED program requirements: 4/4 programs (9 CHED requirements each)
[OK]  4. Clean test data: duplicate app 128 and probe rows removed
[OK]  5. Support documents registered: 0 document rows registered
[OK]  6. Early-warning periods: alerts marked Prelim / faculty-encoded
[OK]  7. Notification recipients: 25 notifications backfilled
[OK]  8. Faculty interventions: 5 intervention records seeded
[OK]  9. Ranking de-dup / model version: 0 stale ranking rows removed; model_version set (204)

Accounts: 25 {'Verified': 25}
Applications: 26
Programs: 4 | all CHED requirements: True
SQL Editor still needed for: NOTHING
```

Supporting script: `docs/scripts/fix_programs_and_data.py` (program names + requirements + cleanup, no DDL required).

---

## 2. Early-warning alert — earlier period-based design (SUPERSEDED by §2a)

> Historical record only. The period/projection implementation below was replaced on 2026-11-27 by the simulated-database-GPA rule. Do not use this section as the current specification.

### 2.1 Backend logic (applied in code, later replaced)

**`src/app/api/faculty/scan-alerts/route.ts` — rewritten**

- Reads **subject grades** from `registrar_student_subjects` for verified students, not a rolled-up final GPA.
- Reads all four RIS grading periods in order: **Prelim -> Midterm -> Semi-final -> Final**. When the registrar period migration is applied it uses the tagged rows; until then it derives the later reads from the faculty Prelim grades and labels them as projected.
- Computes weighted GWA per period: `Σ(grade × units) ÷ Σ(units)`.
- Converts to percentage (see §0) and fires at the **first** period with `percentage < 93`.
- Risk levels: `< 80` High, `< 90` Medium, `< 93` Low.
- Writes `grade_source`, `grading_period`, `projected_final_grade`, `intervention_status: "Pending"` with an automatic fallback to the legacy payload so the scan still works **before** the SQL migration. The full period trace is also embedded in `warning_message`, so it is visible today.
- Refreshes an existing active alert instead of duplicating it, and creates a student notification with the same period-aware wording.
- Returns `{ created, updated, notified, scanned, grading_periods, message }`.

**`src/app/api/admin/approve-student/route.ts` — updated**

- When the registrar period columns exist, approval stores **four grade sets per subject** tagged Prelim / Midterm / Semi-final / Final with `grade_source = "Simulated RIS - faculty-encoded Prelim / Midterm / Semi-final / Final grades"`.
- Until the migration is applied it falls back to storing only the Prelim rows; the faculty scan labels the later reads as projected.
- Rolled-up GPA row additionally carries `is_projected = true` (it is **not** a posted final grade).
- Admin response now includes `ris_periods` and `periods_persisted`, and the message states which path was used.

**`docs/scripts/sql/registrar_prelim_grades.sql` — new migration (registrar project `zcnqxuydwagecdvitdva`)**

- `registrar_student_subjects`: `grading_period`, `grade_source`, `encoded_at`.
- `registrar_student_gpa`: `grading_period`, `grade_source`, `is_projected`.
- Backfills existing simulated rows to `Prelim`.

### 2.2 Screen changes

- `src/app/faculty/alerts/page.tsx`: alert type now carries `grading_period`, `grade_source`, `projected_final_grade`, `intervention_status`; `percentLabel()` / `gwaLabel()` keep GWA off the percentage scale. The header and scan button now name the full **Prelim -> Midterm -> Semi-final -> Final** chain ("Scan RIS Grades").
- The alert cards show the triggering period, `GWA (1.00–5.00) → percentage`, the `below 93%` rule, projected final grade, intervention status, and grade source. The message text itself carries the period trace, so it is visible before the DDL columns exist.
- `src/app/student/alerts/page.tsx`: same treatment; header names all four periods and states the alert fires before final grades are posted.
- Both pages pass `npx tsc --noEmit` (no TypeScript errors).
- `docs/scripts/refresh_early_warning_periods.py` was run live: **11/11 active alerts** now carry the RIS period trace, e.g. `Prelim 75.0% -> Midterm 76.0% -> Semi-final 78.5% -> Final 81.0%. Projected Final GWA 1.76.` Student warning notifications were updated with the same text.
- `src/app/faculty/interventions/page.tsx` currently inserts interventions into `notifications_announcements`; recording them in `faculty_interventions` with `warning_id`, `action_taken`, `outcome` and `status` is the next step.

---

## 3. Live data applied (verified)

| Item | Live state |
|---|---|
| Dummy accounts | **25 / 25** `Verified`, student numbers `2024-00001`–`2024-00025`, `student_id` 128–152 |
| Applications | **26** total = 25 dummy + 1 legacy; duplicate application 128 and enum-probe rows deleted |
| Proof-of-income mix | ITR (2 files) ×5, Payslip ×5, Barangay Certificate of Indigency ×15 — total 25; stored in `application_data.proof_type` / `proof_file_count` |
| Program names | `SPC Merit Scholarship 2026`, `Financial Assistance Grant AY 2026-2027`, `CHED Educational Assistance Grant 2026-2027`, `SPC Need-Based Financial Aid 2026-2027` |
| Program requirements | **9 each** — COR, Valid ID, Signature Form, Certificate of Enrollment, ITR, BIR Certificate of No Income / Tax Exemption, Certificate of Indigency, **Payslip**, 4Ps ID / DSWD Listahanan (“Payslip” is the correct document name; “Payroll” is the process/department and was only legacy wording) |
| Early-warning alerts | 11 active rows refreshed to the GPA-based rule: `grade_source = Simulated database GPA (1.00–5.00 scale)`, percentage from `((5 − GPA) / 4) × 100`, no projected final grade |
| Credentials | `docs/dummy_test_data/account_credentials.md`, `email_password.txt`, `email_password.csv` — pattern `2024-000NN@student.example.test`, username `demo202400NN`, password `testpassword` |

 Synthetic documents: 25 students × 5 image types = **125 files** in `docs/dummy_test_data/images`, manifest `docs/dummy_test_data/students.csv`. Synthetic ITRs carry `1701-MS`, page-1/page-2 markers, Item 8 name, and priority rows Item 23/25/29 and Item 1/9/15. Barangay Indigency images carry the labelled **Income Threshold (Annual Family Income)** row OCR reads as the certified income; they are marked `SIMULATED DATA - FOR SYSTEM DEMONSTRATION ONLY`.

---

## 4. Database DDL — applied through the Supabase Management API

No `exec_sql` / DDL RPC is exposed through the REST API (`PGRST202`), so the SQL was submitted through the Management API endpoint
`POST https://api.supabase.com/v1/projects/{ref}/database/query` with the project access token. Credentials are stored in `.env.local` and are not printed.

**Runner:** `py -3 docs/scripts/apply_sql_via_management_api.py`

| Job | Project ref | SQL file | Result |
|---|---|---|---|
| `main-schema` | `pifsplvkezlelahnxocz` | `docs/scripts/sql/panel_critique_fixes_schema.sql` | HTTP 201 OK |
| `main-data` | `pifsplvkezlelahnxocz` | `docs/scripts/sql/panel_critique_fixes_data.sql` | HTTP 201 OK |
| `registrar` | `zcnqxuydwagecdvitdva` | `docs/scripts/sql/registrar_prelim_grades.sql` | HTTP 201 OK |

The original `panel_critique_fixes.sql` had to be split: a single query failed with
`55P04: unsafe use of new value "ITR" of enum type document_type_enum` because
PostgreSQL does not allow a newly committed enum value to be used in the same
transaction that added it. The schema file adds the enum values and columns;
the data file uses them in a later, committed query.

### 4.1 Main project objects now present

| Object | Change |
|---|---|
| **New table** `faculty_interventions` | `intervention_id`, `warning_id`, `faculty_id`, `student_id`, `action_taken`, `date_sent`, `outcome` — links Faculty DFD 3.0 |
| `notifications_announcements` | `user_id`, `recipient_role` (student/faculty/admin/CHED recipients) |
| `ranking_result` | `model_version`, `program_id`, `rank_basis`, `rank_score`, `income_need_pct`, `reviewed_by`, `override_reason`, `tie_break_used` |
| `scholarship_approval` | `ched_approved_by`, `validated_by`, dates and remarks (split approval vs validation) |
| `scholarship_programs` | `slots`, `cutoff_rule`, `tie_break_rule`, `ranking_basis` |
| `support_documents` | `verification_status`, `verified_by`, `verified_at`, `storage_bucket`, `retention_until` |
| `early_warning_alerts` | `grade_source`, `grading_period`, `projected_final_grade`, `intervention_status` |
| `scholarship_applications` | `ocr_extracted_income`, `ocr_name_match`, `ocr_confidence`, `ocr_processed_at`, `needs_manual_review` |
| `document_type_enum` | `ITR`, `COE`, `Payslip`, `Certificate of Indigency`, `BIR Certificate of No Income / Tax Exemption`, `4Ps ID / DSWD Listahanan` |

### 4.2 Registrar project

Project ref `zcnqxuydwagecdvitdva`; the `grading_period` / `grade_source` / `is_projected` columns described in §2.1 are applied.

### 4.3 Post-SQL verification

`py -3 docs/scripts/apply_all_panel_fixes.py` was re-run after the API calls. All nine checks are `OK` and the script reports `SQL Editor still needed for: NOTHING`.

---

## 5. Chapter 4 evidence already available (separate from system changes)

| Metric | Value |
|---|---|
| Random Forest accuracy | 0.7273 |
| Precision | 0.7208 |
| Recall | 0.8244 |
| F1 | 0.7691 |
| AUC | 0.7789 |
| Confusion matrix | `[[545, 351], [193, 906]]` |
| Train / test | 7,978 / 1,995 (80/20), 200 trees, depth 3, seed 42 |
| Active features | `annual_income_family` 0.3671, `monthly_income_equiv` 0.3429, `itr_income_bracket` 0.1944, `is_ched_priority_ceiling` 0.0904, `is_train_tax_exempt` 0.0052 (`FEATURE_COLUMNS = 19`) |
| Grades as features | Explicitly rejected — RF is for ranking only |
| Declared vs OCR | Live run: **20 comparable rows, 20 exact, 0 mismatch** — 10 ITR and 10 Barangay certificates all read the declared amount |
| OCR sample check | ITRs `2024-00001`–`00010`: 100% income alignment after rejecting 1–2 digit layout-cell fragments; Barangay `2024-00011`–`00020`: 10/10 labelled thresholds read and 20/20 applicant names verified |
| OCR proof mix | `ocr_itr=10`, `ocr_barangay_indigency=10`, `declared=5` (Payslip is manual-only — no income invented) |
| OCR processing time | **339,989.2 ms** for the full 25-application live run after regenerating the simulated Barangay images; trace in `docs/evidence/ocr_ranking_live.ndjson`, summary in `docs/evidence/ocr_ranking_summary.md` |

 Not yet measured: concurrent-user performance (ISO item 4.00). OCR timing is now measured and exported.

---

## 6. Paper status (kept separate from system changes)

### 6.1 Applied in the active paper — abstract and Chapters 1–3 only

Active file: `C:\Users\Administrator\Downloads\magbar1-5.docx`

- Respondent basis corrected to **33** (25 students + 1 administrator + 1 simulated CHED reviewer + 3 faculty + 3 external non-developer IT experts) in the abstract, §1 scope, sampling section and §3.5/§3.6. The administrator and simulated CHED reviewer are explicitly different individuals.
- One researcher-adapted, role-specific ISO/IEC 25010:2011 questionnaire; students do not rate admin/CHED/faculty/IT items; N/A excluded; developers and researcher-coders excluded; 2023 revision acknowledged but 2011 retained.
- Title is “...Monitoring System for HEIs”; date is `JANUARY 2026`; Objective 1 starts “To develop...”; Objective 1.d.ii is the simulated CHED reviewer; Objective 2 states the role counts; Objective 3 evaluates the RF model and OCR component with objective metrics.
- FastAPI only; no guidance-personnel role; Figure 6 described as Level 1 DFD (Figure 5 is Level 0).
- Early warning described as a **rule-based** percentage check: `((5 - GWA) / 4) × 100 < 93`, read Prelim → Midterm → Semi-final → Final from the simulated RIS; Random Forest is used only for financial-need ranking.
- 93% is attributed to **CHED scholarship guidelines**; no memo number was invented.
- Proof-of-income scope aligned across abstract, IPO input/OCR, student objective, core functions, scope, definition of terms, related study, DFD narratives and UC11: OCR reads an ITR or a Barangay Certificate of Indigency with a labelled income threshold. 4Ps/DSWD, BIR No-Income and payslips are manual-verification only; no OCR income is invented. Declared-vs-OCR agreement is audit-only (`W_OCR = 0.00`, no rank weight).
- Payslip and Barangay Certificate of Indigency explicitly added as upload alternatives when no ITR is available, in the abstract, Chapters 1–3, Figure 5/6 narratives, data dictionary and presentation. Payslips remain manual-verification only; Barangay certificates carry the labelled income threshold read by OCR. All proof-of-income samples, including the no-ITR alternatives, are stated as simulated or synthetic for data privacy (RA 10173). Backup: `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_PAYSLIP_ALT_DOC_FIX.docx`.
- Simulated Barangay and Payslip images regenerated with a dedicated `NAME:` line and a single-line `INCOME THRESHOLD (ANNUAL FAMILY INCOME): <amount>` row; the live 25-account mix is now **10 ITR / 10 Barangay / 5 Payslip**. Re-uploaded with `docs/scripts/upload_proof_images.py`, reassigned with `docs/scripts/set_proof_of_income.py`, and re-run with `docs/scripts/run_ocr_ranking_evidence.py`: 20/20 income exact, 20/20 names verified, 0 mismatches, 25 ranking rows. Paper/presentation name evidence updated to 20/20; backups `magbar1-5_BACKUP_BEFORE_OCR_NAME_20_20.docx` and `presentation text.BACKUP_BEFORE_OCR_NAME_20_20.txt`.
- RF dataset/features/metrics and OCR evidence added: 5 active income/household features (not annual income alone), grades excluded, AUC 0.7789, 20/20 income extractions and 20/20 applicant names (0 mismatches). The FIES workbook `FIES_PUF_2025_TRAIN.xlsx` and the `TOINC`/`FSIZE`/`NPCINC` columns are named.
- Model persistence/retraining clarified: `models/scholarship_rf_model.joblib` in the private `training-data` bucket is loaded with joblib; retraining is offline on a new PSA FIES PUF, not on applicant data.
- Sampling and limitation statements added: purposive sample of 33 vs the theoretical 44, standard mobile browser only (no native app and no separately optimized mobile-friendly version), and simulated CHED workflow evaluated by a separate respondent.
- Upload limit stated: images and multi-page PDFs up to 10 MB; oversized files are rejected and unreadable files are flagged for manual review. The RF-vs-income-sort rationale is explicit.
- Data dictionary tables updated: ranking fields, split approval roles, notification `user_id`/`recipient_role`, private storage paths, document verification/retention, OCR fields, and new Table 18 `FACULTY_INTERVENTIONS`.
- Presentation text synced to the same scope in `docs/presentation/presentation text.txt`; backup kept at `docs/presentation/presentation text.BACKUP_BEFORE_PANEL_ALIGN.txt`.
- Verified by `py -3 docs/scripts/verify_paper_ch1_3_scope.py`: **PASS** — 11 stale-pattern checks absent, 27 required-fix checks present, with the scan stopping at `CHAPTER 4`.
- Font/spacing/header cleanup applied to abstract + Chapters 1–3 only: all non-empty runs in paragraphs 1–646 and tables 1–21 use Arial with explicit black; title, Table 18 caption and definition-term bold patterns restored; Objective 3 and Table 18 notes spacing aligned. The page header was empty in the active file and in every checked backup, so no header text was invented. Backup: `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_FONT_SPACING_FIX.docx`.

### 6.2 Deliberately untouched — Chapters 4–5 and appendix

Per the user's instruction, Chapters 4–5 and the appendix are held until the statistician returns recomputed results. The scope verifier stops at the Heading 1 paragraph `[P0647][Heading 1] CHAPTER 4`; the earlier `CHAPTER 4 95` hit is only the table-of-contents entry. Everything before that marker is clean; the stale wording below remains **only after the Chapter 4 boundary** and must not be edited yet.

Stale items confirmed after Chapter 4 only:

- Old **25-respondent** basis, "both objectives" phrasing and the older "grade falls below 93%" wording.
- Pre-2021 sources, the `Mitchell (1997)` typo, and older appendix questionnaire wording.
- Chapter 5 scope wording (mobile browser), RF conclusion wording and the specific PSA FIES PUF citation.

Items still to handle after the statistician's results arrive:

- Recompute means, standard deviations and Cronbach's alpha for the 33-respondent, role-specific basis; withdraw the old `n = 24` inference (3.83).
- Update Chapter 5 respondent statement and qualified ML conclusion; reconcile the appendix questionnaire with the 33-respondent instrument.
- Apply the Chapter 5 scope/source/citation fixes listed above.
- Concurrent-user performance measurement remains undone (OCR timing is measured).
- Explicit per-program ranking-group display is still not verified as complete.

---

## 7. Verification checklist

System/database (run from the project root):

```
py -3 docs/scripts/apply_sql_via_management_api.py   # already applied; idempotent re-run is safe
py -3 docs/scripts/apply_all_panel_fixes.py
```

Expected: accounts 25/25 Verified · applications 26 · programs 4 with 9 requirements · `SQL Editor still needed for: NOTHING`.

Paper scope (run from the project root; reads the DOCX and stops at the Chapter 4 heading):

```
py -3 docs/scripts/verify_paper_ch1_3_scope.py
```

Expected final line: `Result: PASS` (11 stale-pattern checks absent, 27 required-fix checks present).

After the font/spacing pass, also confirmed: 0 missing-font runs in paragraphs 1–646 and tables 1–21, 0 changed text lines versus the pre-formatting extraction, and the Chapter 4 heading still at paragraph 647.

After the payslip/Barangay no-ITR-alternative pass, confirmed: 17 intended text lines changed (15 paragraphs plus UC11 and `document_type` table rows), 0 changed lines outside those targets, 0 missing-font/color runs before Chapter 4, Chapter 4 still at paragraph 647, and presentation updates present.

After the regenerated-image / 10-ITR-10-Barangay-5-Payslip pass, confirmed: only 2 paper lines changed (abstract P0030 and Chapter 3 P0430), 0 missing-font/color runs, Chapter 4 still at paragraph 647, scope verifier still **PASS**, and `apply_all_panel_fixes.py` still 9/9 OK with accounts 25 Verified, applications 26, programs 4 and no SQL Editor work pending.

Full verification run (2026-11-27): `py -3 -m unittest discover -s backend/tests` — **88 tests, OK**. The 11 stale test failures were test-side only: nine `_ocr_page` stubs needed the bucket argument added by the support-document change, the cache-id test needed the `itr-documents/` prefix, and the ranking test was rewritten for the current policy (verification tier first, then RF priority + income need; OCR agreement is audit-only with `W_OCR = 0.00`). Frontend `npm.cmd run lint` — **0 errors, 11 non-blocking warnings** (the four errors were fixed by using `useSyncExternalStore` for localStorage run history, moving row-count state updates inside the async effect body, and escaping/updating the stale rank-score JSX text). `npm.cmd run build` — **passed** (47 static pages, 20 API routes). Ranking-page tooltips and `PROGRAM_REQUIREMENT_OPTIONS` were also aligned to audit-only OCR agreement and the user-facing name **Payslip**.

The one-off helpers used while applying the paper fixes were:

```
py -3 C:\Users\Administrator\AppData\Local\Temp\opencode\extract_docx_text.py "C:\Users\Administrator\Downloads\magbar1-5.docx" "C:\Users\Administrator\AppData\Local\Temp\opencode\magbar_final_ch1-3.txt"
py -3 C:\Users\Administrator\AppData\Local\Temp\opencode\make_pre_ch4.py
```

These are not required for future verification; `docs/scripts/verify_paper_ch1_3_scope.py` reproduces the same scope check without writing files.

SQL verification queries are at the bottom of `docs/scripts/sql/panel_critique_fixes_schema.sql`, `docs/scripts/sql/panel_critique_fixes_data.sql` and `docs/scripts/sql/registrar_prelim_grades.sql`. The original `docs/scripts/sql/panel_critique_fixes.sql` is kept only as the pre-split source.

Related docs: `docs/panel_critique_full.txt` (verbatim critique), `docs/panel_critique_fix_matrix.md` (item-by-item matrix), `docs/dummy_test_data/` (accounts + images).
