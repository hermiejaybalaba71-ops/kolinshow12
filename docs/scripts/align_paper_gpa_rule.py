"""Align the active paper's abstract + Chapters 1-3 with the applied system.

Only paragraphs before the Heading 1 CHAPTER 4 marker are edited. Chapters 4-5
and the appendix are never touched. Run from the repository root:

    py -3 docs/scripts/align_paper_gpa_rule.py
"""
from __future__ import annotations

import re
import shutil
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

DOCX = Path(r"C:\Users\Administrator\Downloads\magbar1-5.docx")
BACKUP = DOCX.with_name("magbar1-5_BACKUP_BEFORE_GPA_RULE_ALIGN.docx")

# Ordered substitutions. Each must match at least once in the scoped text.
SUBSTITUTIONS: list[tuple[str, str]] = [
    (
        r"percentage equivalent of a scholar's GWA falls below the 93% CHED maintaining-grade guideline",
        "simulated database GPA converted with ((5 − GPA) / 4) × 100 falls below the 93% CHED maintaining-grade percentage",
    ),
    (
        r"percentage equivalent of a scholar’s GWA falls below the 93% CHED maintaining-grade guideline",
        "simulated database GPA converted with ((5 − GPA) / 4) × 100 falls below the 93% CHED maintaining-grade percentage",
    ),
    (
        r"verified their identity and enrollment with a simulated Registrar Information System \(RIS\) containing student information and grades for testing",
        'verified their Student ID, full name and Enrolled status against the simulated Registrar database containing student information and GPA for testing',
    ),
    (
        r"The Early Warning Monitoring Feature \(EWMF\) read simulated RIS grades in Prelim → Midterm → Semi-final → Final order, converted GWA to a percentage with \(\(5 − GWA\) / 4\) × 100, and alerted students and faculty when the percentage fell below the 93% CHED maintaining-grade guideline",
        "The Early Warning Monitoring Feature (EWMF) read the GPA from the simulated Registrar database, converted it with ((5 − GPA) / 4) × 100, and alerted students and faculty when the percentage fell below the 93% CHED maintaining-grade percentage (GPA worse than 1.28). Students with an active alert were blocked from applying to programs requiring the 93% maintaining grade",
    ),
    (
        r"The Early-Warning Monitoring feature applied a rule-based check to simulated RIS grades read in the order Prelim → Midterm → Semi-final → Final: it converted GWA to a percentage with \(\(5 - GWA\) / 4\) × 100 and alerted faculty when the percentage fell below the 93% maintaining-grade guideline set in CHED scholarship guidelines",
        "The Early-Warning Monitoring feature applied a rule-based check to the GPA in the simulated Registrar database: it converted GPA to a percentage with ((5 − GPA) / 4) × 100 and alerted faculty when the percentage fell below the 93% maintaining-grade guideline set in CHED scholarship guidelines",
    ),
    (
        r"applies a rule-based early-warning check that converts GWA from simulated RIS grades read in the order Prelim -> Midterm -> Semi-final -> Final to a percentage using \(\(5 - GWA\) / 4\) x 100 and flags a scholar when the percentage is below 93%",
        "applies a rule-based early-warning check that converts the simulated database GPA to a percentage using ((5 − GPA) / 4) × 100 and flags a scholar when the percentage is below 93%",
    ),
    (
        r"reads? simulated RIS grades in the order Prelim -> Midterm -> Semi-final -> Final, converts GWA to a percentage with \(\(5\s*[−-]\s*(?:GPA|GWA)\)\s*/\s*4\)\s*[×x]\s*100",
        "reads the simulated database GPA, converts it to a percentage with ((5 − GPA) / 4) × 100",
    ),
    (
        r"Receive Early-Warning Alerts [–-] Getting notified when the percentage equivalent of a scholar’s GWA falls below the 93% CHED maintaining-grade guideline",
        "Receive 93% Maintenance Alerts – Getting notified when the simulated database GPA converts to below the 93% CHED maintaining-grade percentage",
    ),
    (
        r"evaluates student's academic status based on the percentage-equivalent GWA below the 93% CHED maintaining-grade guideline",
        "evaluates student's academic status from the simulated database GPA, flagging it when ((5 − GPA) / 4) × 100 is below the 93% CHED maintaining-grade guideline",
    ),
    (
        r"The system computes the percentage equivalent of the GWA as \(\(5 - GWA\) / 4\) x 100 from simulated RIS grades read in the order Prelim -> Midterm -> Semi-final -> Final and flags a student when the percentage is below 93%",
        "The system computes the percentage equivalent of the simulated database GPA as ((5 − GPA) / 4) × 100 and flags a student when the percentage is below 93%",
    ),
    (
        r"To validate the system, a simulated registrar enrollment and grades database has also been used to check that a Student ID or name is that of a registered student, as access to the actual school's registrar's information system is limited by data confidentiality policies",
        'To validate the system, the simulated Registrar database has also been used to match Student ID and full name and confirm Enrolled status, as access to the actual school\'s registrar information system is limited by data confidentiality policies',
    ),
    (
        r"The system starts with user registration and management, then validates the student information, enrollment information and grades from the registrar database",
        "The system starts with user registration and management, then validates applicant data and enrollment (Student ID, full name, Enrolled status) and reads the GPA from the simulated Registrar database",
    ),
    (
        r"validate student enrolment data based on integrated registrar data",
        "validate student enrollment data based on simulated Registrar data (Student ID, full name, Enrolled status)",
    ),
    (
        r"Student identity, enrollment eligibility, academic records, and scholarship eligibility checked through simulated Registrar Information System",
        "Student identity and enrollment eligibility (Student ID, full name, Enrolled status), academic records, and scholarship eligibility checked through the simulated Registrar Information System",
    ),
    (
        r"where the user created an account\. The system captured the student's ID and full name from the simulated Registrar Information System to check whether the account matched a registered St\. Peter's College student",
        "where the user created an account. The system matched the student's ID and full name against the simulated Registrar database and confirmed the Enrolled status to check whether the account matched a registered St. Peter's College student",
    ),
    (
        r"raised a rule-based alert when the percentage equivalent of the GWA computed from the transcript was below the 93% CHED maintaining-grade guideline",
        "raised a rule-based alert when the simulated database GPA converted with ((5 − GPA) / 4) × 100 was below the 93% CHED maintaining-grade guideline",
    ),
    (
        r"an early warning was raised when the percentage equivalent of the student's GWA was below 93%",
        "an early warning was raised when the simulated database GPA converted with ((5 − GPA) / 4) × 100 was below 93%",
    ),
    (
        r"Academic standing is converted from the 1\.00–5\.00 GWA scale to a percentage with \(\(5 − GWA\) / 4\) × 100",
        "Academic standing is converted from the simulated database GPA on the 1.00–5.00 scale to a percentage with ((5 − GPA) / 4) × 100",
    ),
    (
        r"The rule-based Early Warning Monitoring Feature alerted faculty when the percentage-equivalent GWA fell below the 93% CHED guideline",
        "The rule-based Early Warning Monitoring Feature alerted faculty when the simulated database GPA converted to below the 93% CHED guideline",
    ),
    (
        r"alert scholars when the percentage equivalent of their GWA is below the 93% CHED maintaining-grade guideline",
        "alert scholars when their simulated database GPA converts to below the 93% CHED maintaining-grade percentage",
    ),
    (
        r"send alerts when the percentage equivalent of the GWA falls below the 93% guideline",
        "send alerts when the simulated database GPA converts to below the 93% guideline",
    ),
    (
        r"when the percentage equivalent of the GWA falls below the 93% CHED maintaining-grade guideline",
        "when the simulated database GPA converts to below the 93% CHED maintaining-grade percentage",
    ),
    (
        r"Receive Early-Warning Alerts – Getting notified when the percentage equivalent of a scholar’s GWA falls below the 93% CHED maintaining-grade guideline",
        "Receive 93% Maintenance Alerts – Getting notified when the simulated database GPA converts to below the 93% CHED maintaining-grade percentage",
    ),
    (
        r"when the scholar's grade falls below the maintaining grade",
        "when the scholar's simulated database GPA converts to below the 93% maintaining-grade percentage",
    ),
    (
        r"whose academic average falls below the required maintaining grade",
        "whose simulated database GPA converts to below the required 93% maintaining-grade percentage",
    ),
    (
        r"identify students whose percentage-equivalent GWA falls below the 93% CHED maintaining-grade guideline and create alerts for timely intervention",
        "identify students whose simulated database GPA converts to below the 93% CHED maintaining-grade percentage and create alerts for timely intervention; students with an active alert are blocked from applying to programs requiring the 93% maintaining grade",
    ),
    (
        r"percentage-equivalent GWA",
        "simulated-database-GPA percentage",
    ),
    (
        r"percentage equivalent of the GWA",
        "simulated database GPA percentage",
    ),
    (
        r"percentage equivalent of the scholar's GWA",
        "simulated database GPA percentage",
    ),
    (
        r"percentage equivalent of the student's GWA",
        "simulated database GPA percentage",
    ),
    (
        r"\(\(5 - GWA\) / 4\) x 100",
        "((5 − GPA) / 4) × 100",
    ),
    (
        r"\(\(5 − GWA\) / 4\) × 100",
        "((5 − GPA) / 4) × 100",
    ),
    # Framework alignment with the live Next.js application.
    (
        r"The front end was developed with React\.js and Vite, the back end with Python \(FastAPI\), and the centralized database with Supabase \(PostgreSQL\)\.",
        "The platform was implemented with Next.js (React/TypeScript) using App Router route handlers for the back-end services, and the centralized database with Supabase (PostgreSQL).",
    ),
    (
        r"Developed with React\.js and Vite, the Presentation Layer represents the user interface of the system\.",
        "Developed with Next.js (React/TypeScript), the Presentation Layer represents the user interface of the system.",
    ),
    (
        r"The Application Layer, which is implemented in Python \(FastAPI\), includes business logic for the system\.",
        "The Application Layer, which is implemented as Next.js route handlers, includes business logic for the system.",
    ),
    (
        r"The system architecture of the proposed platform is depicted in figure 2\. The Presentation Layer \(React\.js/Vite\) interfaces with the Application Layer \(FastAPI\) via HTTP/REST API,",
        "The system architecture of the proposed platform is depicted in figure 2. The Presentation Layer (Next.js/React) calls the Application Layer route handlers within the same Next.js application,",
    ),
    (
        r"b\. Admin Module \(Admin Interface & Backend Services with FastAPI\)",
        "b. Admin Module (Admin Interface and Next.js Route Handlers)",
    ),
    (
        r"The backend services are implemented in Python using FastAPI framework\. The frontend is created with React\.js using Vite framework\.",
        "The backend services are implemented as Next.js App Router route handlers in TypeScript. The frontend is built with React components in the same Next.js application.",
    ),
    (
        r"React\.js with Vite",
        "Next.js (React/TypeScript)",
    ),
    (
        r"Python \(FastAPI\)",
        "Next.js route handlers (TypeScript)",
    ),
]


def main() -> None:
    doc = Document(DOCX)
    scoped: list[Paragraph] = []
    for child in doc.element.body.iterchildren():
        if child.tag.endswith("}p"):
            p = Paragraph(child, doc)
            if p.text.strip() == "CHAPTER 4" and (p.style.name or "") == "Heading 1":
                break
            scoped.append(p)
        elif child.tag.endswith("}tbl"):
            for row in Table(child, doc).rows:
                for cell in row.cells:
                    scoped.extend(Paragraph(c, doc) for c in cell._tc.iterchildren() if c.tag.endswith("}p"))
    hits = {i: 0 for i in range(len(SUBSTITUTIONS))}
    for p in scoped:
        original = p.text
        text = original
        for i, (pattern, replacement) in enumerate(SUBSTITUTIONS):
            new = re.sub(pattern, replacement, text)
            if new != text:
                hits[i] += 1
                text = new
        if text != original and p.runs:
            p.runs[0].text = text
            for run in p.runs[1:]:
                run.text = ""
        elif text != original:
            p.add_run(text)

    missing = [SUBSTITUTIONS[i][0][:70] for i, n in hits.items() if n == 0]
    if missing:
        print("WARNING: patterns with no match (check manually):")
        for item in missing:
            print("  -", item.encode("ascii", "backslashreplace").decode("ascii"))

    if not BACKUP.exists():
        shutil.copy2(DOCX, BACKUP)
        print("Backup:", BACKUP)
    doc.save(DOCX)
    print("Saved:", DOCX)
    print("Substitutions applied:", sum(1 for n in hits.values() if n > 0), "of", len(SUBSTITUTIONS))


if __name__ == "__main__":
    main()
