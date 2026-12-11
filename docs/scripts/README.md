# Documentation scripts

Everything created for the panel-critique provisioning/fix work lives here, **separate from the ML pipeline in `backend/ml/`**, so nothing gets mixed up. The `backend/ml/` folder now contains only the model/ranking library (`features.py`, `rank_model.py`, `ocr_engine.py`, `pipeline.py`, etc.).

## One-off / reusable fix scripts

| Script | Purpose | Run from project root |
|---|---|---|
| `apply_all_panel_fixes.py` | Master idempotent fix — re-applies every panel fix reachable through the Supabase REST API and reports what still needs the SQL Editor (currently `NOTHING`) | `py -3 docs/scripts/apply_all_panel_fixes.py` |
| `apply_sql_via_management_api.py` | Applies the split SQL migrations through the Supabase Management API; no SQL Editor paste is needed | `py -3 docs/scripts/apply_sql_via_management_api.py` |
| `verify_paper_ch1_3_scope.py` | Verifies the active paper's Abstract + Chapters 1–3 are panel-fix aligned and stops before the Chapter 4 heading | `py -3 docs/scripts/verify_paper_ch1_3_scope.py` |
| `align_paper_gpa_rule.py` | Idempotently aligns Abstract + Chapters 1–3 to the simulated-database-GPA rule, enrollment validation and 93%-program block; backs up the DOCX before the first write | `py -3 docs/scripts/align_paper_gpa_rule.py` |
| `refresh_gpa_based_alerts.py` | Refreshes active alerts/notifications to the simulated-GPA rule and normalizes registrar grade-source labels | `py -3 docs/scripts/refresh_gpa_based_alerts.py` |
| `fix_programs_and_data.py` | CHED-aligned program names + 9 requirements, duplicate application cleanup, live verification | `py -3 docs/scripts/fix_programs_and_data.py` |
| `upload_support_images.py` | Replaces live Barangay Indigency images in `support-documents` using the regenerated labelled-threshold images | `py -3 docs/scripts/upload_support_images.py` |
| `run_ocr_ranking_evidence.py` | Runs live OCR + Random Forest over the 25 applications, saves ranking rows and exports evidence | `py -3 docs/scripts/run_ocr_ranking_evidence.py` |
| `refresh_early_warning_periods.py` | Backward-compatible wrapper for `refresh_gpa_based_alerts.py`; the old period/projection trace is obsolete | `py -3 docs/scripts/refresh_early_warning_periods.py` |
| `generate_survey_questionnaire.py` | Generates the four role-specific Appendix B questionnaire (DOCX + Markdown) from one content source; item counts 29 / 26 / 47 / 33 | `py -3 docs/scripts/generate_survey_questionnaire.py` |
| `generate_plain_survey_forms.py` | Generates five plain, black-and-white role-specific survey forms (Student 29, Faculty 26, Administrator 38, CHED 29, IT 33) plus a combined file into `docs/survey_forms/` | `py -3 docs/scripts/generate_plain_survey_forms.py` |
| `create_survey_faculty_accounts.py` | Creates the three `survey.faculty1`–`survey.faculty3` Faculty accounts used for the survey; idempotent | `py -3 docs/scripts/create_survey_faculty_accounts.py` |

## Dummy test-data scripts

| Script | Purpose | Run from project root |
|---|---|---|
| `generate_dummy_students.py` | Generates the 25 simulated students and 125 ITR/COE/Payslip/Barangay images into `docs/dummy_test_data/`; the Barangay Indigency image carries a `NAME:` line and a labelled income threshold OCR reads; the Payslip image carries the name and pay for manual-only verification | `py -3 docs/scripts/generate_dummy_students.py` |
| `upload_proof_images.py` | Overwrites the live simulated BARANGAY and PAYSLIP images in `support-documents` with the regenerated, OCR-friendly versions | `py -3 docs/scripts/upload_proof_images.py` |
| `create_dummy_accounts.py` | Creates student accounts + simulated registrar records (students, enrollment, subjects, GPA) | `py -3 docs/scripts/create_dummy_accounts.py` |
| `approve_dummy_accounts.py` | Approves the dummy accounts (User Management end-state) | `py -3 docs/scripts/approve_dummy_accounts.py` |
| `set_proof_of_income.py` | Applies the proof-of-income mix (10 ITR / 10 Barangay Indigency with OCR income threshold / 5 Payslip for manual verification) | `py -3 docs/scripts/set_proof_of_income.py` |
| `run_ocr_ranking_evidence.py` | Re-runs the live OCR + Random Forest pipeline and rewrites `docs/evidence/ocr_ranking_summary.md` and `ocr_ranking_live.ndjson` | `py -3 docs/scripts/run_ocr_ranking_evidence.py` |

All of these read `.env.local` from the project root and use `SUPABASE_SERVICE_ROLE_KEY`. Their root-path calculation assumes **three directories above the script file**, which is still the project root from `docs/scripts/`.

## SQL migrations for the Supabase projects

Folder: `docs/scripts/sql/`

| File | Target project | Purpose |
|---|---|---|
| `panel_critique_fixes_schema.sql` | **Main** (`pifsplvkezlelahnxocz`) | Creates `faculty_interventions`; adds the review/override, slots, OCR, notification and early-warning columns; extends `document_type_enum` |
| `panel_critique_fixes_data.sql` | **Main** (`pifsplvkezlelahnxocz`) | Applies data fixes that use the newly committed enum values |
| `panel_critique_fixes.sql` | Main (source only) | Original unsplit file; kept for reference, not applied directly |
| `registrar_prelim_grades.sql` | **Registrar** (`zcnqxuydwagecdvitdva`) | Keeps descriptive grade metadata columns and labels them as simulated database GPA (no faculty encoding/projections) |
| `maintaining_grade_program_flag.sql` | **Main** (`pifsplvkezlelahnxocz`) | Adds `requires_93_maintaining_grade` and flags the CHED grant (program 3) |
| `registrar-approve-policy.sql` | Registrar | Approval policy for the registrar project |
| `registrar-manual-insert.sql` | Registrar | Manual registrar data insertion helper |

The split was required because PostgreSQL does not allow a newly added enum value to be used in the same transaction that adds it (`55P04: unsafe use of new value "ITR" of enum type document_type_enum`). No `exec_sql`/DDL RPC is exposed through the REST API, so `apply_sql_via_management_api.py` submits the active files through the Supabase Management API. No SQL Editor step remains. Early-warning data refresh is `py -3 docs/scripts/refresh_gpa_based_alerts.py`.

Evaluation deliverable: `Appendix_B_Survey_Questionnaire_By_Role.docx` (generated by `generate_survey_questionnaire.py`) — four role-specific ISO/IEC 25010 sets with 29 / 26 / 47 / 33 items, aligned with Sections 1.3, 3.5, 3.6 and 3.8. The Markdown mirror is `role_specific_survey_questionnaire.md`; the older `role_specific_survey_instrument.md` is kept only as a historical item bank.

Plain distribution copies are in `docs/survey_forms/` (see `docs/survey_forms/README.md`): separate black-and-white Student, Faculty, Administrator, CHED Reviewer and IT Expert forms, a combined file, and the three survey Faculty account credentials.

Full results and current status are documented in `../system_changes_log.md`.
