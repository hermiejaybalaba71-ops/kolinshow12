# -*- coding: utf-8 -*-
"""Generate plain, black-and-white, role-specific survey forms.

Outputs:
  docs/survey_forms/Student_Survey_Questionnaire_PLAIN.docx
  docs/survey_forms/Faculty_Survey_Questionnaire_PLAIN.docx
  docs/survey_forms/Administrator_Survey_Questionnaire_PLAIN.docx
  docs/survey_forms/CHED_Reviewer_Survey_Questionnaire_PLAIN.docx
  docs/survey_forms/IT_Expert_Survey_Questionnaire_PLAIN.docx
  docs/survey_forms/All_Roles_Survey_Questionnaire_PLAIN.docx

No color, no shading, no decorative cover. A4, 1-inch margins.
"""

import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from generate_survey_questionnaire import (  # noqa: E402
    COMMON_DEMOGRAPHICS,
    ROLE_DEMOGRAPHICS,
    SCALE,
    SETS,
)

ROOT = HERE.parents[1]
OUT_DIR = ROOT / "docs" / "survey_forms"

BLACK = "000000"


def clean_common_demographics():
    # The role is already stated on the form; drop the "Role (check one)" line.
    return [(label, answer) for label, answer in COMMON_DEMOGRAPHICS if label != "Role (check one)"]


def renumber(groups, prefix):
    numbered = []
    n = 0
    for title, items in groups:
        rows = []
        for text in items:
            n += 1
            rows.append((f"{prefix}{n}", text))
        numbered.append((title, rows))
    return numbered


def admin_groups():
    source = SETS[2]["groups"]
    first_title = "FUNCTIONAL SUITABILITY — ADMINISTRATOR FUNCTIONS"
    return [(first_title, source[0][1])] + list(source[2:])


def ched_groups():
    source = SETS[2]["groups"]
    first_title = "FUNCTIONAL SUITABILITY — CHED REVIEWER FUNCTIONS"
    return [(first_title, source[1][1])] + list(source[2:])


ADMIN_DEMO = [
    ("Position or designation", "________________________________________________"),
    ("Office or unit", "________________________________________________"),
    ("Account used during the evaluation", "□ Administrator account"),
    ("Years in scholarship or student affairs work", "□ Less than 1    □ 1–3    □ 4–6    □ 7–10    □ More than 10"),
]

CHED_DEMO = [
    ("Position or designation", "________________________________________________"),
    ("Office or unit", "________________________________________________"),
    ("Account used during the evaluation", "□ CHED Reviewer account"),
    ("Years in scholarship or student affairs work", "□ Less than 1    □ 1–3    □ 4–6    □ 7–10    □ More than 10"),
]

ROLES = [
    {
        "key": "student",
        "title": "STUDENT",
        "file": "Student_Survey_Questionnaire_PLAIN.docx",
        "prefix": "S",
        "groups": SETS[0]["groups"],
        "open": SETS[0]["open"],
        "demo": ROLE_DEMOGRAPHICS[0][1],
        "intro": (
            "This questionnaire is for student respondents only. It covers the Student Module: "
            "registration and login, dashboard, scholarship browsing, application submission and "
            "editing, profile and documents, status tracking, early-warning alerts, and notifications."
        ),
    },
    {
        "key": "faculty",
        "title": "FACULTY",
        "file": "Faculty_Survey_Questionnaire_PLAIN.docx",
        "prefix": "F",
        "groups": SETS[1]["groups"],
        "open": SETS[1]["open"],
        "demo": ROLE_DEMOGRAPHICS[1][1],
        "intro": (
            "This questionnaire is for faculty respondents only. It covers the Faculty Module: "
            "login, dashboard, early-warning alerts, Scan Simulated GPA, Send Intervention, and the "
            "Approved Scholars List."
        ),
    },
    {
        "key": "admin",
        "title": "ADMINISTRATOR",
        "file": "Administrator_Survey_Questionnaire_PLAIN.docx",
        "prefix": "AD",
        "groups": admin_groups(),
        "open": SETS[2]["open"],
        "demo": ADMIN_DEMO,
        "intro": (
            "This questionnaire is for administrator respondents only. It covers the Administrator "
            "Module: user and faculty account management, scholarship programs, applications, "
            "documents, income proof, ranking, validation, announcements, notifications, and exports."
        ),
    },
    {
        "key": "ched",
        "title": "CHED REVIEWER",
        "file": "CHED_Reviewer_Survey_Questionnaire_PLAIN.docx",
        "prefix": "C",
        "groups": ched_groups(),
        "open": SETS[2]["open"],
        "demo": CHED_DEMO,
        "intro": (
            "This questionnaire is for CHED reviewer respondents only. It covers the CHED Module: "
            "login, dashboard, application review, ranking review, income proof, bulk approval or "
            "rejection, approval list, and exports."
        ),
    },
    {
        "key": "it",
        "title": "IT EXPERT",
        "file": "IT_Expert_Survey_Questionnaire_PLAIN.docx",
        "prefix": "E",
        "groups": SETS[3]["groups"],
        "open": SETS[3]["open"],
        "demo": ROLE_DEMOGRAPHICS[3][1],
        "intro": (
            "This questionnaire is for external IT expert respondents only. It covers the core "
            "system functions, the four user modules, the dashboards, and the system design."
        ),
    },
]

for role in ROLES:
    role["numbered"] = renumber(role["groups"], role["prefix"])
    role["total"] = sum(len(items) for _, items in role["numbered"])


# ---------------------------------------------------------------------------
# Low-level DOCX helpers (black and white only)
# ---------------------------------------------------------------------------


def add_text(paragraph, text, size=11, bold=False, italic=False, color=BLACK):
    run = paragraph.add_run(text)
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.color.rgb = __import__("docx").shared.RGBColor.from_string(color)
    return run


def add_field(paragraph, field_name, size=8):
    run = paragraph.add_run()
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.font.color.rgb = __import__("docx").shared.RGBColor.from_string(BLACK)
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = field_name
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(begin)
    run._r.append(instr)
    run._r.append(end)


def set_table_borders(table, color=BLACK, size=4):
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), str(size))
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)
        borders.append(element)
    tbl_pr.append(borders)


def set_cell_margins(cell, top=40, start=60, bottom=40, end=60):
    tc_pr = cell._tc.get_or_add_tcPr()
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


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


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


def add_bottom_border(paragraph, color=BLACK, size=8, space=2):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(size))
    bottom.set(qn("w:space"), str(space))
    bottom.set(qn("w:color"), color)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def heading(doc, text, size=12, space_before=10, space_after=5, centered=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.keep_with_next = True
    if centered:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(p, text, size=size, bold=True)
    return p


def body(doc, text, size=10.5, italic=False, space_after=5, justify=True):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.12
    if justify:
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    add_text(p, text, size=size, italic=italic)
    return p


def answer_lines(doc, count=3):
    for _ in range(count):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(12)
        add_bottom_border(p)


def setup_document(header_text):
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)
    section.top_margin = Inches(1.0)
    section.bottom_margin = Inches(1.0)
    section.header_distance = Inches(0.5)
    section.footer_distance = Inches(0.5)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    normal.font.size = Pt(11)
    normal.paragraph_format.space_after = Pt(4)

    header = section.header.paragraphs[0]
    header.paragraph_format.tab_stops.add_tab_stop(Inches(6.27), WD_TAB_ALIGNMENT.RIGHT)
    add_text(header, header_text, size=8, color=BLACK)
    add_text(header, "\tISO/IEC 25010", size=8, color=BLACK)
    add_bottom_border(header, color=BLACK, size=3, space=1)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(footer, "Page ", size=8, color=BLACK)
    add_field(footer, "PAGE")
    add_text(footer, " of ", size=8, color=BLACK)
    add_field(footer, "NUMPAGES")
    return doc


def title_block(doc, role):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    add_text(p, "SURVEY QUESTIONNAIRE", size=15, bold=True)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(8)
    add_text(p, f"{role['title']} RESPONDENTS", size=13, bold=True)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    add_text(
        p,
        "Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System",
        size=10.5,
    )
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(12)
    add_text(p, "St. Peter's College, Iligan City", size=10.5)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(12)
    add_bottom_border(p, color=BLACK, size=10, space=1)


def intro(doc, role):
    body(
        doc,
        "Good day! This questionnaire is part of an academic study that evaluates the quality of the "
        "Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System of St. Peter's "
        "College, Iligan City.",
    )
    body(doc, role["intro"])
    body(
        doc,
        "Your responses will help the researchers determine whether the system meets the ISO/IEC 25010 "
        "software product quality characteristics: Functional Suitability, Reliability, Usability, "
        "Performance Efficiency, and Security. The results will be used only for academic purposes.",
    )
    body(
        doc,
        "Participation is voluntary. You may stop at any time without penalty. Your name will not be "
        "recorded; a respondent code will be used instead, and all answers will be reported in aggregate "
        "form. Personal data will be handled in accordance with the Data Privacy Act of 2012 (RA 10173).",
    )

    heading(doc, "INSTRUCTIONS", size=11)
    instructions = [
        "Answer Part I (Demographic Profile).",
        f"Answer all {role['total']} statements in Part II. Rate only the functions you actually used.",
        "Tick one box for each statement: 5 = Strongly Agree, 4 = Agree, 3 = Neutral, 2 = Disagree, 1 = Strongly Disagree.",
        "Base your rating on your actual use of the system during the evaluation period.",
        "Answer the open-ended questions in Part III in the space provided.",
    ]
    for i, text in enumerate(instructions, 1):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        p.paragraph_format.space_after = Pt(3)
        add_text(p, f"{i}.  ", size=10.5, bold=True)
        add_text(p, text, size=10.5)

    heading(doc, "RESPONSE SCALE", size=11)
    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    for i, header in enumerate(["Scale", "Verbal Interpretation", "Meaning"]):
        cell = table.rows[0].cells[i]
        set_cell_margins(cell, top=45, bottom=45)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        add_text(p, header, size=9, bold=True)
    for value, label, meaning in SCALE:
        row = table.add_row()
        for i, value_text in enumerate([value, label, meaning]):
            cell = row.cells[i]
            set_cell_margins(cell, top=35, bottom=35)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            if i == 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_text(p, value_text, size=9, bold=(i == 1))
        prevent_row_split(row)
    set_col_widths(table, [Inches(0.55), Inches(1.35), Inches(4.37)])

    heading(doc, "INFORMED CONSENT", size=11)
    body(
        doc,
        "I have read and understood the information above. I voluntarily agree to participate in this "
        "system evaluation and allow the researchers to use my responses in aggregate form for academic purposes.",
        size=10.5,
    )
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    add_text(p, "□ Yes, I agree to participate.        □ No, I do not agree.", size=10.5, bold=True)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    add_text(p, "Signature: ______________________________          Date: ____________________", size=10.5)


def part_one(doc, role):
    doc.add_page_break()
    heading(doc, "PART I. DEMOGRAPHIC PROFILE", size=12, space_before=0)
    body(
        doc,
        "Fill in the blank or tick the box that applies to you.",
        size=9.5,
        italic=True,
    )

    def block(title, rows):
        heading(doc, title, size=10.5, space_before=8, space_after=3)
        for label, answer in rows:
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.15)
            p.paragraph_format.space_after = Pt(6)
            add_text(p, f"{label}: ", size=10.5, bold=True)
            add_text(p, answer, size=10.5)

    block("Common Information", clean_common_demographics())
    block(f"For {role['title'].title()} respondents only", role["demo"])


def likert_table(doc, role):
    table = doc.add_table(rows=1, cols=7)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)

    headers = ["Item No.", "Statement", "5\n(SA)", "4\n(A)", "3\n(N)", "2\n(D)", "1\n(SD)"]
    for i, text in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_margins(cell, top=50, bottom=50, start=40, end=40)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i != 1 else WD_ALIGN_PARAGRAPH.LEFT
        for j, line in enumerate(text.split("\n")):
            run = add_text(p, line, size=8, bold=True)
            if j == 0 and "\n" in text:
                run.add_break()
    set_repeat_table_header(table.rows[0])
    prevent_row_split(table.rows[0])

    for group_title, rows in role["numbered"]:
        group_row = table.add_row()
        merged = group_row.cells[0].merge(group_row.cells[-1])
        set_cell_margins(merged, top=55, bottom=55, start=60, end=60)
        p = merged.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.keep_with_next = True
        add_text(p, f"{group_title}  ({len(rows)} items)", size=8.5, bold=True)
        prevent_row_split(group_row)

        for item_id, text in rows:
            row = table.add_row()
            for i, cell in enumerate(row.cells):
                set_cell_margins(cell, top=40, bottom=40, start=50, end=40)
                cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.0
                if i == 0:
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    add_text(p, item_id, size=8.5, bold=True)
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


def part_two(doc, role):
    doc.add_page_break()
    heading(doc, f"PART II. SOFTWARE QUALITY ASSESSMENT ({role['total']} ITEMS)", size=12, space_before=0)
    body(
        doc,
        "Tick one box for each statement. Base your answer on your actual use of the system.",
        size=9.5,
        italic=True,
    )
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    add_text(
        p,
        "5 = Strongly Agree  ·  4 = Agree  ·  3 = Neutral  ·  2 = Disagree  ·  1 = Strongly Disagree",
        size=8.5,
    )
    likert_table(doc, role)


def part_three(doc, role):
    heading(doc, "PART III. OPEN-ENDED QUESTIONS", size=12, space_before=14)
    body(
        doc,
        "Answer briefly in the space provided. You may write in English, Filipino, or Cebuano.",
        size=9.5,
        italic=True,
    )
    for i, question in enumerate(role["open"], 1):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        add_text(p, f"{i}. ", size=10.5, bold=True)
        add_text(p, question, size=10.5)
        answer_lines(doc, 3)


def add_full_form(doc, role):
    title_block(doc, role)
    intro(doc, role)
    part_one(doc, role)
    part_two(doc, role)
    part_three(doc, role)


def build_role_doc(role):
    doc = setup_document(f"Survey Questionnaire — {role['title'].title()} Respondents")
    add_full_form(doc, role)
    return doc


def build_all_doc():
    doc = setup_document("Role-Based Survey Questionnaire — Plain Review Copy")

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(24)
    add_text(p, "ROLE-BASED SURVEY QUESTIONNAIRE", size=16, bold=True)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(p, "Intelligent Scholarship Application, Ranking, and Early-Warning Monitoring System", size=11)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(18)
    add_text(p, "St. Peter's College, Iligan City", size=11)

    body(
        doc,
        "This plain review copy contains the five role-specific sets. Each set is also saved as a "
        "separate file in the same folder for distribution to respondents.",
        size=10.5,
    )

    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    for i, header in enumerate(["Set", "Respondent group", "Number of items"]):
        cell = table.rows[0].cells[i]
        set_cell_margins(cell, top=45, bottom=45)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        add_text(p, header, size=9, bold=True)
    for role in ROLES:
        row = table.add_row()
        for i, text in enumerate([role["prefix"], role["title"].title(), str(role["total"])]):
            cell = row.cells[i]
            set_cell_margins(cell, top=35, bottom=35)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i != 1 else WD_ALIGN_PARAGRAPH.LEFT
            add_text(p, text, size=9)
        prevent_row_split(row)
    set_col_widths(table, [Inches(0.6), Inches(4.9), Inches(0.77)])

    for role in ROLES:
        doc.add_page_break()
        add_full_form(doc, role)
    return doc


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total = 0
    for role in ROLES:
        doc = build_role_doc(role)
        path = OUT_DIR / role["file"]
        doc.save(path)
        print(f"Wrote {path} ({role['total']} items)")
        total += role["total"]

    all_doc = build_all_doc()
    all_path = OUT_DIR / "All_Roles_Survey_Questionnaire_PLAIN.docx"
    all_doc.save(all_path)
    print(f"Wrote {all_path} ({total} items across {len(ROLES)} roles)")


if __name__ == "__main__":
    main()
