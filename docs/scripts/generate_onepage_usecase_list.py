"""Generate a one-page Word-ready image of the function / use-case list.

The image uses the exact title requested by the user and keeps the user's
five-section structure (Student, CHED, Admin, Faculty, Central). The user's
exact use-case labels are tagged [base], <<include>>, or <<extend>> against
the implemented system and sidebar: no database import claims, Validate
Enrollment is an include of Register / Login, 93% alerts are rule-based from
simulated Registrar GPA, and OCR is limited to ITR + Barangay Certificate of
Indigency.

Run from the repository root:

    py -3 docs/scripts/generate_onepage_usecase_list.py

Outputs:
- docs/diagrams/use_case_list_onepage.png
- C:/Users/Administrator/Downloads/use_case_list_onepage.png
- C:/Users/Administrator/Downloads/use_case_list_onepage.docx
"""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.shared import Inches
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
IMAGE = ROOT / "docs" / "diagrams" / "use_case_list_onepage.png"
DOWNLOAD_PNG = Path(r"C:\Users\Administrator\Downloads\use_case_list_onepage.png")
DOWNLOAD_DOCX = Path(r"C:\Users\Administrator\Downloads\use_case_list_onepage.docx")

W, H = 2480, 3508  # A4 at 300 DPI
MARGIN = 120
GAP = 60
COL_W = (W - 2 * MARGIN - GAP) // 2

FONT_PATH = Path(r"C:\Windows\Fonts\arial.ttf")
BOLD_FONT_PATH = Path(r"C:\Windows\Fonts\arialbd.ttf")

TITLE_LINES = [
    "INTELLIGENT SCHOLARSHIP APPLICATION, RANKING, AND",
    "EARLY-WARNING MONITORING SYSTEM FOR HEI",
]
HEADING = "LIST OF FUNCTIONS / USE CASES"
SUBTITLE = "Organized according to the four user roles and the central system processes"

COLORS = {
    "ink": (26, 43, 66),
    "muted": (90, 105, 125),
    "student": (31, 90, 160),
    "ched": (108, 52, 140),
    "admin": (17, 112, 120),
    "faculty": (176, 92, 24),
    "central": (28, 120, 86),
    "line": (180, 192, 206),
    "soft": (247, 249, 252),
}

SECTIONS = [
    {
        "number": 1,
        "title": "STUDENT",
        "count": 9,
        "color": COLORS["student"],
        "items": [
            "Receive Notifications  [base]",
            "Manage Profile and Documents  [base; <<include>> Upload Supporting Documents]",
            "Submit Scholarship Applications  [base; <<include>> Check 93% Grade]",
            "Register / Login  [base; <<include>> Validate Applicant Data, Validate Enrollment, Select Applicant Type]",
            "Edit Submitted Application  [base]",
            "Receive 93% Maintenance Alerts  [base; <<extend>> from Refresh 93% Alerts]",
            "View Scholarships  [base]",
            "Track Application Status  [base]",
            "Dashboard  [base]",
        ],
    },
    {
        "number": 2,
        "title": "CHED",
        "count": 7,
        "color": COLORS["ched"],
        "items": [
            "View Ranked Applicants  [base]",
            "Manage Scholarship Applications  [base]",
            "Approve Ranked Applicants  [base]",
            "Receive Application Data  [base]",
            "View Approved List  [base]",
            "Login  [base]",
            "Dashboard  [base]",
        ],
    },
    {
        "number": 3,
        "title": "ADMIN",
        "count": 14,
        "color": COLORS["admin"],
        "items": [
            "Manage Users  [base; <<include>> Create Faculty Accounts, Assign Roles, Deactivate/Delete Accounts]",
            "Manage Scholarship Programs  [base; <<include>> Configure Program Requirements, Set Deadlines]",
            "View Application  [base]",
            "Create Faculty Accounts  [<<include>> from Manage Users]",
            "Import Application Data  [base; system: View Imported Records]",
            "Import CHED-Approved List  [base; system: View CHED Final List]",
            "Login  [base]",
            "Run Applicant Ranking  [base; <<include>> Verify Name and Income via OCR]",
            "View / Export Ranking Results  [base]",
            "Export Student Documents  [base]",
            "Validate Approved Applicants  [base; system: Validate CHED-Approved List]",
            "Export Application Data  [base]",
            "Notify Students and Update Status  [base]",
            "Dashboard  [base]",
        ],
    },
    {
        "number": 4,
        "title": "FACULTY",
        "count": 5,
        "color": COLORS["faculty"],
        "items": [
            "Dashboard  [base]",
            "View Early Warning Alerts  [base; <<extend>> from Refresh 93% Alerts]",
            "View Approved Applicants  [base; system: View Approved Scholars]",
            "Provide Student Intervention  [base; system: Record Student Interventions]",
            "Login  [base]",
        ],
    },
]

CENTRAL_SECTION = {
    "number": 5,
    "title": "CENTRAL SYSTEM PROCESSES",
    "subtitle": "Intelligent Scholarship Application, Ranking, and Early Warning System for HEI",
    "count": 5,
    "color": COLORS["central"],
    "items": [
        "Rank Applicants Using ML and Random Forest (financial need only)  [base]",
        "Integrate GPA from Simulated Registrar Database  [<<include>> from Refresh 93% Alerts]",
        "Generate 93% Maintenance Alerts (rule-based, below 93%)  [base]",
        "Validate Applicant Data and Enrollment (Simulated Registrar Database)  [<<include>> from Register / Login]",
        "Verify Name and Read Income via OCR (ITR + Barangay Certificate of Indigency only)  [<<include>> from Run Applicant Ranking]",
    ],
}

FOOTER_NOTES = [
    "Legend: base = no tag; <<include>> = mandatory; <<extend>> = optional. Refresh 93% Alerts (inside Faculty alerts) is the only extend source.",
    "Sidebar/system equivalents are noted where labels differ. Register / Login is at /login and /register; OCR = ITR + Barangay Certificate of Indigency only; Payslip manual-only.",
]


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(BOLD_FONT_PATH if bold else FONT_PATH), size)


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


def draw_centered(
    draw: ImageDraw.ImageDraw,
    text: str,
    y: int,
    fnt: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int],
    max_width: int,
    x0: int = MARGIN,
) -> None:
    bbox = draw.textbbox((0, 0), text, font=fnt)
    draw.text((x0 + (max_width - (bbox[2] - bbox[0])) / 2, y), text, font=fnt, fill=fill)


def draw_section_header(
    draw: ImageDraw.ImageDraw, x0: int, y: int, width: int, section: dict
) -> int:
    height = 62
    color = section["color"]
    draw.rounded_rectangle(
        (x0, y, x0 + width, y + height), radius=14, fill=color
    )
    label = f'{section["number"]}. {section["title"]}  ({section["count"]})'
    fnt = font(32, True)
    bbox = draw.textbbox((0, 0), label, font=fnt)
    draw.text(
        (x0 + 22, y + (height - (bbox[3] - bbox[1])) / 2 - bbox[1]),
        label,
        font=fnt,
        fill=(255, 255, 255),
    )
    return y + height + 20


def draw_items(
    draw: ImageDraw.ImageDraw, x0: int, y: int, width: int, items: list[str]
) -> int:
    item_font = font(31)
    number_font = font(30, True)
    line_h = 41
    item_gap = 15
    for idx, item in enumerate(items, start=1):
        lines = wrap_text(item, item_font, width - 78)
        draw.text((x0 + 12, y), f"{idx}.", font=number_font, fill=COLORS["ink"])
        for line_no, line in enumerate(lines):
            draw.text(
                (x0 + 72, y + line_no * line_h), line, font=item_font, fill=COLORS["ink"]
            )
        y += max(line_h, len(lines) * line_h) + item_gap
    return y


def build_image() -> Path:
    img = Image.new("RGB", (W, H), (255, 255, 255))
    draw = ImageDraw.Draw(img)

    title_font = font(48, True)
    for i, line in enumerate(TITLE_LINES):
        draw_centered(draw, line, 70 + i * 64, title_font, COLORS["ink"], W - 2 * MARGIN)

    draw.line((MARGIN, 210, W - MARGIN, 210), fill=COLORS["line"], width=3)

    draw_centered(draw, HEADING, 238, font(42, True), COLORS["ink"], W - 2 * MARGIN)
    draw_centered(draw, SUBTITLE, 305, font(25), COLORS["muted"], W - 2 * MARGIN)

    left_x = MARGIN
    right_x = MARGIN + COL_W + GAP
    col_y = 370

    left_y = col_y
    for section in SECTIONS[:2]:
        left_y = draw_section_header(draw, left_x, left_y, COL_W, section)
        left_y = draw_items(draw, left_x, left_y, COL_W, section["items"])
        left_y += 28

    right_y = col_y
    for section in SECTIONS[2:]:
        right_y = draw_section_header(draw, right_x, right_y, COL_W, section)
        right_y = draw_items(draw, right_x, right_y, COL_W, section["items"])
        right_y += 28

    central_y = max(left_y, right_y) + 20
    central_y = draw_section_header(
        draw, MARGIN, central_y, W - 2 * MARGIN, CENTRAL_SECTION
    )
    draw.text(
        (MARGIN + 22, central_y - 8),
        CENTRAL_SECTION["subtitle"],
        font=font(25, True),
        fill=COLORS["central"],
    )
    central_y += 42
    central_y = draw_items(
        draw, MARGIN, central_y, W - 2 * MARGIN, CENTRAL_SECTION["items"]
    )

    footer_y = H - 190
    draw.line((MARGIN, footer_y - 20, W - MARGIN, footer_y - 20), fill=COLORS["line"], width=3)
    for i, note in enumerate(FOOTER_NOTES):
        for line_no, line in enumerate(wrap_text(note, font(23), W - 2 * MARGIN)):
            draw.text(
                (MARGIN, footer_y + i * 62 + line_no * 30),
                line,
                font=font(23),
                fill=COLORS["muted"],
            )

    if central_y > footer_y - 50:
        raise RuntimeError(f"Content overflow: central section ends at {central_y}")

    IMAGE.parent.mkdir(parents=True, exist_ok=True)
    img.save(IMAGE)
    return IMAGE


def build_docx(image: Path) -> Path:
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.top_margin = Inches(0.25)
    section.bottom_margin = Inches(0.25)
    section.left_margin = Inches(0.25)
    section.right_margin = Inches(0.25)

    paragraph = doc.add_paragraph()
    paragraph.alignment = 1  # centered
    paragraph.add_run().add_picture(str(image), width=Inches(7.7))
    doc.save(DOWNLOAD_DOCX)
    return DOWNLOAD_DOCX


def main() -> None:
    image = build_image()
    DOWNLOAD_PNG.write_bytes(image.read_bytes())
    docx = build_docx(image)
    print("Image:", image)
    print("Download PNG:", DOWNLOAD_PNG)
    print("Download DOCX:", docx)
    print("Title:", " ".join(TITLE_LINES))


if __name__ == "__main__":
    main()
