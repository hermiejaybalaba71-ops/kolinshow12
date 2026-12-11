# System Processes (Clean Version)

One process per dashboard entry. Each process has a clear **input** and **output**.
Combined labels were split so approval, validation, announcements, notifications,
and interventions no longer share one page.

## Separation rules

| Before (combined) | After (separated) |
|---|---|
| Admin: **Approvals / Validate** | **Approved Scholars List** (read-only) + **Validate Scholars** |
| Admin: **Notifications and Announcement** | **Announcements** + **Notifications** |
| Student: **Received Notifications and Announcement** | **Notifications** + **Announcements** |
| Faculty: recent messages table (announcements + interventions) | **Sent Interventions** table only |
| Faculty: intervention written into `notifications_announcements` | Interventions live in their own **`faculty_interventions`** table; **`notifications`** is the automatic system log (Warning + Status Update) and **`announcements`** is the Admin-only published-announcement table |
| Admin: manual **Notifications** composer | **Notifications** is a read-only list - every row is written automatically by the faculty early-warning scan or a CHED decision |
| Admin: Early Warning Alerts with **Mark as Resolved** / **View intervention** | Admin **Early Warning Alerts** is read-only; resolution is automatic when the simulated GPA scan finds the student back at/above the maintaining grade, and interventions stay in the Faculty process |
| CHED: approval actions inside Applications + Ranking Result | Applications and Ranking Result are **read-only**; approval decision lives only in **Scholarships Approval List** |

---

## Student

| # | Process | Input | Output |
|---|---|---|---|
| 1 | Register & Verify Account | Personal info, student number, email, password | Active student account and profile |
| 2 | Dashboard | Student session | Application, alert, and message overview |
| 3 | View Scholarship Programs | Student session | Open programs, requirements, deadlines |
| 4 | Submit / Apply Scholarship | Program, CHED form, ITR, supporting documents, academic record | Pending application and uploaded files |
| 5 | Track Scholarship Status | Student session | Application status (Pending / Approved / Not Approved) and remarks |
| 6 | View Notifications | Student session | Status updates, warnings, scholarship messages |
| 7 | View Announcements | Student session | School-wide announcements |
| 8 | View Early Warning Alerts | Student session | Active alerts, GPA/average, risk level, and the faculty intervention message |
| 9 | Manage Profile & Documents | Profile edits, document uploads | Updated profile and stored documents |

---

## Administrator

| # | Process | Input | Output |
|---|---|---|---|
| 1 | Dashboard | Admin session | System overview and live counts |
| 2 | Create Account | User details, role, credentials | New user account |
| 3 | User Management | User list, edits, status | Updated user records |
| 4 | Manage Scholarship Programs | Program details, requirements, deadline, status | Created or updated program |
| 5 | Scholarship Applications | Application list and filters | Application records and remarks |
| 6 | Machine Learning Ranking | Applications, ITR income data, ML backend | Ranked applicants and priority scores |
| 7 | Approved Scholars List | CHED-approved applications | Read-only approved scholars list and CSV |
| 8 | Validate Scholars | Approved scholars and Registrar database | Validated or Not Validated status |
| 9 | Announcements | Title, message, all or one recipient | Published announcement rows in `announcements` |
| 10 | Notifications | Automatic Warning and Status Update rows (early-warning scan + CHED decisions) | Read-only `notifications` system log sent to students |
| 11 | Documents Viewer | Document filters | Document list and preview |
| 12 | Early Warning Alerts | Alert records from the faculty GPA scan | Read-only Active and Resolved alerts with risk level (auto-resolved by the simulated scan) |

---

## Faculty

| # | Process | Input | Output |
|---|---|---|---|
| 1 | Dashboard | Faculty session | Scholar and alert overview |
| 2 | Early Warning Alerts Detection | Student GPA and grade records | Active alerts created/refreshed; recovered students auto-resolved |
| 3 | Send Intervention | At-risk student and message | Row in faculty_interventions table and Intervention: Sent on the alert |
| 4 | Approved Scholars List | Faculty session | Final approved scholars list and CSV |

---

## CHED

| # | Process | Input | Output |
|---|---|---|---|
| 1 | Dashboard | CHED session | CHED overview |
| 2 | Scholarships Applications | Submitted applications | Read-only application review list |
| 3 | Ranking Result | ML ranking output | Read-only ranked applicants by priority |
| 4 | Scholarships Approval List | Ranked applications and CHED decision | Approved or Not Approved and student notification |

---

## Process chain (end to end)

```
Student Register
  -> Student Apply (application = Pending)
    -> Admin ML Ranking (ranked applicants)
      -> CHED Approval List (Approved / Not Approved + notify student)
        -> Admin Approved Scholars List (read-only)
          -> Admin Validation (Validated / Not Validated vs Registrar)
            -> Faculty Approved Scholars List (final list)
              -> Faculty Send Intervention (row in faculty_interventions for the at-risk scholar)
                -> Student Early Warning Alerts (shows the intervention message)
                  -> Faculty Scan Simulated GPA (auto-resolves the alert when the student recovers)
                    -> Student Notifications / Announcements (separate inboxes)
```

## Where each process lives

| Process | Route |
|---|---|
| Student Notifications | `/student/notifications` |
| Student Announcements | `/student/announcements` |
| Admin Approved Scholars List | `/admin/approvals` |
| Admin Validate Scholars | `/admin/validation` |
| Admin Announcements | `/admin/announcements` |
| Admin Notifications | `/admin/notifications` |
| Admin Early Warning Alerts | `/admin/alerts` |
| Faculty Send Intervention | `/faculty/interventions` |
| CHED Applications | `/ched/applications` |
| CHED Ranking Result | `/ched/ranking` |
| CHED Approval List | `/ched/approvals` |
