// Seed: super admin, branch, customer types, loan products, branch product access,
// and the THREE production Dhanam FI questionnaires (Salaried, Self-Employed, Business/Entity).
// Re-running this is safe — uses upsert on stable codes.

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
//  Helpers — types for declaring questionnaires concisely
// ---------------------------------------------------------------------------

type Opt = string | { v: string; l: string };
type Q = {
  code: string;
  text: string;
  type: 'TEXT'|'NUMBER'|'CURRENCY'|'DATE'|'TIME'|'DROPDOWN'|'MULTISELECT'|'RADIO'|'YESNO'|'FILE'|'IMAGE'|'GPS'|'SIGNATURE'|'REMARKS'|'RATING'|'GRID';
  options?: Opt[];
  required?: boolean;
  weight?: number;
  scoreMap?: Record<string, number>;
  flag?: string;
  photo?: boolean;
  geo?: boolean;
  doc?: boolean;
  helpText?: string;
  showWhen?: { mode: 'all'|'any'; rules: { questionCode: string; op: string; value?: any }[] };
};
type S = { code: string; name: string; description?: string; questions: Q[] };
type Tpl = {
  code: string;
  name: string;
  description: string;
  customerTypeCode: string;
  productCode: string;
  applicantType?: string;
  sections: S[];
};

function normOptions(opts?: Opt[]) {
  if (!opts) return undefined;
  return JSON.stringify({
    options: opts.map((o) => typeof o === 'string'
      ? { value: o.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, ''), label: o }
      : { value: o.v, label: o.l }),
  });
}

async function ensureTemplate(tpl: Tpl) {
  const customerType = await prisma.customerType.findUnique({ where: { code: tpl.customerTypeCode } });
  const product = await prisma.loanProduct.findUnique({ where: { code: tpl.productCode } });
  if (!customerType || !product) throw new Error(`Missing customerType ${tpl.customerTypeCode} or product ${tpl.productCode}`);

  // Upsert template by code; clear existing sections (idempotent reseed)
  let template = await prisma.questionnaireTemplate.findUnique({ where: { code: tpl.code } });
  if (template) {
    await prisma.questionnaireSection.deleteMany({ where: { templateId: template.id } });
    template = await prisma.questionnaireTemplate.update({
      where: { id: template.id },
      data: {
        name: tpl.name, description: tpl.description,
        customerTypeId: customerType.id, productId: product.id,
        applicantType: tpl.applicantType ?? null, isActive: true,
      },
    });
  } else {
    template = await prisma.questionnaireTemplate.create({
      data: {
        code: tpl.code, name: tpl.name, description: tpl.description,
        customerTypeId: customerType.id, productId: product.id,
        applicantType: tpl.applicantType ?? null, isActive: true,
      },
    });
  }

  for (let si = 0; si < tpl.sections.length; si++) {
    const s = tpl.sections[si];
    const section = await prisma.questionnaireSection.create({
      data: { templateId: template.id, code: s.code, name: s.name, description: s.description ?? null, orderIndex: si },
    });
    for (let qi = 0; qi < s.questions.length; qi++) {
      const q = s.questions[qi];
      await prisma.question.create({
        data: {
          sectionId: section.id,
          code: q.code,
          text: q.text,
          fieldType: q.type,
          required: q.required ?? false,
          helpText: q.helpText ?? null,
          config: normOptions(q.options) ?? null,
          weightage: q.weight ?? 0,
          riskImpact: q.scoreMap || q.flag
            ? JSON.stringify({ scoreMap: q.scoreMap ?? {}, flagOnMatch: q.flag })
            : null,
          photoRequired: q.photo ?? false,
          geoRequired: q.geo ?? false,
          documentRequired: q.doc ?? false,
          showWhen: q.showWhen ? JSON.stringify(q.showWhen) : null,
          orderIndex: qi,
        },
      });
    }
  }
  console.log(`  ✔ ${tpl.code} (${tpl.sections.length} sections, ${tpl.sections.reduce((n,s)=>n+s.questions.length,0)} questions)`);
}

// ===========================================================================
//  SEED DATA
// ===========================================================================

async function main() {
  // ---------- Super Admin ----------
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@dhanam.finance';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'admin@123';
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail }, update: {},
    create: {
      username: 'admin', email: adminEmail, fullName: 'Super Admin', role: 'SUPER_ADMIN',
      passwordHash, mustChangePassword: true, isActive: true,
    },
  });
  console.log(`Super admin: ${adminEmail} / ${adminPassword}  (must change on first login)`);

  // ---------- Branch ----------
  const branch = await prisma.branch.upsert({
    where: { code: 'HSR-HO' }, update: {},
    create: { code: 'HSR-HO', name: 'Hosur Head Office', region: 'South', state: 'Tamil Nadu', address: 'Hosur, Tamil Nadu' },
  });

  // ---------- Customer types ----------
  for (const ct of [
    { code: 'SALARIED',  name: 'Salaried',          description: 'Individual borrower drawing a regular salary' },
    { code: 'SELF_EMP',  name: 'Self-employed',     description: 'Individual borrower running own business / profession' },
    { code: 'BIZ_OWNER', name: 'Business Owner',    description: 'Individual borrower with substantial business interests' },
    { code: 'AGRI',      name: 'Agriculturist',     description: 'Borrower whose primary income is from agriculture' },
    { code: 'RENTAL',    name: 'Rental Income',     description: 'Borrower whose primary income is rentals' },
    { code: 'MSME',      name: 'MSME',              description: 'Micro/Small/Medium Enterprise — entity borrower' },
    { code: 'PARTNER',   name: 'Partnership',       description: 'Partnership firm' },
    { code: 'PROP',      name: 'Proprietorship',    description: 'Sole proprietorship business' },
    { code: 'CORP',      name: 'Corporate',         description: 'Pvt Ltd / LLP / Public Ltd entity borrower' },
  ]) {
    await prisma.customerType.upsert({ where: { code: ct.code }, update: { name: ct.name, description: ct.description }, create: ct });
  }

  // ---------- Loan products ----------
  const lap = await prisma.loanProduct.upsert({
    where: { code: 'LAP' }, update: {},
    create: {
      code: 'LAP', name: 'Loan Against Property',
      foirMaxPercent: 65, ltvMaxPercent: 70,
      requiredDocuments: JSON.stringify([
        { code: 'AADHAAR', name: 'Aadhaar', mandatory: true },
        { code: 'PAN', name: 'PAN', mandatory: true },
        { code: 'BANK_6M', name: 'Bank statement (6 months)', mandatory: true },
        { code: 'PROPERTY_DEED', name: 'Property deed', mandatory: true },
        { code: 'ITR_2Y', name: 'ITR (2 years)', mandatory: false },
      ]),
    },
  });
  for (const p of [
    { code: 'GOLD', name: 'Gold Loan', foirMaxPercent: 65, ltvMaxPercent: 70 },
    { code: 'MSME', name: 'MSME Loan', foirMaxPercent: 65, ltvMaxPercent: 70 },
    { code: 'BIZ',  name: 'Business Loan', foirMaxPercent: 65, ltvMaxPercent: 70 },
  ]) {
    await prisma.loanProduct.upsert({ where: { code: p.code }, update: {}, create: p as any });
  }

  // ---------- Branch product access ----------
  const allProducts = await prisma.loanProduct.findMany();
  for (const p of allProducts) {
    await prisma.branchProduct.upsert({
      where: { branchId_productId: { branchId: branch.id, productId: p.id } },
      update: { enabled: true }, create: { branchId: branch.id, productId: p.id, enabled: true },
    });
  }

  // ---------- The 3 production questionnaires ----------
  console.log('Seeding questionnaire templates:');
  await ensureTemplate(salariedTemplate);
  await ensureTemplate(selfEmployedTemplate);
  await ensureTemplate(businessTemplate);

  console.log('Seed complete.');
}

// ===========================================================================
//  TEMPLATE 1 — LAP · SALARIED  (LAP-FI-Salaried-Simple-v1)
// ===========================================================================
const salariedTemplate: Tpl = {
  code: 'LAP_FI_SALARIED_V1',
  name: 'LAP FI — Salaried',
  description: 'Field inspection report for LAP applications by Salaried individuals.',
  customerTypeCode: 'SALARIED', productCode: 'LAP', applicantType: 'APPLICANT',
  sections: [
    {
      code: 'BASICS', name: 'Report Basics',
      questions: [
        { code: 'FI_REF',          text: 'FI Reference / Application No.',     type: 'TEXT' },
        { code: 'INSPECT_DT',      text: 'Date & Time of Inspection',          type: 'TEXT', helpText: 'YYYY-MM-DD HH:MM' },
        { code: 'INSPECT_BRANCH',  text: 'Branch (auto: case branch)',         type: 'TEXT' },
        { code: 'FI_EXEC',         text: 'FI Executive (Name & Emp ID)',       type: 'TEXT' },
        { code: 'CO_APP_NAME',     text: 'Co-Applicant Name (if any)',         type: 'TEXT' },
      ],
    },
    {
      code: 'RESIDENCE', name: 'Section 1 — Residence Verification',
      questions: [
        { code: 'ADDR_CONFIRMED',  text: 'Address as per Application — Confirmed?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'ACTUAL_ADDR',     text: 'If different — Actual Address Found',     type: 'REMARKS', showWhen: { mode: 'all', rules: [{ questionCode: 'ADDR_CONFIRMED', op: 'eq', value: 'NO' }] } },
        { code: 'LANDMARK',        text: 'Landmark',                                type: 'TEXT' },

        { code: 'MET_AT_RES',  text: 'Was the applicant met at residence?', type: 'RADIO',
          options: [{ v: 'MET', l: 'Met' }, { v: 'FAMILY_MET', l: 'Not Met (family met)' }, { v: 'LOCKED', l: 'Not Met (locked)' }],
          weight: 10, scoreMap: { MET: 10, FAMILY_MET: 5, LOCKED: -10 }, photo: true,
        },
        { code: 'NAMEPLATE',   text: 'Nameplate at door matches applicant\'s name?', type: 'RADIO',
          options: [{ v: 'MATCH', l: 'Match' }, { v: 'PARTIAL', l: 'Partial Match' }, { v: 'NONE', l: 'No Nameplate' }],
          weight: 5, scoreMap: { MATCH: 5, PARTIAL: 0, NONE: -5 }, photo: true,
        },
        { code: 'RES_TYPE',    text: 'Type of residence', type: 'RADIO',
          options: ['Owned', 'Rented', 'Parental'],
          weight: 10, scoreMap: { OWNED: 10, RENTED: -5, PARENTAL: 0 } },
        { code: 'YRS_AT_RES',  text: 'Years at current residence', type: 'RADIO',
          options: [{ v: 'LT_1', l: '< 1 yr' }, { v: '1_3', l: '1–3 yrs' }, { v: 'GT_3', l: '> 3 yrs' }],
          weight: 5, scoreMap: { LT_1: -5, '1_3': 2, GT_3: 5 } },
        { code: 'HOUSE_TYPE',  text: 'Type of house', type: 'RADIO',
          options: ['Independent', 'Apartment', 'Row House'] },
        { code: 'LOCALITY',    text: 'Locality type', type: 'RADIO',
          options: ['Posh', 'Middle', 'Lower-Middle'] },
        { code: 'CONSTRUCTION',text: 'Construction quality', type: 'RADIO',
          options: ['Pucca', 'Semi-Pucca', 'Kutcha'] },
        { code: 'BUILT_UP',    text: 'Approximate built-up area', type: 'RADIO',
          options: [{ v: 'LT_600', l: '< 600 sqft' }, { v: '600_1500', l: '600–1500 sqft' }, { v: 'GT_1500', l: '> 1500 sqft' }] },
        { code: 'LIFESTYLE',   text: 'Lifestyle indicators (furniture, appliances, vehicles) match declared income?', type: 'RADIO',
          options: ['Match', 'Below', 'Above'],
          weight: 10, scoreMap: { MATCH: 10, BELOW: -10, ABOVE: -5, } },
        { code: 'VEHICLES',    text: 'Vehicles parked at residence', type: 'RADIO',
          options: [{ v: 'TWO', l: '2-Wheeler only' }, { v: 'FOUR', l: '4-Wheeler only' }, { v: 'BOTH', l: 'Both' }] },
        { code: 'DOMESTIC_HELP',text:'Domestic help / driver employed?', type: 'YESNO' },
        { code: 'COMMERCIAL_AT_RES', text: 'Any visible commercial activity at residence?', type: 'YESNO',
          weight: 5, scoreMap: { YES: -5, NO: 5 } },
        { code: 'NEIGHBOUR_CONFIRM', text: 'Neighbour confirmed applicant\'s stay?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Asked'], weight: 10, scoreMap: { YES: 10, NO: -10, NOT_ASKED: 0 } },
        { code: 'NEGATIVE_REMARKS_NB', text: 'Any negative remarks from neighbour / watchman?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -15, NO: 5 }, flag: 'NEGATIVE_NEIGHBOUR_FEEDBACK' },
        { code: 'UTILITY_SIGHTED', text: 'Latest utility bill sighted?', type: 'YESNO', doc: true },
        { code: 'COOPERATION', text: 'Applicant cooperated during visit?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 5, scoreMap: { YES: 5, PARTIAL: 0, NO: -10 } },
      ],
    },
    {
      code: 'EMPLOYMENT', name: 'Section 2 — Employment & Office Verification',
      questions: [
        { code: 'EMPLOYER_NAME',   text: 'Employer Name', type: 'TEXT' },
        { code: 'OFFICE_ADDR_CONFIRMED', text: 'Office Address — Confirmed?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'DESIGNATION',     text: 'Designation', type: 'TEXT' },
        { code: 'DOJ',             text: 'Date of Joining', type: 'DATE' },
        { code: 'EMPLOYEE_ID',     text: 'Employee ID', type: 'TEXT' },
        { code: 'REPORTING_MGR',   text: 'Reporting Manager (Name)', type: 'TEXT' },
        { code: 'HR_CONTACT',      text: 'HR Contact Number', type: 'TEXT' },
        { code: 'LATEST_SLIP_MO',  text: 'Latest Salary Slip Month Sighted', type: 'TEXT' },

        { code: 'MET_AT_OFFICE',   text: 'Was the applicant met at office?', type: 'RADIO',
          options: [{ v: 'AT_DESK', l: 'Met at desk' }, { v: 'OUTSIDE_CABIN', l: 'Met outside cabin' }, { v: 'NOT_MET', l: 'Not Met' }],
          weight: 10, scoreMap: { AT_DESK: 10, OUTSIDE_CABIN: 5, NOT_MET: -10 }, photo: true },
        { code: 'ORG_TYPE',        text: 'Type of organisation', type: 'RADIO',
          options: [{ v: 'GOVT', l: 'Govt / PSU' }, { v: 'MNC', l: 'MNC / Listed' }, { v: 'PVT', l: 'Pvt Ltd / LLP' }],
          weight: 5, scoreMap: { GOVT: 5, MNC: 5, PVT: 0 } },
        { code: 'INDUSTRY',        text: 'Industry sector', type: 'RADIO',
          options: [{ v: 'IT', l: 'IT / ITES' }, { v: 'BFSI', l: 'BFSI' }, { v: 'MFG_OTHER', l: 'Mfg / Other' }] },
        { code: 'EMP_STRENGTH',    text: 'Approximate employee strength at this office', type: 'RADIO',
          options: [{ v: 'LT_25', l: '< 25' }, { v: '25_250', l: '25–250' }, { v: 'GT_250', l: '> 250' }] },
        { code: 'OFFICE_SETUP',    text: 'Office setup', type: 'RADIO',
          options: [{ v: 'OWNED', l: 'Owned premises' }, { v: 'LEASED', l: 'Leased / Rented' }, { v: 'COWORK', l: 'Co-working' }] },
        { code: 'WORKSPACE',       text: 'Applicant has a designated workstation / cabin?', type: 'RADIO',
          options: [{ v: 'CABIN', l: 'Cabin' }, { v: 'WS', l: 'Workstation' }, { v: 'NONE', l: 'No fixed seat' }] },
        { code: 'RECEPTION_AWARE', text: 'Was receptionist / HR aware of applicant by name?', type: 'YESNO',
          weight: 10, scoreMap: { YES: 10, NO: -10 } },
        { code: 'HR_CONFIRM',      text: 'HR / Manager confirmed employment verbally?', type: 'YESNO',
          weight: 15, scoreMap: { YES: 15, NO: -15 }, flag: 'EMPLOYMENT_NOT_CONFIRMED' },
        { code: 'EMP_NATURE',      text: 'Nature of employment', type: 'RADIO',
          options: ['Permanent', 'Probation', 'Contract'],
          weight: 10, scoreMap: { PERMANENT: 10, PROBATION: 0, CONTRACT: -5 } },
        { code: 'YRS_IN_ORG',      text: 'Total years in current organisation', type: 'RADIO',
          options: [{ v: 'LT_1', l: '< 1 yr' }, { v: '1_3', l: '1–3 yrs' }, { v: 'GT_3', l: '> 3 yrs' }],
          weight: 10, scoreMap: { LT_1: -5, '1_3': 5, GT_3: 10 } },
        { code: 'TOTAL_EXP',       text: 'Total work experience', type: 'RADIO',
          options: [{ v: 'LT_3', l: '< 3 yrs' }, { v: '3_10', l: '3–10 yrs' }, { v: 'GT_10', l: '> 10 yrs' }] },
        { code: 'ID_CARD_SIGHTED', text: 'ID Card / Appointment Letter sighted?', type: 'YESNO', doc: true },
        { code: 'SLIPS_SIGHTED',   text: 'Salary slip (last 3 months) sighted?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 5, NO: -10 }, doc: true },
        { code: 'SAL_MODE',        text: 'Salary credited to bank account (confirmed by applicant)?', type: 'RADIO',
          options: ['Yes', 'Cash', 'Cheque'], weight: 5, scoreMap: { YES: 5, CASH: -5, CHEQUE: 0 } },
        { code: 'JOB_CHANGE',      text: 'Any indication of impending job change / resignation?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -10, NO: 5 }, flag: 'JOB_CHANGE_RISK' },
        { code: 'OFFICE_AMBIENCE', text: 'Office ambience / infrastructure', type: 'RADIO',
          options: ['Good', 'Average', 'Poor'] },
      ],
    },
    {
      code: 'INCOME', name: 'Section 3 — Income & Existing Obligations',
      questions: [
        { code: 'GROSS_SAL',       text: 'Gross Monthly Salary (₹)', type: 'CURRENCY' },
        { code: 'NET_TAKEHOME',    text: 'Net Take-Home Salary (₹)', type: 'CURRENCY' },
        { code: 'OTHER_INCOME',    text: 'Other Monthly Income (₹) — Rental / Interest etc.', type: 'CURRENCY' },
        { code: 'CO_APP_INCOME',   text: 'Co-Applicant Income (₹) — if any', type: 'CURRENCY' },
        { code: 'TOTAL_FAM_INCOME',text: 'Total Family Monthly Income (₹)', type: 'CURRENCY' },

        { code: 'FORM16_SIGHTED',  text: 'Form 16 / ITR sighted?', type: 'RADIO',
          options: ['Both', 'One only', 'None'], weight: 10, scoreMap: { BOTH: 10, ONE_ONLY: 5, NONE: -5 }, doc: true },
        { code: 'SAL_PATTERN',     text: 'Salary credit pattern in bank — last 3 months', type: 'RADIO',
          options: ['Regular', 'Irregular', 'Not Verified'], weight: 10, scoreMap: { REGULAR: 10, IRREGULAR: -10, NOT_VERIFIED: 0 } },
        { code: 'HL_RUNNING',      text: 'Existing Home Loan running?', type: 'YESNO' },
        { code: 'VL_RUNNING',      text: 'Existing Vehicle Loan running?', type: 'YESNO' },
        { code: 'PL_RUNNING',      text: 'Existing Personal Loan running?', type: 'YESNO',
          weight: 5, scoreMap: { YES: -5, NO: 0 } },
        { code: 'CC_OS',           text: 'Credit card outstanding?', type: 'RADIO',
          options: [{ v: 'NONE', l: 'None' }, { v: 'LT_1L', l: '< ₹1L' }, { v: 'GT_1L', l: '> ₹1L' }],
          weight: 5, scoreMap: { NONE: 5, LT_1L: 0, GT_1L: -10 } },
        { code: 'EMI_OBLIG',       text: 'Total monthly EMI obligations', type: 'RADIO',
          options: [{ v: 'LT_30', l: '< 30% of NTH' }, { v: '30_50', l: '30–50% of NTH' }, { v: 'GT_50', l: '> 50% of NTH' }],
          weight: 15, scoreMap: { LT_30: 15, '30_50': 0, GT_50: -20 }, flag: 'HIGH_EMI_RATIO' },
        { code: 'LOAN_CLOSED',     text: 'Any loan closed in last 12 months?', type: 'YESNO',
          weight: 5, scoreMap: { YES: 5, NO: 0 } },
      ],
    },
    {
      code: 'GENUINENESS', name: 'Section 4 — Genuineness & Lifestyle Flags',
      questions: [
        { code: 'AT_RES_FIRST',    text: 'Applicant available at declared residence on first visit?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -5 } },
        { code: 'AT_OFFICE_FIRST', text: 'Applicant available at declared office on first visit?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -5 } },
        { code: 'LIFESTYLE_OK',    text: 'Lifestyle visibly aligned with declared income?', type: 'YESNO', weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'DOCS_PRODUCED',   text: 'Applicant willingly produced documents on request?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'FAMILY_AT_RES',   text: 'Family member available at residence to confirm?', type: 'YESNO' },
        { code: 'STABLE_ADDR',     text: 'Stable address (≥ 3 yrs at residence OR own house)?', type: 'YESNO', weight: 10, scoreMap: { YES: 10, NO: -5 } },
        { code: 'STABLE_EMP',      text: 'Stable employment (≥ 2 yrs at current employer)?', type: 'YESNO', weight: 10, scoreMap: { YES: 10, NO: -5 } },
        { code: 'CASH_BIZ_RES',    text: 'Any cash-handling business at residence?', type: 'YESNO', weight: 5, scoreMap: { YES: -5, NO: 5 } },
        { code: 'LITIGATION_VIS',  text: 'Any visible legal / litigation indicator at residence?', type: 'YESNO', weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'LITIGATION_INDICATOR' },
        { code: 'NEG_LIST',        text: 'Applicant on any internal negative list?', type: 'YESNO', weight: 25, scoreMap: { YES: -50, NO: 5 }, flag: 'INTERNAL_NEGATIVE_LIST' },
        { code: 'DEDUPE_HIT',      text: 'Mobile / address dedupe hit on internal database?', type: 'YESNO', weight: 10, scoreMap: { YES: -15, NO: 5 } },
        { code: 'PEP',             text: 'Politically Exposed Person (PEP)?', type: 'YESNO', flag: 'PEP_FLAG' },
      ],
    },
    {
      code: 'PROPERTY', name: 'Section 5 — Property (Collateral) Inspection',
      questions: [
        { code: 'PROP_ADDR',     text: 'Property Address (Survey / Plot No., Locality)', type: 'REMARKS' },
        { code: 'PLOT_AREA',     text: 'Plot Area (sqft)', type: 'NUMBER' },
        { code: 'BUILT_UP_AREA', text: 'Built-up Area (sqft) — if applicable', type: 'NUMBER' },
        { code: 'CONSTR_AGE',    text: 'Age of Construction (years)', type: 'NUMBER' },
        { code: 'PROP_GPS',      text: 'GPS Coordinates (Lat / Long)', type: 'GPS', geo: true, photo: true, required: true },
        { code: 'TITLE_DOC',     text: 'Title Document Sighted (Sale Deed / Patta No. & Date)', type: 'TEXT', doc: true },
        { code: 'PROP_OWNER',    text: 'Property in Whose Name', type: 'TEXT' },

        { code: 'PROP_TYPE',     text: 'Property type', type: 'RADIO',
          options: [{ v: 'PLOT', l: 'Residential Plot' }, { v: 'HOUSE', l: 'House / Flat' }, { v: 'COMMERCIAL', l: 'Commercial' }] },
        { code: 'PROP_OCCUPIED', text: 'Property currently', type: 'RADIO',
          options: [{ v: 'SELF', l: 'Self-occupied' }, { v: 'TENANTED', l: 'Tenanted' }, { v: 'VACANT', l: 'Vacant' }] },
        { code: 'CONSTR_TYPE',   text: 'Construction type', type: 'RADIO',
          options: ['RCC', 'Load-bearing', { v: 'TIN', l: 'Tin / Sheet' }],
          weight: 5, scoreMap: { RCC: 5, LOAD_BEARING: 0, TIN: -5 } },
        { code: 'MUNI_LIMITS',   text: 'Within municipal limits?', type: 'RADIO',
          options: ['Corporation', 'Municipality', 'Panchayat'],
          weight: 5, scoreMap: { CORPORATION: 5, MUNICIPALITY: 3, PANCHAYAT: -5 } },
        { code: 'APPROACH_COND', text: 'Approach road condition', type: 'RADIO',
          options: [{ v: 'TARRED', l: 'Tarred / Concrete' }, { v: 'MUD', l: 'Mud' }, { v: 'NONE', l: 'No proper road' }],
          weight: 5, scoreMap: { TARRED: 5, MUD: -5, NONE: -10 } },
        { code: 'APPROACH_WIDTH',text: 'Approach road width', type: 'RADIO',
          options: [{ v: 'LT_15', l: '< 15 ft' }, { v: '15_30', l: '15–30 ft' }, { v: 'GT_30', l: '> 30 ft' }] },
        { code: 'POWER',         text: 'Power connection (EB)', type: 'RADIO',
          options: ['Active', 'Inactive', 'Not Available'] },
        { code: 'WATER',         text: 'Water connection', type: 'RADIO',
          options: ['Municipal', 'Borewell', 'Tanker'] },
        { code: 'DRAINAGE',      text: 'Drainage / sewage', type: 'RADIO',
          options: [{ v: 'UG', l: 'Underground' }, { v: 'OPEN', l: 'Open drain' }, { v: 'NONE', l: 'None' }] },
        { code: 'LAND_USE',      text: 'Surrounding land use', type: 'RADIO',
          options: [{ v: 'RES', l: 'Residential' }, { v: 'COMM', l: 'Commercial / Mixed' }, { v: 'AGRI', l: 'Vacant / Agri' }] },
        { code: 'MARKETABILITY', text: 'Marketability (similar properties transacting in area)?', type: 'RADIO',
          options: ['Active', 'Slow', 'Stagnant'],
          weight: 10, scoreMap: { ACTIVE: 10, SLOW: 0, STAGNANT: -15 } },
        { code: 'ENCROACHMENT',  text: 'Any encroachment / boundary dispute visible?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'PROP_DISPUTE' },
        { code: 'NEG_EXTERNAL',  text: 'Negative external factor nearby (HT lines, sewage plant, cremation, low-lying)?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -15, NO: 5 }, flag: 'NEG_EXTERNAL_FACTOR' },
        { code: 'GEO_PHOTOS',    text: 'Geo-tagged photos captured (front, all sides, approach road)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 0, NO: -15 }, photo: true, required: true },
        { code: 'PROP_TAX',      text: 'Property tax receipt sighted?', type: 'YESNO', doc: true },
        { code: 'EC_COLLECTED',  text: 'EC / Title document copy collected?', type: 'YESNO', doc: true },
      ],
    },
    {
      code: 'KYC', name: 'Section 6 — KYC & Documents Sighted at FI',
      questions: [
        { code: 'PAN_ORIG',      text: 'PAN Card — original sighted?', type: 'YESNO', doc: true, weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'AADHAAR_ORIG',  text: 'Aadhaar — original sighted (masked)?', type: 'YESNO', doc: true, weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'ADDR_PROOF',    text: 'Address proof (utility bill / passport / voter ID)?', type: 'YESNO', doc: true },
        { code: 'SLIPS_3M',      text: 'Latest 3 months salary slip?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'BANK_6M',       text: 'Last 6 months bank statement (salary account)?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'FORM16_2Y',     text: 'Form 16 / ITR (last 2 years)?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'TITLE_ORIG',    text: 'Property title document (original / certified)?', type: 'YESNO', doc: true, weight: 10, scoreMap: { YES: 10, NO: -10 } },
        { code: 'APP_PHOTO_FI',  text: 'Photograph of applicant captured at FI?', type: 'IMAGE', photo: true, required: true, weight: 5, scoreMap: { '*': 5 } },
      ],
    },
    {
      code: 'RECOMMENDATION', name: 'Section 7 — FI Executive\'s Recommendation',
      questions: [
        { code: 'FI_OUTCOME',    text: 'Final FI outcome', type: 'RADIO', required: true,
          options: [
            { v: 'POSITIVE', l: 'POSITIVE — Recommend for further processing' },
            { v: 'POS_CAUTION', l: 'POSITIVE WITH CAUTION — Subject to conditions' },
            { v: 'REFER', l: 'REFER — Inconclusive; re-visit / additional documents' },
            { v: 'NEGATIVE', l: 'NEGATIVE — Do not recommend' },
          ],
          weight: 0,
          scoreMap: { POSITIVE: 20, POS_CAUTION: 5, REFER: -5, NEGATIVE: -30 },
        },
        { code: 'FI_REMARKS',    text: 'Brief remarks (only if needed)', type: 'REMARKS' },
      ],
    },
  ],
};

// ===========================================================================
//  TEMPLATE 2 — LAP · SELF-EMPLOYED  (LAP-FI-SelfEmployed-v1)
// ===========================================================================
const selfEmployedTemplate: Tpl = {
  code: 'LAP_FI_SELF_EMP_V1',
  name: 'LAP FI — Self-Employed',
  description: 'Field inspection report for LAP applications by Self-Employed individuals.',
  customerTypeCode: 'SELF_EMP', productCode: 'LAP', applicantType: 'APPLICANT',
  sections: [
    {
      code: 'BASICS', name: 'Report Basics',
      questions: [
        { code: 'FI_REF',          text: 'FI Reference / Application No.', type: 'TEXT' },
        { code: 'INSPECT_DT',      text: 'Date & Time of Inspection', type: 'TEXT' },
        { code: 'FI_EXEC',         text: 'FI Executive (Name & Emp ID)', type: 'TEXT' },
        { code: 'CO_APP_NAME',     text: 'Co-Applicant Name (if any)', type: 'TEXT' },
      ],
    },
    {
      code: 'RESIDENCE', name: 'Section 1 — Residence Verification',
      questions: [
        { code: 'ADDR_CONFIRMED',  text: 'Address as per Application — Confirmed?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'ACTUAL_ADDR',     text: 'If different — Actual Address Found', type: 'REMARKS', showWhen: { mode: 'all', rules: [{ questionCode: 'ADDR_CONFIRMED', op: 'eq', value: 'NO' }] } },
        { code: 'LANDMARK',        text: 'Landmark', type: 'TEXT' },

        { code: 'MET_AT_RES',      text: 'Was the applicant met at residence?', type: 'RADIO',
          options: [{ v: 'MET', l: 'Met' }, { v: 'FAMILY_MET', l: 'Family Met' }, { v: 'NOT_MET', l: 'Not Met' }],
          weight: 10, scoreMap: { MET: 10, FAMILY_MET: 5, NOT_MET: -10 }, photo: true },
        { code: 'NAMEPLATE',       text: 'Nameplate at door matches applicant\'s name?', type: 'RADIO',
          options: [{ v: 'MATCH', l: 'Match' }, { v: 'PARTIAL', l: 'Partial' }, { v: 'NONE', l: 'No Nameplate' }],
          weight: 5, scoreMap: { MATCH: 5, PARTIAL: 0, NONE: -5 } },
        { code: 'RES_TYPE',        text: 'Type of residence', type: 'RADIO', options: ['Owned', 'Rented', 'Parental'],
          weight: 10, scoreMap: { OWNED: 10, RENTED: -5, PARENTAL: 0 } },
        { code: 'YRS_AT_RES',      text: 'Years at current residence', type: 'RADIO',
          options: [{ v: 'LT_1', l: '< 1 yr' }, { v: '1_3', l: '1–3 yrs' }, { v: 'GT_3', l: '> 3 yrs' }],
          weight: 5, scoreMap: { LT_1: -5, '1_3': 2, GT_3: 5 } },
        { code: 'HOUSE_TYPE',      text: 'Type of house', type: 'RADIO', options: ['Independent', 'Apartment', 'Row House'] },
        { code: 'LOCALITY',        text: 'Locality type', type: 'RADIO', options: ['Posh', 'Middle', 'Lower-Middle'] },
        { code: 'CONSTRUCTION',    text: 'Construction quality', type: 'RADIO', options: ['Pucca', 'Semi-Pucca', 'Kutcha'] },
        { code: 'BUILT_UP',        text: 'Approximate built-up area', type: 'RADIO',
          options: [{ v: 'LT_600', l: '< 600 sqft' }, { v: '600_1500', l: '600–1500 sqft' }, { v: 'GT_1500', l: '> 1500 sqft' }] },
        { code: 'LIFESTYLE',       text: 'Lifestyle indicators match declared income?', type: 'RADIO',
          options: ['Match', 'Below', 'Above'], weight: 10, scoreMap: { MATCH: 10, BELOW: -10, ABOVE: -5 } },
        { code: 'VEHICLES',        text: 'Vehicles parked at residence', type: 'RADIO',
          options: [{ v: 'TWO', l: '2-Wheeler' }, { v: 'FOUR', l: '4-Wheeler' }, { v: 'BOTH', l: 'Both' }] },
        { code: 'DOMESTIC_HELP',   text: 'Domestic help / driver employed?', type: 'YESNO' },
        { code: 'BIZ_AT_RES',      text: 'Is part of residence used for business activity?', type: 'YESNO' },
        { code: 'NEIGHBOUR_CONFIRM', text: 'Neighbour confirmed applicant\'s stay?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Asked'], weight: 10, scoreMap: { YES: 10, NO: -10, NOT_ASKED: 0 } },
        { code: 'NEGATIVE_NB',     text: 'Any negative remarks from neighbour / watchman?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -15, NO: 5 }, flag: 'NEGATIVE_NEIGHBOUR_FEEDBACK' },
        { code: 'UTILITY_SIGHTED', text: 'Latest utility bill sighted?', type: 'YESNO', doc: true },
        { code: 'COOPERATION',     text: 'Applicant cooperated during visit?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 5, scoreMap: { YES: 5, PARTIAL: 0, NO: -10 } },
      ],
    },
    {
      code: 'BUSINESS', name: 'Section 2 — Business Profile & Premises',
      questions: [
        { code: 'BIZ_NAME',     text: 'Name of Business / Firm', type: 'TEXT' },
        { code: 'BIZ_ADDR_OK',  text: 'Business Address — Confirmed?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'BIZ_NATURE',   text: 'Nature of Business / Activity', type: 'TEXT' },
        { code: 'BIZ_VINTAGE_YR', text: 'Date of Establishment / Vintage (years)', type: 'NUMBER' },
        { code: 'GSTIN',        text: 'GSTIN (if registered)', type: 'TEXT' },
        { code: 'UDYAM',        text: 'Udyam / MSME Registration No.', type: 'TEXT' },
        { code: 'TRADE_LIC',    text: 'Shop & Establishment / Trade Licence No.', type: 'TEXT' },
        { code: 'PAN_FIRM',     text: 'PAN of Firm (if entity)', type: 'TEXT' },

        { code: 'CONSTITUTION', text: 'Constitution of business', type: 'RADIO',
          options: ['Proprietorship', 'Partnership / LLP', 'Pvt Ltd'] },
        { code: 'BIZ_VINTAGE',  text: 'Business vintage', type: 'RADIO',
          options: [{ v: 'LT_3', l: '< 3 yrs' }, { v: '3_10', l: '3–10 yrs' }, { v: 'GT_10', l: '> 10 yrs' }],
          weight: 15, scoreMap: { LT_3: -5, '3_10': 10, GT_10: 15 } },
        { code: 'INDUSTRY',     text: 'Industry / sector', type: 'RADIO',
          options: [{ v: 'TRADING', l: 'Trading / Retail' }, { v: 'MFG', l: 'Mfg / Jobwork' }, { v: 'SERVICES', l: 'Services' }] },
        { code: 'CASH_NATURE',  text: 'Cash / Non-cash nature of business', type: 'RADIO',
          options: [{ v: 'CASH', l: 'Mostly Cash' }, { v: 'MIXED', l: 'Mixed' }, { v: 'BANKING', l: 'Mostly Banking' }],
          weight: 10, scoreMap: { CASH: -5, MIXED: 5, BANKING: 10 } },
        { code: 'SEASONALITY',  text: 'Seasonality of business', type: 'RADIO',
          options: [{ v: 'ROUND', l: 'Round-the-year' }, { v: 'SEASONAL', l: 'Seasonal' }, { v: 'PROJECT', l: 'Project-based' }] },
        { code: 'GST_REG',      text: 'GST registration', type: 'RADIO',
          options: ['Regular', 'Composition', 'Not Registered'],
          weight: 5, scoreMap: { REGULAR: 5, COMPOSITION: 0, NOT_REGISTERED: -5 } },
        { code: 'STAFF_COUNT',  text: 'Number of employees / staff', type: 'RADIO',
          options: [{ v: 'LT_5', l: '< 5' }, { v: '5_20', l: '5–20' }, { v: 'GT_20', l: '> 20' }] },
        { code: 'APP_ROLE',     text: 'Applicant\'s role in business', type: 'RADIO',
          options: [{ v: 'OWNER_OP', l: 'Owner-Operator' }, { v: 'OWNER_SILENT', l: 'Owner (silent)' }, { v: 'WORKING_PARTNER', l: 'Working Partner' }] },
        { code: 'OTHER_BIZ',    text: 'Other businesses / interests of applicant?', type: 'YESNO' },

        { code: 'MET_AT_BIZ',   text: 'Was the applicant met at the business premises?', type: 'RADIO',
          options: [{ v: 'MET', l: 'Met' }, { v: 'STAFF', l: 'Staff Met' }, { v: 'NOT_MET', l: 'Not Met' }],
          weight: 15, scoreMap: { MET: 15, STAFF: 5, NOT_MET: -15 }, photo: true, geo: true },
        { code: 'PREM_TYPE',    text: 'Type of premises', type: 'RADIO',
          options: ['Owned', 'Rented', 'Leased'] },
        { code: 'PREM_KIND',    text: 'Premises type', type: 'RADIO',
          options: [{ v: 'SHOP', l: 'Standalone Shop' }, { v: 'OFFICE', l: 'Office in building' }, { v: 'INDUSTRIAL', l: 'Industrial / Godown' }] },
        { code: 'PREM_AREA',    text: 'Approximate area of premises', type: 'RADIO',
          options: [{ v: 'LT_250', l: '< 250 sqft' }, { v: '250_1000', l: '250–1000 sqft' }, { v: 'GT_1000', l: '> 1000 sqft' }] },
        { code: 'SIGNAGE',      text: 'Signage / sign-board with business name visible?', type: 'RADIO',
          options: ['Permanent', 'Temporary', 'None'],
          weight: 10, scoreMap: { PERMANENT: 10, TEMPORARY: 0, NONE: -10 }, photo: true },
        { code: 'BIZ_LOCALITY', text: 'Locality of business', type: 'RADIO',
          options: [{ v: 'COMM_HUB', l: 'Commercial Hub' }, { v: 'MIXED', l: 'Mixed' }, { v: 'RES_REMOTE', l: 'Residential / Remote' }] },
        { code: 'STOCK_VIS',    text: 'Stock / inventory visible at premises?', type: 'RADIO',
          options: ['Substantial', 'Moderate', 'None'],
          weight: 10, scoreMap: { SUBSTANTIAL: 10, MODERATE: 5, NONE: -15 }, photo: true },
        { code: 'MACHINERY',    text: 'Working machinery / equipment / fixtures present?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'] },
        { code: 'POS_SYS',      text: 'Computer / billing / POS systems in use?', type: 'YESNO' },
        { code: 'FOOTFALL',     text: 'Customer footfall observed during visit', type: 'RADIO',
          options: [{ v: 'HIGH', l: 'High' }, { v: 'MODERATE', l: 'Moderate' }, { v: 'LOW', l: 'Low / None' }],
          weight: 10, scoreMap: { HIGH: 10, MODERATE: 5, LOW: -10 } },
        { code: 'YRS_AT_LOC',   text: 'Years at current business location', type: 'RADIO',
          options: [{ v: 'LT_2', l: '< 2 yrs' }, { v: '2_5', l: '2–5 yrs' }, { v: 'GT_5', l: '> 5 yrs' }],
          weight: 10, scoreMap: { LT_2: -5, '2_5': 5, GT_5: 10 } },
        { code: 'RENT_AGREEMENT', text: 'Rent / lease agreement sighted (if rented)?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Applicable'], doc: true },
        { code: 'PREM_BILL',    text: 'Property tax / electricity bill of premises sighted?', type: 'YESNO', doc: true },
        { code: 'BIZ_LEGAL',    text: 'Any visible legal / dispute / closure notice at premises?', type: 'YESNO',
          weight: 20, scoreMap: { YES: -25, NO: 5 }, flag: 'BIZ_LEGAL_INDICATOR' },
        { code: 'GST_DISPLAYED',text: 'GST certificate / Udyam / Trade Licence displayed?', type: 'YESNO' },
      ],
    },
    {
      code: 'OPERATIONS', name: 'Section 3 — Business Operations & Ecosystem',
      questions: [
        { code: 'TOP_CUSTOMERS', text: 'Top 3 Customers / Buyers (Names)', type: 'REMARKS' },
        { code: 'TOP_SUPPLIERS', text: 'Top 3 Suppliers / Vendors (Names)', type: 'REMARKS' },
        { code: 'BIZ_BANKER',    text: 'Major Banker(s) for Business', type: 'TEXT' },
        { code: 'CA_NUMBERS',    text: 'Current Account Number(s)', type: 'TEXT' },

        { code: 'CUST_BASE',     text: 'Customer base', type: 'RADIO',
          options: [{ v: 'RETAIL', l: 'Retail / Walk-in' }, { v: 'B2B', l: 'B2B / Wholesale' }, { v: 'BOTH', l: 'Both' }] },
        { code: 'GEO_SPREAD',    text: 'Geographic spread of customers', type: 'RADIO',
          options: [{ v: 'LOCAL', l: 'Local' }, { v: 'STATE', l: 'State-wide' }, { v: 'PAN_EXPORT', l: 'Pan-India / Export' }] },
        { code: 'COLLECTION_MODE', text: 'Mode of receivables collection', type: 'RADIO',
          options: [{ v: 'CASH', l: 'Cash' }, { v: 'BANK', l: 'Cheque / NEFT / UPI' }, { v: 'MIXED', l: 'Mixed' }],
          weight: 10, scoreMap: { CASH: -5, BANK: 10, MIXED: 5 } },
        { code: 'CRED_TO_CUST',  text: 'Average credit period to customers', type: 'RADIO',
          options: [{ v: 'CASH', l: 'Cash sale' }, { v: 'LT_30', l: '< 30 days' }, { v: 'GT_30', l: '> 30 days' }] },
        { code: 'CRED_FR_SUP',   text: 'Average credit period from suppliers', type: 'RADIO',
          options: [{ v: 'CASH', l: 'Cash purchase' }, { v: 'LT_30', l: '< 30 days' }, { v: 'GT_30', l: '> 30 days' }] },
        { code: 'BOOKS',         text: 'Books of accounts maintained?', type: 'RADIO',
          options: [{ v: 'NONE', l: 'Manual / None' }, { v: 'TALLY', l: 'Tally / Software' }, { v: 'CA', l: 'Outsourced to CA' }],
          weight: 5, scoreMap: { NONE: -5, TALLY: 5, CA: 5 } },
        { code: 'INVOICES_SEEN', text: 'Bills / invoices / vouchers sighted at premises?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 5, scoreMap: { YES: 5, PARTIAL: 0, NO: -5 } },
        { code: 'GST_FILED',     text: 'GST returns filed regularly (verbal confirmation)?', type: 'RADIO',
          options: ['Yes', 'Irregular', 'No'], weight: 10, scoreMap: { YES: 10, IRREGULAR: -5, NO: -10 } },
        { code: 'CONCENTRATION', text: 'Concentration risk — top customer share of revenue', type: 'RADIO',
          options: [{ v: 'LT_25', l: '< 25%' }, { v: '25_50', l: '25–50%' }, { v: 'GT_50', l: '> 50%' }],
          weight: 10, scoreMap: { LT_25: 10, '25_50': 0, GT_50: -15 }, flag: 'HIGH_CUSTOMER_CONCENTRATION' },
        { code: 'BIZ_LITIGATION',text: 'Any legal / regulatory action against business?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'BIZ_LITIGATION' },
        { code: 'INSURANCE',     text: 'Insurance on stock / premises / fire?', type: 'YESNO' },
      ],
    },
    {
      code: 'INCOME_BANKING', name: 'Section 4 — Income, Banking & Existing Obligations',
      questions: [
        { code: 'TURNOVER',      text: 'Declared Annual Turnover (₹)', type: 'CURRENCY' },
        { code: 'NET_PROFIT',    text: 'Declared Net Annual Profit (₹)', type: 'CURRENCY' },
        { code: 'AVG_MO_INCOME', text: 'Average Monthly Net Income (₹)', type: 'CURRENCY' },
        { code: 'OTHER_INCOME',  text: 'Other Monthly Income (₹) — Rental / Interest etc.', type: 'CURRENCY' },
        { code: 'CO_APP_INCOME', text: 'Co-Applicant Income (₹) — if any', type: 'CURRENCY' },
        { code: 'TOTAL_FAM_INC', text: 'Total Family Monthly Income (₹)', type: 'CURRENCY' },

        { code: 'ITR_SIGHTED',   text: 'ITR sighted (last 2 years)?', type: 'RADIO',
          options: ['Both', 'One only', 'None'], weight: 15, scoreMap: { BOTH: 15, ONE_ONLY: 5, NONE: -10 }, doc: true },
        { code: 'AUD_FIN',       text: 'Audited / Provisional financial statements sighted?', type: 'RADIO',
          options: ['Audited', 'Provisional', 'None'], weight: 10, scoreMap: { AUDITED: 10, PROVISIONAL: 5, NONE: -10 }, doc: true },
        { code: 'GST_RTNS',      text: 'GST returns sighted (last 6–12 months)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 5, NO: -10 }, doc: true },
        { code: 'BANK_12M',      text: 'Bank statement of business CA — last 12 months sighted?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 5, NO: -10 }, doc: true },
        { code: 'ABB_PATTERN',   text: 'Average bank balance pattern (verbal / observed)', type: 'RADIO',
          options: [{ v: 'HEALTHY', l: 'Healthy' }, { v: 'TIGHT', l: 'Tight' }, { v: 'LOW', l: 'Frequently low' }],
          weight: 10, scoreMap: { HEALTHY: 10, TIGHT: 0, LOW: -15 } },
        { code: 'BOUNCES',       text: 'Any bounces / returns visible in bank statement?', type: 'RADIO',
          options: [{ v: 'NONE', l: 'None' }, { v: '1_2', l: '1–2' }, { v: 'GT_2', l: '> 2' }],
          weight: 15, scoreMap: { NONE: 15, '1_2': -5, GT_2: -25 }, flag: 'BANK_BOUNCES' },
        { code: 'HL',            text: 'Existing Home Loan running?', type: 'YESNO' },
        { code: 'VL',            text: 'Existing Vehicle Loan running?', type: 'YESNO' },
        { code: 'BIZ_LOAN',      text: 'Existing Business Loan / OD / CC running?', type: 'YESNO' },
        { code: 'GOLD_LOAN',     text: 'Gold loans running?', type: 'YESNO' },
        { code: 'CC_OS',         text: 'Credit card outstanding?', type: 'RADIO',
          options: [{ v: 'NONE', l: 'None' }, { v: 'LT_1L', l: '< ₹1L' }, { v: 'GT_1L', l: '> ₹1L' }] },
        { code: 'EMI_OBLIG',     text: 'Total monthly EMI obligations', type: 'RADIO',
          options: [{ v: 'LT_30', l: '< 30% of income' }, { v: '30_50', l: '30–50%' }, { v: 'GT_50', l: '> 50%' }],
          weight: 15, scoreMap: { LT_30: 15, '30_50': 0, GT_50: -20 }, flag: 'HIGH_EMI_RATIO' },
        { code: 'LOAN_CLOSED',   text: 'Any loan closed / pre-closed in last 12 months?', type: 'YESNO' },
        { code: 'PRIVATE_LOANS', text: 'Any private / unrecorded borrowings disclosed?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -15, NO: 5 }, flag: 'PRIVATE_BORROWING' },
      ],
    },
    {
      code: 'GENUINENESS', name: 'Section 5 — Genuineness & Fraud-Risk Flags',
      questions: [
        { code: 'AT_RES_FIRST',   text: 'Applicant available at declared residence on first visit?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -5 } },
        { code: 'AT_BIZ_FIRST',   text: 'Applicant available at declared business premises on first visit?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'BIZ_RUNNING',    text: 'Business actually running on visit day (not shut / token activity)?', type: 'YESNO',
          weight: 25, scoreMap: { YES: 15, NO: -30 }, flag: 'BUSINESS_NOT_ACTIVE' },
        { code: 'BIZ_SIGNAGE_CONS', text: 'Business signage / branding consistent with declared firm name?', type: 'YESNO',
          weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'LIFESTYLE_OK',   text: 'Lifestyle visibly aligned with declared income?', type: 'YESNO', weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'DOCS_PRODUCED',  text: 'Applicant willingly produced documents on request?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'STABLE_ADDR',    text: 'Stable address (≥ 3 yrs at residence OR own house)?', type: 'YESNO', weight: 10, scoreMap: { YES: 10, NO: -5 } },
        { code: 'STABLE_BIZ',     text: 'Stable business (≥ 3 yrs at current premises)?', type: 'YESNO', weight: 10, scoreMap: { YES: 10, NO: -5 } },
        { code: 'BANKING_CONS',   text: 'Banking pattern broadly consistent with declared turnover?', type: 'YESNO',
          weight: 15, scoreMap: { YES: 15, NO: -20 }, flag: 'TURNOVER_BANKING_MISMATCH' },
        { code: 'LITIGATION_VIS', text: 'Any visible legal / litigation indicator?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'LITIGATION_INDICATOR' },
        { code: 'NEG_LIST',       text: 'Applicant on any internal negative list?', type: 'YESNO',
          weight: 25, scoreMap: { YES: -50, NO: 5 }, flag: 'INTERNAL_NEGATIVE_LIST' },
        { code: 'DEDUPE_HIT',     text: 'Mobile / address / PAN dedupe hit on internal database?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -15, NO: 5 } },
        { code: 'PEP',            text: 'Politically Exposed Person (PEP)?', type: 'YESNO', flag: 'PEP_FLAG' },
        { code: 'AML_CONCERN',    text: 'Any cash dealing pattern that raises AML concern?', type: 'YESNO',
          weight: 20, scoreMap: { YES: -30, NO: 5 }, flag: 'AML_CONCERN' },
      ],
    },
    {
      code: 'PROPERTY', name: 'Section 6 — Property (Collateral) Inspection',
      questions: [
        { code: 'PROP_ADDR',     text: 'Property Address (Survey / Plot No., Locality)', type: 'REMARKS' },
        { code: 'PLOT_AREA',     text: 'Plot Area (sqft)', type: 'NUMBER' },
        { code: 'BUILT_UP_AREA', text: 'Built-up Area (sqft) — if applicable', type: 'NUMBER' },
        { code: 'CONSTR_AGE',    text: 'Age of Construction (years)', type: 'NUMBER' },
        { code: 'PROP_GPS',      text: 'GPS Coordinates (Lat / Long)', type: 'GPS', geo: true, photo: true, required: true },
        { code: 'TITLE_DOC',     text: 'Title Document Sighted (Sale Deed / Patta No. & Date)', type: 'TEXT', doc: true },
        { code: 'PROP_OWNER',    text: 'Property in Whose Name', type: 'TEXT' },

        { code: 'PROP_TYPE',     text: 'Property type', type: 'RADIO',
          options: [{ v: 'PLOT', l: 'Residential Plot' }, { v: 'HOUSE', l: 'House / Flat' }, { v: 'COMM_IND', l: 'Commercial / Industrial' }] },
        { code: 'PROP_OCC',      text: 'Property currently', type: 'RADIO',
          options: [{ v: 'SELF', l: 'Self-occupied' }, { v: 'TENANT', l: 'Tenanted' }, { v: 'VACANT', l: 'Vacant' }] },
        { code: 'USED_BY_APP',   text: 'Used by applicant for business?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'] },
        { code: 'CONSTR_TYPE',   text: 'Construction type', type: 'RADIO',
          options: ['RCC', 'Load-bearing', { v: 'TIN', l: 'Tin / Sheet' }],
          weight: 5, scoreMap: { RCC: 5, LOAD_BEARING: 0, TIN: -5 } },
        { code: 'MUNI_LIMITS',   text: 'Within municipal limits?', type: 'RADIO',
          options: ['Corporation', 'Municipality', 'Panchayat'],
          weight: 5, scoreMap: { CORPORATION: 5, MUNICIPALITY: 3, PANCHAYAT: -5 } },
        { code: 'APPROACH_COND', text: 'Approach road condition', type: 'RADIO',
          options: [{ v: 'TARRED', l: 'Tarred / Concrete' }, { v: 'MUD', l: 'Mud' }, { v: 'NONE', l: 'No proper road' }],
          weight: 5, scoreMap: { TARRED: 5, MUD: -5, NONE: -10 } },
        { code: 'APPROACH_WIDTH',text: 'Approach road width', type: 'RADIO',
          options: [{ v: 'LT_15', l: '< 15 ft' }, { v: '15_30', l: '15–30 ft' }, { v: 'GT_30', l: '> 30 ft' }] },
        { code: 'POWER',         text: 'Power connection (EB)', type: 'RADIO',
          options: ['Active', 'Inactive', 'Not Available'] },
        { code: 'WATER',         text: 'Water connection', type: 'RADIO',
          options: ['Municipal', 'Borewell', 'Tanker'] },
        { code: 'DRAINAGE',      text: 'Drainage / sewage', type: 'RADIO',
          options: [{ v: 'UG', l: 'Underground' }, { v: 'OPEN', l: 'Open drain' }, { v: 'NONE', l: 'None' }] },
        { code: 'LAND_USE',      text: 'Surrounding land use', type: 'RADIO',
          options: [{ v: 'RES', l: 'Residential' }, { v: 'COMM', l: 'Commercial / Mixed' }, { v: 'AGRI', l: 'Vacant / Agri' }] },
        { code: 'MARKETABILITY', text: 'Marketability', type: 'RADIO',
          options: ['Active', 'Slow', 'Stagnant'],
          weight: 10, scoreMap: { ACTIVE: 10, SLOW: 0, STAGNANT: -15 } },
        { code: 'ENCROACHMENT',  text: 'Any encroachment / boundary dispute visible?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'PROP_DISPUTE' },
        { code: 'NEG_EXTERNAL',  text: 'Negative external factor nearby (HT lines, sewage plant, cremation, low-lying)?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -15, NO: 5 }, flag: 'NEG_EXTERNAL_FACTOR' },
        { code: 'GEO_PHOTOS',    text: 'Geo-tagged photos captured (front, all sides, approach road)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 0, NO: -15 }, photo: true, required: true },
        { code: 'PROP_TAX',      text: 'Property tax receipt sighted?', type: 'YESNO', doc: true },
        { code: 'EC_COLLECTED',  text: 'EC / Title document copy collected?', type: 'YESNO', doc: true },
      ],
    },
    {
      code: 'KYC', name: 'Section 7 — KYC & Documents Sighted at FI',
      questions: [
        { code: 'PAN_IND',       text: 'PAN Card (Individual) — original sighted?', type: 'YESNO', doc: true, weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'PAN_FIRM',      text: 'PAN of Firm / Entity — sighted (if entity)?', type: 'RADIO',
          options: ['Yes', 'No', 'N/A'], doc: true },
        { code: 'AADHAAR_ORIG',  text: 'Aadhaar — original sighted (masked)?', type: 'YESNO', doc: true, weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'ADDR_PROOF',    text: 'Address proof (utility bill / passport / voter ID)?', type: 'YESNO', doc: true },
        { code: 'GST_CERT',      text: 'GST Certificate sighted?', type: 'RADIO',
          options: ['Yes', 'No', 'N/A'], doc: true },
        { code: 'UDYAM_LIC',     text: 'Udyam / MSME / Trade Licence sighted?', type: 'RADIO',
          options: ['Yes', 'No', 'N/A'], doc: true },
        { code: 'ITR_2Y',        text: 'ITR (last 2 years)?', type: 'RADIO',
          options: ['Both', 'One', 'None'], weight: 10, scoreMap: { BOTH: 10, ONE: 5, NONE: -10 }, doc: true },
        { code: 'COMPUT_INCOME', text: 'Computation of Income / Audited Balance Sheet?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'BANK_12M_KYC',  text: 'Bank statement — last 12 months (CA + SB)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'GST_RTNS_KYC',  text: 'GST returns (last 6–12 months) sighted?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'INVOICES_KYC',  text: 'Sales / purchase invoices sighted at premises?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'TITLE_DOC_ORIG',text: 'Property title document (original / certified)?', type: 'YESNO', doc: true, weight: 10, scoreMap: { YES: 10, NO: -10 } },
        { code: 'APP_PHOTO_RES_BIZ', text: 'Photograph of applicant captured at FI (residence + business)?', type: 'RADIO',
          options: [{ v: 'BOTH', l: 'Both' }, { v: 'ONE', l: 'One only' }, { v: 'NO', l: 'No' }],
          photo: true, required: true, weight: 5, scoreMap: { BOTH: 5, ONE: 2, NO: -5 } },
      ],
    },
    {
      code: 'RECOMMENDATION', name: 'Section 8 — FI Executive\'s Recommendation',
      questions: [
        { code: 'FI_OUTCOME',    text: 'Final FI outcome', type: 'RADIO', required: true,
          options: [
            { v: 'POSITIVE', l: 'POSITIVE — Recommend for further processing' },
            { v: 'POS_CAUTION', l: 'POSITIVE WITH CAUTION — Subject to conditions' },
            { v: 'REFER', l: 'REFER — Inconclusive; re-visit / additional documents' },
            { v: 'NEGATIVE', l: 'NEGATIVE — Do not recommend' },
          ],
          scoreMap: { POSITIVE: 20, POS_CAUTION: 5, REFER: -5, NEGATIVE: -30 },
        },
        { code: 'FI_REMARKS',    text: 'Brief remarks (only if needed)', type: 'REMARKS' },
      ],
    },
  ],
};

// ===========================================================================
//  TEMPLATE 3 — LAP · BUSINESS / ENTITY  (LAP-FI-Business-v1)
// ===========================================================================
const businessTemplate: Tpl = {
  code: 'LAP_FI_BUSINESS_V1',
  name: 'LAP FI — Business / Entity',
  description: 'Field inspection report for LAP applications by Pvt Ltd · LLP · Partnership entity borrowers.',
  customerTypeCode: 'CORP', productCode: 'LAP', applicantType: 'BUSINESS',
  sections: [
    {
      code: 'BASICS', name: 'Report Basics',
      questions: [
        { code: 'FI_REF',        text: 'FI Reference / Application No.', type: 'TEXT' },
        { code: 'INSPECT_DT',    text: 'Date & Time of Inspection', type: 'TEXT' },
        { code: 'FI_EXEC',       text: 'FI Executive (Name & Emp ID)', type: 'TEXT' },
        { code: 'BORROW_ENTITY', text: 'Borrowing Entity — Legal Name', type: 'TEXT', required: true },
        { code: 'PROMOTER_MET',  text: 'Promoter / Director / Partner Met During FI', type: 'TEXT' },
      ],
    },
    {
      code: 'ENTITY_ID', name: 'Section 1 — Entity Identification',
      questions: [
        { code: 'LEGAL_NAME',     text: 'Legal Name of Entity', type: 'TEXT' },
        { code: 'TRADE_NAME',     text: 'Trade / Brand Name (if different)', type: 'TEXT' },
        { code: 'REG_OFFICE',     text: 'Registered Office Address', type: 'REMARKS' },
        { code: 'PRINCIPAL_PLACE',text: 'Principal Place of Business (if different)', type: 'REMARKS' },
        { code: 'INCORP_DATE',    text: 'Date of Incorporation / Formation', type: 'DATE' },
        { code: 'CIN',            text: 'CIN / LLPIN / Firm Registration No.', type: 'TEXT' },
        { code: 'PAN_ENTITY',     text: 'PAN of Entity', type: 'TEXT' },
        { code: 'GSTIN_PRIMARY',  text: 'GSTIN (Primary State)', type: 'TEXT' },
        { code: 'GSTIN_OTHER',    text: 'Other GSTINs (if multi-state)', type: 'REMARKS' },
        { code: 'UDYAM',          text: 'Udyam / MSME Registration No.', type: 'TEXT' },
        { code: 'IEC',            text: 'IEC (if exporter / importer)', type: 'TEXT' },
        { code: 'STAT_OTHER',     text: 'Other Statutory IDs (FSSAI / Drug Licence / Pollution / etc.)', type: 'REMARKS' },

        { code: 'CONSTITUTION',   text: 'Constitution of entity', type: 'RADIO',
          options: [{ v: 'PVT', l: 'Pvt Ltd / OPC' }, { v: 'LLP', l: 'LLP' }, { v: 'PARTNERSHIP', l: 'Partnership' }] },
        { code: 'ENT_VINTAGE',    text: 'Entity vintage (since incorporation / formation)', type: 'RADIO',
          options: [{ v: 'LT_3', l: '< 3 yrs' }, { v: '3_10', l: '3–10 yrs' }, { v: 'GT_10', l: '> 10 yrs' }],
          weight: 15, scoreMap: { LT_3: -5, '3_10': 10, GT_10: 15 } },
        { code: 'INDUSTRY',       text: 'Industry / sector', type: 'RADIO',
          options: [{ v: 'TRADING', l: 'Trading / Retail' }, { v: 'MFG', l: 'Mfg / Jobwork' }, { v: 'SERVICES', l: 'Services' }] },
        { code: 'CUST_BASE',      text: 'Customer base', type: 'RADIO',
          options: ['B2C', 'B2B', 'Mixed'] },
        { code: 'GEO_SPREAD',     text: 'Geographic spread', type: 'RADIO',
          options: [{ v: 'LOCAL', l: 'Local / State' }, { v: 'PAN', l: 'Pan-India' }, { v: 'EXPORT', l: 'Export / International' }] },
        { code: 'CONST_DOC',      text: 'Constitution document sighted (MOA / LLP Deed / Partnership Deed)?', type: 'YESNO', doc: true,
          weight: 15, scoreMap: { YES: 15, NO: -20 } },
        { code: 'COI_SIGHTED',    text: 'Certificate of Incorporation / Registration sighted?', type: 'YESNO', doc: true,
          weight: 15, scoreMap: { YES: 15, NO: -20 } },
        { code: 'PAN_ENT_SIGHTED',text: 'PAN of entity — sighted?', type: 'YESNO', doc: true,
          weight: 10, scoreMap: { YES: 10, NO: -15 } },
        { code: 'GST_AT_PREM',    text: 'GST Certificate sighted at premises?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Registered'], doc: true,
          weight: 5, scoreMap: { YES: 5, NO: -5, NOT_REGISTERED: -10 } },
        { code: 'UDYAM_DISP',     text: 'Udyam / MSME / Trade Licence displayed at premises?', type: 'YESNO' },
        { code: 'CONST_CHANGE',   text: 'Any change in constitution / name / address in last 2 yrs?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -10, NO: 5 } },
        { code: 'GROUP_DISC',     text: 'Entity related-party / group concerns disclosed?', type: 'YESNO' },
      ],
    },
    {
      code: 'PROMOTERS', name: 'Section 2 — Promoters / Directors / Partners',
      questions: [
        { code: 'PROMOTER_ROSTER', text: 'Promoter / Director / Partner roster (Name, PAN, DIN/DPIN, % holding, role, PG?)', type: 'REMARKS', required: true },

        { code: 'NUM_PROMOTERS',   text: 'Number of promoters / directors / partners', type: 'RADIO',
          options: [{ v: '1_2', l: '1–2' }, { v: '3_5', l: '3–5' }, { v: 'GT_5', l: '> 5' }] },
        { code: 'COHESION',        text: 'Promoter group cohesion', type: 'RADIO',
          options: [{ v: 'FAMILY', l: 'Single Family' }, { v: 'FAM_OTHERS', l: 'Family + Others' }, { v: 'UNRELATED', l: 'Unrelated' }] },
        { code: 'OPS_RUN_BY',      text: 'Day-to-day operations are run by', type: 'RADIO',
          options: [{ v: 'PROMOTERS', l: 'Promoters' }, { v: 'PROF_MGMT', l: 'Professional Mgmt' }, { v: 'BOTH', l: 'Both' }] },
        { code: 'PRIOR_DEFAULT',   text: 'Any director / partner with prior business failure or default?', type: 'YESNO',
          weight: 20, scoreMap: { YES: -30, NO: 10 }, flag: 'PROMOTER_DEFAULT_HISTORY' },
        { code: 'PG',              text: 'Are personal guarantees from promoters being offered?', type: 'RADIO',
          options: ['All', 'Some', 'None'],
          weight: 15, scoreMap: { ALL: 15, SOME: 5, NONE: -10 } },
        { code: 'PEP_DIR',         text: 'Are any directors / partners politically exposed (PEP)?', type: 'YESNO', flag: 'PEP_FLAG' },
        { code: 'DIN_STATUS',      text: 'DIN / DPIN status — verified active for all directors / DPs?', type: 'RADIO',
          options: [{ v: 'ALL', l: 'All Active' }, { v: 'SOME_INACTIVE', l: 'Some Inactive' }, { v: 'NV', l: 'Not Verified' }],
          weight: 10, scoreMap: { ALL: 10, SOME_INACTIVE: -10, NV: -5 } },
        { code: 'DISQ_FLAG',       text: 'Any director disqualification flag (Sec 164 / Sec 167)?', type: 'YESNO',
          weight: 25, scoreMap: { YES: -50, NO: 10 }, flag: 'DIRECTOR_DISQUALIFIED' },
        { code: 'PROMOTER_ITR',    text: 'Promoter individual ITR (last 2 yrs) sighted for at least one promoter?', type: 'YESNO', doc: true,
          weight: 10, scoreMap: { YES: 10, NO: -10 } },
        { code: 'PROMOTER_CIBIL',  text: 'Promoter CIBIL pulled / available?', type: 'RADIO',
          options: ['All', 'Some', 'None'], weight: 10, scoreMap: { ALL: 10, SOME: 5, NONE: -10 } },
      ],
    },
    {
      code: 'PREMISES', name: 'Section 3 — Business Premises',
      questions: [
        { code: 'PREM_ADDR',      text: 'Address of premises visited', type: 'REMARKS' },
        { code: 'PREM_KIND_TYPE', text: 'Type (Registered Office / Factory / Godown / Branch / Site)', type: 'TEXT' },
        { code: 'PREM_CONFIRMED', text: 'Confirmed at FI?', type: 'YESNO', weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'PREM_YRS',       text: 'Years at this location', type: 'NUMBER' },

        { code: 'PREM_OWNERSHIP', text: 'Type of premises', type: 'RADIO',
          options: [{ v: 'OWNED_ENT', l: 'Owned by Entity' }, { v: 'RENTED', l: 'Rented / Leased' }, { v: 'OWNED_PROM', l: 'Owned by Promoter (in personal name)' }] },
        { code: 'PREM_TYPE',      text: 'Premises type', type: 'RADIO',
          options: [{ v: 'OFFICE', l: 'Office only' }, { v: 'OFF_GOD', l: 'Office + Godown' }, { v: 'FACTORY', l: 'Factory / Plant' }] },
        { code: 'PREM_AREA',      text: 'Approximate area of premises', type: 'RADIO',
          options: [{ v: 'LT_500', l: '< 500 sqft' }, { v: '500_2500', l: '500–2500 sqft' }, { v: 'GT_2500', l: '> 2500 sqft' }] },
        { code: 'SIGNAGE',        text: 'Signage / sign-board with entity name visible?', type: 'RADIO',
          options: ['Permanent', 'Temporary', 'None'],
          weight: 10, scoreMap: { PERMANENT: 10, TEMPORARY: 0, NONE: -10 }, photo: true },
        { code: 'LOCALITY',       text: 'Locality of premises', type: 'RADIO',
          options: [{ v: 'IND_PARK', l: 'Industrial Estate / Park' }, { v: 'COMM_HUB', l: 'Commercial Hub' }, { v: 'RES_REMOTE', l: 'Residential / Remote' }] },
        { code: 'STOCK_VIS',      text: 'Stock / inventory / WIP visible at premises?', type: 'RADIO',
          options: ['Substantial', 'Moderate', 'None'],
          weight: 10, scoreMap: { SUBSTANTIAL: 10, MODERATE: 5, NONE: -15 }, photo: true },
        { code: 'PLANT_VIS',      text: 'Plant & machinery / production line visible (if mfg)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'Not Applicable'], photo: true },
        { code: 'MACHINERY_OPS',  text: 'Working machinery in operation during visit?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'],
          weight: 10, scoreMap: { YES: 10, PARTIAL: 5, NO: -10 } },
        { code: 'ERP',            text: 'Computer / ERP / billing systems in use?', type: 'RADIO',
          options: [{ v: 'ERP_TALLY', l: 'ERP / Tally' }, { v: 'MANUAL', l: 'Manual' }, { v: 'NONE', l: 'None' }],
          weight: 5, scoreMap: { ERP_TALLY: 5, MANUAL: 0, NONE: -5 } },
        { code: 'STAFF_PRES',     text: 'Number of employees / workmen present', type: 'RADIO',
          options: [{ v: 'LT_5', l: '< 5' }, { v: '5_25', l: '5–25' }, { v: 'GT_25', l: '> 25' }] },
        { code: 'FOOTFALL',       text: 'Customer footfall / vehicle dispatch observed during visit', type: 'RADIO',
          options: [{ v: 'HIGH', l: 'High' }, { v: 'MOD', l: 'Moderate' }, { v: 'LOW', l: 'Low / None' }],
          weight: 10, scoreMap: { HIGH: 10, MOD: 5, LOW: -10 } },
        { code: 'RENT_AGR',       text: 'Rent / lease agreement sighted (if rented / leased)?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Applicable'], doc: true },
        { code: 'PREM_BILL',      text: 'Property tax / electricity bill of premises sighted?', type: 'YESNO', doc: true },
        { code: 'TRADE_DISP',     text: 'GST / Trade Licence / Pollution Board NOC displayed?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'] },
        { code: 'LEGAL_VIS',      text: 'Any visible legal / dispute / closure / strike notice?', type: 'YESNO',
          weight: 25, scoreMap: { YES: -40, NO: 5 }, flag: 'BIZ_LEGAL_INDICATOR' },
        { code: 'FIRE_SAFETY',    text: 'Fire-safety / emergency exits / first-aid in place?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'] },
        { code: 'INSURANCE',      text: 'Insurance on stock / fixed assets / fire visible / declared?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'] },
      ],
    },
    {
      code: 'OPERATIONS', name: 'Section 4 — Operations, Customers & Suppliers',
      questions: [
        { code: 'TOP_CUST',  text: 'Top 3 Customers (Names and approx. share of revenue)', type: 'REMARKS' },
        { code: 'TOP_SUP',   text: 'Top 3 Suppliers (Names and approx. share of purchases)', type: 'REMARKS' },
        { code: 'BANKERS',   text: 'Major Banker(s) for the Entity', type: 'TEXT' },
        { code: 'CA_NUM',    text: 'Current / OD / CC Account Numbers', type: 'TEXT' },
        { code: 'GROUP_CO',  text: 'Group / Associate Concerns (Names)', type: 'REMARKS' },

        { code: 'CUST_CONC', text: 'Customer concentration — top customer share of revenue', type: 'RADIO',
          options: [{ v: 'LT_25', l: '< 25%' }, { v: '25_50', l: '25–50%' }, { v: 'GT_50', l: '> 50%' }],
          weight: 10, scoreMap: { LT_25: 10, '25_50': 0, GT_50: -15 }, flag: 'HIGH_CUSTOMER_CONCENTRATION' },
        { code: 'SUP_CONC',  text: 'Supplier concentration — top supplier share of purchases', type: 'RADIO',
          options: [{ v: 'LT_25', l: '< 25%' }, { v: '25_50', l: '25–50%' }, { v: 'GT_50', l: '> 50%' }],
          weight: 5, scoreMap: { LT_25: 5, '25_50': 0, GT_50: -10 } },
        { code: 'COLLECTION_MODE', text: 'Mode of receivables collection', type: 'RADIO',
          options: [{ v: 'BANK', l: 'NEFT / RTGS / UPI' }, { v: 'CHEQUE', l: 'Cheque' }, { v: 'CASH', l: 'Cash' }],
          weight: 10, scoreMap: { BANK: 10, CHEQUE: 5, CASH: -10 } },
        { code: 'CRED_TO_CUST', text: 'Average credit period to customers', type: 'RADIO',
          options: [{ v: 'CASH', l: 'Cash sale' }, { v: 'LT_60', l: '< 60 days' }, { v: 'GT_60', l: '> 60 days' }] },
        { code: 'CRED_FR_SUP',  text: 'Average credit period from suppliers', type: 'RADIO',
          options: [{ v: 'CASH', l: 'Cash purchase' }, { v: 'LT_60', l: '< 60 days' }, { v: 'GT_60', l: '> 60 days' }] },
        { code: 'WC_CYCLE',     text: 'Working-capital cycle (verbal estimate)', type: 'RADIO',
          options: [{ v: 'LT_60', l: '< 60 days' }, { v: '60_120', l: '60–120 days' }, { v: 'GT_120', l: '> 120 days' }] },
        { code: 'BOOKS',        text: 'Books of accounts maintained?', type: 'RADIO',
          options: [{ v: 'ERP_TALLY', l: 'ERP / Tally' }, { v: 'CA', l: 'Outsourced to CA' }, { v: 'NONE', l: 'Manual / None' }],
          weight: 10, scoreMap: { ERP_TALLY: 10, CA: 8, NONE: -10 } },
        { code: 'GST_FILED',    text: 'GST returns filed regularly (verbal confirmation)?', type: 'RADIO',
          options: ['Yes', 'Irregular', 'No'], weight: 10, scoreMap: { YES: 10, IRREGULAR: -5, NO: -15 } },
        { code: 'TDS_FILED',    text: 'TDS / advance-tax / income-tax filings up to date?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 0, NO: -10 } },
        { code: 'PF_ESI',       text: 'PF / ESI registration & remittances current (if > 10 / 20 employees)?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Applicable'] },
        { code: 'RPT',          text: 'Any related-party / inter-company transactions disclosed?', type: 'YESNO' },
        { code: 'STAT_DUES',    text: 'Any pending statutory dues / notices (GST / IT / labour / pollution)?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'STATUTORY_DUES' },
        { code: 'LITIGATION',   text: 'Any litigation — by or against the entity?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'LITIGATION_INDICATOR' },
        { code: 'AUD_REMARKS',  text: 'Auditor\'s qualifications / adverse remarks in latest financials?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -20, NO: 5 }, flag: 'AUDIT_QUALIFIED' },
      ],
    },
    {
      code: 'FINANCIALS', name: 'Section 5 — Financials, Banking & Existing Obligations',
      questions: [
        { code: 'TURNOVER_LFY',  text: 'Annual Turnover — Last FY (₹)', type: 'CURRENCY' },
        { code: 'TURNOVER_PFY',  text: 'Annual Turnover — Previous FY (₹)', type: 'CURRENCY' },
        { code: 'PAT_LFY',       text: 'Net Profit (PAT) — Last FY (₹)', type: 'CURRENCY' },
        { code: 'EBITDA_LFY',    text: 'EBITDA — Last FY (₹)', type: 'CURRENCY' },
        { code: 'NETWORTH',      text: 'Net Worth — As per latest balance sheet (₹)', type: 'CURRENCY' },
        { code: 'BORROWINGS_OS', text: 'Total Bank Borrowings — Outstanding (₹)', type: 'CURRENCY' },
        { code: 'SANCTION_LIM',  text: 'Total Sanction Limits (Fund + Non-fund) (₹)', type: 'CURRENCY' },
        { code: 'GST_TURNOVER',  text: 'GST Annual Turnover — Last FY per GSTR-9 (₹)', type: 'CURRENCY' },

        { code: 'AUD_FIN',       text: 'Audited financials sighted (last 2 FYs)?', type: 'RADIO',
          options: [{ v: 'BOTH', l: 'Both Audited' }, { v: 'ONE', l: 'One Audited' }, { v: 'PROV', l: 'Provisional only' }],
          weight: 15, scoreMap: { BOTH: 15, ONE: 5, PROV: -10 }, doc: true },
        { code: 'GST_RTNS',      text: 'GST returns sighted (last 12 months)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 5, NO: -10 }, doc: true },
        { code: 'BANK_12M',      text: 'Bank statement of CA / OD / CC — last 12 months sighted?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 5, NO: -10 }, doc: true },
        { code: 'ABB_PATTERN',   text: 'Average bank balance / utilisation pattern', type: 'RADIO',
          options: [{ v: 'HEALTHY', l: 'Healthy' }, { v: 'TIGHT', l: 'Tight' }, { v: 'OVERDRAWN', l: 'Frequently overdrawn' }],
          weight: 15, scoreMap: { HEALTHY: 15, TIGHT: 0, OVERDRAWN: -25 }, flag: 'OD_OVERDRAWN' },
        { code: 'BOUNCES',       text: 'Any cheque bounces / returns visible in bank statement?', type: 'RADIO',
          options: [{ v: 'NONE', l: 'None' }, { v: '1_2', l: '1–2' }, { v: 'GT_2', l: '> 2' }],
          weight: 15, scoreMap: { NONE: 15, '1_2': -5, GT_2: -25 }, flag: 'BANK_BOUNCES' },
        { code: 'LC_BG',         text: 'Any LC / BG devolvement in last 12 months?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Applicable'],
          weight: 15, scoreMap: { YES: -30, NO: 5 }, flag: 'LC_BG_DEVOLVED' },
        { code: 'WC_FACILITY',   text: 'Existing working-capital facility (CC / OD)?', type: 'YESNO' },
        { code: 'TERM_LOAN',     text: 'Existing term loan / equipment loan?', type: 'YESNO' },
        { code: 'UNSEC_LOAN',    text: 'Existing unsecured business loan / NBFC borrowing?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -10, NO: 5 } },
        { code: 'PRIVATE_LOANS', text: 'Inter-corporate / promoter / private borrowings disclosed?', type: 'YESNO' },
        { code: 'SMA_OVERDUE',   text: 'Any loan classified SMA / overdue / restructured?', type: 'YESNO',
          weight: 25, scoreMap: { YES: -50, NO: 5 }, flag: 'SMA_OVERDUE' },
        { code: 'LOAN_CLOSED',   text: 'Any loan closed / pre-closed in last 12 months?', type: 'YESNO' },
        { code: 'DEBT_SERV',     text: 'Total monthly debt servicing as % of monthly cash profit', type: 'RADIO',
          options: [{ v: 'LT_30', l: '< 30%' }, { v: '30_60', l: '30–60%' }, { v: 'GT_60', l: '> 60%' }],
          weight: 15, scoreMap: { LT_30: 15, '30_60': 0, GT_60: -25 }, flag: 'HIGH_DEBT_SERVICE' },
        { code: 'PROM_MARGIN',   text: 'Promoter contribution / margin available for proposed LAP?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'],
          weight: 10, scoreMap: { YES: 10, PARTIAL: 0, NO: -10 } },
      ],
    },
    {
      code: 'GENUINENESS', name: 'Section 6 — Genuineness & Fraud-Risk Flags',
      questions: [
        { code: 'PROM_AT_PREM',  text: 'Promoter / authorised signatory available at premises on first visit?', type: 'YESNO',
          weight: 10, scoreMap: { YES: 10, NO: -10 } },
        { code: 'BIZ_RUNNING',   text: 'Business actually running on visit day (not shut / token activity)?', type: 'YESNO',
          weight: 25, scoreMap: { YES: 15, NO: -30 }, flag: 'BUSINESS_NOT_ACTIVE' },
        { code: 'SIGNAGE_CONS',  text: 'Signage / branding consistent with entity\'s legal / trade name?', type: 'YESNO',
          weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'INFRA_CONS',    text: 'Premises and infrastructure consistent with declared turnover?', type: 'YESNO',
          weight: 15, scoreMap: { YES: 15, NO: -20 } },
        { code: 'BANKING_CONS',  text: 'Banking pattern broadly consistent with declared turnover?', type: 'YESNO',
          weight: 15, scoreMap: { YES: 15, NO: -20 }, flag: 'TURNOVER_BANKING_MISMATCH' },
        { code: 'DOCS_PRODUCED', text: 'Promoter willingly produced documents on request?', type: 'YESNO',
          weight: 5, scoreMap: { YES: 5, NO: -10 } },
        { code: 'STABLE_PREM',   text: 'Stable premises (≥ 3 yrs at current location)?', type: 'YESNO',
          weight: 10, scoreMap: { YES: 10, NO: -5 } },
        { code: 'LEGAL_VIS',     text: 'Any visible legal / litigation / strike / closure indicator?', type: 'YESNO',
          weight: 20, scoreMap: { YES: -30, NO: 5 }, flag: 'BIZ_LEGAL_INDICATOR' },
        { code: 'NEG_LIST',      text: 'Entity / any director on internal negative list?', type: 'YESNO',
          weight: 25, scoreMap: { YES: -50, NO: 5 }, flag: 'INTERNAL_NEGATIVE_LIST' },
        { code: 'DEDUPE_HIT',    text: 'PAN / GSTIN / mobile / address dedupe hit on internal database?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -15, NO: 5 } },
        { code: 'MCA_DISQ',      text: 'Any director listed in MCA disqualified directors list?', type: 'YESNO',
          weight: 25, scoreMap: { YES: -50, NO: 5 }, flag: 'DIRECTOR_DISQUALIFIED' },
        { code: 'PEP_DIR',       text: 'Any director / promoter is a Politically Exposed Person (PEP)?', type: 'YESNO', flag: 'PEP_FLAG' },
        { code: 'AML',           text: 'Cash-handling pattern raising AML / CFT concern?', type: 'YESNO',
          weight: 20, scoreMap: { YES: -30, NO: 5 }, flag: 'AML_CONCERN' },
        { code: 'ADVERSE_MEDIA', text: 'Adverse media / news search on entity / promoters?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Done'],
          weight: 10, scoreMap: { YES: -25, NO: 5, NOT_DONE: 0 } },
      ],
    },
    {
      code: 'PROPERTY', name: 'Section 7 — Property (Collateral) Inspection',
      questions: [
        { code: 'PROP_ADDR',     text: 'Property Address (Survey / Plot No., Locality)', type: 'REMARKS' },
        { code: 'PLOT_AREA',     text: 'Plot Area (sqft)', type: 'NUMBER' },
        { code: 'BUILT_UP_AREA', text: 'Built-up Area (sqft) — if applicable', type: 'NUMBER' },
        { code: 'CONSTR_AGE',    text: 'Age of Construction (years)', type: 'NUMBER' },
        { code: 'PROP_GPS',      text: 'GPS Coordinates (Lat / Long)', type: 'GPS', geo: true, photo: true, required: true },
        { code: 'TITLE_DOC',     text: 'Title Document Sighted (Sale Deed / Patta No. & Date)', type: 'TEXT', doc: true },
        { code: 'PROP_OWNER',    text: 'Property in Whose Name (Entity / Promoter / Other)', type: 'TEXT' },

        { code: 'PROP_TYPE',     text: 'Property type', type: 'RADIO',
          options: [{ v: 'RES', l: 'Residential' }, { v: 'COMM', l: 'Commercial / Office' }, { v: 'IND', l: 'Industrial / Factory' }] },
        { code: 'PROP_OCC',      text: 'Property currently', type: 'RADIO',
          options: [{ v: 'BY_ENT', l: 'Used by Entity' }, { v: 'TENANT', l: 'Tenanted' }, { v: 'VACANT', l: 'Vacant' }] },
        { code: 'PROP_NAME',     text: 'Property held in name of', type: 'RADIO',
          options: [{ v: 'ENTITY', l: 'Entity' }, { v: 'PROMOTER', l: 'Promoter (personal)' }, { v: 'OTHER', l: 'Other' }] },
        { code: 'CONSTR_TYPE',   text: 'Construction type', type: 'RADIO',
          options: ['RCC', { v: 'LOAD_PEB', l: 'Load-bearing / PEB' }, { v: 'TIN', l: 'Tin / Sheet' }],
          weight: 5, scoreMap: { RCC: 5, LOAD_PEB: 0, TIN: -5 } },
        { code: 'MUNI_LIMITS',   text: 'Within municipal limits?', type: 'RADIO',
          options: ['Corporation', 'Municipality', 'Panchayat'] },
        { code: 'APPROACH_COND', text: 'Approach road condition', type: 'RADIO',
          options: [{ v: 'TARRED', l: 'Tarred / Concrete' }, { v: 'MUD', l: 'Mud' }, { v: 'NONE', l: 'No proper road' }] },
        { code: 'APPROACH_WIDTH',text: 'Approach road width', type: 'RADIO',
          options: [{ v: 'LT_15', l: '< 15 ft' }, { v: '15_30', l: '15–30 ft' }, { v: 'GT_30', l: '> 30 ft' }] },
        { code: 'POWER',         text: 'Power connection (EB / HT)', type: 'RADIO',
          options: ['Active', 'Inactive', 'Not Available'] },
        { code: 'WATER',         text: 'Water connection', type: 'RADIO',
          options: ['Municipal', 'Borewell', 'Tanker'] },
        { code: 'DRAINAGE',      text: 'Drainage / sewage / ETP', type: 'RADIO',
          options: [{ v: 'UG_ETP', l: 'Underground / ETP' }, { v: 'OPEN', l: 'Open drain' }, { v: 'NONE', l: 'None' }] },
        { code: 'LAND_USE',      text: 'Surrounding land use', type: 'RADIO',
          options: [{ v: 'IND_COMM', l: 'Industrial / Commercial' }, { v: 'MIXED', l: 'Mixed' }, { v: 'RES_VAC', l: 'Residential / Vacant' }] },
        { code: 'MARKETABILITY', text: 'Marketability', type: 'RADIO',
          options: ['Active', 'Slow', 'Stagnant'],
          weight: 10, scoreMap: { ACTIVE: 10, SLOW: 0, STAGNANT: -15 } },
        { code: 'ENCROACHMENT',  text: 'Any encroachment / boundary dispute visible?', type: 'YESNO',
          weight: 15, scoreMap: { YES: -25, NO: 5 }, flag: 'PROP_DISPUTE' },
        { code: 'NEG_EXTERNAL',  text: 'Negative external factor nearby (HT lines, sewage plant, low-lying)?', type: 'YESNO',
          weight: 10, scoreMap: { YES: -15, NO: 5 } },
        { code: 'POLLUTION',     text: 'Pollution / environmental clearance applicable?', type: 'RADIO',
          options: [{ v: 'HELD', l: 'Yes — Held' }, { v: 'NOT_HELD', l: 'Yes — Not held' }, { v: 'NA', l: 'Not Applicable' }],
          weight: 10, scoreMap: { HELD: 10, NOT_HELD: -25, NA: 0 }, flag: 'POLLUTION_NOT_HELD' },
        { code: 'GEO_PHOTOS',    text: 'Geo-tagged photos captured (front, all sides, approach road)?', type: 'RADIO',
          options: ['Yes', 'Partial', 'No'], weight: 10, scoreMap: { YES: 10, PARTIAL: 0, NO: -15 }, photo: true, required: true },
        { code: 'PROP_TAX',      text: 'Property tax receipt sighted?', type: 'YESNO', doc: true },
        { code: 'EC_COLLECTED',  text: 'EC / Title document copy collected?', type: 'YESNO', doc: true },
      ],
    },
    {
      code: 'KYC', name: 'Section 8 — KYC & Documents Sighted at FI',
      description: 'Entity KYC + Financial / Statutory + Promoter KYC',
      questions: [
        { code: 'COI_KYC',       text: 'Certificate of Incorporation / Registration sighted?', type: 'YESNO', doc: true },
        { code: 'MOA_KYC',       text: 'MOA & AOA / LLP Agreement / Partnership Deed sighted?', type: 'YESNO', doc: true },
        { code: 'PAN_ENT_KYC',   text: 'PAN of entity — sighted?', type: 'YESNO', doc: true },
        { code: 'GST_ALL_STATES',text: 'GST Certificate(s) sighted (all states)?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'UDYAM_KYC',     text: 'Udyam / MSME / Trade Licence sighted?', type: 'RADIO', options: ['Yes', 'No', 'Not Applicable'], doc: true },
        { code: 'BOARD_RES',     text: 'Latest Board Resolution authorising borrowing & POA holder?', type: 'RADIO',
          options: ['Yes', 'Pending', 'Not Applicable'], doc: true },
        { code: 'SHARE_PATTERN', text: 'Latest Shareholding Pattern / List of Partners?', type: 'YESNO', doc: true },
        { code: 'MCA_FILINGS',   text: 'Latest MCA filings (AOC-4 / MGT-7 / Form 8 & 11) up to date?', type: 'RADIO',
          options: ['Yes', 'No', 'Not Applicable'], doc: true,
          weight: 10, scoreMap: { YES: 10, NO: -15, NOT_APPLICABLE: 0 } },

        { code: 'AUD_2Y',        text: 'Audited Financials — last 2 FYs?', type: 'RADIO', options: ['Both', 'One', 'None'], doc: true },
        { code: 'PROV_FIN',      text: 'Provisional financials — current year?', type: 'YESNO', doc: true },
        { code: 'COMPUT_INC',    text: 'Computation of Income / ITR-Acknowledgement — last 2 FYs?', type: 'RADIO', options: ['Both', 'One', 'None'], doc: true },
        { code: 'GST_RTNS_KYC',  text: 'GST returns (last 12 months)?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'BANK_KYC',      text: 'Bank statements (CA + OD/CC) — last 12 months?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'SANCTION_LET',  text: 'Sanction letters of existing facilities (all bankers)?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'INV_KYC',       text: 'Sales / purchase invoices sighted at premises?', type: 'RADIO', options: ['Yes', 'Partial', 'No'], doc: true },
        { code: 'PF_TDS_KYC',    text: 'PF / ESI / TDS challans sighted (last 3 months)?', type: 'RADIO', options: ['Yes', 'Partial', 'Not Applicable'], doc: true },

        { code: 'PROM_PAN',      text: 'Promoter PAN — originals sighted for all signatories?', type: 'RADIO', options: ['All', 'Some', 'None'], doc: true,
          weight: 10, scoreMap: { ALL: 10, SOME: 0, NONE: -15 } },
        { code: 'PROM_AADHAAR',  text: 'Promoter Aadhaar — sighted (masked) for all signatories?', type: 'RADIO', options: ['All', 'Some', 'None'], doc: true,
          weight: 10, scoreMap: { ALL: 10, SOME: 0, NONE: -15 } },
        { code: 'PROM_ADDR',     text: 'Promoter address proof sighted?', type: 'RADIO', options: ['All', 'Some', 'None'], doc: true },
        { code: 'PROM_ITR',      text: 'Promoter ITR (last 2 FYs) sighted?', type: 'RADIO', options: ['All', 'Some', 'None'], doc: true,
          weight: 10, scoreMap: { ALL: 10, SOME: 0, NONE: -10 } },
        { code: 'TITLE_ORIG',    text: 'Property title document (collateral) — original / certified?', type: 'YESNO', doc: true,
          weight: 10, scoreMap: { YES: 10, NO: -10 } },
        { code: 'PHOTOS_FI',     text: 'Photographs captured at FI (premises + property + promoter)?', type: 'RADIO',
          options: ['All', 'Some', 'None'], photo: true, required: true,
          weight: 10, scoreMap: { ALL: 10, SOME: 0, NONE: -15 } },
      ],
    },
    {
      code: 'RECOMMENDATION', name: 'Section 9 — FI Executive\'s Recommendation',
      questions: [
        { code: 'FI_OUTCOME', text: 'Final FI outcome', type: 'RADIO', required: true,
          options: [
            { v: 'POSITIVE', l: 'POSITIVE — Recommend for further processing' },
            { v: 'POS_CAUTION', l: 'POSITIVE WITH CAUTION — Subject to conditions' },
            { v: 'REFER', l: 'REFER — Inconclusive; re-visit / additional documents' },
            { v: 'NEGATIVE', l: 'NEGATIVE — Do not recommend' },
          ],
          scoreMap: { POSITIVE: 20, POS_CAUTION: 5, REFER: -5, NEGATIVE: -30 },
        },
        { code: 'FI_REMARKS', text: 'Brief remarks (only if needed)', type: 'REMARKS' },
      ],
    },
  ],
};

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
