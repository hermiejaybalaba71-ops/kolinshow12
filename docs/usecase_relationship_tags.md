# 1. ACTORS AND USE CASES — tagged list

Date: 2026-11-27  
Scope: the user's exact `1. ACTORS AND USE CASES` labels, tagged against the current implemented system and sidebar. Sidebar equivalents are noted where the draft wording differs.

## Legend

| Tag | Meaning |
|---|---|
| `base` | Actor use case with no UML relationship tag. |
| `<<include>>` | Mandatory step included by the base use case. |
| `<<extend>>` | Optional behavior. The only extend source is `Refresh 93% Alerts`. |

**Totals:** 35 listed actor use cases (Student 9 / CHED 7 / Admin 14 / Faculty 5) + 5 central system processes = 40 functions. **12 `<<include>>` relationships, 1 `<<extend>>` relationship.**

## Sidebar / system-label equivalence

| Label in the user's list | Current sidebar / system label |
|---|---|
| Receive Notifications | Received Notifications and Announcement `6.0` |
| Manage Profile and Documents | Profile & Documents |
| Submit Scholarship Applications | Submit / Apply Scholarships `4.0` |
| Edit Submitted Application | inside Scholarships Status in Dashboard `5.0` |
| Receive 93% Maintenance Alerts | Early Warning Alerts Detection `7.0` |
| View Scholarships | View Available Scholarship Programs `3.0` |
| Track Application Status | Scholarships Status in Dashboard `5.0` |
| View Ranked Applicants | Ranking Result `3.0` |
| Manage Scholarship Applications | Scholarships Applications `2.0` |
| Approve Ranked Applicants | Scholarships Approval List `4.0` / system action: Approve or Reject Applicants |
| Receive Application Data | View and Export Application Data |
| View Approved List | Scholarships Approval List `4.0` |
| Manage Users | User Management `3.0` (+ Create Account `2.0`) |
| Create Faculty Accounts | inside Create Account `2.0` |
| Import Application Data | View Imported Records (parsed files only; no DB import) |
| Import CHED-Approved List | View CHED Final List |
| Run Applicant Ranking | Machine Learning Ranking `6.0` |
| Validate Approved Applicants | Approvals / Validate `7.0` / Validate CHED-Approved List |
| Notify Students and Update Status | Notifications and Announcement `8.0` |
| Export Student Documents | Documents Viewer |
| View Early Warning Alerts | Early Warning Alerts Detection `2.0` / Receive 93% Maintenance Alerts |
| View Approved Applicants | Scholarships Approval List `4.0` / View Approved Scholars |
| Provide Student Intervention | Intervention to Students `3.0` / Record Student Interventions |

`Register / Login` and `Login` are at `/login` and `/register`, not sidebar items.

---

## A. STUDENT — 9

| # | Use case (user's label) | Tag | Relationship / note |
|---:|---|---|---|
| 1 | Receive Notifications | `base` | Sidebar: Received Notifications and Announcement `6.0`. |
| 2 | Manage Profile and Documents | `base` | `<<include>>` Upload Supporting Documents. |
| 3 | Submit Scholarship Applications | `base` | `<<include>>` Check 93% Grade. The submission re-checks Student ID + full name + `Enrolled` as a safeguard; the main enrollment validation is at `Register / Login`. |
| 4 | Register / Login | `base` | `<<include>>` Validate Applicant Data; `<<include>>` Validate Enrollment (Student ID + full name must exist in the simulated Registrar DB **before the student can apply**); `<<include>>` Select Applicant Type (mandatory: Freshman or Alumni). |
| 5 | Edit Submitted Application | `base` | Inside Scholarships Status in Dashboard `5.0`. |
| 6 | Receive 93% Maintenance Alerts | `base` | Extended by `Refresh 93% Alerts` (`<<extend>>`, optional manual refresh from Faculty). |
| 7 | View Scholarships | `base` | Sidebar: View Available Scholarship Programs `3.0`. |
| 8 | Track Application Status | `base` | Sidebar: Scholarships Status in Dashboard `5.0`. |
| 9 | Dashboard | `base` | Sidebar `2.0`. |

## B. CHED — 7

| # | Use case (user's label) | Tag | Relationship / note |
|---:|---|---|---|
| 1 | View Ranked Applicants | `base` | Sidebar: Ranking Result `3.0`. |
| 2 | Manage Scholarship Applications | `base` | Sidebar: Scholarships Applications `2.0`. |
| 3 | Approve Ranked Applicants | `base` | Inside Scholarships Approval List `4.0`; system action: Approve or Reject Applicants. |
| 4 | Receive Application Data | `base` | System: View and Export Application Data. |
| 5 | View Approved List | `base` | Sidebar: Scholarships Approval List `4.0`. |
| 6 | Login | `base` | `/login`. |
| 7 | Dashboard | `base` | Sidebar `1.0`. |

No `<<include>>` or `<<extend>>` relationships are assigned to CHED use cases.

## C. ADMIN — 14

| # | Use case (user's label) | Tag | Relationship / note |
|---:|---|---|---|
| 1 | Manage Users | `base` | `<<include>>` Create Faculty Accounts; `<<include>>` Assign Roles; `<<include>>` Deactivate or Delete Accounts. Sidebar: User Management `3.0`. |
| 2 | Manage Scholarship Programs | `base` | `<<include>>` Configure Program Requirements; `<<include>>` Set Deadlines. Sidebar `4.0`. |
| 3 | View Application | `base` | Sidebar: Scholarship Applications `5.0`. |
| 4 | Create Faculty Accounts | `<<include>>` | Included by `Manage Users`; inside Create Account `2.0`. |
| 5 | Import Application Data | `base` | System: View Imported Records. Parsed files are viewed, not imported into the database; no approval is granted by import. |
| 6 | Import CHED-Approved List | `base` | System: View CHED Final List. The CHED reviewer returns the final approved list. |
| 7 | Login | `base` | `/login`. |
| 8 | Run Applicant Ranking | `base` | `<<include>>` Verify Name and Income via OCR. Sidebar: Machine Learning Ranking `6.0`. |
| 9 | View / Export Ranking Results | `base` | Sidebar: Machine Learning Ranking `6.0`. |
| 10 | Export Student Documents | `base` | Sidebar: Documents Viewer. |
| 11 | Validate Approved Applicants | `base` | System: Validate CHED-Approved List. Sidebar: Approvals / Validate `7.0`. |
| 12 | Export Application Data | `base` | — |
| 13 | Notify Students and Update Status | `base` | Sidebar: Notifications and Announcement `8.0`. |
| 14 | Dashboard | `base` | Sidebar `1.0`. |

## D. FACULTY — 5

| # | Use case (user's label) | Tag | Relationship / note |
|---:|---|---|---|
| 1 | Dashboard | `base` | Sidebar `1.0`. |
| 2 | View Early Warning Alerts | `base` | Extended by `Refresh 93% Alerts` (`<<extend>>`). System label: Receive 93% Maintenance Alerts; sidebar: Early Warning Alerts Detection `2.0`. |
| 3 | View Approved Applicants | `base` | System: View Approved Scholars; sidebar: Scholarships Approval List `4.0`. |
| 4 | Provide Student Intervention | `base` | System: Record Student Interventions; sidebar: Intervention to Students `3.0`. |
| 5 | Login | `base` | `/login`. |

**Additional Faculty system case (not in the 5-item list):** `Refresh 93% Alerts` — `<<extend>>` → `View Early Warning Alerts` / `Receive 93% Maintenance Alerts`; `<<include>>` → `Integrate GPA from Simulated Registrar Database`.

## E. CENTRAL SYSTEM PROCESSES — 5

| # | Use case (current system) | Tag | Relationship / note |
|---:|---|---|---|
| 1 | Rank Applicants Using ML and Random Forest | `base` | Financial need only; grades excluded. |
| 2 | Integrate GPA from Simulated Registrar Database | `<<include>>` | Included by `Refresh 93% Alerts`. |
| 3 | Generate 93% Maintenance Alerts | `base` | Rule-based: `((5 - GPA) / 4) x 100`, alert when `< 93%`. |
| 4 | Validate Applicant Data and Enrollment (Simulated Registrar Database) | `<<include>>` | Included by `Register / Login` (existence + enrollment prerequisite); re-checked by `Submit Scholarship Applications`. |
| 5 | Verify Name and Read Income via OCR (ITR + Barangay Certificate of Indigency only) | `<<include>>` | Included by `Run Applicant Ranking`; Payslip is manual-only. |

---

## Consolidated relationship table

| # | Base use case | Tag | Included / extending use case |
|---:|---|---|---|
| 1 | Register / Login | `<<include>>` | Validate Applicant Data |
| 2 | Register / Login | `<<include>>` | Validate Enrollment |
| 3 | Register / Login | `<<include>>` | Select Applicant Type |
| 4 | Manage Profile and Documents | `<<include>>` | Upload Supporting Documents |
| 5 | Submit Scholarship Applications | `<<include>>` | Check 93% Grade |
| 6 | Manage Users | `<<include>>` | Create Faculty Accounts |
| 7 | Manage Users | `<<include>>` | Assign Roles |
| 8 | Manage Users | `<<include>>` | Deactivate or Delete Accounts |
| 9 | Manage Scholarship Programs | `<<include>>` | Configure Program Requirements |
| 10 | Manage Scholarship Programs | `<<include>>` | Set Deadlines |
| 11 | Run Applicant Ranking | `<<include>>` | Verify Name and Income via OCR |
| 12 | Refresh 93% Alerts | `<<include>>` | Integrate GPA from Simulated Registrar Database |
| 13 | Refresh 93% Alerts | `<<extend>>` | View Early Warning Alerts / Receive 93% Maintenance Alerts |

**Applicant type is mandatory:** `Select Applicant Type` is `<<include>>`, never `<<extend>>`. Freshman and Alumni are values only.

**Enrollment placement:** `Validate Enrollment` is an `<<include>>` of `Register / Login` because the student must exist in the simulated Registrar DB before applying. `Submit Scholarship Applications` repeats the `Enrolled` check as a safeguard and separately `<<include>>`s `Check 93% Grade`.

**Evidence:** `docs/usecase_fix_matrix.md` §B; `docs/system_changes_log.md` §2a–2e; `src/app/register/page.tsx:112-165`; `src/app/student/apply/page.tsx:52-105`; `src/app/api/faculty/scan-alerts/route.ts:15-28`; sidebar `processFn` labels in `src/app/{student,admin,ched,faculty}/layout.tsx`.
