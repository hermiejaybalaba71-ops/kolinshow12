"""Generate a corrected Use Case diagram and replace Figure 4 in the paper.

The diagram is drawn with Pillow rather than an image model so every label and
arrow is deterministic. Run from the repository root:

    py -3 docs/scripts/generate_corrected_usecase_diagram.py

Outputs:
- docs/diagrams/use_case_diagram_corrected.png
- C:/Users/Administrator/Downloads/The Customer (3)_CORRECTED.png
- replaces the embedded Figure 4 image in C:/Users/Administrator/Downloads/magbar1-5.docx
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path

from docx import Document
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DOCX = Path(r"C:\Users\Administrator\Downloads\magbar1-5.docx")
DIAGRAM = ROOT / "docs" / "diagrams" / "use_case_diagram_corrected.png"
DOWNLOAD_COPY = DOCX.with_name("The Customer (3)_CORRECTED.png")
FIGURE4_RID = "rId13"

W, H = 4600, 3450
OV_W, OV_H = 300, 76
FONT_PATH = Path(r"C:\Windows\Fonts\arial.ttf")
BOLD_FONT_PATH = Path(r"C:\Windows\Fonts\arialbd.ttf")

TITLE_LINES = [
    "INTELLIGENT SCHOLARSHIP APPLICATION, RANKING, AND",
    "EARLY-WARNING MONITORING SYSTEM FOR HEIs",
]

COLORS = {
    "ink": (26, 43, 66),
    "blue": (31, 90, 160),
    "blue_fill": (232, 241, 255),
    "green": (28, 120, 86),
    "green_fill": (231, 248, 239),
    "gray": (120, 134, 150),
    "line": (96, 112, 132),
    "boundary": (31, 90, 160),
}

# (grid row, grid column, label, kind) where kind is normal, included, or system.
STUDENT_CASES = [
    (0, 0, "Register Account", "normal"),
    (0, 1, "Select Applicant Type", "included"),
    (0, 2, "Validate Applicant Data", "included"),
    (0, 3, "Login", "normal"),
    (0, 4, "Manage Profile", "normal"),
    (1, 0, "View Scholarship Programs", "normal"),
    (1, 1, "Apply for Scholarship", "normal"),
    (1, 2, "Upload Supporting Documents", "normal"),
    (1, 3, "Upload Academic Records", "normal"),
    (1, 4, "View Application Status", "normal"),
    (2, 0, "Provide Academic Background", "normal"),
    (2, 1, "Edit Submitted Application", "normal"),
    (2, 2, "View Notifications", "normal"),
    (2, 3, "View Announcements", "normal"),
    (2, 4, "Receive 93% Maintenance Alerts", "normal"),
    (3, 0, "Validate Enrollment", "system"),
    (3, 1, "Check 93% Grade", "system"),
]

ADMIN_CASES = [
    (0, 0, "Login", "normal"),
    (0, 1, "Manage Users", "normal"),
    (0, 2, "Create Faculty Account", "included"),
    (0, 3, "Assign Roles", "included"),
    (0, 4, "Deactivate or Delete Accounts", "included"),
    (1, 0, "View Submitted Applications", "normal"),
    (1, 1, "Export Application Data", "normal"),
    (1, 2, "Manage Scholarship Programs", "normal"),
    (1, 3, "Configure Program Requirements", "included"),
    (1, 4, "Set Deadlines", "included"),
    (2, 0, "Run ML Ranking", "normal"),
    (2, 1, "Verify Income via OCR", "system"),
    (2, 2, "View and Export Ranked List", "normal"),
    (2, 3, "View Support Documents", "normal"),
    (2, 4, "Export Support Documents", "normal"),
    (3, 0, "View Support Academic Records", "normal"),
    (3, 1, "View Imported Records", "normal"),
    (3, 2, "Validate and Export Approved List", "normal"),
    (3, 3, "View CHED Final List", "normal"),
    (3, 4, "Publish Scholarship Updates", "normal"),
]

CHED_CASES = [
    (0, 0, "Login", "normal"),
    (0, 1, "Review Application Data", "normal"),
    (0, 2, "View Ranked Applicants", "normal"),
    (0, 3, "Manage Scholarship Applications", "normal"),
    (1, 0, "Approve or Reject Applicants", "normal"),
    (1, 1, "Return Approved List", "normal"),
    (1, 2, "Export Application Data", "normal"),
]

FACULTY_CASES = [
    (0, 0, "Login", "normal"),
    (0, 1, "View Approved Scholars", "normal"),
    (0, 2, "Record Interventions", "normal"),
    (0, 3, "Receive 93% Maintenance Alerts", "normal"),
    (1, 0, "Refresh 93% Alerts", "normal"),
    (1, 1, "Integrate Simulated Registrar GPA", "system"),
]

BANDS = {
    "student": {"y": 250, "row_h": 150, "cols": 5, "cases": STUDENT_CASES},
    "admin": {"y": 1000, "row_h": 150, "cols": 5, "cases": ADMIN_CASES},
    "ched": {"y": 2180, "row_h": 150, "cols": 4, "cases": CHED_CASES},
    "faculty": {"y": 2660, "row_h": 150, "cols": 4, "cases": FACULTY_CASES},
}
GRID_X0, GRID_X1 = 340, 4260


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    path = BOLD_FONT_PATH if bold else FONT_PATH
    return ImageFont.truetype(str(path), size)


def wrap_text(text: str, fnt: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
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
    line_h = fnt.size + 6
    total_h = len(lines) * line_h
    x, y = center
    start_y = y - total_h / 2
    for i, line in enumerate(lines):
        bbox = draw.textbbox((0, 0), line, font=fnt)
        w = bbox[2] - bbox[0]
        draw.text((x - w / 2, start_y + i * line_h), line, font=fnt, fill=fill)


def draw_actor(draw: ImageDraw.ImageDraw, x: int, y: int, label: str) -> None:
    ink = COLORS["ink"]
    draw.ellipse((x - 17, y - 70, x + 17, y - 36), outline=ink, width=4)
    draw.line((x, y - 36, x, y + 24), fill=ink, width=4)
    draw.line((x, y - 20, x - 28, y + 2), fill=ink, width=4)
    draw.line((x, y - 20, x + 28, y + 2), fill=ink, width=4)
    draw.line((x, y + 24, x - 24, y + 62), fill=ink, width=4)
    draw.line((x, y + 24, x + 24, y + 62), fill=ink, width=4)
    draw_centered_text(draw, (x, y + 100), label, font(30, True), ink, 220)


def band_centers(band: dict) -> dict[str, tuple[int, int]]:
    cols = band["cols"]
    cell_w = (GRID_X1 - GRID_X0) / cols
    result: dict[str, tuple[int, int]] = {}
    for row, col, label, _kind in band["cases"]:
        x = int(GRID_X0 + cell_w * (col + 0.5))
        y = int(band["y"] + band["row_h"] * (row + 0.5))
        result[label] = (x, y)
    return result


def edge_point(center: tuple[int, int], other: tuple[int, int]) -> tuple[float, float]:
    dx, dy = other[0] - center[0], other[1] - center[1]
    if dx == 0 and dy == 0:
        return float(center[0]), float(center[1])
    rx, ry = OV_W / 2 + 4, OV_H / 2 + 4
    t = 1.0 / math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
    return center[0] + dx * t, center[1] + dy * t


def draw_dashed_arrow(
    draw: ImageDraw.ImageDraw,
    start_center: tuple[int, int],
    end_center: tuple[int, int],
    label: str,
    color: tuple[int, int, int],
    label_offset: tuple[int, int] = (0, -20),
) -> None:
    p1 = edge_point(start_center, end_center)
    p2 = edge_point(end_center, start_center)
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    length = max(1.0, math.hypot(dx, dy))
    step = 22
    dash = 14
    pos = 0.0
    while pos < length:
        t0 = pos / length
        t1 = min(length, pos + dash) / length
        draw.line(
            (p1[0] + dx * t0, p1[1] + dy * t0, p1[0] + dx * t1, p1[1] + dy * t1),
            fill=color,
            width=4,
        )
        pos += step

    ang = math.atan2(dy, dx)
    ah = 18
    a1 = (p2[0] - ah * math.cos(ang - 0.5), p2[1] - ah * math.sin(ang - 0.5))
    a2 = (p2[0] - ah * math.cos(ang + 0.5), p2[1] - ah * math.sin(ang + 0.5))
    draw.polygon([p2, a1, a2], fill=color)

    mx = (p1[0] + p2[0]) / 2 + label_offset[0]
    my = (p1[1] + p2[1]) / 2 + label_offset[1]
    fnt = font(20, True)
    bbox = draw.textbbox((0, 0), label, font=fnt)
    lw = bbox[2] - bbox[0]
    draw.rounded_rectangle((mx - lw / 2 - 8, my - 12, mx + lw / 2 + 8, my + 14), radius=6, fill=(255, 255, 255), outline=color, width=2)
    draw.text((mx - lw / 2, my - 10), label, font=fnt, fill=color)


def draw_ovals(draw: ImageDraw.ImageDraw, centers: dict[str, tuple[int, int]], cases: list[tuple[int, int, str, str]]) -> None:
    fnt = font(22)
    for _row, _col, label, kind in cases:
        x, y = centers[label]
        if kind == "included":
            fill, outline = COLORS["blue_fill"], COLORS["blue"]
        elif kind == "system":
            fill, outline = COLORS["green_fill"], COLORS["green"]
        else:
            fill, outline = (255, 255, 255), COLORS["ink"]
        draw.ellipse((x - OV_W / 2, y - OV_H / 2, x + OV_W / 2, y + OV_H / 2), fill=fill, outline=outline, width=3)
        draw_centered_text(draw, (x, y), label, fnt, COLORS["ink"], OV_W - 24)


def build_diagram() -> Path:
    img = Image.new("RGB", (W, H), (250, 252, 255))
    draw = ImageDraw.Draw(img)

    title_font = font(44, True)
    for i, line in enumerate(TITLE_LINES):
        bbox = draw.textbbox((0, 0), line, font=title_font)
        draw.text(((W - (bbox[2] - bbox[0])) / 2, 32 + i * 58), line, font=title_font, fill=COLORS["ink"])

    # System boundary.
    draw.rounded_rectangle((260, 185, 4340, 3140), radius=24, outline=COLORS["boundary"], width=6)
    draw_centered_text(draw, (310, 220), "SYSTEM", font(22, True), COLORS["boundary"], 120)

    centers = {name: band_centers(band) for name, band in BANDS.items()}

    # Ovals first; arrows are drawn on top but stop at oval edges.
    for name, band in BANDS.items():
        draw_ovals(draw, centers[name], band["cases"])

    blue, green = COLORS["blue"], COLORS["green"]

    # Student includes.
    s = centers["student"]
    draw_dashed_arrow(draw, s["Register Account"], s["Select Applicant Type"], "<<include>>", blue, (0, -18))
    draw_dashed_arrow(draw, s["Register Account"], s["Validate Applicant Data"], "<<include>>", blue, (0, 18))
    draw_dashed_arrow(draw, s["Apply for Scholarship"], s["Upload Supporting Documents"], "<<include>>", blue, (0, 18))
    draw_dashed_arrow(draw, s["Apply for Scholarship"], s["Validate Enrollment"], "<<include>>", blue, (-20, 24))
    draw_dashed_arrow(draw, s["Apply for Scholarship"], s["Check 93% Grade"], "<<include>>", blue, (20, 24))

    # Administrator includes.
    a = centers["admin"]
    draw_dashed_arrow(draw, a["Manage Users"], a["Create Faculty Account"], "<<include>>", blue, (0, -18))
    draw_dashed_arrow(draw, a["Manage Users"], a["Assign Roles"], "<<include>>", blue, (0, -18))
    draw_dashed_arrow(draw, a["Manage Users"], a["Deactivate or Delete Accounts"], "<<include>>", blue, (0, 18))
    draw_dashed_arrow(draw, a["Manage Scholarship Programs"], a["Configure Program Requirements"], "<<include>>", blue, (0, -18))
    draw_dashed_arrow(draw, a["Manage Scholarship Programs"], a["Set Deadlines"], "<<include>>", blue, (0, 18))
    draw_dashed_arrow(draw, a["Run ML Ranking"], a["Verify Income via OCR"], "<<include>>", blue, (0, -18))

    # Faculty extension and system integration include.
    f = centers["faculty"]
    draw_dashed_arrow(draw, f["Refresh 93% Alerts"], f["Receive 93% Maintenance Alerts"], "<<extend>>", green, (0, -18))
    draw_dashed_arrow(draw, f["Refresh 93% Alerts"], f["Integrate Simulated Registrar GPA"], "<<include>>", blue, (0, 18))

    # Actors and simple solid association rails.
    draw_actor(draw, 110, 620, "Student")
    draw_actor(draw, 110, 1660, "Administrator")
    draw_actor(draw, 4480, 2260, "CHED Reviewer")
    draw_actor(draw, 4480, 2830, "Faculty Member")
    draw.line((150, 620, 260, 620), fill=COLORS["line"], width=4)
    draw.line((150, 1660, 260, 1660), fill=COLORS["line"], width=4)
    draw.line((4340, 2260, 4440, 2260), fill=COLORS["line"], width=4)
    draw.line((4340, 2830, 4440, 2830), fill=COLORS["line"], width=4)

    # Legend and correction notes.
    legend_y = 3205
    draw.rounded_rectangle((280, legend_y, 4320, 3405), radius=14, fill=(245, 248, 252), outline=COLORS["line"], width=2)
    notes = [
        "Legend: white = actor use case | blue = required included step | green = system integration",
        "Applicant type is mandatory (Freshman or Alumni): Register Account <<include>> Select Applicant Type. No <<extend>> from applicant type.",
        "93% is a percentage computed from simulated database GPA as ((5 - GPA) / 4) x 100; grades are not faculty-encoded and Random Forest ranks financial need only.",
    ]
    note_font = font(24)
    for i, note in enumerate(notes):
        draw.text((320, legend_y + 18 + i * 54), note, font=note_font, fill=COLORS["ink"])

    DIAGRAM.parent.mkdir(parents=True, exist_ok=True)
    img.save(DIAGRAM)
    return DIAGRAM


def replace_figure4(blob: bytes) -> None:
    doc = Document(DOCX)
    part = doc.part.rels[FIGURE4_RID].target_part
    part._blob = blob
    doc.save(DOCX)


def main() -> None:
    diagram = build_diagram()
    blob = diagram.read_bytes()
    DOWNLOAD_COPY.write_bytes(blob)
    backup = DOCX.with_name("magbar1-5_BACKUP_BEFORE_USECASE_IMAGE.docx")
    if not backup.exists():
        shutil.copy2(DOCX, backup)
        print("Backup:", backup)
    replace_figure4(blob)
    print("Diagram:", diagram)
    print("Download copy:", DOWNLOAD_COPY)
    print("Figure 4 replaced in:", DOCX)


if __name__ == "__main__":
    main()
