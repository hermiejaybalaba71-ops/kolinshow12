# Use Case Diagram and Paper Use Case Fix Matrix

Date: 2026-11-27
Scope: active paper `C:\Users\Administrator\Downloads\magbar1-5.docx`, Abstract + Chapters 1–3 only, and the Use Case image used for Figure 4.

## A. Identified problems and applied fixes

| # | Identified problem | Fix applied | Evidence |
|---|---|---|---|
| 1 | Diagram title was truncated as `...SYSTEM FOR HEI` and the paper's embedded Figure 4 had no visible title. | Corrected title drawn at the top: `INTELLIGENT SCHOLARSHIP APPLICATION, RANKING, AND EARLY-WARNING MONITORING SYSTEM FOR HEIs`. | OCR of corrected PNG reads both title lines with `HEIs`. |
| 2 | `Select Applicant Type` was an `<<extend>>`, making applicant type look optional. | Changed to a mandatory `<<include>>`: `Register Account <<include>> Select Applicant Type`. Removed `Freshman or Alumni` as a separate use case. | Diagram note and Table 4 narrative state applicant type is mandatory and limited to Freshman or Alumni. |
| 3 | Arrow direction/relationship semantics were unclear in the scanned image. | Redrawn with dashed directed arrows: `<<include>>` arrows point to the required included use case; the single `<<extend>>` arrow points from `Refresh 93% Alerts` to `Receive 93% Maintenance Alerts`. | `docs/scripts/generate_corrected_usecase_diagram.py`. |
| 4 | Paper-only cases claimed actions not implemented: `Import File of Approved and Application Records`, `View and Export Validated Approved Applicant`, `Receive Filtered Final Approved List from CHED`, `Scholarships Updates Notifications and Dashboard`, `Remove Duplicate/Inactive Accounts`. | Renamed/re-scoped to actual actions: `View Imported Records`, `Validate and Export Approved List`, `View CHED Final List`, `Publish Scholarship Updates`, `Deactivate or Delete Accounts`. The narrative explicitly says parsed files are not imported into the database and final approval is not granted by import. | Table 3 rows UC05, UC16–UC19 and the two Table 3 intro paragraphs. |
| 5 | Implemented system features were missing from the Use Case set: enrollment validation, 93% grade check, OCR verification, program 93% flag, Faculty manual GPA refresh, registrar GPA integration. | Added `Validate Enrollment`, `Check 93% Grade`, `Verify Income via OCR`, `Configure Program Requirements`, `Refresh 93% Alerts`, and `Integrate Simulated Registrar GPA` as included/internal use cases. | Table 3 UC09/UC11, Table 4 UC02/UC08, Table 6 UC05, diagram green/blue ovals. |
| 6 | Use case names were long or grammatically wrong, e.g. `View prioritized applicant base on ML ranking result/export`, `Received final approve list to HEIs`, `Sumbit/apply scholarships applications /edit`, `Scholarships management`, `Filtered/approve scholarships`. | Replaced with concise names: `View Ranked Applicants`, `Return Approved List`, `Apply for Scholarship`, `Manage Scholarship Applications`, `Approve or Reject Applicants`. | Tables 4 and 5. |
| 7 | Faculty naming was inconsistent: diagram `Faculty`, term definition `Faculty Member`, Table 6 actor `Faculty`. | Standardized the user-facing actor to `Faculty Member` in the diagram and all four/five actor cells in Table 6. The role enum remains `Faculty` internally. | Diagram actor label; Table 6 UC01–UC05; definition of terms. |
| 8 | Duplicate `Table 18` captions: `FACULTY_INTERVENTIONS` in Ch3 and `Distribution of the Respondents and Sampling Technique` in Ch3/4 numbering. | Renamed the data-dictionary caption to `Table 17A. FACULTY_INTERVENTIONS` and added it to the List of Tables. Left `Table 18. Distribution...` and all later Ch4–5 captions unchanged. | List of Tables lines `Table 17A` and `Table 18`; Ch3 caption. |
| 9 | Respondent table conflicted with the accepted 33-respondent basis: 21 students and 1 faculty. | Corrected to 25 students, 3 faculty, 1 administrator, 1 simulated CHED reviewer, 3 external non-developer IT experts = 33. Population column redistributed to total 50. | Table 18 respondent rows and total. |
| 10 | Faculty alert wording was stale (`Receive Early-Warning Alerts Detection`) and suggested faculty grade encoding. | Renamed student and faculty cases to `Receive 93% Maintenance Alerts`; Faculty UC05 explicitly says no faculty grade encoding. | Table 4 UC15, Table 6 UC04–UC05, Chapter 1 core-function list. |
| 11 | CHED was described as managing scholarship programs. | Changed to `Manage Scholarship Applications`; program management remains Administrator-only. | Table 5 UC04 and Table 3 UC08. |

## B. Final relationship set

| Base use case | Relationship | Included / extending use case | Reason |
|---|---|---|---|
| Register Account | `<<include>>` | Validate Applicant Data | Student ID + full name match is required. |
| Register Account | `<<include>>` | Select Applicant Type | Applicant type is mandatory, not optional. Freshman and Alumni are values, not separate use cases. |
| Apply for Scholarship | `<<include>>` | Validate Enrollment | `Enrolled` status comes from the simulated Registrar database. |
| Apply for Scholarship | `<<include>>` | Upload Supporting Documents | Income proof and support files are part of submission. |
| Apply for Scholarship | `<<include>>` | Check 93% Grade | Blocks only programs with `requires_93_maintaining_grade = true`. |
| Manage Users | `<<include>>` | Create Faculty Account / Assign Roles / Deactivate or Delete Accounts | All are account-management steps. |
| Manage Scholarship Programs | `<<include>>` | Configure Program Requirements / Set Deadlines | Program setup includes the CHED requirement checklist, 93% flag and deadline. |
| Run ML Ranking | `<<include>>` | Verify Income via OCR | OCR reads ITR and Barangay Certificate only; payslip is manual. |
| Refresh 93% Alerts | `<<include>>` | Integrate Simulated Registrar GPA | Alerts are rule-based from simulated database GPA. |
| Receive 93% Maintenance Alerts | `<<extend>>` (from Refresh 93% Alerts) | Refresh 93% Alerts | Manual refresh is optional; alerts themselves are automatic when the scan runs. |

## C. Is the applicant optional?

No. Applicant type is a required registration field. The system accepts only **Freshman** or **Alumni**; there is no Transfer type in the live application. Therefore `Select Applicant Type` must be an `<<include>>` of `Register Account`, not an `<<extend>>`, and `Freshman or Alumni` must not appear as a separate use case.

## D. Files changed

- `C:\Users\Administrator\Downloads\magbar1-5.docx` — Figure 4 image replaced; Use Case tables, narrative, respondent table, table numbering corrected; Chapters 4–5 and appendix untouched.
- `C:\Users\Administrator\Downloads\The Customer (3)_CORRECTED.png` — corrected standalone diagram.
- `docs/diagrams/use_case_diagram_corrected.png` — reproducible diagram output.
- `docs/scripts/fix_paper_usecase.py` — paper edits (idempotent, Ch1–3 scope).
- `docs/scripts/generate_corrected_usecase_diagram.py` — deterministic Pillow diagram generator and Figure 4 replacement.
- `docs/scripts/verify_paper_ch1_3_scope.py` — added Use Case/table/respondent checks.

Backups: `magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx` and `magbar1-5_BACKUP_BEFORE_USECASE_IMAGE.docx`.

## E. Verification

- `py -3 docs/scripts/verify_paper_ch1_3_scope.py` → **PASS** (13 stale checks absent, 35 required checks present).
- OCR of `docs/diagrams/use_case_diagram_corrected.png` confirms the full title ending `FOR HEIs`, both `<<include>>` and `<<extend>>` labels, and the mandatory-applicant-type note.
- Embedded Figure 4 hash matches the generated PNG.
- Body-text comparison from `CHAPTER 4` to the end against `magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx` → **263 lines, identical**; Chapters 4–5 and appendix untouched.
- `py -3 -m unittest discover -s backend/tests` → **88 tests OK**.
- `npm.cmd run lint` → **0 errors, 11 warnings**.
- `npm.cmd run build` → **PASS**, Next.js 16.4.6, 47 static pages + 20 API routes.
