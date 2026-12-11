"""Generate simulated BIR Form 1701-MS ITR images from the official PDF.

All applicant names/incomes are fabricated synthetic demo data. The reference
template is the BIR fillable 1701-MS (August 2024) PDF; its AcroForm fields are
filled in memory and each page is rendered to PNG. The rendered images keep the
official labels the OCR pipeline keys on:

  * Page 1 Item 8 - Taxpayer's Name (name verification)
  * Page 2 Item 1 - Gross Compensation Income (ranking income)

The PDF is cached in the local temp folder, not added to the repository.

Usage:  py -3 docs/scripts/generate_bir_itr_images.py
"""
import csv
import os
import tempfile
import urllib.request

import pymupdf

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMAGES = os.path.join(BASE, "docs", "dummy_test_data", "images")
MANIFEST = os.path.join(BASE, "docs", "dummy_test_data", "students.csv")

PDF_URL = (
    "https://bir-cdn.bir.gov.ph/BIR/pdf/"
    "1701-MS%20August%202024%20Fillable_01.pdf"
)
CACHE_DIR = os.path.join(tempfile.gettempdir(), "opencode")
PDF_PATH = os.path.join(CACHE_DIR, "1701-MS_August_2024_Fillable_01.pdf")


def load_students():
    """Read the already-generated dummy manifest (no import side effects)."""
    with open(MANIFEST, newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    return [
        (
            row["student_no"],
            row["student_name"],
            row["itr_item8_name"],
            int(row["declared_annual_income"]),
            int(row["family_size"]),
            row["program"],
        )
        for row in rows
    ]


def ensure_pdf() -> str:
    """Download the official fillable form once, into a local temp cache."""
    os.makedirs(CACHE_DIR, exist_ok=True)
    if not os.path.isfile(PDF_PATH) or os.path.getsize(PDF_PATH) < 100_000:
        print(f"Downloading BIR reference: {PDF_URL}")
        urllib.request.urlretrieve(PDF_URL, PDF_PATH)
    print(f"Reference template: {PDF_PATH} ({os.path.getsize(PDF_PATH):,} bytes)")
    return PDF_PATH


def fill(page, mapping):
    """Fill named AcroForm fields; report any expected field that is missing."""
    widgets = {w.field_name: w for w in page.widgets() or []}
    missing = []
    for field, value in mapping.items():
        widget = widgets.get(field)
        if widget is None:
            missing.append(field)
            continue
        widget.field_value = value
        widget.update()
    return missing


def make_itr(student, template_path):
    """Render the two filled 1701-MS pages for one student tuple."""
    no, _applicant, itr_name, income, _size, _program = student
    digits = no.replace("-", "")
    tin = f"{digits[:3]}-{digits[3:6]}-{digits[6:]}"
    tax = round(income * 0.06)  # simulated 6% effective rate, no centavos

    doc = pymupdf.open(template_path)
    page1, page2 = doc[0], doc[1]

    page1_fields = {
        "YEAR MM": "12",
        "YEAR YY": "2024",
        "Civil Status": "SINGLE",
        "A TaxpayerFiler6 Taxpayer Identification Number TIN": tin,
        "A TaxpayerFiler7 RDO Code": "074",
        (
            "A TaxpayerFiler8 Taxpayers Name Last Name First Name Suffix "
            "Middle Name ESTATE OF First Name Middle Name Last Name TRUST FAO "
            "First Name Middle Name Last Name"
        ): itr_name,
        "A TaxpayerFiler9 Email Address": f"student{digits}@example.test",
        "A TaxpayerFiler10 Contact Number LandlineCellphone No": "0917" + digits[-7:],
        "Compensation": True,
        "Graduated": True,
        "Optional Standard Deduction OSD": True,
        "N/A": True,
        "AMENDED N": True,
        "SHORT RETURN N": True,
        "ATC": "II011",
        "ATC DESC": "Compensation Income",
        "22A ITD": f"{tax:,}",
        "23 TOTAL ITD": f"{tax:,}",
        "24A TC": f"{tax:,}",
        "25A PAYABLE": "0",
        "26A 2ND INSTALL": "0",
        "27A TAX PAYABLE": "0",
        "29 TOTAL": "0",
        "30 AGGREGATE": "0",
        "Agree": True,
        "33 NAME": itr_name,
        "34 TIN": tin,
        "35 Number of Attachments": "2",
    }
    page2_fields = {
        "TIN P2": tin,
        "P2 TP NAME": itr_name,
        "A TaxpayerFiler_P2": f"{income:,}",
        "P2 2": "0",
        "P2 3": f"{income:,}",
        "P2 4": f"{tax:,}",
        "P2 15": f"{income:,}",
        "P2 18B": f"{tax:,}",
        "P2 V5": f"{tax:,}",
        "P2 V10": f"{tax:,}",
    }

    missing = fill(page1, page1_fields) + fill(page2, page2_fields)
    if missing:
        raise SystemExit(f"{no}: missing 1701-MS fields: {missing}")

    paths = []
    for page, suffix in ((page1, "p1"), (page2, "p2")):
        out = os.path.join(IMAGES, f"{digits}_ITR_{suffix}.png")
        page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False).save(out)
        paths.append(out)
    doc.close()
    return paths


def main():
    template_path = ensure_pdf()
    students = load_students()
    os.makedirs(IMAGES, exist_ok=True)
    for student in students:
        p1, p2 = make_itr(student, template_path)
        print(
            f"{student[0]}: {os.path.basename(p1)} / {os.path.basename(p2)} "
            f"(income {student[3]:,})"
        )
    print(f"\nGenerated official-layout ITR images for {len(students)} dummy students.")


if __name__ == "__main__":
    main()
