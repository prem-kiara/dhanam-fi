# Dhanam FI — End-to-End Workflow

How a loan case moves through the platform, who does what, and where each role spends their time.

> Legal entity on all generated documents: **Dhanam Investment and Finance Private Limited**.
> Brand displayed in the UI: **Dhanam FI**.
> Document storage: local disk under `./uploads/{Customer Name - BRANCHCODE}/`.

---

## The seven roles at a glance

| Role | Primary screens | Decision power |
|---|---|---|
| **Super Admin** | Everything. System & policy owner. | Edit any data, set policy thresholds, manage users, see audit trail. |
| **Admin** | User mgmt · Branches · Customer Types · Loan Products · Questionnaires · Audit | Configure the system, but not policy-override case decisions. |
| **Branch Manager** | Cases (branch-scoped) · Assign FI · Approvals (branch level) | Assign field officers, branch-level case approvals. |
| **Credit Manager** | Credit Analysis queue · Credit Reports · Approvals (credit level) | FOIR/property/CRIF analysis, generate 6-page report, recommend SANCTION/REJECT/CONDITIONAL. |
| **Field Officer** | Mobile-first Field Inspection inbox + runner | Conduct FI on assigned cases — questionnaire + photos + GPS. |
| **Operations** | Cases (read-mostly) · Documents · Notifications | Document upload & coordination. No decisioning. |
| **Management** | Dashboards · Audit · MIS (read-only) | Portfolio oversight, no case-level edits. |

---

## The full lifecycle of a case

```
DRAFT
  └─ Branch Mgr / Admin / Operations creates case
ASSIGNED
  └─ Branch Mgr assigns FI template + Field Officer
FI_IN_PROGRESS
  └─ Field Officer opens case on phone, fills questionnaire (autosaves drafts)
FI_SUBMITTED
  └─ Field Officer hits Submit → photos, GPS and answers locked → risk score computed
UNDER_CREDIT_REVIEW
  └─ Credit Manager opens case → fills FOIR + CRIF + property analysis → generates 6-page report
APPROVED  /  REJECTED  /  CONDITIONAL_APPROVAL
  └─ Branch Mgr / Credit Mgr / Senior records the decision in Approvals
DISBURSED  →  CLOSED
  └─ Operations updates the final state (post-disbursement)
```

Each transition is logged in two places:

1. **Case Timeline** (per-case history visible on the case detail page).
2. **Audit Log** (system-wide, immutable, viewable by Super Admin / Admin only).

---

## Workflow by role

### 1. Super Admin · *one-time bootstrap, then occasional*

The Super Admin's first login (using `admin@dhanam.finance / admin@123`) forces a password change. After that:

1. **Open Settings** → confirm credit policy thresholds (FOIR 65%, CRIF 700, OD 50%, max new accounts/inquiries, risk bands) match your written policy. Adjust if needed.
2. **Open Branches** → add each Dhanam branch (code, region, state, address). The seed creates HSR-HO; you'll likely add more.
3. **Open Customer Types** → seed already includes 9 types (Salaried, Self-emp, MSME, Corporate, etc.). Add new ones any time.
4. **Open Loan Products** → seed creates LAP, GOLD, MSME, BIZ. Each product has its own FOIR/LTV thresholds + required-document checklist. Edit per your policy.
5. **Open Questionnaires** → three production templates already seeded:
   - `LAP_FI_SALARIED_V1` — 8 sections / 106 questions
   - `LAP_FI_SELF_EMP_V1` — 9 sections / 143 questions
   - `LAP_FI_BUSINESS_V1` — 10 sections / 165 questions
   Edit any section/question, add new ones, change conditional logic, add scoring rules. **Nothing is hardcoded** — you can replace these entirely.
6. **Open Users** → create one user per role (see below). For each user, the system shows a *temp password ONCE* on the next screen; hand it to the user. They will be forced to change it on first login.

After bootstrap, Super Admin's day-to-day work is mostly: review **Audit Logs**, occasionally **Reset & Reveal** a forgotten password, sometimes adjust thresholds in **Settings**.

### 2. Admin · *operational system owner*

Same powers as Super Admin except policy-level overrides.

- Day-to-day: create new field officers as branches expand, add new customer types or products as the business grows, tweak questionnaire wording when the credit team gives feedback.
- The Admin is the **questionnaire owner**. When the credit team realises "we need to ask about X", the Admin opens the relevant template, clicks Add question, adds it (with optional conditional visibility, scoring weight, photo/GPS flag), and saves. New questions appear in the next FI submitted by any field officer.
- For day-to-day, Admin also **creates cases on behalf of Branch Managers** when needed (Operations role usually does this, but Admin has the same right).

### 3. Branch Manager · *branch operations lead*

Each Branch Manager only sees cases at their branch (branch-level RBAC is enforced).

**Daily flow:**

1. **Cases** → review new cases coming in (created by Operations or by self).
2. For each case, click **Assign FI**:
   - Choose questionnaire template — system filters to templates matching the case's customer type & product (with wildcard fallbacks). Selects from `LAP_FI_SALARIED_V1` for a salaried applicant, etc.
   - Choose Field Officer — system filters to FOs mapped to this branch.
   - Submit. Case moves `DRAFT → ASSIGNED`. The FO receives an in-app notification.
3. **FI inbox** → see who has FI in progress, who's stuck. Re-assign if needed.
4. **Approvals** → for cases pending branch-level approval, record decision (Approve / Conditional / Reject) with comments. This is logged.
5. End of day: **Dashboard** → see branch-level KPIs (FI pending, cases awaiting credit, approval rates, TAT).

### 4. Credit Manager · *underwriting brain*

The Credit Manager only sees cases where FI has been submitted (and not yet finally decided).

**For each case in the queue:**

1. **Credit Analysis Queue** → list of cases with `FI_SUBMITTED` or `UNDER_CREDIT_REVIEW`. Sorted oldest-first (so nothing ages).
2. Open a case → review:
   - **Risk score & band** computed from FI responses (top of page).
   - **Red flags** triggered by specific FI answers (e.g., "Business not active during visit" → `BUSINESS_NOT_ACTIVE` flag).
   - **Banking observations**, **CRIF observations**, **Property & Collateral** — all editable forms.
   - **FOIR calculator** — enter applicant income, co-app income, existing EMI, proposed EMI → system computes FOIR (current and post-loan), compares to policy threshold (default 65% from product config), marks PASS/FAIL.
   - **Recommendation** — choose SANCTION / CONDITIONAL / REFER / REJECT, set recommended amount and rate, write notes. Save → case moves to `UNDER_CREDIT_REVIEW`.
3. Click **Generate Report** → opens the 6-page Credit Report module. Three steps:

   **Step 1 — Generate AI prompt.** System composes a complete prompt with all case data + 6-page template instructions. Click **Copy prompt**.

   **Step 2 — Paste in Claude.ai or Cowork.** Get the 6-page response back. Paste it into the editor, click **Parse pages** → system splits the response into Page 1–6.

   **Step 3 — Render & finalise.** Review each page. Set Final Decision (SANCTION / CONDITIONAL / REFER / REJECT), final amount, final rate, justification. Save. Case auto-transitions to APPROVED / REJECTED / CONDITIONAL_APPROVAL.
4. **Print** the report (browser Print → Save as PDF). Each page breaks correctly thanks to `@media print` CSS.
5. Approvals queue handles the formal sign-off (next role).

The provider abstraction means: when you later get an Anthropic / OpenAI API key, the manual paste step disappears — the system calls the API directly. No other change needed.

### 5. Field Officer · *the eyes on the ground*

Field officers work from a **mobile-first PWA**: the same web app, but optimised for phones. They install it to their home screen ("Add to Home Screen" → installs as Dhanam FI app icon). Works on any modern phone browser.

**Their flow:**

1. Open the app → log in (force-change on first login).
2. **Field Inspection inbox** — cards for every case assigned to them. Each shows applicant, branch, product, amount, status pill (ASSIGNED / IN_PROGRESS / SUBMITTED).
3. Tap a case → opens the **questionnaire runner**:
   - **Each section is a card.** Conditional sections appear/disappear in real time based on prior answers.
   - **Each question respects its type** — text, number, dropdown, radio, multi-select, yes/no, image, GPS, signature, rating, etc.
   - **Photos** open the camera (uses `capture="environment"` on the file input → most phones go straight to rear camera). Photos are tagged with capture time.
   - **GPS** requires one tap on "Capture GPS" — the system stores lat/lng/accuracy and creates a Google Maps link.
   - **Drafts auto-save to localStorage** so a tab crash, network drop, or accidentally closed app doesn't lose any work. When they reopen the case, their answers are still there.
4. **Save Draft** at any time (writes server-side too, so a Branch Manager can see partial progress).
5. **Submit FI** when complete:
   - Server validates all required questions.
   - **Risk score recomputes** from every answer (per question weightage + score map).
   - Case status becomes `FI_SUBMITTED`.
   - **Credit Managers get notified** automatically.
   - The FO can no longer edit the FI (read-only view).

### 6. Operations · *the documentation hub*

Operations users have read access to all branch cases plus the right to upload documents (Aadhaar, PAN, bank statements, property docs, etc.). They typically:

- Receive customer documents over email or in-person → upload them into the case → categorise them (AADHAAR / PAN / BANK_STATEMENT / PROPERTY / etc.).
- Coordinate with applicants for missing documents.
- Cannot decision a case, cannot edit FI responses, cannot approve.

### 7. Management · *the watchful eye*

Management has read-only access to:

- **Dashboard** → portfolio-level KPIs (total cases, FI pending, approved/rejected ratios, branch-wise breakdown, pipeline by status).
- **Audit Logs** (if granted by SUPER_ADMIN).
- **Cases** across all branches (no branch scoping for them).

They can spot anomalies — e.g. "branch X has too many rejections", "FO Y is taking 7 days per FI" — and raise it with the Branch Manager / Admin.

---

## What happens behind the scenes

### Auto-computed at FI submission

- **Risk score** — sum of `weight × scoreMap[answer]` across every answered question, normalised to 0–100. Banded: ≥80 LOW · 60–79 MEDIUM · <60 HIGH.
- **Red flags** — questions configured with `flagOnMatch` add named flags (e.g. `BUSINESS_NOT_ACTIVE`, `NEGATIVE_NEIGHBOUR_FEEDBACK`, `INTERNAL_NEGATIVE_LIST`). All shown to the credit manager with explanation.
- **Case timeline event** — `FI_SUBMITTED` event with submitter, time, and FI summary.

### Auto-computed at Credit Analysis save

- **FOIR (current)** = existing EMI ÷ combined income × 100
- **FOIR (after new loan)** = (existing EMI + proposed EMI) ÷ combined income × 100
- **FOIR status** = PASS if FOIR-after ≤ product's `foirMaxPercent` (default 65%), else FAIL

### Auto-routed notifications

- New case assigned → **Field Officer** gets an in-app notification.
- FI submitted → **all Credit Managers** get an in-app notification with link to the case.
- Approval / rejection → applicant-facing notification (when SMTP is configured, this becomes email; you can wire WhatsApp/SMS later via the same hook).

---

## Editing questionnaires (because everything is dynamic)

Open **Admin → Questionnaires → [template]**. You can:

- **Add a section** (e.g. "Section 10 — Property valuation cross-check") with optional show-when rule for the whole section.
- **Add a question** — pick from 16 field types (Text / Number / Currency / Date / Time / Dropdown / Multi-select / Radio / Yes-No / File / Image / GPS / Signature / Remarks / Rating / Grid).
- For each question, configure:
  - **Required / optional**
  - **Help text** (shown below the field)
  - **Options** for dropdown/radio/multi-select (one per line, format `value|Label`)
  - **Weightage** (max possible points this question contributes)
  - **Risk scoring** — map answer values to score deltas (positive or negative). Use `*` as wildcard for "any answer".
  - **Conditional visibility** — show this question only when another question matches a rule (mode: all / any · op: `=`, `≠`, `>`, `<`, contains, truthy, falsy).
  - **Photo required** / **GPS required** / **Document required** flags.
- **Reorder** sections and questions with the up/down arrows.
- **Mark as Draft** or **Publish** with one click. Draft templates are not shown to Branch Managers when assigning FIs.

When you edit a *published* template, existing in-progress assignments continue with their old responses but the new questions appear for fresh assignments. (Versioning the entire template is on the backlog — for now, save a new template under a v2 code if you need a clean cut-over.)

### Adding a brand-new questionnaire (e.g., Agriculturist FI for Gold Loan)

1. **Admin → Customer Types** → ensure "Agriculturist" exists (it's seeded already).
2. **Admin → Loan Products** → ensure "Gold Loan" exists.
3. **Admin → Questionnaires → New Template** → set Code = `GOLD_FI_AGRI_V1`, scope to customerType=Agri, product=Gold.
4. Add sections (Land Verification, Crop Income, Cattle Holdings, etc.). Add questions in each. Save.
5. Mark Active.
6. Branch Managers will now see this template when assigning FI for an Agri customer applying for Gold Loan.

---

## Logins for the seeded roles

The seed only creates the Super Admin. To create the rest, log in as Super Admin → **Users → New User**. Suggested initial setup:

| User | Username | Role | Branches |
|---|---|---|---|
| Operations Lead | ops1 | OPERATIONS | HSR-HO |
| Branch Manager | bm.hsr | BRANCH_MANAGER | HSR-HO |
| Credit Manager | cm1 | CREDIT_MANAGER | (no branch scope — sees all) |
| Field Officer 1 | fo.hsr.1 | FIELD_OFFICER | HSR-HO |
| Field Officer 2 | fo.hsr.2 | FIELD_OFFICER | HSR-HO |
| Management | mgmt1 | MANAGEMENT | (no branch scope) |

Each new user gets a temp password shown ONCE on the next screen. Hand it to them via secure channel; they'll be forced to change it on first login.
