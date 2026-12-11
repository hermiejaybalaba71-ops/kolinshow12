"""Regenerate Figure 2 and align its Chapter 1 narrative to the live system.

The diagram is drawn with Pillow rather than an image model so every label and
count is deterministic. Run from the repository root:

    py -3 docs/scripts/generate_corrected_figure2.py

Outputs:
- docs/diagrams/system_architecture_figure2_corrected.png
- C:/Users/Administrator/Downloads/figure2_system_architecture_CORRECTED.png
- replaces the embedded Figure 2 image (rId11 / image5.png) in the active paper
- rewrites the "Each user role..." function lists to match the new figure

Only the Abstract / Chapters 1-3 scope is touched. Chapters 4-5 and the
appendix are never edited.
"""
from __future__ import annotations

import copy
import hashlib
import math
import shutil
from pathlib import Path

from docx import Document
from docx.text.paragraph import Paragraph
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DOCX = Path(r"C:\Users\Administrator\Downloads\magbar1-5.docx")
DIAGRAM = ROOT / "docs" / "diagrams" / "system_architecture_figure2_corrected.png"
DOWNLOAD_COPY = DOCX.with_name("figure2_system_architecture_CORRECTED.png")
BACKUP = DOCX.with_name("magbar1-5_BACKUP_BEFORE_FIGURE2_IMAGE.docx")
FIGURE2_RID = "rId11"

W, H = 4600, 3400
FONT_PATH = Path(r"C:\Windows\Fonts\arial.ttf")
BOLD_FONT_PATH = Path(r"C:\Windows\Fonts\arialbd.ttf")

TITLE_LINES = [
    "INTELLIGENT SCHOLARSHIP APPLICATION, RANKING, AND",
    "EARLY-WARNING MONITORING SYSTEM FOR HEIs",
]
SUBTITLE = "Figure 2. Corrected System Architecture - aligned to the implemented system"

COLORS = {
    "ink": (26, 43, 66),
    "student": (31, 90, 160),
    "student_fill": (232, 241, 255),
    "ched": (108, 52, 140),
    "ched_fill": (244, 236, 250),
    "admin": (17, 112, 120),
    "admin_fill": (229, 247, 247),
    "faculty": (176, 92, 24),
    "faculty_fill": (254, 242, 226),
    "central": (28, 120, 86),
    "central_fill": (231, 248, 239),
    "line": (96, 112, 132),
    "legend_fill": (245, 248, 252),
}

# 9 student functions.
STUDENT_FUNCTIONS = [
    "REGISTER / LOGIN",
    "VIEW SCHOLARSHIP PROGRAMS",
    "SUBMIT OR EDIT APPLICATION",
    "MANAGE PROFILE",
    "UPLOAD SUPPORTING DOCUMENTS",
    "UPLOAD ACADEMIC RECORDS",
    "TRACK APPLICATION STATUS",
    "VIEW NOTIFICATIONS AND FINAL APPROVAL",
    "RECEIVE 93% MAINTENANCE ALERTS",
]

# 7 CHED functions.
CHED_FUNCTIONS = [
    "LOGIN",
    "VIEW AND EXPORT APPLICATION DATA",
    "VIEW RANKED APPLICANTS",
    "REVIEW ML-BASED PRIORITIZATION",
    "MANAGE SCHOLARSHIP APPLICATIONS",
    "APPROVE OR REJECT APPLICANTS",
    "RETURN APPROVED LIST TO ADMINISTRATOR",
]

# 14 administrator functions. Admin #3 is the agreed final label VIEW APPLICATION.
ADMIN_FUNCTIONS = [
    "LOGIN",
    "MANAGE USERS AND FACULTY ACCOUNTS",
    "VIEW APPLICATION",
    "MANAGE SCHOLARSHIP PROGRAMS",
    "EXPORT APPLICATION DATA",
    "VIEW IMPORTED RECORDS",
    "RUN ML RANKING",
    "VIEW AND EXPORT RANKING RESULTS",
    "CHECK SUPPORTING DOCUMENTS AND ACADEMIC RECORDS",
    "VALIDATE CHED-APPROVED LIST",
    "NOTIFY STUDENTS AND UPDATE STATUS",
    "VIEW AND EXPORT SUPPORT DOCUMENTS",
    "VIEW CHED FINAL LIST",
    "PUBLISH SCHOLARSHIP UPDATES",
]

# 5 faculty functions.
FACULTY_FUNCTIONS = [
    "LOGIN",
    "RECEIVE 93% MAINTENANCE ALERTS",
    "RECORD STUDENT INTERVENTIONS",
    "VIEW AND EXPORT APPROVED SCHOLARS",
    "REFRESH 93% ALERTS",
]

# 5 central application/data-layer functions.
CENTRAL_FUNCTIONS = [
    "RANKING USING RANDOM FOREST + INTEGRATED OCR",
    "INTEGRATE GPA FROM SIMULATED REGISTRAR DATABASE",
    "DETECT 93% MAINTENANCE ALERTS (RULE-BASED)",
    "VALIDATE APPLICANT DATA AND ENROLLMENT (SIMULATED REGISTRAR DATABASE)",
    "VERIFY NAME AND READ INCOME VIA OCR (ITR + BARANGAY CERTIFICATE OF INDIGENCY ONLY)",
]

PANELS = [
    {
        "key": "student",
        "box": (100, 430, 1450, 2520),
        "title": "STUDENT MODULE (9)",
        "functions": STUDENT_FUNCTIONS,
        "cols": 3,
        "rows": 3,
        "color": COLORS["student"],
        "fill": COLORS["student_fill"],
        "font": 27,
    },
    {
        "key": "ched",
        "box": (1530, 250, 3070, 760),
        "title": "CHED REVIEW MODULE (7)",
        "functions": CHED_FUNCTIONS,
        "cols": 4,
        "rows": 2,
        "color": COLORS["ched"],
        "fill": COLORS["ched_fill"],
        "font": 24,
    },
    {
        "key": "admin",
        "box": (3150, 430, 4500, 2720),
        "title": "ADMINISTRATOR MODULE (14)",
        "functions": ADMIN_FUNCTIONS,
        "cols": 2,
        "rows": 7,
        "color": COLORS["admin"],
        "fill": COLORS["admin_fill"],
        "font": 25,
    },
    {
        "key": "faculty",
        "box": (1530, 2810, 3070, 3130),
        "title": "FACULTY MODULE (5)",
        "functions": FACULTY_FUNCTIONS,
        "cols": 5,
        "rows": 1,
        "color": COLORS["faculty"],
        "fill": COLORS["faculty_fill"],
        "font": 22,
    },
    {
        "key": "central",
        "box": (1530, 830, 3070, 2720),
        "title": "APPLICATION + DATA LAYER (5)",
        "functions": CENTRAL_FUNCTIONS,
        "cols": 1,
        "rows": 5,
        "color": COLORS["central"],
        "fill": COLORS["central_fill"],
        "font": 28,
    },
]

NARRATIVE: dict[str, list[str]] = {
    "Students": [
        "Register or Login - Create a student account and authenticate; applicant type is required and limited to Freshman or Alumni.",
        "View Scholarship Programs - Browse the available scholarship programs and their requirements.",
        "Submit or Edit Application - Complete and submit a scholarship application, or edit it before approval.",
        "Manage Profile - Maintain the student profile and contact details.",
        "Upload Supporting Documents - Upload proof of income and other supporting files; ITR and Barangay Certificate of Indigency are OCR-readable, while Payslip is verified manually.",
        "Upload Academic Records - Upload simulated academic records used to complete the student profile.",
        "Track Application Status - View whether an application is Pending, Approved, or Not Approved in the dashboard.",
        "View Notifications and Final Approval - Receive notifications for application updates and the final scholarship award.",
        "Receive 93% Maintenance Alerts - Get an alert when the simulated database GPA converted with ((5 - GPA) / 4) x 100 falls below 93%.",
    ],
    "Administrator": [
        "Login - Sign in to the system with valid administrator credentials.",
        "Manage Users and Faculty Accounts - Create faculty accounts, assign roles, and deactivate or delete accounts.",
        "View Application - Review submitted application records for verification.",
        "Manage Scholarship Programs - Create, edit, and configure programs, deadlines, requirements, and the 93% maintaining-grade flag.",
        "Export Application Data - Export application records for reporting or submission.",
        "View Imported Records - Inspect parsed application or approved-list files; parsed rows are not imported into the database and do not grant approval.",
        "Run ML Ranking - Produce a ranked list with the pre-trained Random Forest classifier and OCR-verified income.",
        "View and Export Ranking Results - View and export the generated ranking list.",
        "Check Supporting Documents and Academic Records - Retrieve uploaded proof and records for manual verification.",
        "Validate CHED-Approved List - Validate the final approved applicant list returned by the CHED reviewer.",
        "Notify Students and Update Status - Send notifications and update scholarship status in the student dashboard.",
        "View and Export Support Documents - View and export documents for manual verification or CHED submission.",
        "View CHED Final List - View the final approved scholar list returned by the CHED reviewer.",
        "Publish Scholarship Updates - Publish scholarship announcements and updates to students.",
    ],
    "Faculty": [
        "Login - Sign in with the account created by the administrator.",
        "Receive 93% Maintenance Alerts - See rule-based alerts computed from simulated Registrar GPA; faculty do not encode grades.",
        "Record Student Interventions - Log counseling and support given to at-risk scholars.",
        "View and Export Approved Scholars - View and export the final scholarship approval list.",
        "Refresh 93% Alerts - Manually trigger simulated GPA integration and refresh the alert list.",
    ],
    "CHED": [
        "Login - Sign in to the scholarship review portal with assigned credentials.",
        "View and Export Application Data - Check the completeness of application records and export them for review.",
        "View Ranked Applicants - View the ranked list generated by the system.",
        "Review ML-Based Prioritization - Examine the financial-need prioritization; grades are not Random Forest features.",
        "Manage Scholarship Applications - Assess the scholarship applications under review.",
        "Approve or Reject Applicants - Identify and approve or reject qualified applicants.",
        "Return Approved List to Administrator - Submit the final approved list to the administrator.",
    ],
}


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    path = BOLD_FONT_PATH if bold else FONT_PATH
    return ImageFont.truetype(str(path), size)


def wrap_text(text: str, fnt: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    current = ""
    lines: list[str] = []
    for word in text.split():
        candidate = f"{current} {word}".strip()
        if current and fnt.getlength(candidate) > max_width:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    center: tuple[float, float],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int],
    max_width: int,
) -> None:
    lines = wrap_text(text, fnt, max_width)
    line_h = fnt.size + 7
    total_h = len(lines) * line_h
    x, y = center
    start_y = y - total_h / 2
    for i, line in enumerate(lines):
        bbox = draw.textbbox((0, 0), line, font=fnt)
        line_w = bbox[2] - bbox[0]
        draw.text((x - line_w / 2, start_y + i * line_h), line, font=fnt, fill=fill)


def grid_cells(
    box: tuple[int, int, int, int], cols: int, rows: int, header: int = 70, gap: int = 18
) -> list[tuple[int, int, int, int]]:
    x0, y0, x1, y1 = box
    top = y0 + header
    cell_w = (x1 - x0 - gap * (cols - 1)) / cols
    cell_h = (y1 - top - gap * (rows - 1)) / rows
    cells: list[tuple[int, int, int, int]] = []
    for row in range(rows):
        for col in range(cols):
            left = x0 + col * (cell_w + gap)
            upper = top + row * (cell_h + gap)
            cells.append(
                (int(left), int(upper), int(left + cell_w), int(upper + cell_h))
            )
    return cells


def draw_panel(draw: ImageDraw.ImageDraw, panel: dict) -> None:
    x0, y0, x1, y1 = panel["box"]
    color = panel["color"]
    draw.rounded_rectangle(
        (x0, y0, x1, y1), radius=22, fill=(255, 255, 255), outline=color, width=5
    )
    draw.rounded_rectangle((x0, y0, x1, y0 + 70), radius=22, fill=color)
    draw.rectangle((x0, y0 + 45, x1, y0 + 70), fill=color)
    draw_centered_text(
        draw,
        ((x0 + x1) / 2, y0 + 35),
        panel["title"],
        font(29, True),
        (255, 255, 255),
        x1 - x0 - 32,
    )

    cells = grid_cells(panel["box"], panel["cols"], panel["rows"])
    assert len(cells) >= len(panel["functions"]), (panel["title"], len(cells))
    fnt = font(panel["font"])
    for (cx0, cy0, cx1, cy1), label in zip(cells, panel["functions"]):
        draw.rounded_rectangle(
            (cx0, cy0, cx1, cy1),
            radius=12,
            fill=panel["fill"],
            outline=color,
            width=3,
        )
        draw_centered_text(
            draw,
            ((cx0 + cx1) / 2, (cy0 + cy1) / 2),
            label,
            fnt,
            COLORS["ink"],
            cx1 - cx0 - 24,
        )


def draw_arrow(
    draw: ImageDraw.ImageDraw,
    start: tuple[int, int],
    end: tuple[int, int],
    label: str,
    label_offset: tuple[int, int] = (0, -35),
) -> None:
    color = COLORS["line"]
    draw.line((start, end), fill=color, width=5)
    dx, dy = end[0] - start[0], end[1] - start[1]
    angle = math.atan2(dy, dx)
    ah = 20
    a1 = (
        end[0] - ah * math.cos(angle - 0.5),
        end[1] - ah * math.sin(angle - 0.5),
    )
    a2 = (
        end[0] - ah * math.cos(angle + 0.5),
        end[1] - ah * math.sin(angle + 0.5),
    )
    draw.polygon([end, a1, a2], fill=color)

    mx, my = (start[0] + end[0]) / 2, (start[1] + end[1]) / 2
    mx += label_offset[0]
    my += label_offset[1]
    fnt = font(22, True)
    bbox = draw.textbbox((0, 0), label, font=fnt)
    lw = bbox[2] - bbox[0]
    draw.rounded_rectangle(
        (mx - lw / 2 - 10, my - 17, mx + lw / 2 + 10, my + 15),
        radius=7,
        fill=(255, 255, 255),
        outline=color,
        width=2,
    )
    draw.text((mx - lw / 2, my - 15), label, font=fnt, fill=COLORS["ink"])


def build_diagram() -> Path:
    img = Image.new("RGB", (W, H), (250, 252, 255))
    draw = ImageDraw.Draw(img)

    title_font = font(46, True)
    for i, line in enumerate(TITLE_LINES):
        bbox = draw.textbbox((0, 0), line, font=title_font)
        draw.text(
            ((W - (bbox[2] - bbox[0])) / 2, 30 + i * 60),
            line,
            font=title_font,
            fill=COLORS["ink"],
        )
    subtitle_font = font(28)
    bbox = draw.textbbox((0, 0), SUBTITLE, font=subtitle_font)
    draw.text(
        ((W - (bbox[2] - bbox[0])) / 2, 160),
        SUBTITLE,
        font=subtitle_font,
        fill=COLORS["line"],
    )

    for panel in PANELS:
        draw_panel(draw, panel)

    draw_arrow(draw, (1450, 1500), (1530, 1500), "input", (0, -35))
    draw_arrow(draw, (3150, 1500), (3070, 1500), "rank", (0, -35))
    draw_arrow(draw, (2300, 760), (2300, 830), "review", (55, 0))
    draw_arrow(draw, (2300, 2810), (2300, 2720), "alerts", (55, 0))

    legend_y = 3190
    draw.rounded_rectangle(
        (100, legend_y, 4500, 3370),
        radius=16,
        fill=COLORS["legend_fill"],
        outline=COLORS["line"],
        width=2,
    )
    notes = [
        "Layers: Next.js/React presentation -> Next.js App Router route handlers -> Supabase/PostgreSQL. Counts: Student 9 / CHED 7 / Administrator 14 / Faculty Member 5 / Central 5 = 40 functions.",
        "93% rule: ((5 - GPA) / 4) x 100; alert when below 93% (GPA cut-off 1.28). Only programs with requires_93_maintaining_grade = true are blocked.",
        "OCR scope: ITR and Barangay Certificate of Indigency only; Payslip is manual-only. Enrollment: Student ID + full name + Enrolled status from the simulated Registrar database.",
        "Random Forest ranks financial need only (grades excluded). All simulated proof images and documents are synthetic for RA 10173 compliance.",
    ]
    note_font = font(22)
    for i, note in enumerate(notes):
        draw.text((130, legend_y + 14 + i * 42), note, font=note_font, fill=COLORS["ink"])

    DIAGRAM.parent.mkdir(parents=True, exist_ok=True)
    img.save(DIAGRAM)
    return DIAGRAM


def _set_text(paragraph: Paragraph, text: str) -> None:
    paragraph.text = text


def _replace_between_markers(doc: Document, start_text: str, end_prefix: str, new_texts: list[str]) -> None:
    paragraphs = doc.paragraphs
    start = next(
        (
            i
            for i, p in enumerate(paragraphs)
            if p.text.strip() == start_text and i > 200
        ),
        None,
    )
    if start is None:
        raise RuntimeError(f"Could not find narrative start marker: {start_text}")
    end = next(
        (
            i
            for i, p in enumerate(paragraphs)
            if i > start and p.text.strip().startswith(end_prefix)
        ),
        None,
    )
    if end is None:
        raise RuntimeError(f"Could not find narrative end marker: {end_prefix}")

    old_elements = [p._p for p in paragraphs[start:end]]
    template = old_elements[0]
    parent = template.getparent()
    body = doc._body

    _set_text(Paragraph(template, body), new_texts[0])
    last = template
    for text in new_texts[1:]:
        new_el = copy.deepcopy(template)
        last.addnext(new_el)
        _set_text(Paragraph(new_el, body), text)
        last = new_el

    for element in old_elements[1:]:
        parent.remove(element)


def _replace_substring(doc: Document, old: str, new: str) -> None:
    for paragraph in doc.paragraphs:
        if old in paragraph.text:
            paragraph.text = paragraph.text.replace(old, new)


def align_narrative() -> None:
    doc = Document(DOCX)
    _replace_substring(
        doc,
        "early warning alerts",
        "93% maintenance alerts",
    )
    _replace_substring(doc, "simulated payslip", "simulated Payslip")
    _replace_substring(
        doc,
        "get notifications and early-warning alerts",
        "get notifications and 93% maintenance alerts",
    )

    new_texts: list[str] = []
    for heading in ("Students", "Administrator", "Faculty", "CHED"):
        new_texts.append(heading)
        new_texts.extend(NARRATIVE[heading])
        if heading == "Faculty":
            new_texts.append("")

    _replace_between_markers(doc, "Students", "1.4 Objectives of the Study", new_texts)
    doc.save(DOCX)


def replace_figure2_image(blob: bytes) -> None:
    doc = Document(DOCX)
    rel = doc.part.rels[FIGURE2_RID]
    if "image5.png" not in str(rel.target_part.partname):
        raise RuntimeError(f"Unexpected Figure 2 target: {rel.target_part.partname}")
    rel.target_part._blob = blob
    doc.save(DOCX)


def main() -> None:
    counts = {
        "Student": len(STUDENT_FUNCTIONS),
        "CHED": len(CHED_FUNCTIONS),
        "Administrator": len(ADMIN_FUNCTIONS),
        "Faculty": len(FACULTY_FUNCTIONS),
        "Central": len(CENTRAL_FUNCTIONS),
    }
    assert counts == {
        "Student": 9,
        "CHED": 7,
        "Administrator": 14,
        "Faculty": 5,
        "Central": 5,
    }, counts
    assert sum(counts.values()) == 40

    if not BACKUP.exists():
        shutil.copy2(DOCX, BACKUP)
        print("Backup:", BACKUP)

    diagram = build_diagram()
    blob = diagram.read_bytes()
    DOWNLOAD_COPY.write_bytes(blob)

    align_narrative()
    replace_figure2_image(blob)

    digest = hashlib.md5(blob).hexdigest()
    print("Diagram:", diagram)
    print("Download copy:", DOWNLOAD_COPY)
    print("Figure 2 replaced in:", DOCX)
    print("Counts:", counts, "total", sum(counts.values()))
    print("MD5:", digest)


if __name__ == "__main__":
    main()
