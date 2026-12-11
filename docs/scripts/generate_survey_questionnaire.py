# -*- coding: utf-8 -*-
"""
Generate Appendix B - Role-Specific Survey Questionnaire (DOCX + Markdown).

The content is aligned with:
  * Chapter 1, Section 1.3 - System Framework (9 student, 6 faculty,
    18 administrator, 9 CHED, 5 core + 8 module/dashboard/design functions)
  * Chapter 3, Section 3.5 - four role-specific sets
  * Chapter 3, Section 3.6 - 29 / 26 / 47 / 33 items
  * Chapter 3, Section 3.8 - five-point Likert scoring

Run from the project root:
    py -3 docs/scripts/generate_survey_questionnaire.py
"""

from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[2]
OUT_DOCX = ROOT / "docs" / "Appendix_B_Survey_Questionnaire_By_Role.docx"
OUT_MD = ROOT / "docs" / "scripts" / "role_specific_survey_questionnaire.md"

MAROON = "7B1113"
LIGHT_MAROON = "F4E8E8"
GREY = "666666"
BORDER = "B7B7B7"

# ---------------------------------------------------------------------------
# Content
# ---------------------------------------------------------------------------

SCALE = [
    ("5", "Strongly Agree", "The system fully satisfies the criterion."),
    ("4", "Agree", "The system satisfies the criterion with very satisfactory performance."),
    ("3", "Neutral", "The respondent is undecided or moderately satisfied."),
    ("2", "Disagree", "The system does not satisfactorily satisfy the criterion."),
    ("1", "Strongly Disagree", "The system does not satisfy the criterion at all."),
]

COMMON_DEMOGRAPHICS = [
    ("Respondent Code", "____________________________"),
    (
        "Role (check one)",
        "□ Student (Set A)    □ Faculty (Set B)    □ Administrator (Set C)    "
        "□ CHED Reviewer (Set C)    □ IT Expert (Set D)",
    ),
    ("Age", "□ Below 20    □ 20–24    □ 25–29    □ 30–34    □ 35 and above"),
    ("Sex", "□ Male    □ Female    □ Prefer not to say"),
    (
        "Highest educational attainment",
        "□ Senior High School    □ Bachelor's degree    □ Master's degree    □ Doctorate",
    ),
    (
        "Years in current role or office",
        "□ Less than 1    □ 1–3    □ 4–6    □ 7–10    □ More than 10",
    ),
    (
        "Frequency of use during the evaluation",
        "□ Once    □ 2–3 times    □ 4–5 times    □ More than 5 times",
    ),
    ("Device used most often", "□ Desktop    □ Laptop    □ Tablet    □ Smartphone"),
]

ROLE_DEMOGRAPHICS = [
    (
        "For Student respondents (Set A) only",
        [
            ("Year level", "□ 1st    □ 2nd    □ 3rd    □ 4th    □ 5th"),
            ("Degree program", "________________________________________________"),
            ("Scholarship program(s) applied to", "________________________________________________"),
            (
                "Account used during the evaluation",
                "□ Own student account    □ Dummy applicant account assigned by the researcher",
            ),
        ],
    ),
    (
        "For Faculty respondents (Set B) only",
        [
            ("Department or College", "________________________________________________"),
            ("Subject(s) handled", "________________________________________________"),
            ("Approximate number of scholars monitored", "□ 1–5    □ 6–10    □ 11–20    □ More than 20"),
            ("Years of teaching experience", "□ Less than 1    □ 1–3    □ 4–6    □ 7–10    □ More than 10"),
        ],
    ),
    (
        "For Administrator and CHED Reviewer respondents (Set C) only",
        [
            ("Position or designation", "________________________________________________"),
            ("Office or unit", "________________________________________________"),
            ("Account(s) used during the evaluation", "□ Administrator    □ CHED Reviewer    □ Both"),
            (
                "Years in scholarship or student affairs work",
                "□ Less than 1    □ 1–3    □ 4–6    □ 7–10    □ More than 10",
            ),
        ],
    ),
    (
        "For IT Expert respondents (Set D) only",
        [
            (
                "Area of specialization",
                "□ Software development    □ Database    □ Network or security    "
                "□ Data science or machine learning    □ Other: ____________",
            ),
            ("Years of IT experience", "□ Less than 1    □ 1–3    □ 4–6    □ 7–10    □ More than 10"),
            (
                "Validation role",
                "□ External IT expert (not a member of the development team)",
            ),
            (
                "Area(s) evaluated",
                "□ Architecture    □ OCR and ranking    □ Security    □ Usability    □ All areas",
            ),
        ],
    ),
]

SETS = [
    {
        "code": "A",
        "name": "STUDENT RESPONDENTS",
        "n": "25",
        "total": 29,
        "intro": (
            "This set covers the Student Module. Rate only the functions you used as a "
            "student applicant. Do not rate the administrator, faculty, CHED, or IT-expert items."
        ),
        "groups": [
            (
                "FUNCTIONAL SUITABILITY — STUDENT MODULE FUNCTIONS",
                [
                    "I can register and log in with my student account, and my student number is checked against the simulated Registrar Information System.",
                    "My dashboard gives me an overview of my applications, notifications, and early-warning alerts.",
                    "I can browse the available scholarship programs and read their descriptions, requirements, and slots.",
                    "I can complete and submit a scholarship application with my annual family income and proof of income (Income Tax Return or Barangay Certificate of Indigency).",
                    "I can edit my submitted application before it is approved so that I can correct or update my information without creating a new application.",
                    "I can manage my profile and upload my supporting documents and academic records, such as my Certificate of Registration, valid ID, signature form, and GWA or GPA.",
                    "I can track whether my application is Pending, Approved, or Not Approved.",
                    "I receive an early-warning alert when my grade falls below the 93% maintaining grade required by my scholarship program, and I can read the faculty intervention linked to the alert.",
                    "I receive notifications for scholarship updates and the final approval of my scholarship, and I can read school announcements.",
                ],
            ),
            (
                "RELIABILITY",
                [
                    "My application and uploaded documents are still saved and available when I log in again.",
                    "My application status and notifications reflect the latest action taken by the scholarship staff.",
                    "The system rejects incomplete or invalid entries and shows a clear message instead of saving wrong data.",
                    "My early-warning alert matches the grade record shown in my profile.",
                    "The system is available whenever I need to apply or check my status during the evaluation period.",
                ],
            ),
            (
                "USABILITY",
                [
                    "The registration and application steps are easy to understand and follow.",
                    "The menus, labels, buttons, and instructions are clear.",
                    "My dashboard is organized and visually pleasant.",
                    "I can use the system through a standard web browser on the device available to me.",
                    "I can apply, check my status, and find my alert in a few steps.",
                ],
            ),
            (
                "PERFORMANCE EFFICIENCY",
                [
                    "Pages respond quickly when I log in, open a form, or view my records.",
                    "Submitting my application and uploading my documents finishes within a reasonable time.",
                    "My status, notifications, and alerts load without excessive waiting.",
                    "The system continues to work when many students use it at the same time.",
                    "Status notifications and early-warning alerts reach me promptly.",
                ],
            ),
            (
                "SECURITY",
                [
                    "The system requires valid login credentials and prevents access to my account without them.",
                    "Only I and authorized scholarship staff can see my personal information, income, and uploaded documents.",
                    "I cannot see other students' applications, grades, or documents.",
                    "The system handles my personal data in line with the Data Privacy Act of 2012 (RA 10173).",
                    "The system logs me out after a period of inactivity and prevents unauthorized changes to my records.",
                ],
            ),
        ],
        "open": [
            "Which part of the student module (application, status tracking, notifications, or early-warning alerts) was most useful to you? Why?",
            "What difficulties did you encounter while using the system?",
            "What improvements would you recommend for the student module?",
        ],
    },
    {
        "code": "B",
        "name": "FACULTY RESPONDENTS",
        "n": "3",
        "total": 26,
        "intro": (
            "This set covers the Faculty Module. Rate only the monitoring functions you used "
            "as a faculty adviser. Do not rate the student, administrator, CHED, or IT-expert items."
        ),
        "groups": [
            (
                "FUNCTIONAL SUITABILITY — FACULTY MODULE FUNCTIONS",
                [
                    "I can log in to the system using the username and password provided by the administrator.",
                    "My dashboard gives me an overview of the scholars I monitor and their early-warning alerts.",
                    "I can view the scholars who are flagged with an academic concern and see the GWA, percentage equivalent, risk level, and grade trace of each alert.",
                    "I can use Scan Simulated GPA to check the scholars' GPA from the simulated Registrar Information System against the 93% maintaining grade.",
                    "I can provide and record an intervention for an at-risk scholar, including the concern, the action taken, and the follow-up.",
                    "I can view the Approved Scholars List of scholars who have been approved.",
                ],
            ),
            (
                "RELIABILITY",
                [
                    "The alerts and grade records I see remain available and unchanged after I log in again.",
                    "A new scan updates the alert list consistently when grades in the simulated Registrar change.",
                    "The system handles missing or invalid grade records with a clear message instead of a wrong alert.",
                    "The interventions I send are saved after a page refresh or logout.",
                    "The system is available whenever I need to monitor scholars during the evaluation period.",
                ],
            ),
            (
                "USABILITY",
                [
                    "The early-warning pages are easy to learn with minimal training.",
                    "The GWA, percentage, risk level, and status labels are clear and easy to interpret.",
                    "My dashboard is organized and visually pleasant.",
                    "I can use the system through a standard web browser on the device available to me.",
                    "I can scan grades, review an alert, and send an intervention in a few steps.",
                ],
            ),
            (
                "PERFORMANCE EFFICIENCY",
                [
                    "The dashboard and alert pages respond quickly.",
                    "Scanning the simulated Registrar grades completes within a reasonable time.",
                    "The scholar list and alert history load without excessive waiting.",
                    "The system continues to work when several faculty members use it at the same time.",
                    "New early-warning alerts are generated and delivered promptly after a grade scan.",
                ],
            ),
            (
                "SECURITY",
                [
                    "The system requires valid login credentials and allows only authorized faculty to enter.",
                    "I can see only the scholars and records covered by my faculty account.",
                    "Scholars' grades, contact details, and intervention records are protected from unauthorized access.",
                    "The system handles scholar data in line with the Data Privacy Act of 2012 (RA 10173).",
                    "The system logs me out after a period of inactivity and prevents unauthorized changes to alerts and interventions.",
                ],
            ),
        ],
        "open": [
            "Which part of the faculty module (grade scanning, alert review, or intervention) was most useful to you? Why?",
            "What difficulties did you encounter while scanning grades or sending interventions?",
            "What improvements would you recommend for the faculty module?",
        ],
    },
    {
        "code": "C",
        "name": "ADMINISTRATOR AND CHED REVIEWER RESPONDENT",
        "n": "1",
        "total": 47,
        "intro": (
            "This set covers both the Administrator Module and the CHED Module. The same "
            "respondent answers both parts using the separate Administrator and CHED accounts. "
            "Rate only the functions you used in those two accounts."
        ),
        "groups": [
            (
                "FUNCTIONAL SUITABILITY — ADMINISTRATOR FUNCTIONS (PART 1 OF 2)",
                [
                    "I can log in to the administrator account with valid credentials.",
                    "My dashboard gives me an overview of applications, ranking results, and scholarship status.",
                    "I can view, edit, activate or deactivate, change the role of, and delete student and faculty accounts in User Management.",
                    "I can create login accounts for faculty members who will monitor the scholars.",
                    "I can create, edit, delete, and view scholarship programs.",
                    "I can receive submitted application records, view them by status and program, and open or delete the details of an application when necessary.",
                    "I can export application records for reporting or submission.",
                    "I can import a previous file of application records into the system.",
                    "I can import a previously approved list of applications into the system.",
                    "I can run the applicant ranking using the pre-trained Random Forest Classifier together with OCR of the proof of income.",
                    "I can view and export the ranking results generated by the system.",
                    "I can validate the CHED-approved scholars against the simulated Registrar Information System.",
                    "I can update application statuses, notify students, publish announcements, and view the automatic notification log.",
                    "I can view and export the supporting documents and academic records submitted by applicants, and delete an uploaded document when necessary.",
                    "I can view the proof of income uploaded by the applicant, whether the Income Tax Return or the Barangay Indigency, when verifying an application and reviewing the ranking results.",
                    "I can view the ranking analytics, including applicants covered, documents scanned, income detection rate, and declared-versus-OCR match rate.",
                    "I can view the list of early-warning alerts generated for students.",
                    "I can view the Approved Scholars List of scholars approved by CHED.",
                ],
            ),
            (
                "FUNCTIONAL SUITABILITY — CHED REVIEWER FUNCTIONS (PART 2 OF 2)",
                [
                    "I can log in to the CHED review portal with the assigned credentials.",
                    "My CHED dashboard gives me an overview of applications, ranking results, and approvals.",
                    "I can receive application records, check their completeness, and review the scholarship applications being assessed.",
                    "I can view the ranked list of applicants and the score breakdown produced by the Random Forest Classifier.",
                    "I can filter the ranked applicants and approve or reject selected applicants in bulk to form the final approved list.",
                    "I can view the proof of income submitted by the applicant when reviewing the ranking results.",
                    "I can view the list of applicants whose applications are Approved, Pending, or Not Approved.",
                    "I can export the ranked list of applicants for review and processing.",
                    "I can export the scholarship application records for review and processing.",
                ],
            ),
            (
                "RELIABILITY",
                [
                    "Application records, ranking results, approvals, and remarks remain saved and accurate after I log in again.",
                    "The ranking, approval, and validation lists update correctly after new applications are submitted or approved.",
                    "The system rejects invalid inputs and duplicate or conflicting approval actions with a clear message.",
                    "Announcements, notifications, and approval decisions are not lost after a page refresh or logout.",
                    "The system is available whenever I need to review, validate, or approve applications.",
                ],
            ),
            (
                "USABILITY",
                [
                    "The administrator and CHED menus, tables, and filters are easy to learn and use.",
                    "The status labels, ranking columns, and approval buttons are clear and easy to understand.",
                    "The dashboards are organized and visually pleasant.",
                    "I can use the system through a standard web browser on the device available to me.",
                    "I can find an applicant, review the record, and complete an approval in a few steps.",
                ],
            ),
            (
                "PERFORMANCE EFFICIENCY",
                [
                    "Pages respond quickly when I log in, open a record, or save a decision.",
                    "OCR reading and Random Forest ranking complete within a reasonable time.",
                    "Large application and ranking tables load and export without excessive waiting.",
                    "The system continues to work when several administrators or reviewers use it at the same time.",
                    "Notifications and early-warning alerts are generated and delivered promptly.",
                ],
            ),
            (
                "SECURITY",
                [
                    "The system requires valid login credentials and allows only authorized personnel to enter.",
                    "Role-based access separates Administrator and CHED functions and data.",
                    "Applicants' income, grades, and uploaded documents are protected from unauthorized access.",
                    "The system handles personal data in line with the Data Privacy Act of 2012 (RA 10173).",
                    "The system logs me out after a period of inactivity and prevents unauthorized changes to approvals and records.",
                ],
            ),
        ],
        "open": [
            "Which part of the administrator or CHED module (application review, ranking, validation, or approval) was most useful to you? Why?",
            "What difficulties did you encounter while ranking, validating, approving, or exporting records?",
            "What improvements would you recommend for the administrator and CHED modules?",
        ],
    },
    {
        "code": "D",
        "name": "IT EXPERT RESPONDENTS",
        "n": "3",
        "total": 33,
        "intro": (
            "This set covers the core system functions, the four user modules, the dashboards, "
            "and the system design. Rate only as an external technical validator who did not "
            "develop the system."
        ),
        "groups": [
            (
                "FUNCTIONAL SUITABILITY — CORE SYSTEM FUNCTIONS (PART 1 OF 2)",
                [
                    "The Random Forest Classifier ranks scholarship applicants according to financial need using the pre-trained model and income-derived features.",
                    "The system integrates with the simulated Registrar Information System to retrieve student and grade records.",
                    "The system validates that an applicant is a registered and enrolled student using the simulated Registrar data.",
                    "The OCR module reads the Income Tax Return or Barangay Indigency to verify the printed name and income against the applicant's declared information.",
                    "The system generates early-warning alerts when a scholar's grade falls below the 93% maintaining grade.",
                ],
            ),
            (
                "FUNCTIONAL SUITABILITY — USER MODULES, DASHBOARDS, AND SYSTEM DESIGN (PART 2 OF 2)",
                [
                    "The Student Module provides registration, login, program browsing, application submission and editing, profile and document management, status tracking, notifications, and early-warning alerts.",
                    "The Faculty Module provides grade scanning, alert review, intervention recording, and viewing of approved scholars.",
                    "The Administrator Module provides user, program, application, document, ranking, validation, announcement, notification, and early-warning management.",
                    "The CHED Module provides application review, ranking review, bulk approval or rejection, approval-list viewing, and export of ranked applicants and application records.",
                    "The Student dashboard presents the information and actions needed by a student applicant.",
                    "The Faculty dashboard presents the information and actions needed by a faculty adviser.",
                    "The Administrator and CHED dashboards present the information and actions needed for review, ranking, validation, and approval.",
                    "The three-tier design (Next.js/React front end, App Router route handlers with a Python/scikit-learn ML pipeline, and Supabase/PostgreSQL) clearly separates the presentation, application, and data layers and correctly links students, applications, documents, rankings, approvals, alerts, and notifications.",
                ],
            ),
            (
                "RELIABILITY",
                [
                    "The system produces consistent results when the same operation is repeated.",
                    "The system is available and accessible whenever scholarship transactions are performed.",
                    "The system recovers from OCR, API, or database errors without losing submitted data.",
                    "Application records, rankings, alerts, and approvals remain accurate and up to date.",
                    "The system handles invalid inputs and missing documents gracefully with meaningful messages.",
                ],
            ),
            (
                "USABILITY",
                [
                    "The system is easy to learn and can be used by students, faculty, administrators, and CHED reviewers with minimal training.",
                    "The menus, labels, instructions, and error messages are clear and easy to understand.",
                    "The layout and design of the dashboards are organized and visually pleasant.",
                    "The system runs in a standard web browser on the target devices without special setup.",
                    "Users can complete their tasks in a few steps.",
                ],
            ),
            (
                "PERFORMANCE EFFICIENCY",
                [
                    "The system responds quickly to login, form submission, and record viewing.",
                    "OCR and Random Forest ranking complete within an acceptable processing time for 25 applications.",
                    "Pages and reports load without excessive waiting even during peak usage.",
                    "The system handles multiple users working at the same time.",
                    "Early-warning alerts and notifications are generated and delivered in a timely manner.",
                ],
            ),
            (
                "SECURITY",
                [
                    "The system requires valid credentials and allows access only to authorized users.",
                    "Role-based access control is enforced so that each role sees only its permitted data and functions.",
                    "Sensitive data such as grades, ITR or income, uploaded documents, and service-role credentials are protected.",
                    "The system follows the Data Privacy Act of 2012 (RA 10173).",
                    "The system logs out inactive users and prevents unauthorized modification of records.",
                ],
            ),
        ],
        "open": [
            "Which part of the system (architecture, OCR and ranking pipeline, early-warning engine, or security design) was strongest? Why?",
            "What technical risks or weaknesses did you observe?",
            "What improvements would you recommend for maintainability, compatibility, or security?",
        ],
    },
]

# Assign continuous item numbers (A1..A29, B1..B26, C1..C47, D1..D33)
for _set in SETS:
    _n = 0
    for _group_title, _items in _set["groups"]:
        _numbered = []
        for _text in _items:
            _n += 1
            _numbered.append((f"{_set['code']}{_n}", _text))
        _set.setdefault("numbered_groups", []).append((_group_title, _numbered))

# ---------------------------------------------------------------------------
# DOCX helpers
# ---------------------------------------------------------------------------


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_margins(cell, top=40, start=70, bottom=40, end=70):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for tag, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{tag}"))
        if node is None:
            node = OxmlElement(f"w:{tag}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color=BORDER, size=4):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), str(size))
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)
        borders.append(element)
    tbl_pr.append(borders)


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def prevent_row_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    cant_split.set(qn("w:val"), "true")
    tr_pr.append(cant_split)


def set_col_widths(table, widths):
    table.autofit = False
    total = sum(widths, Inches(0))
    for row in table.rows:
        # Merged group-header rows hold one w:tc with a gridSpan across all
        # columns; give that cell the full table width, not the last column's.
        if len(row._tr.tc_lst) == 1:
            row.cells[0].width = total
        else:
            for cell, width in zip(row.cells, widths):
                cell.width = width


def style_run(run, size=11, bold=False, italic=False, color=None, name="Times New Roman"):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def add_text(paragraph, text, size=11, bold=False, italic=False, color=None):
    run = paragraph.add_run(text)
    style_run(run, size=size, bold=bold, italic=italic, color=color)
    return run


def add_field(paragraph, field_name, size=8, color=GREY):
    run = paragraph.add_run()
    style_run(run, size=size, color=color)
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = field_name
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr)
    run._r.append(fld_end)


def add_bottom_border(paragraph, color="9A9A9A", size=6, space=2):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(size))
    bottom.set(qn("w:space"), str(space))
    bottom.set(qn("w:color"), color)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def add_heading(doc, text, size=13, color=MAROON, space_before=12, space_after=6, align=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.keep_with_next = True
    if align is not None:
        p.alignment = align
    add_text(p, text, size=size, bold=True, color=color)
    return p


def add_body(doc, text, size=10.5, italic=False, space_after=5, align=WD_ALIGN_PARAGRAPH.JUSTIFY, color=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.12
    p.alignment = align
    add_text(p, text, size=size, italic=italic, color=color)
    return p


def add_answer_lines(doc, count=4):
    for _ in range(count):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(12)
        p.paragraph_format.line_spacing = 1.0
        add_bottom_border(p, color="A6A6A6", size=5, space=1)


def setup_document():
    doc = Document()
    section = doc.sections[0]
    # Match the paper's A4 layout and 1-inch margins.
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)
    section.top_margin = Inches(1.0)
    section.bottom_margin = Inches(1.0)
    section.header_distance = Inches(0.5)
    section.footer_distance = Inches(0.5)
    section.different_first_page_header_footer = True

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    normal.font.size = Pt(11)
    normal.paragraph_format.space_after = Pt(4)

    # Header (not on the cover page)
    header_p = section.header.paragraphs[0]
    header_p.paragraph_format.tab_stops.add_tab_stop(Inches(6.27), WD_TAB_ALIGNMENT.RIGHT)
    add_text(header_p, "Appendix B — Role-Specific Survey Questionnaire", size=8, color=GREY)
    add_text(header_p, "\tISO/IEC 25010 Software Product Quality Model", size=8, color=GREY)
    add_bottom_border(header_p, color="BFBFBF", size=4, space=1)

    # Footer with page numbers
    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(footer_p, "Page ", size=8, color=GREY)
    add_field(footer_p, "PAGE")
    add_text(footer_p, " of ", size=8, color=GREY)
    add_field(footer_p, "NUMPAGES")

    return doc


def add_cover(doc):
    for _ in range(3):
        doc.add_paragraph()

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(p, "ST. PETER'S COLLEGE", size=13, bold=True, color=MAROON)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(p, "Iligan City", size=10, color=GREY)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(24)
    add_bottom_border(p, color=MAROON, size=12, space=1)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(p, "APPENDIX B", size=11, bold=True, color=GREY)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(18)
    p.paragraph_format.space_after = Pt(12)
    add_text(
        p,
        "SURVEY QUESTIONNAIRE ON THE SOFTWARE QUALITY OF THE "
        "INTELLIGENT SCHOLARSHIP APPLICATION, RANKING, AND "
        "EARLY-WARNING MONITORING SYSTEM",
        size=17,
        bold=True,
        color=MAROON,
    )

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(6)
    add_text(
        p,
        "Role-Specific Instrument Based on the ISO/IEC 25010 Software Product Quality Model",
        size=11.5,
        bold=True,
    )

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(36)
    add_text(
        p,
        "Set A: Students  ·  Set B: Faculty  ·  Set C: Administrator and CHED Reviewer  ·  Set D: IT Experts",
        size=9.5,
        italic=True,
        color=GREY,
    )

    table = doc.add_table(rows=5, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table, color="D0D0D0", size=4)
    labels = [
        ("Respondent group", "Student applicant / Faculty adviser / Administrator and CHED reviewer / IT expert"),
        ("Number of items", "29 (Set A)  ·  26 (Set B)  ·  47 (Set C)  ·  33 (Set D)"),
        ("Response scale", "5 = Strongly Agree  ·  4 = Agree  ·  3 = Neutral  ·  2 = Disagree  ·  1 = Strongly Disagree"),
        ("Estimated time", "20–40 minutes, depending on the set"),
        ("Version", "Version 1.0  ·  December 2026"),
    ]
    for i, (label, value) in enumerate(labels):
        c0, c1 = table.rows[i].cells
        c0.width = Inches(1.2)
        c1.width = Inches(5.07)
        set_cell_shading(c0, LIGHT_MAROON)
        set_cell_margins(c0, top=70, bottom=70, start=90, end=90)
        set_cell_margins(c1, top=70, bottom=70, start=90, end=90)
        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_after = Pt(0)
        add_text(p0, label, size=9, bold=True, color=MAROON)
        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        add_text(p1, value, size=9)

    doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(
        p,
        "This questionnaire is for academic evaluation only. Participation is voluntary, "
        "and all responses are confidential and reported in aggregate form.",
        size=8.5,
        italic=True,
        color=GREY,
    )


def add_intro(doc):
    doc.add_page_break()
    add_heading(doc, "INTRODUCTION", size=14, space_before=0)
    add_body(
        doc,
        "Good day! This questionnaire is part of an academic study that evaluates the quality of the "
        "Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System of St. Peter's "
        "College, Iligan City. The system consolidates scholarship application, machine-learning ranking, "
        "CHED review, and early-warning monitoring in one web-based portal.",
    )
    add_body(
        doc,
        "Your responses will help the researchers determine whether the system meets the ISO/IEC 25010 "
        "software product quality characteristics: Functional Suitability, Reliability, Usability, "
        "Performance Efficiency, and Security. The results will be used only for academic purposes and "
        "will not affect your scholarship, grades, or employment.",
    )
    add_body(
        doc,
        "Participation is voluntary. You may stop at any time without penalty. Your name will not be "
        "recorded; a respondent code will be used instead, and all answers will be reported in aggregate "
        "form. Personal data will be handled in accordance with the Data Privacy Act of 2012 (RA 10173).",
    )

    add_heading(doc, "INSTRUCTIONS", size=12, space_before=10)
    instructions = [
        "Answer Part I (Demographic Profile).",
        "Answer only the set assigned to your role: Set A for students, Set B for faculty, Set C for the administrator and CHED reviewer, and Set D for IT experts.",
        "Read each statement carefully and tick one box that best represents your experience with the system.",
        "Base your rating on your actual use of the system during the evaluation period, not on what you think the system should do.",
        "Answer every item in your set; the statements are worded for functions that your role actually used.",
        "Answer the open-ended questions at the end of your set in the space provided.",
    ]
    for i, text in enumerate(instructions, 1):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        p.paragraph_format.space_after = Pt(4)
        add_text(p, f"{i}.  ", size=10.5, bold=True)
        add_text(p, text, size=10.5)

    add_heading(doc, "RESPONSE SCALE", size=12, space_before=12)
    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    headers = ["Scale", "Verbal Interpretation", "Meaning"]
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, MAROON)
        set_cell_margins(cell, top=60, bottom=60)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        add_text(p, header, size=9, bold=True, color="FFFFFF")

    for value, label, meaning in SCALE:
        row = table.add_row()
        vals = [value, label, meaning]
        for i, val in enumerate(vals):
            cell = row.cells[i]
            set_cell_margins(cell, top=45, bottom=45)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            if i == 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_text(p, val, size=9, bold=(i == 1))
        prevent_row_split(row)

    set_col_widths(table, [Inches(0.55), Inches(1.35), Inches(4.37)])

    add_heading(doc, "INFORMED CONSENT", size=12, space_before=14)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    add_text(
        p,
        "I have read and understood the information above. I voluntarily agree to participate in this "
        "system evaluation and allow the researchers to use my responses in aggregate form for academic purposes.",
        size=10.5,
    )
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6)
    add_text(p, "□ Yes, I agree to participate.        □ No, I do not agree.", size=10.5, bold=True)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    add_text(p, "Signature: ______________________________          Date: ____________________", size=10.5)


def add_part_one(doc):
    doc.add_page_break()
    add_heading(doc, "PART I. DEMOGRAPHIC PROFILE", size=14, space_before=0)
    add_body(
        doc,
        "Instructions: Fill in the blank or tick the box that applies to you. Answer the common items "
        "and only the block for your role.",
        size=10,
        italic=True,
    )

    def block(title, rows):
        add_heading(doc, title, size=11, space_before=10, space_after=4)
        for label, answer in rows:
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.15)
            p.paragraph_format.space_after = Pt(7)
            p.paragraph_format.line_spacing = 1.1
            add_text(p, f"{label}: ", size=10.5, bold=True)
            add_text(p, answer, size=10.5)

    block("Common Information", COMMON_DEMOGRAPHICS)
    for title, rows in ROLE_DEMOGRAPHICS:
        block(title, rows)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    add_text(
        p,
        "The researcher will verify that the respondent used the system and belongs to the intended "
        "respondent group before the responses are included in the analysis.",
        size=9.5,
        italic=True,
        color=GREY,
    )


def add_likert_table(doc, set_data):
    table = doc.add_table(rows=1, cols=7)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)

    headers = ["Item No.", "Statement", "5\n(SA)", "4\n(A)", "3\n(N)", "2\n(D)", "1\n(SD)"]
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, MAROON)
        set_cell_margins(cell, top=55, bottom=55, start=45, end=45)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i != 1 else WD_ALIGN_PARAGRAPH.LEFT
        for j, line in enumerate(header.split("\n")):
            run = p.add_run(line)
            style_run(run, size=8, bold=True, color="FFFFFF")
            if j == 0 and "\n" in header:
                run.add_break()
    set_repeat_table_header(table.rows[0])
    prevent_row_split(table.rows[0])

    for group_title, numbered in set_data["numbered_groups"]:
        group_row = table.add_row()
        merged = group_row.cells[0].merge(group_row.cells[-1])
        set_cell_shading(merged, LIGHT_MAROON)
        set_cell_margins(merged, top=60, bottom=60, start=70, end=70)
        p = merged.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.keep_with_next = True
        add_text(p, f"{group_title}  ({len(numbered)} items)", size=8.5, bold=True, color=MAROON)
        prevent_row_split(group_row)

        for item_id, text in numbered:
            row = table.add_row()
            cells = row.cells
            for i, cell in enumerate(cells):
                set_cell_margins(cell, top=45, bottom=45, start=55, end=45)
                cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.0
                if i == 0:
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    add_text(p, item_id, size=8.5, bold=True, color=MAROON)
                elif i == 1:
                    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                    add_text(p, text, size=9)
                else:
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    add_text(p, "", size=9)
            prevent_row_split(row)

    set_col_widths(
        table,
        [Inches(0.5), Inches(3.77), Inches(0.4), Inches(0.4), Inches(0.4), Inches(0.4), Inches(0.4)],
    )
    return table


def add_set(doc, set_data):
    doc.add_page_break()
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    add_text(p, f"SET {set_data['code']}", size=11, bold=True, color=GREY)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    add_text(p, set_data["name"], size=15, bold=True, color=MAROON)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(8)
    add_text(
        p,
        f"Part II. Software Quality Assessment  ·  {set_data['total']} items  ·  n = {set_data['n']}",
        size=10,
        bold=True,
        color=GREY,
    )
    add_body(doc, set_data["intro"], size=9.5, italic=True, space_after=4)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    add_text(
        p,
        "Scale: 5 = Strongly Agree  ·  4 = Agree  ·  3 = Neutral  ·  2 = Disagree  ·  1 = Strongly Disagree",
        size=8.5,
        color=GREY,
    )

    add_likert_table(doc, set_data)

    add_heading(doc, "PART III. OPEN-ENDED QUESTIONS", size=11.5, space_before=14, space_after=6)
    add_body(
        doc,
        "Answer briefly in the space provided. You may write in English, Filipino, or Cebuano.",
        size=9.5,
        italic=True,
        space_after=8,
    )
    for i, question in enumerate(set_data["open"], 1):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        add_text(p, f"{i}. ", size=10.5, bold=True)
        add_text(p, question, size=10.5)
        add_answer_lines(doc, 4)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(p, "— End of Set " + set_data["code"] + " —", size=9, italic=True, color=GREY)


def add_researcher_annex(doc):
    doc.add_page_break()
    add_heading(doc, "RESEARCHER'S ANNEX", size=14, space_before=0)
    add_body(
        doc,
        "This annex is not part of the respondent's copy. It documents how the instrument "
        "operationalizes Sections 1.3, 3.5, 3.6, and 3.8 of the study.",
        size=9.5,
        italic=True,
        color=GREY,
    )

    add_heading(doc, "A. Item Distribution and Respondent Basis", size=11.5, space_before=8)
    rows = [
        ("Set A", "Student applicants", "25", "9", "5", "5", "5", "5", "29"),
        ("Set B", "Faculty advisers", "3", "6", "5", "5", "5", "5", "26"),
        ("Set C", "Administrator and CHED reviewer", "1", "18 + 9", "5", "5", "5", "5", "47"),
        ("Set D", "External IT experts", "3", "5 + 8", "5", "5", "5", "5", "33"),
        ("Total", "Four role-specific sets", "32", "55", "20", "20", "20", "20", "135"),
    ]
    table = doc.add_table(rows=1, cols=9)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    headers = ["Set", "Respondent group", "n", "FS", "R", "U", "PE", "S", "Total"]
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, MAROON)
        set_cell_margins(cell, top=50, bottom=50)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        add_text(p, header, size=8.5, bold=True, color="FFFFFF")
    set_repeat_table_header(table.rows[0])
    for row_data in rows:
        row = table.add_row()
        for i, value in enumerate(row_data):
            cell = row.cells[i]
            set_cell_margins(cell, top=40, bottom=40)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if i == 1 else WD_ALIGN_PARAGRAPH.CENTER
            add_text(p, value, size=8.5, bold=(row_data[0] == "Total"))
        prevent_row_split(row)
    set_col_widths(
        table,
        [Inches(0.45), Inches(2.57), Inches(0.35), Inches(0.7), Inches(0.4), Inches(0.4), Inches(0.45), Inches(0.4), Inches(0.55)],
    )
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    add_text(p, "FS = Functional Suitability; R = Reliability; U = Usability; PE = Performance Efficiency; S = Security.", size=8, italic=True, color=GREY)

    add_heading(doc, "B. Coverage of the System Framework (Section 1.3)", size=11.5, space_before=10)
    coverage = [
        ("A", "Student Module", "Register/Login, Dashboard, View Scholarships, Submit Application, Edit Application, Profile and Documents, Track Status, Early-Warning Alert, Notifications", "9"),
        ("B", "Faculty Module", "Login, Dashboard, Early Warning Alerts Detection, Scan Simulated GPA, Send Intervention, Approved Scholars List", "6"),
        ("C", "Administrator Module", "Login, Dashboard, Manage Users, Create Faculty Accounts, Manage Programs, View Applications, Export Applications, Import Applications, Import CHED-Approved List, Run Ranking, View/Export Ranking, Validate Approved Scholars, Notify and Update Status, View/Export Documents, View Income Proof, View Run Log and Analytics, View Alerts, View Approved Scholars", "18"),
        ("C", "CHED Module", "Login, Dashboard, Receive Application Data, View Ranked Applicants, Filter and Approve/Reject Ranked Applicants, View Income Proof, View Approved/Pending/Not Approved List, Export Ranked Applicants, Export Applicants List", "9"),
        ("D", "Core Functions", "Random Forest ranking, simulated Registrar integration, enrollment validation, OCR name and income verification, early-warning alert generation", "5"),
        ("D", "Modules, Dashboards, Design", "Student, Faculty, Administrator, and CHED modules; student, faculty, and administrator/CHED dashboards; three-tier architecture and database design", "8"),
    ]
    table = doc.add_table(rows=1, cols=4)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    headers = ["Set", "Module or Block", "Functions Covered by the Items", "Items"]
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, MAROON)
        set_cell_margins(cell, top=50, bottom=50)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        add_text(p, header, size=8.5, bold=True, color="FFFFFF")
    set_repeat_table_header(table.rows[0])
    for row_data in coverage:
        row = table.add_row()
        for i, value in enumerate(row_data):
            cell = row.cells[i]
            set_cell_margins(cell, top=40, bottom=40)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i in (0, 3) else WD_ALIGN_PARAGRAPH.LEFT
            add_text(p, value, size=8)
        prevent_row_split(row)
    set_col_widths(table, [Inches(0.4), Inches(1.25), Inches(4.17), Inches(0.45)])

    add_heading(doc, "C. Scoring and Interpretation (Section 3.8)", size=11.5, space_before=10)
    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    headers = ["Scale Range", "Verbal Interpretation", "Description"]
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, MAROON)
        set_cell_margins(cell, top=50, bottom=50)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        add_text(p, header, size=8.5, bold=True, color="FFFFFF")
    scoring = [
        ("4.21 – 5.00", "Strongly Agree / Excellent", "The system satisfies the criterion and demonstrates excellent performance."),
        ("3.41 – 4.20", "Agree / Very Satisfactory", "The system satisfies the criterion with very satisfactory performance."),
        ("2.61 – 3.40", "Neutral / Satisfactory", "Respondents are moderately satisfied or undecided regarding the system's performance."),
        ("1.81 – 2.60", "Disagree / Fair", "The system does not satisfactorily satisfy the criterion."),
        ("1.00 – 1.80", "Strongly Disagree / Poor", "The system does not satisfy the criterion at all."),
    ]
    for row_data in scoring:
        row = table.add_row()
        for i, value in enumerate(row_data):
            cell = row.cells[i]
            set_cell_margins(cell, top=40, bottom=40)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i == 0 else WD_ALIGN_PARAGRAPH.LEFT
            add_text(p, value, size=8.5)
        prevent_row_split(row)
    set_col_widths(table, [Inches(0.95), Inches(1.45), Inches(3.87)])

    add_heading(doc, "D. Administration and Reporting Notes", size=11.5, space_before=10)
    notes = [
        "The administrator and the simulated CHED reviewer are the same respondent but use separate accounts, as stated in Sections 3.3 and 3.5. Set C therefore contains 18 administrator items and 9 CHED items.",
        "Each role answers only its own set. The instrument does not use an N/A option because every item is worded for functions that the respondent group actually used.",
        "Report the mean and standard deviation per characteristic and per role first. Do not pool student responses with administrator, faculty, CHED, or IT-expert responses for Functional Suitability.",
        "Compute Cronbach's alpha only on the items answered by the same role. The small faculty (n = 3) and IT-expert (n = 3) groups must be reported with their actual valid n.",
        "The 5-point scale and the interpretation ranges in Part C follow Section 3.8 and Table 23.",
        "The open-ended responses in Part III are analyzed thematically and reported separately from the Likert means.",
    ]
    for i, note in enumerate(notes, 1):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        p.paragraph_format.space_after = Pt(4)
        add_text(p, f"{i}.  ", size=9.5, bold=True)
        add_text(p, note, size=9.5)


# ---------------------------------------------------------------------------
# Markdown output
# ---------------------------------------------------------------------------


def build_markdown():
    lines = []
    lines.append("# Appendix B — Role-Specific Survey Questionnaire")
    lines.append("")
    lines.append("**Status:** Final instrument for the revised paper (four role-specific sets).")
    lines.append("")
    lines.append("This is the complete questionnaire described in Chapter 3, Sections 3.5 and 3.6. "
                 "It is generated from `docs/scripts/generate_survey_questionnaire.py`; edit the script, "
                 "not the generated DOCX or this Markdown file.")
    lines.append("")
    lines.append("## Instrument at a glance")
    lines.append("")
    lines.append("| Set | Respondent group | Respondents (n) | Functional Suitability | Reliability | Usability | Performance Efficiency | Security | Total |")
    lines.append("|---|---|---:|---:|---:|---:|---:|---:|---:|")
    lines.append("| A | Student applicants | 25 | 9 | 5 | 5 | 5 | 5 | 29 |")
    lines.append("| B | Faculty advisers | 3 | 6 | 5 | 5 | 5 | 5 | 26 |")
    lines.append("| C | Administrator and CHED reviewer | 1 | 18 + 9 | 5 | 5 | 5 | 5 | 47 |")
    lines.append("| D | External IT experts | 3 | 5 + 8 | 5 | 5 | 5 | 5 | 33 |")
    lines.append("| **Total** | **Four role-specific sets** | **32** | **55** | **20** | **20** | **20** | **20** | **135** |")
    lines.append("")
    lines.append("Response scale: **5 = Strongly Agree · 4 = Agree · 3 = Neutral · 2 = Disagree · "
                 "1 = Strongly Disagree**. Each respondent answers only the set for their role.")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## Part I. Demographic Profile")
    lines.append("")
    lines.append("### Common information")
    lines.append("")
    for label, answer in COMMON_DEMOGRAPHICS:
        lines.append(f"- **{label}:** {answer}")
    lines.append("")
    for title, rows in ROLE_DEMOGRAPHICS:
        lines.append(f"### {title}")
        lines.append("")
        for label, answer in rows:
            lines.append(f"- **{label}:** {answer}")
        lines.append("")
    lines.append("---")
    lines.append("")

    for set_data in SETS:
        lines.append(f"## Set {set_data['code']} — {set_data['name'].title()} (n = {set_data['n']})")
        lines.append("")
        lines.append(f"**Part II. Software Quality Assessment — {set_data['total']} items**")
        lines.append("")
        lines.append(set_data["intro"])
        lines.append("")
        for group_title, numbered in set_data["numbered_groups"]:
            lines.append(f"### {group_title} ({len(numbered)} items)")
            lines.append("")
            lines.append("| No. | Statement | 5 | 4 | 3 | 2 | 1 |")
            lines.append("|---|---|:-:|:-:|:-:|:-:|:-:|")
            for item_id, text in numbered:
                lines.append(f"| {item_id} | {text} |  |  |  |  |  |")
            lines.append("")
        lines.append("### Part III. Open-Ended Questions")
        lines.append("")
        for i, question in enumerate(set_data["open"], 1):
            lines.append(f"{i}. {question}")
            lines.append("")
            lines.append("   ____________________________________________________________________________________")
            lines.append("")
            lines.append("   ____________________________________________________________________________________")
            lines.append("")
        lines.append("---")
        lines.append("")

    lines.append("## Researcher's Annex")
    lines.append("")
    lines.append("### A. Item distribution and respondent basis")
    lines.append("")
    lines.append("| Set | Respondent group | n | FS | R | U | PE | S | Total |")
    lines.append("|---|---|---:|---:|---:|---:|---:|---:|---:|")
    lines.append("| A | Student applicants | 25 | 9 | 5 | 5 | 5 | 5 | 29 |")
    lines.append("| B | Faculty advisers | 3 | 6 | 5 | 5 | 5 | 5 | 26 |")
    lines.append("| C | Administrator and CHED reviewer | 1 | 18 + 9 | 5 | 5 | 5 | 5 | 47 |")
    lines.append("| D | External IT experts | 3 | 5 + 8 | 5 | 5 | 5 | 5 | 33 |")
    lines.append("| **Total** | **Four role-specific sets** | **32** | **55** | **20** | **20** | **20** | **20** | **135** |")
    lines.append("")
    lines.append("### B. Coverage of the System Framework (Section 1.3)")
    lines.append("")
    lines.append("| Set | Module or block | Functions covered by the items | Items |")
    lines.append("|---|---|---|---:|")
    lines.append("| A | Student Module | Register/Login, Dashboard, View Scholarships, Submit Application, Edit Application, Profile and Documents, Track Status, Early-Warning Alert, Notifications | 9 |")
    lines.append("| B | Faculty Module | Login, Dashboard, Early Warning Alerts Detection, Scan Simulated GPA, Send Intervention, Approved Scholars List | 6 |")
    lines.append("| C | Administrator Module | Login, Dashboard, Manage Users, Create Faculty Accounts, Manage Programs, View Applications, Export Applications, Import Applications, Import CHED-Approved List, Run Ranking, View/Export Ranking, Validate Approved Scholars, Notify and Update Status, View/Export Documents, View Income Proof, View Run Log and Analytics, View Alerts, View Approved Scholars | 18 |")
    lines.append("| C | CHED Module | Login, Dashboard, Receive Application Data, View Ranked Applicants, Filter and Approve/Reject Ranked Applicants, View Income Proof, View Approved/Pending/Not Approved List, Export Ranked Applicants, Export Applicants List | 9 |")
    lines.append("| D | Core functions | Random Forest ranking, simulated Registrar integration, enrollment validation, OCR name and income verification, early-warning alert generation | 5 |")
    lines.append("| D | Modules, dashboards, design | Student, Faculty, Administrator, and CHED modules; student, faculty, and administrator/CHED dashboards; three-tier architecture and database design | 8 |")
    lines.append("")
    lines.append("### C. Scoring and interpretation (Section 3.8)")
    lines.append("")
    lines.append("| Scale range | Verbal interpretation | Description |")
    lines.append("|---|---|---|")
    lines.append("| 4.21 – 5.00 | Strongly Agree / Excellent | The system satisfies the criterion and demonstrates excellent performance. |")
    lines.append("| 3.41 – 4.20 | Agree / Very Satisfactory | The system satisfies the criterion with very satisfactory performance. |")
    lines.append("| 2.61 – 3.40 | Neutral / Satisfactory | Respondents are moderately satisfied or undecided regarding the system's performance. |")
    lines.append("| 1.81 – 2.60 | Disagree / Fair | The system does not satisfactorily satisfy the criterion. |")
    lines.append("| 1.00 – 1.80 | Strongly Disagree / Poor | The system does not satisfy the criterion at all. |")
    lines.append("")
    lines.append("### D. Administration and reporting notes")
    lines.append("")
    lines.append("1. The administrator and the simulated CHED reviewer are the same respondent but use separate accounts, as stated in Sections 3.3 and 3.5. Set C contains 18 administrator items and 9 CHED items.")
    lines.append("2. Each role answers only its own set. There is no N/A option because every item is worded for functions the respondent group actually used.")
    lines.append("3. Report the mean and standard deviation per characteristic and per role first. Do not pool student responses with administrator, faculty, CHED, or IT-expert responses for Functional Suitability.")
    lines.append("4. Compute Cronbach's alpha only on items answered by the same role. Report the actual valid n for the faculty (n = 3) and IT-expert (n = 3) groups.")
    lines.append("5. The 5-point scale and interpretation ranges follow Section 3.8 and Table 23.")
    lines.append("6. Analyze the Part III open-ended responses thematically and report them separately from the Likert means.")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## Consistency note")
    lines.append("")
    lines.append("This instrument follows Chapter 3 (Sections 3.3–3.6): **32 unique respondents** "
                 "(25 students + 3 faculty + 3 IT experts + 1 administrator/CHED reviewer) and "
                 "**29 / 26 / 47 / 33 items**. Chapter 4 Tables 28–30 still report the older "
                 "25-respondent / 21-student distribution; those tables should be aligned with "
                 "Chapter 3 before final submission.")
    lines.append("")
    return "\n".join(lines)


def main():
    # Guard the counts promised in Chapter 3, Sections 3.5 and 3.6.
    fs_total = sum(
        len(items)
        for set_data in SETS
        for title, items in set_data["groups"]
        if title.startswith("FUNCTIONAL SUITABILITY")
    )
    grand_total = sum(set_data["total"] for set_data in SETS)
    for set_data in SETS:
        actual = sum(len(items) for _, items in set_data["groups"])
        if actual != set_data["total"]:
            raise ValueError(
                f"Set {set_data['code']} declares {set_data['total']} items but has {actual}."
            )
    if fs_total != 55 or grand_total != 135:
        raise ValueError(
            f"Expected 55 FS items and 135 total items, got {fs_total} and {grand_total}."
        )

    doc = setup_document()
    add_cover(doc)
    add_intro(doc)
    add_part_one(doc)
    for set_data in SETS:
        add_set(doc, set_data)
    add_researcher_annex(doc)

    OUT_DOCX.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT_DOCX)
    OUT_MD.write_text(build_markdown(), encoding="utf-8")

    total_items = sum(s["total"] for s in SETS)
    print(f"Wrote {OUT_DOCX}")
    print(f"Wrote {OUT_MD}")
    print(f"Sets: {len(SETS)} | Total Likert items: {total_items}")


if __name__ == "__main__":
    main()
