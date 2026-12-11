# Role-Specific ISO/IEC 25010 Survey Instrument (revised)

> **Superseded:** This earlier item bank is kept for reference only. The final
> administered instrument is `docs/Appendix_B_Survey_Questionnaire_By_Role.docx`
> (source: `role_specific_survey_questionnaire.md`), which follows the paper's
> 32-respondent basis and the 29 / 26 / 47 / 33 item counts in Sections 3.3–3.6.

Status: ✅ applied as the evaluation instrument for the revised paper/deliverable.
All new documentation is kept in `docs/scripts/`, separate from `backend/ml/`.

## 1. Instrument decision

The study used **one researcher-adapted ISO/IEC 25010 product-quality
questionnaire**: the adopted characteristics were Functional Suitability,
Usability (called *Interaction capability* in ISO/IEC 25010:2023), Performance
Efficiency, Reliability and Security; Compatibility and Maintainability are
covered only by the external IT-expert items. **Security and Maintainability
are separate ISO characteristics** and must not be reported as one combined
label. The statements were rewritten so each role rates only functions that
role can actually access. There is no second "researcher-made" instrument and
no item about a module the respondent has never used.

Response scale: **5 = Strongly Agree · 4 = Agree · 3 = Neutral · 2 = Disagree ·
1 = Strongly Disagree · N/A = Not applicable to my role**. `N/A` is excluded from
that item's mean; it is never silently scored as 3 or 5.

## 2. Respondent eligibility

| Role | Included | Excluded | Reason |
|---|---|---|---|
| Student applicant | Yes | — | Uses application, upload, status and alert pages |
| Faculty adviser | Yes | — | Uses early-warning alerts and interventions |
| Scholarship administrator | Yes | — | Uses accounts, programs, validation and ranking review |
| CHED reviewer (simulated) | Yes | — | Uses CHED review/approval screens |
| IT expert / technical validator | Yes, **only if not a developer** | Developer of this system | Panel critique: developer responses bias the evaluation |
| Developer / researcher / coder | **No** | Always | Excluded from the respondent pool |

One person may not be counted twice. The administrator and the simulated CHED
reviewer are separate respondents in the final scope. With developers and
researcher-coders excluded, the respondent basis is **33 respondents**:
**25 student applicants + 1 scholarship administrator + 1 simulated CHED
reviewer + 3 faculty members + 3 external non-developer IT experts**.

The paper reports **25 administered Likert items plus N/A**; the table below is
the role-specific item bank from which those items were drawn. `N/A` is never
silently scored. All means, standard deviations and Cronbach's alpha values must
be recomputed from the role-specific responses for this 33-respondent basis;
the older 24-respondent inference (e.g. 3.83 = multiples of 1/24) is withdrawn.

## 3. Role-specific items

### A. Student (25 respondents) — student-facing functions only

| ID | Characteristic | Item |
|---|---|---|
| S1 | Functional suitability | I can create and submit a scholarship application with the required documents. |
| S2 | Functional suitability | The system accepts one **or** two proof-of-income files, including Barangay Certificate of Indigency when I have no ITR. |
| S3 | Functional suitability | I can see my application status and notifications without asking staff. |
| S4 | Usability | The application form and upload steps are easy to understand. |
| S5 | Usability | I can find my early-warning alert and understand the 93% maintaining-grade rule shown to me. |
| S6 | Performance efficiency | My pages load and submit within a reasonable time. |
| S7 | Reliability | My saved application and uploaded documents remain available after I log in again. |
| S8 | Security | My personal and income documents are only shown to me and authorized staff. |

> Students **do not rate** the Random Forest ranking list, admin account
> management, CHED approval, faculty encoding, or IT-expert/maintenance items.

### B. Faculty adviser (3 respondents) — early-warning functions only

| ID | Characteristic | Item |
|---|---|---|
| F1 | Functional suitability | I can scan simulated RIS grades and see students below the 93% rule. |
| F2 | Functional suitability | The alert shows the RIS grade source and the Prelim -> Midterm -> Semi-final -> Final period trace. |
| F3 | Functional suitability | I can record and follow up an intervention for an at-risk student. |
| F4 | Usability | The alert page makes the GWA, percentage and risk level easy to interpret. |
| F5 | Timeliness | The alert arrives early enough for intervention before final grades are posted. |
| F6 | Accuracy | The alert matches the subject grades encoded in the simulated RIS. |

### C. Scholarship administrator (1 respondent) — admin/validation functions

| ID | Characteristic | Item |
|---|---|---|
| A1 | Functional suitability | I can create accounts and verify applicant records. |
| A2 | Functional suitability | I can configure scholarship programs, slots and requirements. |
| A3 | Functional suitability | I can review the ML ranking recommendation and see why a row was ranked. |
| A4 | Functional suitability | I can validate the final list and record an override reason when it differs from the ranking. |
| A5 | Functional suitability | The declared income and OCR-read income are both visible for audit. |
| A6 | Usability | Admin tables and filters make it easy to find an applicant. |
| A7 | Reliability | Saved ranking results survive a page refresh or another browser. |

### D. CHED reviewer / approver (1 respondent) — CHED review functions

| ID | Characteristic | Item |
|---|---|---|
| C1 | Functional suitability | I can review complete applicant records and proof documents. |
| C2 | Functional suitability | The ranking recommendation is available but does not replace human approval. |
| C3 | Functional suitability | I can approve the scholarship list and record CHED remarks. |
| C4 | Usability | The CHED review screen presents the needed information clearly. |
| C5 | Reliability | Approved decisions and remarks remain saved after logout. |

> CHED items are rated only by the CHED reviewer; students do not rate them.

### E. IT expert / technical validator (3 external, non-developer respondents)

| ID | Characteristic | Item |
|---|---|---|
| I1 | Performance efficiency | OCR + ranking completes within an acceptable processing time for 25 applications. |
| I2 | Reliability | The OCR/ranking pipeline reports failures and does not invent income when a document has no certified figure. |
| I3 | Security | Service-role access and storage paths are not exposed to client pages. |
| I4 | Maintainability | The OCR, feature and ranking code is separated into understandable modules. |
| I5 | Compatibility | The system runs in the target browser/server environment without special setup. |
| I6 | Functional suitability | The rule-based early warning is clearly separated from the Random Forest ranker. |

> If the IT expert helped write the code, that participant is removed and this
> whole section is reported as **external validation not collected**, not as a
> developer self-rating.

## 4. Reporting rules

1. Report means **per role** first, then the overall mean only across eligible
   respondents. Never pool student N/A responses into admin items.
2. Report the item count and valid `n` for each characteristic. On the final
   33-respondent basis, the valid `n` for faculty early-warning items is 3 and
   for IT-expert items is 3; do not carry over the withdrawn `n = 24` inference.
3. Check internal consistency (Cronbach's alpha) only on items answered by the
   same role; a student-only alpha must not mix in faculty or IT items.
4. State that OCR time is measured from `docs/evidence/ocr_ranking_live.ndjson`
   and that ranking quality is reported separately from perception ratings.
5. Report Random Forest accuracy/precision/recall/F1/AUC and OCR
   income/name-extraction accuracy as **objective evidence under Functional
   Suitability and Performance Efficiency**, not as extra ISO/IEC 25010
   characteristics. Define the positive class and the extraction ground truth.
