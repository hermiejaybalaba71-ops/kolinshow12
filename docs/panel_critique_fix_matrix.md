# Panel Critique → System Fix Matrix

Legend: ✅ applied live / in code / in the active paper · ⏳ intentionally deferred until the statistician's results are available

> SQL DDL was applied through the Supabase Management API
> (`POST /v1/projects/{ref}/database/query`), not by manual SQL Editor paste.
> The main migration was split into `panel_critique_fixes_schema.sql` and
> `panel_critique_fixes_data.sql` because PostgreSQL does not allow a newly
> added enum value to be used in the same transaction. Both main queries and
> the registrar query returned HTTP 201. No SQL Editor step remains.

## A. Already OK / fixed in the system

| # | Panel critique | Status | Fix applied in the system | Evidence / location |
|---|---|---|---|---|
| 1 | RF used only one feature (income) so ranking was just income sorting | ✅ | Composite `rank_score` = RF priority (5 active features; `FEATURE_COLUMNS = 19`) + income need; declared-vs-OCR match is audit-only (`W_OCR = 0.00`) | `backend/ml/features.py`, `rank_model.py`; RF metrics: acc 0.7273, precision 0.7208, recall 0.8244, F1 0.7691, AUC 0.7789 |
| 2 | Feature/label mismatch — label based on per-capita decile but no family size | ✅ | Added family size + per-capita features; income-equivalent feature | `annual_income_family` (0.3671), `monthly_income_equiv` (0.3429), `itr_income_bracket` (0.1944) |
| 3 | Grades used as ranking features / unclear ML value | ✅ | Grades explicitly rejected as RF features; model version and importance recorded | `backend/ml/models/scholarship_rf_model.meta.json` |
| 4 | Declared income vs OCR income mismatch not handled | ✅ | `ocr_engine.match_declared()` compares both; UI shows declared, OCR, income used, delta | Admin/CHED ranking pages; tested 250000/250000 → exact 100%, 250000/180000 → mismatch 72% |
| 5 | OCR income is the ranking income when reliable | ✅ | `features.effective_income()` uses OCR income; declared only as fallback | `backend/ml/features.py` |
| 6 | Item 8 name mismatch not handled | ✅ | `match_name()` verifies Item 8; name mismatch ranks last (like no ITR) | `backend/ml/ocr_engine.py`, `features.py` |
| 7 | Synthetic ITRs lacked 1701-MS markers / priority rows | ✅ | All 125 images generated with `1701-MS`, page-1/page-2 markers, Items 23/25/29 and 1/9/15 | `docs/scripts/generate_dummy_students.py`; OCR verified on samples 00001–00003 (100% alignment) |
| 8 | Upload UI hard-coded to "ITR Page 1 / Page 2" | ✅ | Relabeled to generic "Proof of Income — File 1 / File 2"; validation message generic | `src/app/student/apply/page.tsx` |
| 9 | "One or both files may be sent" not demonstrated | ✅ | 25 applications: 10 ITR (2 files), 10 Barangay Indigency (1 file), 5 Payslip (1 file) | `docs/scripts/set_proof_of_income.py`; live `scholarship_applications.application_data` |
| 10 | No alternative for students without ITR (4Ps, informal, minimum wage) | ✅ | **Barangay Certificate of Indigency is the no-ITR alternative** with a labelled income threshold OCR reads as income; Payslip is a no-ITR upload alternative for **manual verification only**; 4Ps/DSWD and BIR No-Income remain supporting manual-only types (no invented OCR income) | `backend/ml/ocr_engine.py`, `features.py`, `docs/scripts/generate_dummy_students.py`; live mix 10 Barangay |
| 11 | Dummy names / fake program names, accounts not created | ✅ | 25 unique synthetic full names provisioned live; all approved (Verified) | `docs/dummy_test_data/`; `students.csv`, `account_credentials.md`, `email_password.csv` |
| 12 | Simulated RIS grades/GPA for the dummies | ✅ | Each of the 25 has registrar student + enrollment + 8 subjects + GPA/percentage | `docs/scripts/create_dummy_accounts.py`; registrar project |
| 13 | Early warning fired only after final grades | ✅ | Rule-based scan reads the **simulated database GPA** and fires before final grades when `((5 − GPA) / 4) × 100 < 93`; 11 live alerts refreshed to the GPA-based message | `src/app/api/faculty/scan-alerts/route.ts`; `docs/scripts/refresh_gpa_based_alerts.py`; `docs/system_changes_log.md` §2a |
| 14 | Grade source unclear (RIS vs faculty encoding) | ✅ | Single explicit source: `Simulated database GPA (1.00–5.00 scale)` from `registrar_student_gpa.gpa`. No faculty encoding, no projected periods. Active alerts and registrar rows use the same label | `src/lib/maintaining-grade.ts`, `scan-alerts/route.ts`, `approve-student/route.ts`, `refresh_gpa_based_alerts.py` |
| 15 | Students rated admin/CHED/IT-expert items | ✅ | One researcher-adapted, role-specific ISO/IEC 25010:2011 questionnaire; each role rates only functions it can access; N/A excluded | `docs/scripts/role_specific_survey_instrument.md`; active paper §3.5/§3.6 |
| 16 | Developers included as respondents | ✅ | Developers and researcher-coders excluded. Respondent basis is **33**: 25 students + 1 administrator + 1 simulated CHED reviewer + 3 faculty + 3 external non-developer IT experts | `docs/scripts/role_specific_survey_instrument.md`; active paper abstract, §1 scope and §3.3 |

## B. SQL fixes — applied via Supabase Management API (formerly "SQL Editor needed")

| # | Panel critique | Status | Applied change |
|---|---|---|---|
| 17 | Faculty interventions table missing (DFD 3.0) | ✅ | `faculty_interventions` created; 5 intervention records seeded |
| 18 | Notifications only by `student_id` | ✅ | `user_id` + `recipient_role` added; 25 notifications backfilled |
| 19 | Ranking has no `model_version` / review / override | ✅ | `model_version`, `program_id`, `rank_basis`, `rank_score`, `income_need_pct`, `reviewed_by`, `override_reason`, `tie_break_used` added; `model_version` set on 204 rows |
| 20 | CHED approval and admin validation combined in one field | ✅ | `ched_approved_by`, `validated_by`, dates and remarks added |
| 21 | No slots / cut-off / tie-breaking rule | ✅ | `slots`, `cutoff_rule`, `tie_break_rule` added and populated per program |
| 22 | Same ranking for every program | ✅ | `ranking_basis` (need-based vs merit-based) added per program |
| 23 | `support_documents` enum only COR/Valid ID/Signature Form | ✅ | Enum values for ITR, COE, Payslip, Certificate of Indigency, BIR No-Income and 4Ps/DSWD added; `verification_status`, `verified_by`, `verified_at`, storage bucket and retention fields added |
| 24 | OCR output not stored | ✅ | `ocr_extracted_income`, `ocr_name_match`, `ocr_confidence`, `ocr_processed_at`, `needs_manual_review` added to the application record |
| 25 | Duplicate applicant appearing in ranking | ✅ | Kept only newest ranking row per application; probe rows deleted |
| 26 | "test program" / "Test Scholar Prog" names | ✅ | Renamed to CHED-aligned program names with 9 CHED requirements each |

Applied scripts:

- `py -3 docs/scripts/apply_sql_via_management_api.py`
- `py -3 docs/scripts/apply_all_panel_fixes.py` — final run reports **no PENDING** items

## C. Remaining / intentionally deferred

| # | Panel critique | Status | Note |
|---|---|---|---|
| 27 | Early-warning screen display | ✅ | Faculty + student alert cards show the GPA-derived percentage, the 93% rule, grade source and intervention status; projected-final-grade display removed. Faculty scan button is now "Scan Simulated GPA" |
| 28 | Performance items are perception only | ✅ for OCR | Live OCR timing measured: 339,989.2 ms for 25 applications after regenerating the simulated proof images (earlier run 168,134.4 ms); cached rerun 0.08 s, 25 cache hits. Concurrent-user measurement is still not done. |
| 29 | Ranking grouped by student/program | ⏳ | Ranking fields are in the database and UI shows OCR audit badges; explicit per-program grouping display is not verified as complete. |
| 30 | Paper wording | ✅ Ch1–3 · ⏳ Ch4–5 | Active paper `C:\Users\Administrator\Downloads\magbar1-5.docx` Abstract + Chapters 1–3 are aligned to the live system: simulated-database GPA rule `((5 − GPA) / 4) × 100`, alert below 93% (GPA 1.28 cut-off), Student ID + full name + Enrolled validation, and application blocking only for programs flagged to require 93%. Scope verifier now reports **PASS** (13 stale checks absent, 35 required checks present). Figure 4 and the Use Case tables are also corrected: mandatory `<<include>>` applicant type, concise names, actual implemented features only, `Faculty Member` naming, Table 17A data-dictionary caption, and 25+1+1+3+3 respondent counts. Chapters 4–5 are **untouched** until the statistician returns recomputed results for 33 respondents. |

## D. Active paper DOCX fixes

| Status | What was fixed | File |
|---|---|---|
| ✅ | Abstract and Chapters 1–3 aligned to the live system: 33 respondents, Next.js route handlers (no FastAPI/Vite), role-specific instrument, developer exclusion, no guidance-personnel role, rule-based 93% percentage rule from **simulated database GPA** (`((5 − GPA) / 4) × 100`, GPA 1.28 cut-off), no faculty-encoded or projected period grades, Student ID + full name + Enrolled validation, application blocking only for programs requiring 93%, Barangay Certificate of Indigency as no-ITR alternative, OCR accuracy/weights, RF features and metrics, CHED 93% guideline, DFD Level 1 wording, and data-dictionary Tables 11/12/14/15/16/17 plus `Table 17A. FACULTY_INTERVENTIONS` (duplicate Table 18 removed) | `C:\Users\Administrator\Downloads\magbar1-5.docx` |
| ✅ | Latest panel round: title “...Monitoring System for HEIs”, `JANUARY 2026`, Objective 1 “To develop...”, Objective 1.d.ii CHED reviewer actor, Objective 2 respondent counts (33), new Objective 3 for RF/OCR evaluation, recent Ch1–Ch2 citations, model persistence/retraining, FIES workbook citation, 10 MB upload limit, RF-vs-income-sort explanation, Figure 6 Level 1 caption, simulated-database-GPA early-warning wording, application block for programs requiring 93%, past-tense Chapter 1–3 narratives, and OCR name precision (20/20, 0 mismatches) | `C:\Users\Administrator\Downloads\magbar1-5.docx` |
| ✅ | Proof-of-income scope aligned in abstract, IPO input/OCR block, student objective, core functions, scope, definition of terms, related study, DFD narratives and UC11: ITR or Barangay Certificate of Indigency with labelled income threshold for OCR; 4Ps/DSWD, BIR No-Income and payslip are manual-only; no invented OCR income; declared-vs-OCR match is audit-only | `C:\Users\Administrator\Downloads\magbar1-5.docx` |
| ✅ | Payslip and Barangay Certificate of Indigency explicitly stated as upload alternatives when no ITR is available; payslip is manual-only, Barangay certificate is OCR-readable; all proof-of-income samples are simulated/synthetic for data privacy (RA 10173) | `C:\Users\Administrator\Downloads\magbar1-5.docx`, `docs/presentation/presentation text.txt` |
| ✅ | New simulated Barangay Indigency and Payslip images carry the dummy name and an explicit income threshold/pay row; live mix changed to 10 ITR / 10 Barangay / 5 Payslip; OCR rerun gives 20/20 income exact and 20/20 names verified with 0 mismatches | `docs/scripts/generate_dummy_students.py`, `docs/scripts/upload_proof_images.py`, `docs/scripts/set_proof_of_income.py`, `docs/evidence/ocr_ranking_summary.md` |
| ✅ | Font/spacing/header cleanup: Arial + explicit black in all pre-Chapter-4 body/table runs, title and Table 18 caption bold restored, definition-term bold pattern restored, Objective 3 and Table 18 notes spacing aligned; page header confirmed empty in active and backups | `C:\Users\Administrator\Downloads\magbar1-5.docx` |
| ✅ | Presentation text synced to the same scope: 33 respondents, Objective 3, Next.js route handlers, rule-based 93% from simulated database GPA, Student ID + full name + Enrolled validation, program-specific application block, five RF features, OCR alternatives/metrics, 10 MB upload limit, no separately optimized mobile-friendly version | `docs/presentation/presentation text.txt` |
| ✅ | Reproducible scope verifier added; final run reports **PASS** (13 stale-pattern checks absent, 35 required-fix checks present), including Next.js framework, simulated-database-GPA source, no period projection, enrollment validation, 93%-program application block, Table 17A, mandatory applicant-type include and corrected respondent/Use Case labels | `docs/scripts/verify_paper_ch1_3_scope.py` |
| ✅ | Figure 4 regenerated with full system title, explicit directed `<<include>>` arrows and one legitimate `<<extend>>`; applicant type is mandatory (`Register Account <<include>> Select Applicant Type`), no `Freshman or Alumni` use case; embedded paper image replaced | `docs/diagrams/use_case_diagram_corrected.png`, `docs/scripts/generate_corrected_usecase_diagram.py`, `C:\Users\Administrator\Downloads\The Customer (3)_CORRECTED.png` |
| ✅ | Use Case tables re-scoped to implemented features only; paper-only cases renamed to actual actions (`View Imported Records`, `View CHED Final List`, `Publish Scholarship Updates`, `Deactivate or Delete Accounts`); missing cases added (`Validate Enrollment`, `Check 93% Grade`, `Verify Income via OCR`, `Configure Program Requirements`, `Refresh 93% Alerts`, `Integrate Simulated Registrar GPA`); concise names and `Faculty Member` actor standardized | `C:\Users\Administrator\Downloads\magbar1-5.docx`, `docs/usecase_fix_matrix.md` |
| ✅ | Respondent table corrected to 25 students + 1 administrator + 1 simulated CHED reviewer + 3 faculty + 3 external non-developer IT experts = 33; population still totals 50 | `C:\Users\Administrator\Downloads\magbar1-5.docx` |
| ✅ | Backups before the latest/final edits | `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_REMAINING_PANEL_FIX.docx`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_FINAL_CH1-3.docx`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_PROOF_SCOPE_FIX.docx`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_FONT_SPACING_FIX.docx`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_PAYSLIP_ALT_DOC_FIX.docx`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_OCR_NAME_20_20.docx`, `docs/presentation/presentation text.BACKUP_BEFORE_PANEL_ALIGN.txt`, `docs/presentation/presentation text.BACKUP_BEFORE_PAYSLIP_ALT.txt`, `docs/presentation/presentation text.BACKUP_BEFORE_OCR_NAME_20_20.txt`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx`, `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_USECASE_IMAGE.docx` |
| ✅ | Backup of the 33-scope working copy | `C:\Users\Administrator\Downloads\magbar1-5_BACKUP_BEFORE_SCOPE33.docx` |
| ⏳ | Chapters 4–5 and Appendix instrument: still show 25 respondents and the older "grade falls below 93%" wording; deliberately held until the statistician's recomputed results arrive | Same DOCX, sections after `CHAPTER 4` |
| ✅ | Earlier paper line (`magba1-5.docx`) Chapters 1–2 corrected, including 93% CHED citation and objective numbering | `C:\Users\Administrator\Downloads\magba1-5.docx` and `magba1-5_FIXED_CH1-2.docx` |

## E. Verification (2026-11-27)

| Status | Check | Result |
|---|---|---|
| ✅ | Backend unit tests | `py -3 -m unittest discover -s backend/tests` — **88 tests, OK** after updating 11 stale test stubs/expectations to the current bucket-aware OCR call and `W_OCR = 0.00` ranking policy |
| ✅ | Frontend lint | `npm.cmd run lint` — **0 errors, 11 warnings**; the four lint errors (synchronous `setState` in effects and unescaped apostrophes in stale rank-score JSX) were fixed |
| ✅ | Frontend production build | `npm.cmd run build` — **passed**: 47 static pages + 12 API routes |
| ✅ | UI wording | Admin/CHED ranking tooltips and the "Income connection" paragraph now say OCR agreement is audit-only; `PROGRAM_REQUIREMENT_OPTIONS` uses **Payslip** instead of "Payslip / Payroll" |
| ✅ | Backend unit tests (re-run after GPA edits) | `py -3 -m unittest discover -s backend/tests` — **88 tests, OK** in 14.793 s |
| ✅ | Frontend lint (re-run after GPA edits) | `npm.cmd run lint` — **0 errors, 11 warnings** |
| ✅ | Frontend production build (re-run after GPA edits) | `npm.cmd run build` — **passed**: Next.js 16.4.6 (Turbopack), TypeScript OK, **47 static pages + 20 API routes** |
| ✅ | Paper scope verifier | `py -3 docs/scripts/verify_paper_ch1_3_scope.py` — **PASS**: 14 stale checks absent, 42 required checks present, Figure 2 / Figure 4 embedded-image hashes match generators; includes Table 17A, mandatory applicant-type include, Faculty Member naming, corrected respondent counts and Figure 2 function-list alignment |
| ✅ | Figure 4 Use Case image | Corrected PNG regenerated with Pillow; OCR confirms full title ending `FOR HEIs`, `<<include>>` and `<<extend>>` labels, and the mandatory-applicant-type note. Embedded paper image replaced; standalone copy at `C:\Users\Administrator\Downloads\The Customer (3)_CORRECTED.png` |
| ✅ | Chapter 4+ untouched after Use Case edits | Tail comparison from `CHAPTER 4` to end against `magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx`: **263 lines, identical**; embedded Figure 4 hash matches generated PNG |
| ✅ | Final regression after Use Case edits | `py -3 -m unittest discover -s backend/tests` — **88 tests OK**; `npm.cmd run lint` — **0 errors / 11 warnings**; `npm.cmd run build` — **PASS**, Next.js 16.4.6, 47 static pages + 20 API routes |
| ✅ | Live GPA-rule verification | Read-only REST check — **PASS**: program flags `{1:false, 2:false, 3:true, 4:false}`, 11/11 active alerts with simulated-GPA source, rounded-GPA percentage agreement, no `projected_final_grade`, no period/faculty wording, 48 registrar GPA rows and 384 subject rows labelled simulated GPA, 11 warning notifications aligned |
| ✅ | Figure 2 image | Regenerated with Pillow from `docs/scripts/generate_corrected_figure2.py`; embedded image replaced and standalone copy saved as `C:\Users\Administrator\Downloads\figure2_system_architecture_CORRECTED.png`. OCR confirms the title, 9/7/14/5/5 = 40 functions, `VIEW APPLICATION`, `RECEIVE 93% MAINTENANCE ALERTS`, and all five corrected central labels. Chapter 1 function narrative was re-scoped to the same 40 functions; see `docs/system_changes_log.md` §2c. |
| ✅ | One-page use-case list image | `docs/scripts/generate_onepage_usecase_list.py` produced `use_case_list_onepage.png` and a one-page `use_case_list_onepage.docx` in Downloads, using the user's requested title and five-section list, with stale import/alert/OCR wording aligned to the system. See `docs/system_changes_log.md` §2d. |
| ✅ | Tagged use-case list / docs tables | `docs/usecase_relationship_tags.md` rewritten to the user's exact `1. ACTORS AND USE CASES` labels with sidebar equivalence, per-actor tables, and a consolidated 12-`<<include>>` / 1-`<<extend>>` table. `Validate Enrollment` is placed under `Register / Login`; only `Refresh 93% Alerts` extends `View Early Warning Alerts` / `Receive 93% Maintenance Alerts`. The one-page PNG/DOCX were regenerated with the same tags; generator overflow check passed. See `docs/system_changes_log.md` §2e. |
