# Website Flow and Diagram Specification

**System:** Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System for HEIs  
**Purpose:** Implementation-grounded reference for the website flow, Use Case Diagram, Context Diagram, DFD/DRD, and ERD.

## 1. System Summary

The website supports scholarship discovery and applications, administrative and CHED review, financial-need ranking with OCR support, award decisions, student notifications, and faculty early-warning interventions. The main application uses Next.js, Supabase Auth/PostgreSQL/Storage, and a separate simulated Registrar data source for enrollment and GPA checks. ML/OCR routes and the Python `backend/ml` package support document processing and ranking.

### Actors and systems

| Actor/system | Purpose |
|---|---|
| Student | Registers, applies, uploads records, tracks results, and receives messages and warnings. |
| Administrator | Manages users and faculty accounts, programs, applications, ranking, documents, approvals/validation, announcements, and notifications. |
| CHED Reviewer | Reviews applications and ranking, approves or rejects applicants, and returns the approved list. |
| Faculty Member | Reviews early-warning alerts, refreshes the GPA scan, records interventions, and views approved scholars. |
| Simulated Registrar Database | Supplies student identity/enrollment validation and simulated GPA data. It is a separate data source, not a main scholarship-system table group. |
| Supabase | Provides authentication, PostgreSQL records, and private object storage. It is an infrastructure dependency, not a human actor. |
| OCR/ML processing | Reads supported proof-of-income images and produces ranking/audit outputs. Represent as an internal subsystem unless the deployment diagram explicitly treats the Python service as separately deployed. |

## 2. Website Flow

### Main student journey

1. A visitor opens the site and chooses Register or Login.
2. Registration captures applicant identity and a required applicant type: **Freshman** or **Alumni**. Applicant data is checked against the simulated Registrar source using Student ID and full name. The applicant must satisfy the enrollment rules before applying.
3. After login, the student dashboard shows applications, available programs, messages, and relevant alerts.
4. The student opens an available program and reviews its description, deadline, requirements, slots, ranking basis, and any maintaining-grade requirement.
5. The student completes the application, provides academic/background information, and uploads required supporting documents and proof of income. Application submission rechecks enrollment. A program with `requires_93_maintaining_grade = true` is blocked when the student has an active below-threshold alert.
6. The system stores the application and its records/files. Admin/CHED reviewers can inspect application data and attached files.
7. An authorized Admin runs ranking. OCR verifies applicant name and reads income for **ITR** and **Barangay Certificate of Indigency**. Payslip, 4Ps/DSWD, and BIR no-income documents are manual-review proofs; they do not produce invented OCR income. Reliable OCR income is used, with declared income as fallback. Name/income comparison is an audit signal.
8. The system presents ranked applicants and related audit details. Admin/CHED reviewers use the results as decision support; a human reviewer makes approval/rejection decisions.
9. Approval/validation records are updated. When one application is approved, the student's other applications are marked Not Approved and the student is notified.
10. The student checks application status and receives notifications/announcements. The awarded student can view the available scholarship/program information.

### Early-warning journey

1. Faculty initiates **Refresh 93% Alerts**; the system reads simulated GPA from the Registrar source.
2. The system converts GPA (1.00–5.00 scale) to a percentage: `((5 - GPA) / 4) * 100`.
3. A warning is generated when the percentage is below 93% (equivalent GPA cutoff 1.28 or better to meet the threshold).
4. The warning appears to Faculty and the relevant Student. The faculty member records an intervention and outcome against the warning.
5. An active warning blocks only applications to programs whose `requires_93_maintaining_grade` flag is true. It does not globally prevent scholarship applications.

## 3. Feature Inventory by Role

### Student

- Register and log in; select mandatory applicant type (Freshman or Alumni).
- Validate identity/enrollment against simulated Registrar data.
- View dashboard, available scholarship programs, requirements, deadlines, and application status.
- Apply for eligible programs and edit a submitted application where the workflow allows.
- Manage profile and upload supporting documents, academic records, and proof-of-income files.
- View notifications, announcements, and 93% maintenance alerts.
- Review approved scholarship/program information.

### Administrator

- View dashboard summaries for students, pending applications, approvals, and active warnings.
- Manage user accounts, roles, status, and faculty-account creation; approve/verify student accounts where required.
- Create and update scholarship programs, requirements, deadlines, slots, ranking basis, tie-break rules, and 93% maintaining-grade flag.
- View, filter, inspect, batch-process, and export scholarship application data; notify students about status or missing documents.
- Run OCR/ML ranking, inspect ranking and OCR audit output, and manage ranking/training-data operations exposed by the UI.
- Review application documents and academic records; generate signed access to private files and export document data.
- Record scholarship approvals and validate CHED-approved applicants.
- View imported spreadsheet records. Parsing/import preview is not a claim that records were inserted into the application database.
- Publish scholarship announcements and send notifications.
- View early-warning alerts and related student/application information.

### CHED Reviewer

- View dashboard and application summaries.
- Review and manage scholarship applications and supporting data.
- View ranked applicants and ranking details.
- Approve or reject applicants and return the approved list to the Administrator/institution.
- View/export application data and the final approved list.

### Faculty Member

- View dashboard and early-warning alerts.
- Refresh/scan alerts using simulated Registrar GPA.
- Record student interventions, actions, outcomes, and intervention status.
- View approved scholars and relevant application information.

## 4. Use Case Diagram Specification

Draw a system boundary named **Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System for HEIs**. Connect each human actor only to the use cases they perform. Keep Registrar data validation/GPA, OCR, and ranking as included internal system behavior or supporting-system interactions; do not model grades as ML ranking inputs.

| Actor | Use cases |
|---|---|
| Student | Register Account; Login; Manage Profile; View Scholarship Programs; Apply for Scholarship; Edit Submitted Application; Upload Supporting Documents; Upload Academic Records; View Application Status; View Notifications and Announcements; Receive 93% Maintenance Alerts. |
| Administrator | Login; Dashboard; Manage Users; Create Faculty Account; Assign Roles; Deactivate or Delete Accounts; Manage Scholarship Programs; Configure Program Requirements; Set Deadlines; View/Manage Applications; Run ML Ranking; View/Export Ranking Results; View/Export Support Documents; View Imported Records; Validate and Export Approved List; Publish Scholarship Updates; Notify Students and Update Status. |
| CHED Reviewer | Login; Dashboard; Review Application Data; Manage Scholarship Applications; View Ranked Applicants; Approve or Reject Applicants; Return Approved List; Export Application Data; View CHED Final List. |
| Faculty Member | Login; Dashboard; View Early Warning Alerts; Refresh 93% Alerts; View Approved Scholars; Record Student Interventions. |

### UML relationships to show

- `Register Account` **includes** `Select Applicant Type` and `Validate Applicant Data`.
- `Apply for Scholarship` **includes** `Validate Enrollment`, `Upload Supporting Documents`, and `Check 93% Grade` (the grade check only blocks programs configured to require it).
- `Manage Users` **includes** `Create Faculty Account`, `Assign Roles`, and `Deactivate or Delete Accounts`.
- `Manage Scholarship Programs` **includes** `Configure Program Requirements` and `Set Deadlines`.
- `Run ML Ranking` **includes** `Verify Name and Read Income via OCR`.
- `Refresh 93% Alerts` **includes** `Integrate Simulated Registrar GPA`.
- `Refresh 93% Alerts` **extends** `View Early Warning Alerts` / `Receive 93% Maintenance Alerts` as an optional/manual refresh behavior. The extend arrow points from the extending use case to the base use case.

Applicant type is mandatory; do not model it as `<<extend>>`. The existing corrected use-case diagram and tagged use-case list are in `docs/diagrams/use_case_diagram_corrected.png` and `docs/usecase_relationship_tags.md`.

## 5. Context Diagram Specification

Use one central process: **Scholarship Application, Ranking, and Early-Warning System**. Place the following external entities around it and label flows in both directions where applicable.

| External entity | Data sent to system | Data returned by system |
|---|---|---|
| Student | Registration/login details, application data, profile updates, academic records, supporting files, income proof | Program details, validation messages, application status, notifications, announcements, alerts |
| Administrator | Program/account updates, review decisions, ranking requests, validation actions, announcements/notifications | Dashboards, application and document data, ranking results, reports/exports, alerts |
| CHED Reviewer | Review decisions, approval/rejection decisions, final-list actions | Application data, ranked applicants, review status, approved-list data |
| Faculty Member | Alert refresh request, intervention details/outcomes | Early-warning list, student context, intervention history, approved scholar list |
| Simulated Registrar Database | Student identity, enrollment status, simulated GPA | Validation requests and GPA lookup requests |
| Supabase Auth/Database/Storage | Authentication results, persisted/query data, file objects/signed access | Auth requests, read/write operations, file upload/download/signed-URL requests |
| OCR/ML subsystem (if shown separately) | OCR/ranking request and proof references | Extracted name/income, confidence/audit fields, priority/rank outputs |

Do not show low-level database tables in a Context Diagram. Keep those for the ERD or DFD data stores. The existing corrected architecture figure is in `docs/diagrams/system_architecture_figure2_corrected.png`.

## 6. DFD / DRD Specification

**Terminology:** In systems-analysis documentation, **DFD** usually means Data Flow Diagram. **DRD** is not used consistently: it can mean Data Relationship Diagram or Data Requirements Document. This section provides a Level 0/Level 1 data-flow specification and a relationship-data-store mapping. If the assignment explicitly defines DRD, use that definition; the ERD section below is the normalized entity-relationship view.

### Level 0 (system process)

Use one process, `0 Scholarship Management System`, with the external entities and flows listed in the Context Diagram section. Context and Level 0 are often treated as equivalent; follow the required notation in the submission.

### Level 1 processes and stores

| Process | Inputs | Outputs | Main data stores / integrations |
|---|---|---|---|
| 1.0 Authenticate and Manage Accounts | Credentials, registration details, role/account changes | Session, account state, registration result | Supabase Auth; `users`; `student_accounts`; Registrar identity lookup |
| 2.0 Manage Programs and Applications | Program updates, application form, profile and academic data, files | Program catalog, saved application, validation result, status | `scholarship_programs`; `scholarship_applications`; `ched_form_input`; `support_documents`; `support_academic_records`; Supabase Storage; Registrar enrollment/GPA |
| 3.0 Process OCR and Rank Applicants | Eligible applications, income proofs, ranking request/configuration | OCR/audit values, ranked list, exports | `scholarship_applications`; `support_documents`; `ranking_result`; private storage; OCR/ML subsystem |
| 4.0 Review, Approve, and Notify | Application/ranking data, Admin/CHED decisions, announcement content | Approval state, updated application states, student messages, final list | `scholarship_approval`; `scholarship_applications`; `notifications`; `announcements`; `users`; `student_accounts` |
| 5.0 Detect Warnings and Record Interventions | Simulated GPA, alert refresh, faculty actions | Warning, student alert/notification, intervention record | Registrar GPA data; `early_warning_alerts`; `faculty_interventions`; `notifications`; `student_accounts`; `users` |

### Process rules and balancing checks

- Every incoming application flow should result in either a validation error or a persisted application with its related records/files.
- Ranking is per scholarship/application context and supports human review; the model does not itself make the final award decision.
- Ranking uses financial-need features. Grades are excluded from Random Forest ranking features. OCR agreement is an audit signal; it is not an independent ranking weight.
- Reliable OCR-extracted income is preferred; declared income is a fallback. OCR scope is ITR and Barangay Certificate of Indigency. Payslip and other manual-only proof types must be routed for human verification.
- Only a program with its 93% maintaining-grade flag enabled is blocked by an active below-threshold warning.
- Approval of one application triggers the business rule that other applications for the same student become Not Approved, with notifications.
- For balancing, all DFD inputs/outputs in Level 1 must also appear at the Context/Level 0 boundary; do not introduce new external flows only at Level 1.

## 7. ERD / Data Relationship Specification

The following is a **conceptual ERD based on current application references and the 2026-11-28 backup snapshot**, not a substitute for live PostgreSQL DDL. Use actual SQL constraints/types from Supabase when preparing a production physical ERD. The backup JSON files contain exported rows and do not reliably establish nullability, unique constraints, or every foreign-key constraint.

### Main entities and key attributes

| Entity | Key and important attributes |
|---|---|
| `users` | PK `user_id`; `auth_user_id`; `username`; `email`; `role`; `status`; `created_at`. Links application identities/roles to Supabase Auth. |
| `student_accounts` | PK `student_id`; FK-like `user_id`; `student_number`; names; sex; birthdate; program/year; `registration_status`; `account_status`. |
| `scholarship_programs` | PK `scholarship_id`; name/description; requirements; deadline/status; `slots`; `cutoff_rule`; `tie_break_rule`; `ranking_basis`; `requires_93_maintaining_grade`; creator reference. |
| `scholarship_applications` | PK `application_id`; student/program references; `application_data`; status/date/remarks; OCR income/name/confidence/time; `needs_manual_review`. Treat JSON `application_data` as semi-structured fields, not separate normalized entities unless the live schema says otherwise. |
| `support_documents` | PK `document_id`; application reference; document type; storage path; upload date; optional student reference; verification status/by/at; notes. File bytes live in object storage. |
| `support_academic_records` | Academic-record identifier (confirm exact PK in live DDL); student reference; applicant type/GWA/GPA and proof-image path/metadata as applicable. |
| `ched_form_input` | PK `ched_form_id`; application reference; student number and applicant/form fields; income and proof path; creation date. |
| `ranking_result` | PK `ranking_id`; application reference; position, priority/rank score, prediction, generated date; declared/OCR/effective income fields; model version, program/ranking basis, review/override metadata. |
| `scholarship_approval` | PK `approval_id`; application reference; approval status/date; CHED approver and Admin validator references/dates/remarks. |
| `early_warning_alerts` | PK `warning_id`; student reference; GPA/percentage/risk/message/date/status; grade source and intervention status. |
| `faculty_interventions` | PK `intervention_id`; warning, faculty/user, and student references; action/outcome/date/status. |
| `notifications` | PK `notification_id`; recipient `user_id` and/or student reference; recipient role; title/message/type/date/status. |
| `announcements` | PK `announcement_id`; recipient/target references as defined by the live schema; title/message/type/date/status. |

### Relationships and cardinalities

Use crow's-foot notation. Optionality/cardinality below expresses application semantics; verify physical constraints before labeling them as enforced FK/UNIQUE rules.

| Parent -> child | Suggested cardinality | Meaning |
|---|---|---|
| `users` -> `student_accounts` | 1 -> 0..1 | A student account is associated with a user; non-student users have no student profile. |
| `student_accounts` -> `scholarship_applications` | 1 -> 0..many | One student may apply to multiple scholarship programs. |
| `scholarship_programs` -> `scholarship_applications` | 1 -> 0..many | Each application is for one program. |
| `scholarship_applications` -> `support_documents` | 1 -> 0..many | An application can have multiple supporting files. |
| `student_accounts` -> `support_academic_records` | 1 -> 0..many | A student can maintain multiple academic records/uploads. |
| `scholarship_applications` -> `ched_form_input` | 1 -> 0..1 per submitted form | Form rows are application-associated; confirm uniqueness in live DDL. |
| `scholarship_applications` -> `ranking_result` | 1 -> 0..many | Ranking rows can be regenerated/reviewed; include program/model context when diagramming. |
| `scholarship_applications` -> `scholarship_approval` | 1 -> 0..many historically; current decision may be 0..1 | UI replaces an application's current approval row; confirm whether history is retained in live schema. |
| `student_accounts` -> `early_warning_alerts` | 1 -> 0..many | Warnings are associated with the student and can be refreshed over time. |
| `early_warning_alerts` -> `faculty_interventions` | 1 -> 0..many | Faculty interventions refer to the warning they address. |
| `users` -> `faculty_interventions` | 1 -> 0..many | A faculty user records interventions. |
| `student_accounts` / `users` -> `notifications` | 1 -> 0..many | Notifications may target a student and carry a user/role recipient. Avoid assuming both references are mandatory. |
| Recipient/student -> `announcements` | 1 -> 0..many | Application pages read announcement records; exact target columns should come from live DDL. |
| `users` -> `scholarship_programs` | 1 -> 0..many, optional creator | Program creator may be null for seeded rows. |
| `users` -> `scholarship_approval` | 1 -> 0..many by approver/validator role | Keep CHED approval and Admin validation as distinct roles/attributes. |

### Mermaid conceptual ERD

```mermaid
erDiagram
    USERS ||--o| STUDENT_ACCOUNTS : has_profile
    STUDENT_ACCOUNTS ||--o{ SCHOLARSHIP_APPLICATIONS : submits
    SCHOLARSHIP_PROGRAMS ||--o{ SCHOLARSHIP_APPLICATIONS : receives
    SCHOLARSHIP_APPLICATIONS ||--o{ SUPPORT_DOCUMENTS : has
    STUDENT_ACCOUNTS ||--o{ SUPPORT_ACADEMIC_RECORDS : owns
    SCHOLARSHIP_APPLICATIONS ||--o| CHED_FORM_INPUT : captures
    SCHOLARSHIP_APPLICATIONS ||--o{ RANKING_RESULT : ranked_as
    SCHOLARSHIP_APPLICATIONS ||--o{ SCHOLARSHIP_APPROVAL : decided_by
    STUDENT_ACCOUNTS ||--o{ EARLY_WARNING_ALERTS : receives
    EARLY_WARNING_ALERTS ||--o{ FACULTY_INTERVENTIONS : addressed_by
    USERS ||--o{ FACULTY_INTERVENTIONS : records
    USERS ||--o{ NOTIFICATIONS : receives
    STUDENT_ACCOUNTS o|--o{ NOTIFICATIONS : student_recipient
    USERS o|--o{ SCHOLARSHIP_PROGRAMS : creates
    USERS o|--o{ SCHOLARSHIP_APPROVAL : reviews
```

### Data sources outside the main ERD

- **Registrar project:** `registrar_students`, `registrar_enrollment`, `registrar_student_gpa`, and `registrar_student_subjects` are queried for identity, enrollment, and simulated GPA. Show these in a separate bounded schema or as an external data store; do not merge them into the main Supabase ERD unless the projects are physically consolidated.
- **Supabase Storage buckets:** `support-documents`, `academic-records`, `itr-documents`, `barangay-documents`, `training-data`, and imported-sheet storage hold file objects. Model paths/metadata in relational tables and object storage as a separate store.
- **Auth provider:** Supabase Auth identity (`auth_user_id`) is distinct from the application `users.user_id`.

### Backup and schema caveats

- The backup summary reports a combined `notifications_announcements` export artifact, while application code addresses `notifications` and `announcements` separately. Use the actual live table names/DDL for the final physical ERD.
- `scholarship_approval` and `support_academic_records` had zero rows in the cited backup; their structures/relationships must be confirmed from live DDL, not inferred from missing sample rows.
- Some backup rows have null `student_id` values in `support_documents`, so do not mark that relationship mandatory without checking constraints.
- `ranking_result` sample rows have nullable `program_id`/`model_version` values despite those fields being used by the ranking UI. Show them as optional unless the current DDL enforces them.
- Do not place file contents, model files, OCR cache, or training images as ordinary relational entities; show references or separate storage components.

## 8. Suggested Diagram Deliverables

1. **Use Case Diagram:** four human actors, system boundary, role-owned use cases, and only the documented `<<include>>`/`<<extend>>` relationships.
2. **Context Diagram:** one system process, four human actors, Registrar source, and infrastructure/subsystem boundaries as external dependencies.
3. **DFD Level 1 (or DRD data-flow view):** five processes, stores, and named data flows from Section 6; balance to the Context Diagram.
4. **ERD:** main scholarship tables with keys/cardinalities from Section 7; show Registrar and Storage separately and mark unverified constraints as conceptual.

## 9. Source References

- `README.md` — product scope, roles, stack, and high-level features.
- `docs/usecase_relationship_tags.md` — actor use cases and UML relationship rules.
- `docs/usecase_fix_matrix.md` — implemented behavior corrections and 93%/OCR scope.
- `docs/diagrams/use_case_diagram_corrected.png` and `docs/diagrams/system_architecture_figure2_corrected.png` — current corrected figures.
- `supabase_backup/BACKUP_SUMMARY.txt` and `supabase_backup/tables/*.json` — dated data snapshot; not authoritative DDL.
- `src/app/{student,admin,ched,faculty}/` — role-specific pages and table interactions.
- `src/app/api/{admin,faculty,student,ml}/` and `backend/ml/` — server-side operations and OCR/ranking pipeline.