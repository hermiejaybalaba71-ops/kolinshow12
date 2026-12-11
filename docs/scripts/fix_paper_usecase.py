"""Fix the paper's Use Case section, respondent table and table numbering.

Scope: abstract + Chapters 1-3 only. The first Heading 1 "CHAPTER 4" is the
hard stop, so Chapters 4-5 and the appendix are never modified.

Run from the repository root:

    py -3 docs/scripts/fix_paper_usecase.py
"""
from __future__ import annotations

import copy
import re
import shutil
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

DOCX = Path(r"C:\Users\Administrator\Downloads\magbar1-5.docx")
BACKUP = DOCX.with_name("magbar1-5_BACKUP_BEFORE_USECASE_FIX.docx")

PARAGRAPH_SUBSTITUTIONS: list[tuple[str, str]] = [
    (
        r"Table 18\. FACULTY_INTERVENTIONS",
        "Table 17A. FACULTY_INTERVENTIONS",
    ),
    (
        r"Receive Early-Warning Alerts – Getting notified when the simulated database GPA converted with \(\(5 − GPA\) / 4\) × 100 falls below the 93% CHED maintaining-grade percentage\.",
        "Receive 93% Maintenance Alerts – Getting notified when the simulated database GPA converted with ((5 − GPA) / 4) × 100 falls below the 93% CHED maintaining-grade percentage.",
    ),
    (
        r"In this study, Faculty Member the user",
        "In this study, a Faculty Member is the user",
    ),
    (
        r"The four actors of the system are as follows: Administrator, Student, faculty, and CHED \(as shown in figure 4\)\.",
        "The four actors of the system are as follows: Administrator, Student, Faculty Member, and CHED Reviewer (as shown in Figure 4).",
    ),
    (
        r"The Faculty actor is to facilitate academic monitoring and intervention for at risk scholars, and the CHED actor is to act as the external government agency in charge of final evaluation, approval and release of the list of scholars\.",
        "The Faculty Member actor is to facilitate academic monitoring and intervention for at-risk scholars, and the CHED Reviewer actor is to act as the external government agency in charge of final evaluation, approval and release of the list of scholars.",
    ),
    (
        r"All these actors are part of a coordinated flow that guarantees transparency, accuracy, and accountability for the scholarship application and evaluation process, from student registration to final approval, monitoring, and more\.",
        "All these actors are part of a coordinated flow that guarantees transparency, accuracy, and accountability for the scholarship application and evaluation process, from student registration to final approval and monitoring.",
    ),
    (
        r"This section illustrates how the users interacts with the core features of the planned software systems\. It guides to select the role members of the planned system and their relevant tasks\. The use case diagram describes the features offered by the software system\.",
        "This section illustrates how the users interact with the core features of the developed system. It identifies the role members and their relevant tasks. Dashed arrows labelled <<include>> denote behaviour that is always part of the base use case; dashed arrows labelled <<extend>> denote optional behaviour. The title of the diagram is the full system name: Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System for HEIs.",
    ),
    (
        r"The following table details the administrator use case name, actors and description from UC01-UC15\. It shows the administrative tasks, such as account and role management, setup of the scholarship program, configuration of the deadlines, document verification, and execution of the Random Forest Classifier to produce a ranking of the applicants based on financial need\.",
        "The following table details Administrator use cases UC01-UC19. It covers account and role management, scholarship-program setup, deadlines and the 93% maintaining-grade flag, application viewing and document export, imported-record viewing, CHED final-list viewing, and scholarship updates. Manage Users includes Create Faculty Account, Assign Roles, and Deactivate or Delete Accounts; Manage Scholarship Programs includes Configure Program Requirements and Set Deadlines; Run Machine Learning Ranking includes OCR verification of the ITR and Barangay Certificate of Indigency through Next.js route handlers.",
    ),
    (
        r"In addition, the table is extended to UC16 to UC19 to cover the additional administrator use cases shown in Figure 4: import of previous application and approved-list files, viewing and exporting of validated approved applicants, receipt of the filtered final approved list from CHED, and the dissemination of scholarship updates and notifications on the dashboard\.",
        "UC16-UC19 record the additional Administrator use cases shown in Figure 4: viewing parsed application or approved-list files, validating CHED approvals against the simulated Registrar database, viewing the final list returned by CHED, and publishing scholarship updates as notifications and dashboard items. These cases do not create database records from imported files and do not grant approval; final approval remains with the CHED reviewer and authorized scholarship officials.",
    ),
    (
        r"The following table lists Student use case name, actors and description for UC01 – UC11\. It shows the student's process of signing up for an account, validating it, browsing for scholarships, submitting applications, uploading supporting documents and tracking the application status on the dashboard\.",
        "The following table lists Student use cases UC01-UC15. It covers registration, applicant-type selection, enrollment validation, browsing scholarship programs, applying, uploading documents and academic records, tracking application status, editing submitted fields, and receiving notifications and 93% maintenance alerts.",
    ),
    (
        r"In addition, the table is extended to UC12 to UC15 to cover the additional student use cases shown in Figure 4: editing of the submitted scholarship application, receipt of notifications and scholarship updates, system announcements, and early-warning alert detections\.",
        "Register Account includes Validate Applicant Data and Select Applicant Type; applicant type is mandatory and limited to Freshman or Alumni. Apply for Scholarship includes Validate Enrollment, Upload Supporting Documents, and the 93% maintaining-grade check. UC12-UC15 cover limited editing before approval, notifications, announcement-type notifications, and 93% maintenance alerts computed from the simulated database GPA.",
    ),
    (
        r"The following table displays the use case name, actors and description of use cases UC01-UC06\. It shows the role of CHED as the approving authority, accepting application data, checking on the list of scholars prioritized by the ML, filtering and approving the scholars and passing the list of approved scholars to the institution\.",
        "The following table displays CHED Reviewer use cases UC01-UC07. The CHED Reviewer receives application records, reviews applicants prioritized by the Random Forest ranking model, manages scholarship applications rather than scholarship programs, approves or rejects applicants, and returns the approved list to the institution. Final approval is a CHED action; the Administrator only validates and views the shared approval records.",
    ),
    (
        r"In addition, the table is extended to UC07 to cover the export of application records and machine learning ranking results shown in Figure 4\.",
        "UC07 covers the export of application records and machine learning ranking results shown in Figure 4. The Send Final List action exports the approved list and marks the shared final-list record as sent; it does not transmit a separate file to an external CHED server.",
    ),
    (
        r"This is the Faculty Member use case name, actor and description from UC01-UC04\. It shows Faculty Member monitoring, which includes receipt of the final approved list of scholarships, provision of academic intervention, and the receipt of early-warning alerts regarding students whose simulated database GPA converts to below the 93% maintaining-grade percentage\.",
        "This is the Faculty Member use case name, actor and description from UC01-UC05. It covers viewing approved scholars, receiving 93% maintenance alerts, manually refreshing those alerts from the simulated Registrar GPA, and recording academic interventions. Faculty Members do not encode grades and do not predict period grades.",
    ),
    (
        r"The participants included students who registered, were screened \(selected and evaluated\) for scholarships, tracked their results, and received the notices; faculty members who received early-warning alerts, tracked their students' academic records, and provided intervention; and administrators who validated application forms, processed scholarship files, recorded scholarship documents, and prepared ranking reports and other scholarship-related operations\.",
        "The participants included students who registered, applied for scholarships, tracked their results, and received notices; faculty members who received early-warning alerts, tracked scholars' academic records, and provided intervention; a school administrator who validated application forms, processed scholarship files, recorded scholarship documents, and prepared ranking reports; a simulated CHED reviewer who reviewed ranked applications and returned the approved list; and external non-developer IT experts who evaluated the system quality.",
    ),
    (
        r"Frequency and percentage were used to interpret the distribution of respondents by classification of the users which includes student scholarship applicants, faculty members and directors of the school\.",
        "Frequency and percentage were used to interpret the distribution of respondents by classification, which includes student scholarship applicants, faculty members, a school administrator, a simulated CHED reviewer, and external non-developer IT experts.",
    ),
]

USE_CASE_ROWS: dict[str, dict[str, tuple[str, str]]] = {
    # Administrator, UC01-UC19
    "UC01": ("Login", "Access the scholarship management system securely."),
    "UC02": ("Manage Users", "Create, edit, activate or deactivate, delete and export user accounts."),
    "UC03": ("Create Faculty Account", "Create faculty accounts for monitoring and intervention purposes."),
    "UC04": ("Assign Roles", "Assign user roles and permissions."),
    "UC05": ("Deactivate or Delete Accounts", "Deactivate or delete inactive and duplicate user records."),
    "UC06": ("Export Application Data", "Export application records as CSV for manual checking and reporting."),
    "UC07": ("View Submitted Applications", "Review scholarship applications and requirement compliance submitted by students."),
    "UC08": ("Manage Scholarship Programs", "Maintain scholarship programs, requirements, deadlines and Open or Closed status."),
    "UC09": ("Configure Program Requirements", "Set CHED-aligned requirements and the 93% maintaining-grade flag per program."),
    "UC10": ("Set Deadlines", "Set scholarship application deadlines."),
    "UC11": ("Run Machine Learning Ranking", "Run OCR and the Random Forest Classifier to rank applicants by financial need, using verified ITR or Barangay Certificate of Indigency income and household features; payslips are verified manually."),
    "UC12": ("View and Export Ranked List", "View, filter and export applicant ranking, OCR and CHED-form results."),
    "UC13": ("View Support Documents", "Preview uploaded supporting documents for verification purposes."),
    "UC14": ("Export Support Documents", "Download uploaded documents or a ZIP archive for physical submission to CHED."),
    "UC15": ("View Support Academic Records", "View uploaded SHS GWA or college GPA records submitted as supporting proof."),
    "UC16": ("View Imported Records", "Parse and display previously prepared application or approved-list files; records are not imported into the database."),
    "UC17": ("Validate and Export Approved List", "View CHED approvals, validate them against the simulated Registrar database, filter by status and export the list."),
    "UC18": ("View CHED Final List", "View the final approved list returned by CHED in the shared approval records."),
    "UC19": ("Publish Scholarship Updates", "Broadcast scholarship announcements and status updates and display them on the dashboard."),
    # Student and CHED tables start again at UC01; context decides the table.
}

STUDENT_ROWS: dict[str, tuple[str, str]] = {
    "UC01": ("Register Account", "Create an account for scholarship application."),
    "UC02": ("Validate Applicant Data", "Match Student ID and full name against the simulated Registrar database."),
    "UC03": ("Select Applicant Type", "Mandatory registration step to choose Freshman or Alumni."),
    "UC04": ("Provide Academic Background", "Provide the SHS GWA or college GPA required by the selected applicant type."),
    "UC05": ("Login", "Access the scholarship application system securely."),
    "UC06": ("Manage Profile", "Update and maintain personal account information and profile details."),
    "UC07": ("View Scholarship Programs", "Browse open programs, deadlines and the 93% maintaining-grade requirement badge."),
    "UC08": ("Apply for Scholarship", "Complete and submit a CHED-aligned application; programs requiring the 93% maintaining grade are blocked when an active alert exists."),
    "UC09": ("Upload Supporting Documents", "Upload income proof and supporting files; OCR reads ITR and Barangay Certificate of Indigency only, while payslips are verified manually."),
    "UC10": ("Upload Academic Records", "Upload SHS GWA or college GPA as supporting proof."),
    "UC11": ("View Application Status", "Monitor statuses such as Pending, Approved and Not Approved."),
    "UC12": ("Edit Submitted Application", "Edit permitted form fields and resubmit the income proof before approval."),
    "UC13": ("View Notifications", "View application-status notifications and scholarship updates in the dashboard."),
    "UC14": ("View Announcements", "View announcement-type notifications about schedules and requirements."),
    "UC15": ("Receive 93% Maintenance Alerts", "Receive alerts when the simulated database GPA converts to below the 93% maintaining-grade percentage."),
}

CHED_ROWS: dict[str, tuple[str, str]] = {
    "UC01": ("Login", "Access the scholarship management portal securely."),
    "UC02": ("Review Application Data", "Review scholarship application records received from the institution."),
    "UC03": ("View Ranked Applicants", "Review applicants prioritized by the machine-learning ranking result."),
    "UC04": ("Manage Scholarship Applications", "Manage application review and approval records, not scholarship programs."),
    "UC05": ("Approve or Reject Applicants", "Evaluate, filter and approve or reject scholarship applicants."),
    "UC06": ("Return Approved List", "Export the final approved list and mark it as sent to the institution."),
    "UC07": ("Export Application Data", "Export application records and machine-learning ranking results for review and processing."),
}

FACULTY_ROWS: dict[str, tuple[str, str]] = {
    "UC01": ("Login", "Access the monitoring and intervention system securely."),
    "UC02": ("View Approved Scholars", "View and export the final approved scholarship recipients list."),
    "UC03": ("Record Interventions", "Send academic intervention notifications to scholars at risk of losing eligibility."),
    "UC04": ("Receive 93% Maintenance Alerts", "View alerts for scholars whose simulated database GPA converts to below the 93% maintaining-grade percentage."),
    "UC05": ("Refresh 93% Alerts", "Manually scan the simulated Registrar GPA to regenerate rule-based alerts; no faculty grade encoding is used."),
}


def set_paragraph_text(paragraph: Paragraph, text: str) -> None:
    """Replace text while keeping the first run's formatting."""
    if paragraph.runs:
        paragraph.runs[0].text = text
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.add_run(text)


def scoped_paragraphs(doc: Document) -> list[Paragraph]:
    result: list[Paragraph] = []
    for child in doc.element.body.iterchildren():
        if child.tag.endswith("}p"):
            p = Paragraph(child, doc)
            if p.text.strip() == "CHAPTER 4" and (p.style.name or "") == "Heading 1":
                break
            result.append(p)
        elif child.tag.endswith("}tbl"):
            for row in Table(child, doc).rows:
                for cell in row.cells:
                    result.extend(
                        Paragraph(c, doc)
                        for c in cell._tc.iterchildren()
                        if c.tag.endswith("}p")
                    )
    return result


def add_list_of_tables_entry(doc: Document) -> bool:
    paragraphs = scoped_paragraphs(doc)
    target = None
    for p in paragraphs:
        if p.text.strip().startswith("Table 18. Distribution of the Respondents and Sampling Technique"):
            target = p
            break
    if target is None:
        return False
    if any(p.text.strip() == "Table 17A. FACULTY_INTERVENTIONS\t82" for p in paragraphs):
        return False

    new_p = copy.deepcopy(target._p)
    target._p.addprevious(new_p)
    added = Paragraph(new_p, target._parent)
    set_paragraph_text(added, "Table 17A. FACULTY_INTERVENTIONS\t82")
    return True


def use_case_tables(doc: Document) -> list[Table]:
    tables: list[Table] = []
    for table in doc.tables:
        if not table.rows:
            continue
        header = [c.text.strip() for c in table.rows[0].cells]
        if "Use Case ID" in header and "Use Case Name" in header:
            tables.append(table)
    return tables


def fix_use_case_table(table: Table, rows: dict[str, tuple[str, str]], actor: str | None = None) -> int:
    changed = 0
    existing = {row.cells[0].text.strip() for row in table.rows[1:]}
    for uc_id, (name, description) in rows.items():
        row = next((r for r in table.rows[1:] if r.cells[0].text.strip() == uc_id), None)
        if row is None:
            row = table.add_row()
            for i, value in enumerate((uc_id, name, actor or "", description)):
                set_paragraph_text(row.cells[i].paragraphs[0], value)
            changed += 4
            continue
        if row.cells[1].text.strip() != name:
            set_paragraph_text(row.cells[1].paragraphs[0], name)
            changed += 1
        if len(row.cells) > 3 and row.cells[3].text.strip() != description:
            set_paragraph_text(row.cells[3].paragraphs[0], description)
            changed += 1
        if actor and len(row.cells) > 2 and row.cells[2].text.strip() != actor:
            set_paragraph_text(row.cells[2].paragraphs[0], actor)
            changed += 1
    return changed


def fix_all_use_case_tables(doc: Document) -> int:
    changed = 0
    for table in use_case_tables(doc):
        row_count = len(table.rows)
        if row_count >= 20:
            changed += fix_use_case_table(table, USE_CASE_ROWS)
        elif row_count == 16:
            changed += fix_use_case_table(table, STUDENT_ROWS)
        elif row_count == 8:
            changed += fix_use_case_table(table, CHED_ROWS)
        elif row_count in (5, 6):
            changed += fix_use_case_table(table, FACULTY_ROWS, actor="Faculty Member")
    return changed


def fix_respondent_table(doc: Document) -> int:
    expected = {
        "Students (Scholarship Applicants)": {"sample": "25"},
        "Faculty Members": {"population": "6", "sample": "3"},
        "Administrators": {"population": "1", "sample": "1"},
        "CHED Reviewer (Simulated)": {"population": "1", "sample": "1"},
        "IT Expert (External Non-Developer)": {"population": "3", "sample": "3"},
        "Total": {"population": "50", "sample": "33"},
    }
    changed = 0
    for table in doc.tables:
        if not table.rows:
            continue
        header = [c.text.strip() for c in table.rows[0].cells]
        if "Respondent Type" not in header or "Sample Size (n)" not in header:
            continue
        for row in table.rows[1:]:
            label = row.cells[0].text.strip()
            if label == "IT Expert":
                set_paragraph_text(row.cells[0].paragraphs[0], "IT Expert (External Non-Developer)")
                label = "IT Expert (External Non-Developer)"
                changed += 1
            values = expected.get(label)
            if not values:
                continue
            if "population" in values and row.cells[1].text.strip() != values["population"]:
                set_paragraph_text(row.cells[1].paragraphs[0], values["population"])
                changed += 1
            if "sample" in values and row.cells[2].text.strip() != values["sample"]:
                set_paragraph_text(row.cells[2].paragraphs[0], values["sample"])
                changed += 1
    return changed


def main() -> None:
    doc = Document(DOCX)
    paragraphs = scoped_paragraphs(doc)
    hits = [0] * len(PARAGRAPH_SUBSTITUTIONS)

    for p in paragraphs:
        original = p.text
        text = original
        for i, (pattern, replacement) in enumerate(PARAGRAPH_SUBSTITUTIONS):
            new = re.sub(pattern, replacement, text)
            if new != text:
                hits[i] += 1
                text = new
        if text != original:
            set_paragraph_text(p, text)

    list_added = add_list_of_tables_entry(doc)
    usecase_cells = fix_all_use_case_tables(doc)
    respondent_cells = fix_respondent_table(doc)

    if not BACKUP.exists():
        shutil.copy2(DOCX, BACKUP)
        print("Backup:", BACKUP)

    doc.save(DOCX)
    print("Saved:", DOCX)
    print("Paragraph substitutions applied:", sum(1 for n in hits if n > 0), "of", len(hits))
    print("List of Tables entry added:", list_added)
    print("Use Case cells added/corrected:", usecase_cells)
    print("Respondent cells corrected:", respondent_cells)

    missing = [PARAGRAPH_SUBSTITUTIONS[i][0][:70] for i, n in enumerate(hits) if n == 0]
    if missing:
        print("WARNING: patterns with no match (already applied or text changed):")
        for item in missing:
            print("  -", item.encode("ascii", "backslashreplace").decode("ascii"))


if __name__ == "__main__":
    main()
