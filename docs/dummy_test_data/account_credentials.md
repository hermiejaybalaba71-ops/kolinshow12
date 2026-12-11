# Dummy Student Accounts — Login Credentials

All 25 accounts are **synthetic / simulated** and were provisioned into the live system for testing and demonstration only.

- **Password (all accounts):** `testpassword`
- **Username pattern:** `demo` + student number without the dash (e.g. `2024-00001` → `demo20240001`)
- **Login identifier:** either the username or the email below
- These accounts can also log in directly through the student portal.

| # | Student Number | Username | Email | Full Name | Password |
|---|----------------|----------|-------|-----------|----------|
| 1 | 2024-00001 | demo20240001 | 202400001@student.example.test | Maria L. Cruz Santos | testpassword |
| 2 | 2024-00002 | demo20240002 | 202400002@student.example.test | Juan P. Mendoza Reyes | testpassword |
| 3 | 2024-00003 | demo20240003 | 202400003@student.example.test | Ana Marie B. Flores | testpassword |
| 4 | 2024-00004 | demo20240004 | 202400004@student.example.test | Miguel A. Torres Dela Cruz | testpassword |
| 5 | 2024-00005 | demo20240005 | 202400005@student.example.test | Grace Ann C. Villanueva | testpassword |
| 6 | 2024-00006 | demo20240006 | 202400006@student.example.test | Christopher J. Navarro | testpassword |
| 7 | 2024-00007 | demo20240007 | 202400007@student.example.test | Rica Mae D. Palacio | testpassword |
| 8 | 2024-00008 | demo20240008 | 202400008@student.example.test | Daniel R. Ocampo | testpassword |
| 9 | 2024-00009 | demo20240009 | 202400009@student.example.test | JeAnne Marie T. Ramos | testpassword |
| 10 | 2024-00010 | demo20240010 | 202400010@student.example.test | Kevin S. Gutierrez | testpassword |
| 11 | 2024-00011 | demo20240011 | 202400011@student.example.test | Lourdes F. Bautista | testpassword |
| 12 | 2024-00012 | demo20240012 | 202400012@student.example.test | Mark Anthony P. Santiago | testpassword |
| 13 | 2024-00013 | demo20240013 | 202400013@student.example.test | Shiela Mae R. Cordova | testpassword |
| 14 | 2024-00014 | demo20240014 | 202400014@student.example.test | Roberto C. Ferrer | testpassword |
| 15 | 2024-00015 | demo20240015 | 202400015@student.example.test | Catherine N. Medina | testpassword |
| 16 | 2024-00016 | demo20240016 | 202400016@student.example.test | Andrew James Q. Lim | testpassword |
| 17 | 2024-00017 | demo20240017 | 202400017@student.example.test | Mary Joy E. Salazar | testpassword |
| 18 | 2024-00018 | demo20240018 | 202400018@student.example.test | Noel Kenneth V. Aquino | testpassword |
| 19 | 2024-00019 | demo20240019 | 202400019@student.example.test | Rosemarie T. Estrella | testpassword |
| 20 | 2024-00020 | demo20240020 | 202400020@student.example.test | Patrick Brian M. Gonzales | testpassword |
| 21 | 2024-00021 | demo20240021 | 202400021@student.example.test | Jocelyn A. Marquez | testpassword |
| 22 | 2024-00022 | demo20240022 | 202400022@student.example.test | Frederick Ray O. Bernardo | testpassword |
| 23 | 2024-00023 | demo20240023 | 202400023@student.example.test | Christy Mae P. Ignacio | testpassword |
| 24 | 2024-00024 | demo20240024 | 202400024@student.example.test | Earl Justin D. Castillo | testpassword |
| 25 | 2024-00025 | demo20240025 | 202400025@student.example.test | Sheila Rose G. Alvarez | testpassword |

## Notes
- Each account has both BIR Form 1701-MS ITR pages, a Certificate of Enrollment, a **Payslip** sheet, and a Barangay Certificate of Indigency (all simulated). The Barangay image prints the dummy name and labelled income threshold for OCR; the Payslip prints the name and income for manual verification only.
- Each has a simulated registrar record with grades/GPA and a submitted scholarship application.
- 6 at-risk accounts also carry an early-warning alert (prelim/midterm basis).
- Source data: `docs/dummy_test_data/students.csv`; provisioning script: `docs/scripts/create_dummy_accounts.py`.
