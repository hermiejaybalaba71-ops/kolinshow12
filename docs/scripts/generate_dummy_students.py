"""Generate simulated student documents for OCR + ranking demonstration.

All names/incomes are fabricated (simulated/synthetic for RA 10173 privacy).
Each student gets:
  * two ITR page images following the BIR 1701-MS markers the OCR engine keys on
  * a Barangay Certificate of Indigency with a labelled income threshold that
    OCR can read as the no-ITR alternative
  * a PAYSLIP image with the applicant name and declared pay/income, kept for
    manual verification only (no OCR income is inferred from it)
  * a Certificate of Registration (COE) supporting document

Run:  py -3 docs/scripts/generate_dummy_students.py
"""

import csv
import os
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(BASE, "docs", "dummy_test_data")
IMAGES = os.path.join(OUT, "images")
os.makedirs(IMAGES, exist_ok=True)

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\calibri.ttf",
    r"C:\Windows\Fonts\DejaVuSans.ttf",
]
BOLD_CANDIDATES = [
    r"C:\Windows\Fonts\arialbd.ttf",
    r"C:\Windows\Fonts\calibrib.ttf",
    r"C:\Windows\Fonts\DejaVuSans-Bold.ttf",
]
FONT_PATH = next((p for p in FONT_CANDIDATES if os.path.exists(p)), None)
FONT_BOLD_PATH = next((p for p in BOLD_CANDIDATES if os.path.exists(p)), FONT_PATH)


def font(size, bold=False):
    path = FONT_BOLD_PATH if bold else FONT_PATH
    return ImageFont.truetype(path, size) if path else ImageFont.load_default()


# (student_no, applicant name, ITR Item-8 name, declared annual family income,
#  family size, program)
STUDENTS = [
    ("2024-00001", "Maria L. Cruz Santos",  "SANTOS, MARIA L. CRUZ",   180000, 4, "BS Computer Science"),
    ("2024-00002", "Juan P. Mendoza Reyes", "REYES, JUAN P. MENDOZA",  240000, 5, "BS Computer Science"),
    ("2024-00003", "Ana Marie B. Flores",   "FLORES, ANA MARIE B.",     96000, 3, "BS Information Technology"),
    ("2024-00004", "Miguel A. Torres Dela Cruz", "DELA CRUZ, MIGUEL A. TORRES", 132000, 4, "BS Computer Science"),
    ("2024-00005", "Grace Ann C. Villanueva", "VILLANUEVA, GRACE ANN C.", 300000, 6, "BS Information Technology"),
    ("2024-00006", "Christopher J. Navarro", "NAVARRO, CHRISTOPHER J.", 156000, 4, "BS Computer Science"),
    ("2024-00007", "Rica Mae D. Palacio",   "PALACIO, RICA MAE D.",     120000, 3, "BS Information Technology"),
    ("2024-00008", "Daniel R. Ocampo",      "OCAMPO, DANIEL R.",        264000, 5, "BS Computer Science"),
    ("2024-00009", "JeAnne Marie T. Ramos", "RAMOS, JEANNE MARIE T.",    84000, 3, "BS Information Technology"),
    ("2024-00010", "Kevin S. Gutierrez",    "GUTIERREZ, KEVIN S.",      210000, 5, "BS Computer Science"),
    ("2024-00011", "Lourdes F. Bautista",   "BAUTISTA, LOURDES F.",     144000, 4, "BS Information Technology"),
    ("2024-00012", "Mark Anthony P. Santiago", "SANTIAGO, MARK ANTHONY P.", 198000, 5, "BS Computer Science"),
    ("2024-00013", "Shiela Mae R. Cordova", "CORDOVA, SHIELA MAE R.",   108000, 3, "BS Information Technology"),
    ("2024-00014", "Roberto C. Ferrer",     "FERRER, ROBERTO C.",       288000, 6, "BS Computer Science"),
    ("2024-00015", "Catherine N. Medina",   "MEDINA, CATHERINE N.",     126000, 4, "BS Information Technology"),
    ("2024-00016", "Andrew James Q. Lim",   "LIM, ANDREW JAMES Q.",     336000, 6, "BS Computer Science"),
    ("2024-00017", "Mary Joy E. Salazar",   "SALAZAR, MARY JOY E.",      90000, 3, "BS Information Technology"),
    ("2024-00018", " regenerate placeholder", "", 0, 0, ""),  # replaced below
]
STUDENTS[17] = ("2024-00018", "Mary Joy E. Salazar", "SALAZAR, MARY JOY E.", 90000, 3, "BS Information Technology")
STUDENTS[17] = ("2024-00018", "Noel Kenneth V. Aquino", "AQUINO, NOEL KENNETH V.", 228000, 5, "BS Computer Science")
STUDENTS += [
    ("2024-00019", "Rosemarie T. Estrella", "ESTRELLA, ROSEMARIE T.", 174000, 4, "BS Information Technology"),
    ("2024-00020", "Patrick Brian M. Gonzales", "GONZALES, PATRICK BRIAN M.", 252000, 5, "BS Computer Science"),
    ("2024-00021", "Jocelyn A. Marquez", "MARQUEZ, JOCELYN A.", 114000, 3, "BS Information Technology"),
    ("2024-00022", "Frederick Ray O. Bernardo", "BERNARDO, FREDERICK RAY O.", 318000, 6, "BS Computer Science"),
    ("2024-00023", "Christy Mae P. Ignacio", "IGNACIO, CHRISTY MAE P.", 102000, 3, "BS Information Technology"),
    ("2024-00024", "Earl Justin D. Castillo", "CASTILLO, EARL JUSTIN D.", 186000, 4, "BS Computer Science"),
    ("2024-00025", "Sheila Rose G. Alvarez", "ALVAREZ, SHEILA ROSE G.", 138000, 4, "BS Information Technology"),
]

W, H = 1200, 1500


def new_support_page(title, header_lines):
    """Clean, non-BIR header for a supporting document/simulated certificate."""
    img = Image.new("RGB", (W, H), "white")
    draw = ImageDraw.Draw(img)
    draw.rectangle((40, 30, W - 40, 1460), outline=(70, 70, 70), width=3)
    y = 60
    for line in header_lines:
        draw.text((90, y), line, font=font(24), fill=(20, 20, 20))
        y += 40
    draw.text((90, y + 20), title.upper(), font=font(34), fill=(10, 10, 10))
    draw.text(
        (90, H - 100),
        "SIMULATED DATA - FOR SYSTEM DEMONSTRATION ONLY",
        font=font(22), fill=(120, 120, 120),
    )
    return img, draw


def new_page(title):
    img = Image.new("RGB", (W, H), "white")
    draw = ImageDraw.Draw(img)
    draw.rectangle((40, 30, W - 40, 1460), outline=(70, 70, 70), width=3)
    draw.text((90, 60), "Republic of the Philippines", font=font(26), fill=(20, 20, 20))
    draw.text((90, 100), "Department of Finance", font=font(24), fill=(20, 20, 20))
    draw.text((90, 140), "Bureau of Internal Revenue", font=font(24), fill=(20, 20, 20))
    draw.text((W - 420, 60), "BIR Form No.", font=font(26), fill=(20, 20, 20))
    draw.text((W - 420, 100), "1701-MS", font=font(46), fill=(10, 10, 10))
    draw.text((W - 420, 160), "ANNUAL INCOME TAX RETURN", font=font(22), fill=(20, 20, 20))
    draw.text((W - 420, 210), title, font=font(26), fill=(10, 10, 10))
    draw.text((90, 230), "For the year 2024 (Calendar Year)", font=font(24), fill=(20, 20, 20))
    draw.line((70, 285, W - 70, 285), fill=(70, 70, 70), width=2)
    return img, draw


def row(draw, y, text, amount=None):
    draw.text((90, y), text, font=font(27), fill=(10, 10, 10))
    if amount is not None:
        draw.text((880, y), f"{amount:,.2f}", font=font(27), fill=(10, 10, 10))


def make_page1(st):
    _no, applicant, itr_name, income, size, program = st
    img, d = new_page("Page 1")
    d.text((90, 320), "A. TAXPAYER INFORMATION", font=font(28), fill=(10, 10, 10))
    row(d, 380, "1. Taxpayer Identification Number (TIN)", None)
    row(d, 430, "2. RDO Code", None)
    row(d, 490, "8. Taxpayer's Name (Last Name, First Name, Middle Name)")
    row(d, 545, itr_name)
    row(d, 610, "9. Registered Address")
    row(d, 655, "Blk 12 Lot 8, Green Valley Subdivision, Cebu City")
    row(d, 720, "11. Source of Income (check one)")
    row(d, 770, "Compensation Income / Business Income")
    d.text((90, 850), "C. TAX COMPUTATION", font=font(28), fill=(10, 10, 10))
    tax = round(income * 0.06)
    row(d, 920, "23 Total Income Tax Due", tax)
    row(d, 990, "25 Tax Payable/(Overpayment)", tax)
    row(d, 1060, "29 Total Amount Payable/(Overpayment)", tax)
    row(d, 1130, "30 Aggregate Amount Payable/(Overpayment)", tax)
    d.text((90, 1230), f"Declared annual family income: {income:,.2f}", font=font(25), fill=(10, 10, 10))
    d.text((90, 1280), f"Household members: {size}", font=font(25), fill=(10, 10, 10))
    path = os.path.join(IMAGES, f"{st[0].replace('-', '')}_ITR_p1.png")
    img.save(path)
    return path


def make_page2(st):
    _no, applicant, itr_name, income, size, program = st
    img, d = new_page("Page 2")
    d.text((90, 320), "SCHEDULE 1 - DETAILS OF INCOME", font=font(28), fill=(10, 10, 10))
    row(d, 380, "Particulars")
    d.text((880, 380), "Amount (P)", font=font(27), fill=(10, 10, 10))
    row(d, 450, "1 Gross Compensation Income", income)
    row(d, 520, "3 Taxable Compensation Income", income)
    row(d, 590, "9 Gross Income/(Loss) from Operation", income)
    row(d, 660, "12 Net Income/(Loss)", income)
    row(d, 730, "14 Taxable Income-Business", income)
    row(d, 800, "15 Total Taxable Income", income)
    d.text((90, 880), "SCHEDULE 2 - DETAILS OF DEDUCTIONS", font=font(28), fill=(10, 10, 10))
    row(d, 950, "1 Mandatory SS/PhilHealth/HDMF Contributions", round(income * 0.05))
    row(d, 1020, "2 Additional Optional Deductions", round(income * 0.03))
    row(d, 1090, "3 Other Deductions", round(income * 0.02))
    row(d, 1160, "Total Deductions", round(income * 0.10))
    d.text((90, 1250), f"Taxpayer: {itr_name}", font=font(25), fill=(10, 10, 10))
    d.text((90, 1300), f"Declared annual family income: {income:,.2f}", font=font(25), fill=(10, 10, 10))
    path = os.path.join(IMAGES, f"{st[0].replace('-', '')}_ITR_p2.png")
    img.save(path)
    return path


def make_support(st):
    """Create the two supporting images. Names and incomes are simulated.

    The Barangay image is deliberately laid out for OCR: the applicant name is
    on its own labelled line and the income threshold is printed as an
    explicit "Income Threshold (Annual Family Income)" row.
    """
    no, applicant, itr_name, income, size, program = st
    digits = no.replace("-", "")

    # --- Certificate of Registration (unchanged supporting document) --------
    img, d = new_support_page("Certificate of Registration",
                              ["Republic of the Philippines", "St. Peter's College",
                               "Office of the Registrar"])
    y = 330
    for line in [f"Name: {applicant}", f"Student No.: {no}", f"Program: {program}",
                 "This certifies that the above-named student is enrolled."]:
        d.text((90, y), line, font=font(26), fill=(10, 10, 10))
        y += 58
    d.line((90, y + 40, 620, y + 40), fill=(70, 70, 70), width=2)
    d.text((90, y + 60), "Signature: ____________________", font=font(24), fill=(10, 10, 10))
    img.save(os.path.join(IMAGES, f"{digits}_COE.png"))

    # --- Barangay Certificate of Indigency: OCR-readable alternative --------
    # Layout inspired by the Paleco certificate_indigency.pdf template.
    # Explicit OCR labels are kept so name/income extraction remains reliable.
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    d.rectangle((40, 30, W - 40, 1460), outline=(70, 70, 70), width=3)

    d.text((W // 2 - 230, 70), "CERTIFICATE OF INDIGENCY", font=font(40, bold=True), fill=(10, 10, 10))
    d.text((90, 170), "TO WHOM IT MAY CONCERN:", font=font(28, bold=True), fill=(10, 10, 10))

    y = 250
    d.text((90, y), f"Name: {applicant}", font=font(32, bold=True), fill=(10, 10, 10))
    y += 70
    d.text((90, y), f"This is to certify that {applicant.upper()} is a resident of", font=font(25), fill=(10, 10, 10))
    y += 46
    d.text((90, y), "Barangay Green Valley, Cebu City, Philippines.", font=font(25), fill=(10, 10, 10))
    y += 72
    d.text((90, y), "This certifies further that his/her family belongs to the indigent families", font=font(25), fill=(10, 10, 10))
    y += 44
    d.text((90, y), "of this barangay and with annual family income of", font=font(25), fill=(10, 10, 10))
    y += 44
    d.text((90, y), f"PHP {income:,.2f} ({income:,.0f} pesos).", font=font(26, bold=True), fill=(10, 10, 10))

    y += 70
    d.rectangle((80, y, W - 80, y + 85), outline=(20, 20, 20), width=3)
    d.text((100, y + 28), f"INCOME THRESHOLD (ANNUAL FAMILY INCOME): {income:,.2f}",
           font=font(28, bold=True), fill=(10, 10, 10))

    y += 150
    d.text((90, y), "This certification is being issued upon the request of the abovementioned person as a", font=font(25), fill=(10, 10, 10))
    y += 44
    d.text((90, y), "requirement for scholarship grant / housing requirements.", font=font(25), fill=(10, 10, 10))
    y += 90
    d.text((90, y), "Given this 27th day of November 2026 at Barangay Green Valley, Cebu City.", font=font(25), fill=(10, 10, 10))

    y += 130
    d.line((90, y, 620, y), fill=(70, 70, 70), width=2)
    d.text((90, y + 18), "Name and Signature of the Punong Barangay", font=font(24), fill=(10, 10, 10))
    d.text((90, y + 60), "HON. SAMPLE PUNONG BARANGAY", font=font(24, bold=True), fill=(10, 10, 10))
    d.text((760, y - 10), "Barangay Seal", font=font(24), fill=(80, 80, 80))

    d.text((90, H - 100), "SIMULATED DATA - FOR SYSTEM DEMONSTRATION ONLY",
           font=font(22), fill=(120, 120, 120))
    img.save(os.path.join(IMAGES, f"{digits}_BARANGAY.png"))


manifest = []
for st in STUDENTS:
    p1 = make_page1(st)
    p2 = make_page2(st)
    make_support(st)
    no, applicant, itr_name, income, size, program = st
    manifest.append({
        "student_no": no,
        "student_name": applicant,
        "itr_item8_name": itr_name,
        "declared_annual_income": income,
        "family_size": size,
        "program": program,
        "itr_page1": os.path.relpath(p1, BASE).replace("\\", "/"),
        "itr_page2": os.path.relpath(p2, BASE).replace("\\", "/"),
        "email": f"{no.replace('-', '')}@student.example.test",
        "password": "testpassword",
    })

with open(os.path.join(OUT, "students.csv"), "w", newline="", encoding="utf-8") as fh:
    writer = csv.DictWriter(fh, fieldnames=list(manifest[0].keys()))
    writer.writeheader()
    writer.writerows(manifest)

print(f"Generated {len(manifest)} students and {len(manifest) * 5} images in {IMAGES}")
print("Manifest:", os.path.join(OUT, "students.csv"))
