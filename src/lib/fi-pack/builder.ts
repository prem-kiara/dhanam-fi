// Builds the "FI Pack" — a polished .docx with all FI questionnaire responses,
// applicant data, and credit-analysis fields. The document is what the credit
// manager drops into SharePoint for the existing credit-analysis skill to read.

import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, AlignmentType, BorderStyle, WidthType, ShadingType, PageBreak,
  Header, Footer, PageNumber,
} from 'docx';
import { readJSON } from '@/lib/json';

// --- Page layout -------------------------------------------------------------
// US Letter at 1 inch margins (skill default)
const PAGE_W = 12240;
const MARGIN = 1440;
const CONTENT_W = PAGE_W - MARGIN * 2; // 9360 DXA

// --- Colors ------------------------------------------------------------------
const COL_HEADER_BG = '0B2545';   // brand navy
const COL_SECTION_BG = 'EAF0F8';
const COL_BORDER = 'CCCCCC';
const COL_GOLD = 'C39B3A';

const border = { style: BorderStyle.SINGLE, size: 1, color: COL_BORDER };
const cellBorders = { top: border, bottom: border, left: border, right: border };
const cellPadding = { top: 80, bottom: 80, left: 120, right: 120 };

// --- Small helpers -----------------------------------------------------------
function p(text: string | TextRun[], opts: { bold?: boolean; size?: number; color?: string; italic?: boolean; align?: any; spacing?: number; heading?: any } = {}): Paragraph {
  const runs: TextRun[] = typeof text === 'string'
    ? [new TextRun({ text, bold: opts.bold, size: opts.size, color: opts.color, italics: opts.italic })]
    : text;
  return new Paragraph({
    children: runs,
    alignment: opts.align,
    heading: opts.heading,
    spacing: opts.spacing != null ? { after: opts.spacing } : undefined,
  });
}

function cell(text: string | string[] | TextRun[], opts: { width: number; bg?: string; bold?: boolean; size?: number; color?: string; align?: any } = { width: CONTENT_W / 2 }): TableCell {
  const lines = Array.isArray(text) && (text.length === 0 || typeof text[0] === 'string')
    ? (text as string[]).map((t) => p(t || ' ', { bold: opts.bold, size: opts.size, color: opts.color, align: opts.align }))
    : [p(text as any, { bold: opts.bold, size: opts.size, color: opts.color, align: opts.align })];
  return new TableCell({
    borders: cellBorders,
    margins: cellPadding,
    width: { size: opts.width, type: WidthType.DXA },
    shading: opts.bg ? { fill: opts.bg, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    children: lines,
  });
}

function kvTable(rows: [string, string][]): Table {
  const labelW = Math.round(CONTENT_W * 0.35);
  const valueW = CONTENT_W - labelW;
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [labelW, valueW],
    rows: rows.map(([k, v]) => new TableRow({
      children: [
        cell(k, { width: labelW, bold: true, size: 20, bg: COL_SECTION_BG }),
        cell(v || '—', { width: valueW, size: 20 }),
      ],
    })),
  });
}

function sectionTitle(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 280, after: 140 },
    children: [
      new TextRun({ text: text.toUpperCase(), bold: true, size: 22, color: COL_HEADER_BG }),
    ],
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: COL_GOLD, space: 4 } },
    heading: HeadingLevel.HEADING_2,
  });
}

function fmtINR(n: number | null | undefined): string {
  if (n == null || isNaN(n as number)) return '—';
  return '₹' + new Intl.NumberFormat('en-IN').format(n);
}
function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Map an answer value (e.g. "MET") back to its human label (e.g. "Met")
// using the question's config.options. Falls back to the raw value.
function answerLabel(question: { config?: string | null; fieldType: string }, value: any): string {
  if (value == null) return '—';
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      // Multi-select: try to map each
      const cfg = readJSON<{ options?: { value: string; label: string }[] }>(question.config, {});
      return value.map((v) => cfg.options?.find((o) => o.value === v)?.label ?? String(v)).join(', ');
    }
    if (value.latitude != null) return `${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}${value.mapsLink ? ` (${value.mapsLink})` : ''}`;
    if (value.url) return `[file: ${value.fileName ?? 'attached'}]`;
    return JSON.stringify(value);
  }
  const cfg = readJSON<{ options?: { value: string; label: string }[] }>(question.config, {});
  const match = cfg.options?.find((o) => o.value === String(value));
  if (match) return match.label;
  return String(value);
}

// =============================================================================
//  PUBLIC: build the FI Pack as a Buffer
// =============================================================================

export type FIPackInput = {
  legalEntity: string;     // "Dhanam Investment and Finance Private Limited"
  case: any;               // case row + branch + product + customerType
  assignments: any[];      // FIAssignment with template.sections.questions + responses + photos + gpsPoints + fieldOfficer
  creditAnalysis: any | null;
  riskScore: any | null;
  generatedAt: Date;
  generatedBy: string;     // user fullName
};

export async function buildFIPackDocx(input: FIPackInput): Promise<Buffer> {
  const { legalEntity, case: c, assignments, creditAnalysis: ca, riskScore: rs } = input;

  const children: (Paragraph | Table)[] = [];

  // --- Title block --------------------------------------------------------
  children.push(p('FIELD INSPECTION PACK', { bold: true, size: 36, color: COL_HEADER_BG, align: AlignmentType.CENTER, spacing: 100 }));
  children.push(p(legalEntity, { size: 22, align: AlignmentType.CENTER, spacing: 60 }));
  children.push(p('CONFIDENTIAL · For internal credit analysis use only', { size: 18, italic: true, color: '888888', align: AlignmentType.CENTER, spacing: 320 }));

  children.push(kvTable([
    ['Case Number', c.caseNumber],
    ['Applicant', c.applicantName],
    ['Co-Applicant', c.coApplicantName ?? '—'],
    ['Branch', `${c.branch?.code ?? ''} · ${c.branch?.name ?? ''}`],
    ['Product', `${c.product?.code ?? ''} · ${c.product?.name ?? ''}`],
    ['Customer Type', `${c.customerType?.code ?? ''} · ${c.customerType?.name ?? ''}`],
    ['Loan Amount', fmtINR(c.loanAmount)],
    ['Tenure', `${c.tenureMonths} months`],
    ['Generated', `${fmtDateTime(input.generatedAt)} by ${input.generatedBy}`],
  ]));

  // --- Section 1: Applicant ----------------------------------------------
  children.push(sectionTitle('Section 1 · Applicant Details'));
  children.push(kvTable([
    ['Full Name', c.applicantName],
    ['Phone', c.applicantPhone ?? '—'],
    ['Email', c.applicantEmail ?? '—'],
    ['PAN', c.applicantPan ?? '—'],
    ['Date of Birth', fmtDate(c.applicantDob)],
    ['Occupation', c.applicantOccupation ?? '—'],
  ]));

  // --- Section 2: Co-Applicant -------------------------------------------
  children.push(sectionTitle('Section 2 · Co-Applicant Details'));
  if (c.coApplicantName) {
    children.push(kvTable([
      ['Full Name', c.coApplicantName],
      ['Relationship', c.coApplicantRelation ?? '—'],
      ['Phone', c.coApplicantPhone ?? '—'],
      ['PAN', c.coApplicantPan ?? '—'],
    ]));
  } else {
    children.push(p('No co-applicant on this case.', { size: 20, italic: true, color: '888888' }));
  }

  // --- Section 3: Loan & Property ----------------------------------------
  children.push(sectionTitle('Section 3 · Loan Requirement & Property'));
  children.push(kvTable([
    ['Loan Amount', fmtINR(c.loanAmount)],
    ['Tenure', `${c.tenureMonths} months`],
    ['Loan Purpose', c.loanPurpose ?? '—'],
    ['Property Type', c.propertyType ?? '—'],
    ['Property Address', c.propertyAddress ?? '—'],
    ['City / State', `${c.propertyCity ?? '—'} / ${c.propertyState ?? '—'}`],
    ['Pincode', c.propertyPincode ?? '—'],
  ]));

  // --- Section 4: FI Risk Score ------------------------------------------
  children.push(sectionTitle('Section 4 · FI Risk Score'));
  if (rs) {
    children.push(kvTable([
      ['Aggregate Score', `${rs.totalScore.toFixed(1)} / 100`],
      ['Risk Band', rs.band],
      ['Computed At', fmtDateTime(rs.computedAt)],
    ]));
    const flags = readJSON<string[]>(rs.redFlags, []);
    if (flags.length > 0) {
      children.push(p('Red Flags Triggered', { bold: true, size: 20, spacing: 100 }));
      for (const f of flags) children.push(p(`• ${f.replace(/_/g, ' ')}`, { size: 20 }));
    } else {
      children.push(p('No red flags triggered.', { size: 20, italic: true, color: '666666' }));
    }
  } else {
    children.push(p('Risk score not yet computed.', { size: 20, italic: true, color: '888888' }));
  }

  // --- Section 5..N: One section per FI assignment / template ------------
  let sectionNo = 5;
  for (const a of assignments) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(sectionTitle(`Section ${sectionNo} · Field Inspection — ${a.template.name}`));
    children.push(kvTable([
      ['Template', `${a.template.code} · ${a.template.name}`],
      ['Field Officer', a.fieldOfficer?.fullName ?? '—'],
      ['Status', a.status],
      ['Started', fmtDateTime(a.startedAt)],
      ['Submitted', fmtDateTime(a.submittedAt)],
    ]));

    // Build a quick lookup: questionId → response
    const respByQ: Record<string, any> = {};
    for (const r of a.responses) respByQ[r.questionId] = r;

    for (const sec of a.template.sections) {
      // Show subsection name
      children.push(p(sec.name, { bold: true, size: 22, color: COL_HEADER_BG, spacing: 200 }));
      if (sec.description) children.push(p(sec.description, { size: 18, italic: true, color: '666666', spacing: 80 }));

      // Build a 3-col table: # | Question | Answer
      const qW = Math.round(CONTENT_W * 0.55);
      const aW = CONTENT_W - 720 - qW;
      const headerRow = new TableRow({
        tableHeader: true,
        children: [
          cell('#',        { width: 720, bold: true, size: 18, bg: COL_HEADER_BG, color: 'FFFFFF', align: AlignmentType.CENTER }),
          cell('Question', { width: qW,  bold: true, size: 18, bg: COL_HEADER_BG, color: 'FFFFFF' }),
          cell('Answer',   { width: aW,  bold: true, size: 18, bg: COL_HEADER_BG, color: 'FFFFFF' }),
        ],
      });
      const dataRows: TableRow[] = [];
      let qNum = 1;
      for (const q of sec.questions) {
        const r = respByQ[q.id];
        const value = r ? (r.valueJson ? readJSON(r.valueJson, null) : r.valueText) : null;
        const ans = answerLabel(q, value);
        const remarks = r?.remarks ? `\n  Remarks: ${r.remarks}` : '';
        dataRows.push(new TableRow({
          children: [
            cell(String(qNum++),  { width: 720, size: 18, align: AlignmentType.CENTER }),
            cell(q.text,          { width: qW, size: 18 }),
            cell(ans + remarks,   { width: aW, size: 18, bold: ans !== '—' }),
          ],
        }));
      }
      children.push(new Table({
        width: { size: CONTENT_W, type: WidthType.DXA },
        columnWidths: [720, qW, aW],
        rows: [headerRow, ...dataRows],
      }));
    }
    sectionNo++;
  }

  // --- Section: Credit Manager's Analysis --------------------------------
  if (ca) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(sectionTitle(`Section ${sectionNo++} · Credit Manager's Analysis`));

    children.push(p('FOIR Calculation', { bold: true, size: 22, color: COL_HEADER_BG, spacing: 160 }));
    children.push(kvTable([
      ['Applicant Monthly Income', fmtINR(ca.monthlyIncome)],
      ['Co-Applicant Monthly Income', fmtINR(ca.coAppMonthlyIncome)],
      ['Combined Monthly Income', fmtINR(ca.combinedIncome)],
      ['Existing EMI Obligations', fmtINR(ca.totalEmiObligations)],
      ['Proposed New EMI', fmtINR(ca.proposedEmi)],
      ['FOIR (Current)', ca.foirCurrent != null ? `${ca.foirCurrent.toFixed(2)}%` : '—'],
      ['FOIR (After New Loan)', ca.foirAfter != null ? `${ca.foirAfter.toFixed(2)}%` : '—'],
      ['FOIR Status (vs Policy)', ca.foirStatus ?? '—'],
    ]));

    children.push(p('CRIF / Credit Bureau Observations', { bold: true, size: 22, color: COL_HEADER_BG, spacing: 200 }));
    children.push(kvTable([
      ['CRIF Score', ca.crifScore != null ? String(ca.crifScore) : '—'],
      ['Active Loans', ca.activeLoans != null ? String(ca.activeLoans) : '—'],
      ['Active NPAs', ca.activeNpas != null ? String(ca.activeNpas) : '—'],
      ['Inquiries (24 mo)', ca.inquiries24mo != null ? String(ca.inquiries24mo) : '—'],
      ['New Accounts (6 mo)', ca.newAccounts6mo != null ? String(ca.newAccounts6mo) : '—'],
      ['Bounces', ca.bouncesCount != null ? String(ca.bouncesCount) : '—'],
    ]));

    children.push(p('Property & Collateral', { bold: true, size: 22, color: COL_HEADER_BG, spacing: 200 }));
    children.push(kvTable([
      ['Property Valuation', fmtINR(ca.propertyValuation)],
      ['Occupancy', ca.occupancyType ?? '—'],
      ['Condition', ca.propertyCondition ?? '—'],
      ['Access Road', ca.accessRoad ?? '—'],
      ['Area Class', ca.areaClass ?? '—'],
      ['Liquidity Rating', ca.liquidityRating ?? '—'],
      ['Legal Risk', ca.legalRisk ?? '—'],
    ]));

    if (ca.manualRemarks) {
      children.push(p('Manual Remarks', { bold: true, size: 22, color: COL_HEADER_BG, spacing: 200 }));
      children.push(p(ca.manualRemarks, { size: 20, spacing: 100 }));
    }

    children.push(p('Credit Manager Recommendation', { bold: true, size: 22, color: COL_HEADER_BG, spacing: 200 }));
    children.push(kvTable([
      ['Recommendation', ca.recommendation ?? '—'],
      ['Recommended Amount', fmtINR(ca.recommendedAmount)],
      ['Recommended Rate', ca.recommendedRate != null ? `${ca.recommendedRate}% p.a.` : '—'],
    ]));
    if (ca.approvalNotes) {
      children.push(p('Approval Notes', { bold: true, size: 20, spacing: 200 }));
      children.push(p(ca.approvalNotes, { size: 20 }));
    }
  }

  // --- Footer note --------------------------------------------------------
  children.push(p('— End of FI Pack —', { size: 18, italic: true, color: '888888', align: AlignmentType.CENTER, spacing: 600 }));

  // --- Build the document ------------------------------------------------
  const doc = new Document({
    styles: {
      default: { document: { run: { font: 'Calibri', size: 20 } } },
    },
    sections: [{
      properties: {
        page: {
          size: { width: PAGE_W, height: 15840 },
          margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: `${legalEntity} · ${c.caseNumber} · ${c.applicantName}`, size: 16, color: '888888' })],
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: COL_GOLD, space: 4 } },
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: 'CONFIDENTIAL · Page ', size: 16, color: '888888' }),
                new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '888888' }),
                new TextRun({ text: ' of ', size: 16, color: '888888' }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '888888' }),
              ],
            }),
          ],
        }),
      },
      children,
    }],
  });

  return Packer.toBuffer(doc) as unknown as Promise<Buffer> as any;
}
