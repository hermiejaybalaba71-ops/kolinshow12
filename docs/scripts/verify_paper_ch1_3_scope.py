"""Verify that the active paper's abstract + Chapters 1-3 are panel-fix aligned.

The script reads the DOCX in memory, stops at the first Heading 1 CHAPTER 4
paragraph, and checks that stale wording is absent and the agreed fixes are
present. Chapters 4-5 and the appendix are never modified.
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
import zipfile
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

DEFAULT_DOCX = Path(r"C:\Users\Administrator\Downloads\magbar1-5.docx")
ROOT = Path(__file__).resolve().parents[2]
FIGURE2_PNG = ROOT / "docs" / "diagrams" / "system_architecture_figure2_corrected.png"
FIGURE4_PNG = ROOT / "docs" / "diagrams" / "use_case_diagram_corrected.png"
FIGURE2_MEDIA = "word/media/image5.png"
FIGURE4_MEDIA = "word/media/image7.png"

# Forbidden in the abstract and Chapters 1-3. Patterns are deliberately narrow:
# "25 students" and "not annual income alone" are valid and must not match.
STALE_PATTERNS: dict[str, str] = {
    "future tense": r"\b(?:will|shall)\b|will be|is expected to|are expected to|proposed system will|The system will",
    "old citations": r"Hu et al\. \(2014\)|Liz-Dom(?:í|i)nguez|Mitchell \(1997\)",
    "old framework wording": r"FastAPI|\bVite\b|\bFlask\b|guidance personnel|guidance staff|adopted survey questionnaire|researcher-made survey questionnaire",
    "old respondent basis": r"25 respondents|twenty-five \(25\) respondents|both specific objectives|same individual also serves|24 unique respondents",
    "old grade wording": r"grade falls below 93%|grade Point Average falls below 93%|GPA falls below 93%|falls below 93% maintaining grade",
    "faculty-encoded grade source": r"faculty-encoded|faculty encoded|faculty preliminary encoding|projected (?:final|period|grade)",
    "period-projection rule": r"Prelim\s*(?:→|->|&rarr;)\s*Midterm|Sem[if]inal.*projected|four grading periods in order",
    "old DFD wording": r"Figure 6\. Data Flow Diagram \(Level 0\)",
    "old title/date": r"DECEMBER 2026|Monitoring For System HEIs",
    "old ITR-only wording": (
        r"OCR-based ITR reading|Scope of the ITR \(Income Tax Return\)|"
        r"Optical Character Recognition of ITR documents|submitted through the ITR\.|"
        r"Income Tax Return \(ITR\) image|Submit Income Tax Return \(ITR\)|"
        r"uploading ITR or family annual income|according to their Income Tax Return \(ITR\)|"
        r"particularly the ITR information"
    ),
    "income-only RF wording": r"(?<!not )annual income alone|sole indicator",
    "old usecase table numbering": r"Table 18\. FACULTY_INTERVENTIONS",
    "old usecase names": (
        r"^(?:Freshman or Alumni|Import File of Approved and Application Records|"
        r"Scholarships Updates Notifications and Dashboard|"
        r"Receive Early-Warning Alerts Detection|"
        r"Receive and Export Final Approved Scholarship List|"
        r"View Prioritized Applicant Base on ML Ranking Result|"
        r"System Announcements)$"
    ),
    "old Figure 2 role labels": (
        r"Get Early-Warning Alerts|Import and Export of Application Records|"
        r"Import CHED-Approved List|View Approve List|Receive Application Data"
    ),
}

# Required evidence in the abstract and Chapters 1-3.
REQUIRED_PATTERNS: dict[str, str] = {
    "HEIs title": r"Monitoring System for HEIs",
    "January 2026 date": r"JANUARY 2026",
    "33-respondent basis": r"33 respondents",
    "Next.js framework": r"Next\.js route handlers|App Router route handlers",
    "role-specific instrument": r"role-specific questionnaire",
    "developer exclusion": r"Developers and researcher-coders were excluded",
    "separate CHED respondent": r"they were different individuals",
    "Figure 6 Level 1": r"Figure 6\. Data Flow Diagram \(Level 1\)",
    "Barangay alternative": r"Barangay Certificate of Indigency with a labelled income threshold",
    "no-ITR upload alternatives": r"when no ITR is available",
    "payslip manual-only": r"payslips?[^.]{0,200}manual verification",
    "simulated proof data privacy": r"simulated or synthetic proof-of-income",
    "manual-only documents": r"manual verification only",
    "10 MB limit": r"up to 10 MB",
    "rule-based warning": r"rule-based",
    "93% percentage rule": r"\(\(5\s*[−-]\s*(?:GPA|GWA)\)\s*/\s*4\)\s*[×x]\s*100",
    "simulated database GPA source": r"simulated (?:database|Registrar database) GPA",
    "enrollment validation by ID and name": r"Student ID.{0,160}full name.{0,160}Enrolled|Student ID and full name.{0,160}Enrolled",
    "application block for 93% programs": r"blocked from (?:applying|submitting).{0,160}(?:93%|CHED)|programs? requiring the 93% maintaining grade",
    "five RF features, not income alone": r"not annual income alone",
    "RF/OCR objective": r"3\. To evaluate the Random Forest ranking model and the OCR component",
    "RF AUC evidence": r"AUC 0\.7789",
    "OCR income evidence": r"20/20 annual-income extractions",
    "OCR name evidence": r"20/20 applicant-name extractions.*0 mismatches",
    "FIES workbook": r"FIES_PUF_2025_TRAIN\.xlsx",
    "mobile-browser limit": r"no native mobile application and no separately optimized mobile-friendly version",
    "audit-only OCR match": r"only as an audit record",
    "table 17A caption": r"Table 17A\. FACULTY_INTERVENTIONS",
    "usecase title and arrow legend": r"Dashed arrows labelled <<include>>.*<<extend>>.*Early-Warning Monitoring System for HEIs",
    "applicant include mandatory": r"Register Account includes Validate Applicant Data and Select Applicant Type; applicant type is mandatory",
    "student alert use case": r"Receive 93% Maintenance Alerts",
    "admin missing cases restored": r"View Imported Records|Configure Program Requirements|Verify Income via OCR",
    "faculty alert refresh case": r"Refresh 93% Alerts",
    "faculty actor naming": r"Faculty Member use case name, actor and description from UC01-UC05",
    "figure2 admin view application": r"View Application - Review submitted application records",
    "figure2 no import claims": r"parsed rows are not imported into the database",
    "figure2 CHED final list": r"View CHED Final List - View the final approved scholar list",
    "figure2 CHED return list": r"Return Approved List to Administrator",
    "figure2 faculty no grade encoding": r"faculty do not encode grades",
    "figure2 Payslip spelling": r"Payslip is verified manually",
    "figure2 student alert function": r"Receive 93% Maintenance Alerts - Get an alert when the simulated database GPA",
    "respondent external IT experts": r"IT Expert \(External Non-Developer\)",
}


def build_lines(docx: Path) -> list[str]:
    """Reproduce the line format of extract_docx_text.py without writing a file."""
    doc = Document(docx)
    lines: list[str] = []
    p_idx = 0
    t_idx = 0
    for child in doc.element.body.iterchildren():
        if child.tag.endswith("}p"):
            p = Paragraph(child, doc)
            text = p.text.strip()
            p_idx += 1
            if text:
                style = p.style.name if p.style is not None else ""
                lines.append(f"[P{p_idx:04d}][{style}] {text}")
        elif child.tag.endswith("}tbl"):
            t_idx += 1
            table = Table(child, doc)
            lines.append(f"[T{t_idx:03d}] TABLE {len(table.rows)}x{len(table.columns)}")
            for r_idx, row in enumerate(table.rows, start=1):
                cells = [
                    " / ".join(x.strip() for x in cell.text.splitlines() if x.strip())
                    for cell in row.cells
                ]
                lines.append(f"[T{t_idx:03d}R{r_idx:03d}] " + " | ".join(cells))
    return lines


def verify_embedded_images(docx: Path) -> int:
    """Check that Figure 2 and Figure 4 match their deterministic generators."""
    print("\nEmbedded figure images (expected: match generated PNGs):")
    failures = 0
    checks = [
        ("Figure 2", FIGURE2_MEDIA, FIGURE2_PNG),
        ("Figure 4", FIGURE4_MEDIA, FIGURE4_PNG),
    ]
    try:
        with zipfile.ZipFile(docx) as archive:
            for label, media, generated in checks:
                if not generated.exists():
                    print(f"FAIL {label}: generated PNG missing at {generated}")
                    failures += 1
                    continue
                try:
                    embedded = archive.read(media)
                except KeyError:
                    print(f"FAIL {label}: {media} missing from DOCX")
                    failures += 1
                    continue
                embedded_md5 = hashlib.md5(embedded).hexdigest()
                generated_md5 = hashlib.md5(generated.read_bytes()).hexdigest()
                status = "OK  " if embedded_md5 == generated_md5 else "FAIL"
                print(f"{status} {label}: {embedded_md5}")
                if embedded_md5 != generated_md5:
                    print(f"       expected {generated_md5} from {generated.name}")
                    failures += 1
    except zipfile.BadZipFile as exc:
        print(f"FAIL: could not open DOCX as a zip archive: {exc}")
        return 1
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--docx", type=Path, default=DEFAULT_DOCX)
    parser.add_argument("--out", type=Path, help="Optional path for the pre-Chapter-4 text slice")
    args = parser.parse_args()

    lines = build_lines(args.docx)
    chapter4 = next(
        (
            i
            for i, line in enumerate(lines)
            if re.match(r"^\[P\d{4}\]\[Heading 1\] CHAPTER 4\s*$", line)
        ),
        None,
    )
    if chapter4 is None:
        print("FAIL: Heading 1 CHAPTER 4 marker was not found; no scope check was run.")
        return 2

    scoped = lines[:chapter4]
    if args.out:
        args.out.write_text("\n".join(scoped) + "\n", encoding="utf-8")

    print(f"Scoped lines: {len(scoped)} (stopped before line {chapter4 + 1})")
    failures = 0

    print("\nStale patterns (expected: absent):")
    for label, pattern in STALE_PATTERNS.items():
        hits = [line for line in scoped if re.search(pattern, line, re.IGNORECASE)]
        status = "OK  " if not hits else "FAIL"
        print(f"{status} {label}")
        for hit in hits[:5]:
            print(f"       {hit[:180]}")
        failures += len(hits)

    print("\nRequired patterns (expected: present):")
    for label, pattern in REQUIRED_PATTERNS.items():
        hits = [line for line in scoped if re.search(pattern, line, re.IGNORECASE | re.DOTALL)]
        status = "OK  " if hits else "FAIL"
        print(f"{status} {label}")
        if not hits:
            failures += 1

    failures += verify_embedded_images(args.docx)

    print(f"\nResult: {'PASS' if failures == 0 else f'FAIL ({failures} issue(s))'}")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
