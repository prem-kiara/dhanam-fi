// Builds the AI input pack — a copy-paste prompt for Claude/Cowork with all case data
// + the 6-page report template instructions.

import { readJSON } from '@/lib/json';

export function buildCreditReportPrompt(c: any): string {
  const ca = c.creditAnalysis ?? {};
  const rs = c.riskScore ?? {};
  const sections = (c.fiAssignments ?? []).flatMap((a: any) =>
    (a.template?.sections ?? []).map((s: any) => ({
      sectionName: s.name,
      questions: s.questions.map((q: any) => {
        const r = (a.responses ?? []).find((rr: any) => rr.questionId === q.id);
        const value = r?.valueText ?? (r?.valueJson ? readJSON(r.valueJson, null) : null);
        return { code: q.code, text: q.text, value };
      }),
    })),
  );

  const lines: string[] = [];
  lines.push('You are an NBFC credit underwriter for Dhanam Investment and Finance Private Limited.');
  lines.push('Produce a professional 6-page LAP credit report from the data below.');
  lines.push('');
  lines.push('# Case data');
  lines.push(`- Case number: ${c.caseNumber}`);
  lines.push(`- Branch: ${c.branch?.code ?? ''} (${c.branch?.name ?? ''})`);
  lines.push(`- Product: ${c.product?.code ?? ''}`);
  lines.push(`- Customer type: ${c.customerType?.code ?? ''}`);
  lines.push(`- Loan amount: ₹${c.loanAmount}`);
  lines.push(`- Tenure: ${c.tenureMonths} months`);
  lines.push(`- Property: ${c.propertyType ?? '—'}, ${c.propertyAddress ?? '—'}`);
  lines.push('');
  lines.push('## Applicant');
  lines.push(`- Name: ${c.applicantName}`);
  lines.push(`- Phone: ${c.applicantPhone ?? '—'}, Email: ${c.applicantEmail ?? '—'}`);
  lines.push(`- PAN: ${c.applicantPan ?? '—'}, DOB: ${c.applicantDob ?? '—'}`);
  lines.push(`- Occupation: ${c.applicantOccupation ?? '—'}`);
  if (c.coApplicantName) {
    lines.push('## Co-applicant');
    lines.push(`- Name: ${c.coApplicantName} (${c.coApplicantRelation ?? ''})`);
    lines.push(`- Phone: ${c.coApplicantPhone ?? '—'}, PAN: ${c.coApplicantPan ?? '—'}`);
  }
  lines.push('');
  lines.push('## Credit Analysis');
  lines.push(`- Monthly income: ₹${ca.monthlyIncome ?? '—'}`);
  lines.push(`- Co-applicant income: ₹${ca.coAppMonthlyIncome ?? '—'}`);
  lines.push(`- Combined income: ₹${ca.combinedIncome ?? '—'}`);
  lines.push(`- Existing EMI obligations: ₹${ca.totalEmiObligations ?? '—'}`);
  lines.push(`- Proposed EMI: ₹${ca.proposedEmi ?? '—'}`);
  lines.push(`- FOIR (current): ${ca.foirCurrent?.toFixed?.(2) ?? '—'}%`);
  lines.push(`- FOIR (after new loan): ${ca.foirAfter?.toFixed?.(2) ?? '—'}%`);
  lines.push(`- FOIR status vs ${c.product?.foirMaxPercent ?? 65}% policy: ${ca.foirStatus ?? '—'}`);
  lines.push(`- CRIF score: ${ca.crifScore ?? '—'}`);
  lines.push(`- Active loans: ${ca.activeLoans ?? '—'}, Active NPAs: ${ca.activeNpas ?? '—'}`);
  lines.push(`- New accounts (6mo): ${ca.newAccounts6mo ?? '—'}, Inquiries (24mo): ${ca.inquiries24mo ?? '—'}, Bounces: ${ca.bouncesCount ?? '—'}`);
  lines.push(`- Property valuation: ₹${ca.propertyValuation ?? '—'}, Occupancy: ${ca.occupancyType ?? '—'}, Condition: ${ca.propertyCondition ?? '—'}, Liquidity: ${ca.liquidityRating ?? '—'}, Legal risk: ${ca.legalRisk ?? '—'}`);
  if (ca.manualRemarks) lines.push(`- Manual remarks: ${ca.manualRemarks}`);
  if (ca.recommendation) lines.push(`- Credit manager recommendation: ${ca.recommendation} @ ₹${ca.recommendedAmount} / ${ca.recommendedRate}% p.a.`);
  lines.push('');
  lines.push('## FI Risk Score');
  lines.push(`- Total: ${rs.totalScore?.toFixed?.(1) ?? '—'} / 100 — Band: ${rs.band ?? '—'}`);
  lines.push(`- Red flags: ${(readJSON<string[]>(rs.redFlags, []) ?? []).join(', ') || 'none'}`);
  lines.push('');
  lines.push('## Field Inspection responses');
  for (const sec of sections) {
    lines.push(`### ${sec.sectionName}`);
    for (const q of sec.questions) {
      const v = q.value == null ? '—' : typeof q.value === 'object' ? JSON.stringify(q.value) : String(q.value);
      lines.push(`- ${q.text}: ${v}`);
    }
  }
  lines.push('');
  lines.push('# Required output format — strict 6 pages');
  lines.push('Return Markdown with exactly six top-level sections labelled `# Page 1`, `# Page 2`, ..., `# Page 6` containing:');
  lines.push('');
  lines.push('## Page 1 — Applicant Summary, Loan Requirement, Collateral, Pros & Cons');
  lines.push('Tables and short paragraphs. Include applicant snapshot, loan ask, property snapshot, and a Pros vs Cons two-column table.');
  lines.push('');
  lines.push('## Page 2 — Applicant Analysis, Banking Behaviour, CRIF, FOIR, Internal Scoring');
  lines.push('Detail income/cashflow, bank statement observations, CRIF score & loan history, FOIR calc shown step-by-step, internal FI risk score & band.');
  lines.push('');
  lines.push('## Page 3 — Co-applicant Analysis');
  lines.push('Same fields for co-applicant. If none, state clearly.');
  lines.push('');
  lines.push('## Page 4 — Combined FOIR, Financial Summary, Eligibility');
  lines.push('Combined income, total obligations, FOIR (before/after), eligibility computation, sensitivity.');
  lines.push('');
  lines.push('## Page 5 — Risk Assessment, Mitigants, FI Findings, Red Flags');
  lines.push('List each material risk, mitigation steps, FI observations, and explicit red flags.');
  lines.push('');
  lines.push('## Page 6 — Final Recommendation');
  lines.push('Clear verdict: SANCTION / CONDITIONAL_APPROVAL / REFER / REJECT, recommended amount, recommended rate, justification.');
  lines.push('');
  lines.push('Tone: factual, conservative, NBFC-grade. Use tables where helpful. Cite specific numbers from the data above.');
  return lines.join('\n');
}
