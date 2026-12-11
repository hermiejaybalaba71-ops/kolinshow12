# Role-Based Survey Forms (Plain Black and White)

Generated from the same content source as the paper's Appendix B by
`docs/scripts/generate_plain_survey_forms.py`. No shading, no colored headings,
no decorative cover — all text and rules are black.

The statements use the live system labels **Scan Simulated GPA**, **Approved
Scholars List**, and **Validate Approved Scholars**, and describe the actual
**Next.js/React route handlers + Python/scikit-learn ML pipeline +
Supabase/PostgreSQL** stack.

| File | Respondent | Functional Suitability | Reliability | Usability | Performance Efficiency | Security | Total |
|---|---|---:|---:|---:|---:|---:|---:|
| `Student_Survey_Questionnaire_PLAIN.docx` | Student applicants | 9 | 5 | 5 | 5 | 5 | **29** |
| `Faculty_Survey_Questionnaire_PLAIN.docx` | Faculty advisers | 6 | 5 | 5 | 5 | 5 | **26** |
| `Administrator_Survey_Questionnaire_PLAIN.docx` | Administrator | 18 | 5 | 5 | 5 | 5 | **38** |
| `CHED_Reviewer_Survey_Questionnaire_PLAIN.docx` | CHED reviewer | 9 | 5 | 5 | 5 | 5 | **29** |
| `IT_Expert_Survey_Questionnaire_PLAIN.docx` | External IT experts | 5 + 8 | 5 | 5 | 5 | 5 | **33** |
| `All_Roles_Survey_Questionnaire_PLAIN.docx` | All five sets in one file | — | — | — | — | — | **155 printed items** |

`All_Roles_Survey_Questionnaire_PLAIN.docx` contains the five complete forms one
after another (**155 printed items**). Counting the 20 common Set C items once
gives **135 item slots**, matching the paper's four-set Appendix B
(29 / 26 / 47 / 33).

## How the Administrator and CHED forms relate to Set C

Chapter 3 defines Set C as **47 items** answered by one administrator/CHED
reviewer who uses both accounts:

- 18 Administrator Functional Suitability items
- 9 CHED Functional Suitability items
- 20 common items (Reliability, Usability, Performance Efficiency, Security)

For distribution, Set C is split into:

- **Administrator form** = 18 + 20 = **38 items**
- **CHED Reviewer form** = 9 + 20 = **29 items**

If the same person answers both forms, count the 20 common items only once; the
two forms then yield the paper's **47 Set C item slots**. If two different people
answer them, each form is complete on its own, but update the respondent count
in Chapter 3 (the paper currently says one administrator/CHED reviewer).

## Faculty accounts created for the survey

Created with `docs/scripts/create_survey_faculty_accounts.py` (idempotent; run it
again to verify, it will skip existing accounts). All three are role `Faculty`,
status `Active`, and have no `student_accounts` row.

| Username | Email | Password | `users.user_id` |
|---|---|---|---:|
| `survey.faculty1` | `survey.faculty1@gmail.com` | `testpassword` | 208 |
| `survey.faculty2` | `survey.faculty2@gmail.com` | `testpassword` | 209 |
| `survey.faculty3` | `survey.faculty3@gmail.com` | `testpassword` | 210 |

These are evaluation accounts. Change the passwords or deactivate them after the
survey period.

## Regenerating the forms

From the project root:

```powershell
py -3 docs/scripts/generate_plain_survey_forms.py
```

The generator imports the questionnaire content from
`docs/scripts/generate_survey_questionnaire.py`, so edits to the statements only
need to be made once. The paper's official four-set Appendix B remains
`docs/Appendix_B_Survey_Questionnaire_By_Role.docx`.
