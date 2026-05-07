import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound, redirect } from 'next/navigation';
import { writeAudit } from '@/lib/audit';
import { recordTimeline } from '@/lib/cases';
import { SubmitButton } from '@/components/submit-button';
import { StatusPill } from '@/components/ui/status-pill';
import { emiFor } from '@/lib/scoring';
import { formatINR } from '@/lib/utils';
import Link from 'next/link';

async function saveAnalysis(formData: FormData) {
  'use server';
  const session = await requireCapability('PERFORM_CREDIT_ANALYSIS');
  const caseId = String(formData.get('caseId'));
  const monthlyIncome = parseFloat(String(formData.get('monthlyIncome') || '0')) || null;
  const coAppMonthlyIncome = parseFloat(String(formData.get('coAppMonthlyIncome') || '0')) || null;
  const totalEmiObligations = parseFloat(String(formData.get('totalEmiObligations') || '0')) || null;
  const proposedEmi = parseFloat(String(formData.get('proposedEmi') || '0')) || null;
  const combined = (monthlyIncome ?? 0) + (coAppMonthlyIncome ?? 0);
  const foirCurrent = combined > 0 ? ((totalEmiObligations ?? 0) / combined) * 100 : null;
  const foirAfter = combined > 0 ? (((totalEmiObligations ?? 0) + (proposedEmi ?? 0)) / combined) * 100 : null;

  const product = await prisma.case.findUnique({ where: { id: caseId }, include: { product: true } });
  const max = product?.product.foirMaxPercent ?? 65;
  const foirStatus = foirAfter == null ? null : foirAfter <= max ? 'PASS' : 'FAIL';

  await prisma.creditAnalysis.upsert({
    where: { caseId },
    create: {
      caseId,
      monthlyIncome, coAppMonthlyIncome, combinedIncome: combined,
      totalEmiObligations, proposedEmi, foirCurrent, foirAfter, foirStatus,
      crifScore: parseInt(String(formData.get('crifScore') || '0')) || null,
      activeLoans: parseInt(String(formData.get('activeLoans') || '0')) || null,
      activeNpas: parseInt(String(formData.get('activeNpas') || '0')) || null,
      inquiries24mo: parseInt(String(formData.get('inquiries24mo') || '0')) || null,
      newAccounts6mo: parseInt(String(formData.get('newAccounts6mo') || '0')) || null,
      bouncesCount: parseInt(String(formData.get('bouncesCount') || '0')) || null,
      propertyValuation: parseFloat(String(formData.get('propertyValuation') || '0')) || null,
      occupancyType: String(formData.get('occupancyType') || '').trim() || null,
      propertyCondition: String(formData.get('propertyCondition') || '').trim() || null,
      accessRoad: String(formData.get('accessRoad') || '').trim() || null,
      areaClass: String(formData.get('areaClass') || '').trim() || null,
      liquidityRating: String(formData.get('liquidityRating') || '').trim() || null,
      legalRisk: String(formData.get('legalRisk') || '').trim() || null,
      manualRemarks: String(formData.get('manualRemarks') || '').trim() || null,
      recommendation: String(formData.get('recommendation') || '').trim() || null,
      recommendedAmount: parseFloat(String(formData.get('recommendedAmount') || '0')) || null,
      recommendedRate: parseFloat(String(formData.get('recommendedRate') || '0')) || null,
      approvalNotes: String(formData.get('approvalNotes') || '').trim() || null,
      createdById: session.user.id,
    },
    update: {
      monthlyIncome, coAppMonthlyIncome, combinedIncome: combined,
      totalEmiObligations, proposedEmi, foirCurrent, foirAfter, foirStatus,
      crifScore: parseInt(String(formData.get('crifScore') || '0')) || null,
      activeLoans: parseInt(String(formData.get('activeLoans') || '0')) || null,
      activeNpas: parseInt(String(formData.get('activeNpas') || '0')) || null,
      inquiries24mo: parseInt(String(formData.get('inquiries24mo') || '0')) || null,
      newAccounts6mo: parseInt(String(formData.get('newAccounts6mo') || '0')) || null,
      bouncesCount: parseInt(String(formData.get('bouncesCount') || '0')) || null,
      propertyValuation: parseFloat(String(formData.get('propertyValuation') || '0')) || null,
      occupancyType: String(formData.get('occupancyType') || '').trim() || null,
      propertyCondition: String(formData.get('propertyCondition') || '').trim() || null,
      accessRoad: String(formData.get('accessRoad') || '').trim() || null,
      areaClass: String(formData.get('areaClass') || '').trim() || null,
      liquidityRating: String(formData.get('liquidityRating') || '').trim() || null,
      legalRisk: String(formData.get('legalRisk') || '').trim() || null,
      manualRemarks: String(formData.get('manualRemarks') || '').trim() || null,
      recommendation: String(formData.get('recommendation') || '').trim() || null,
      recommendedAmount: parseFloat(String(formData.get('recommendedAmount') || '0')) || null,
      recommendedRate: parseFloat(String(formData.get('recommendedRate') || '0')) || null,
      approvalNotes: String(formData.get('approvalNotes') || '').trim() || null,
    },
  });

  await prisma.case.update({ where: { id: caseId }, data: { status: 'UNDER_CREDIT_REVIEW' } });
  await recordTimeline(caseId, 'CREDIT_ANALYSIS_SAVED', `Credit analysis updated by ${session.user.name}`, session.user.id);
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'CREDIT_ANALYSIS_UPDATE', entity: 'Case', entityId: caseId,
    message: `FOIR ${foirAfter?.toFixed(1)}% (${foirStatus})`,
  });
  redirect(`/credit/${caseId}`);
}

export default async function CreditAnalysisPage({ params }: { params: { caseId: string } }) {
  await requireCapability('PERFORM_CREDIT_ANALYSIS');
  const c = await prisma.case.findUnique({
    where: { id: params.caseId },
    include: { branch: true, product: true, customerType: true, creditAnalysis: true, riskScore: true, fiAssignments: { include: { template: true } } },
  });
  if (!c) notFound();
  const ca = c.creditAnalysis;
  const suggestedEmi = emiFor(c.loanAmount, 12.5, c.tenureMonths);

  return (
    <>
      <PageHeader
        title={`Credit · ${c.applicantName}`}
        description={`${c.caseNumber} · ${c.branch?.code} · ${c.product?.code} · ${formatINR(c.loanAmount)} / ${c.tenureMonths}mo`}
        actions={
          <div className="flex items-center gap-2">
            <a href={`/api/cases/${c.id}/fi-pack`} className="btn btn-secondary">Download FI Pack</a>
            <Link href={`/credit/reports/${c.id}`} className="btn btn-primary">FI Pack &amp; SharePoint</Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 mb-3">
        <Tile label="Risk Band" value={c.riskScore?.band ?? '—'} tone={c.riskScore?.band === 'LOW' ? 'success' : c.riskScore?.band === 'HIGH' ? 'danger' : 'warning'} />
        <Tile label="Risk Score" value={c.riskScore?.totalScore.toFixed(0) ?? '—'} />
        <Tile label="FOIR Threshold" value={`${c.product?.foirMaxPercent ?? 65}%`} />
        <Tile label="Suggested EMI @12.5%" value={formatINR(suggestedEmi)} />
      </div>

      <form action={saveAnalysis} className="space-y-4">
        <input type="hidden" name="caseId" value={c.id} />

        <Card title="FOIR Inputs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Applicant Monthly Income (₹)" name="monthlyIncome" type="number" defaultValue={ca?.monthlyIncome ?? ''} />
            <Field label="Co-applicant Monthly Income (₹)" name="coAppMonthlyIncome" type="number" defaultValue={ca?.coAppMonthlyIncome ?? ''} />
            <Field label="Existing EMI Obligations (₹/mo)" name="totalEmiObligations" type="number" defaultValue={ca?.totalEmiObligations ?? ''} />
            <Field label="Proposed New EMI (₹/mo)" name="proposedEmi" type="number" defaultValue={ca?.proposedEmi ?? Math.round(suggestedEmi)} />
          </div>
        </Card>

        <Card title="Credit Bureau (CRIF)">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="CRIF Score" name="crifScore" type="number" defaultValue={ca?.crifScore ?? ''} />
            <Field label="Active Loans" name="activeLoans" type="number" defaultValue={ca?.activeLoans ?? ''} />
            <Field label="Active NPAs" name="activeNpas" type="number" defaultValue={ca?.activeNpas ?? ''} />
            <Field label="Inquiries (24 mo)" name="inquiries24mo" type="number" defaultValue={ca?.inquiries24mo ?? ''} />
            <Field label="New Accounts (6 mo)" name="newAccounts6mo" type="number" defaultValue={ca?.newAccounts6mo ?? ''} />
            <Field label="Bounces" name="bouncesCount" type="number" defaultValue={ca?.bouncesCount ?? ''} />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Dhanam thresholds: CRIF ≥ 700 · NPAs = 0 · New accounts ≤ 2 · Inquiries ≤ 6 · Bounces = 0.
          </p>
        </Card>

        <Card title="Property &amp; Collateral">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Property Valuation (₹)" name="propertyValuation" type="number" defaultValue={ca?.propertyValuation ?? ''} />
            <SelectField label="Occupancy Type" name="occupancyType" defaultValue={ca?.occupancyType ?? ''} options={['SELF_OCCUPIED','RENTED','VACANT','MIXED']} />
            <SelectField label="Property Condition" name="propertyCondition" defaultValue={ca?.propertyCondition ?? ''} options={['EXCELLENT','GOOD','AVERAGE','POOR']} />
            <SelectField label="Access Road" name="accessRoad" defaultValue={ca?.accessRoad ?? ''} options={['GT_30_FT','15_30_FT','LT_15_FT','NO_DIRECT']} />
            <SelectField label="Area Class" name="areaClass" defaultValue={ca?.areaClass ?? ''} options={['PRIME','GOOD','AVERAGE','REMOTE']} />
            <SelectField label="Liquidity Rating" name="liquidityRating" defaultValue={ca?.liquidityRating ?? ''} options={['HIGH','MEDIUM','LOW']} />
            <SelectField label="Legal Risk" name="legalRisk" defaultValue={ca?.legalRisk ?? ''} options={['NONE','LOW','MEDIUM','HIGH']} />
          </div>
        </Card>

        <Card title="Recommendation">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField label="Recommendation" name="recommendation" defaultValue={ca?.recommendation ?? ''} options={['SANCTION','CONDITIONAL','REFER','REJECT']} />
            <Field label="Recommended Amount (₹)" name="recommendedAmount" type="number" defaultValue={ca?.recommendedAmount ?? c.loanAmount} />
            <Field label="Recommended Rate (% p.a.)" name="recommendedRate" type="number" defaultValue={ca?.recommendedRate ?? '12.5'} />
            <div className="space-y-1 sm:col-span-3">
              <label className="label-sm">Manual Remarks</label>
              <textarea name="manualRemarks" className="field field-textarea" rows={3} defaultValue={ca?.manualRemarks ?? ''} />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <label className="label-sm">Approval Notes</label>
              <textarea name="approvalNotes" className="field field-textarea" rows={3} defaultValue={ca?.approvalNotes ?? ''} />
            </div>
          </div>
        </Card>

        <SubmitButton>Save analysis</SubmitButton>
      </form>
    </>
  );
}

function Card({ title, children }: any) {
  return <div className="card"><div className="card-pad border-b border-border font-semibold">{title}</div><div className="card-pad">{children}</div></div>;
}
function Field({ label, name, type='text', defaultValue }: any) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}</label>
      <input className="field" name={name} type={type} defaultValue={defaultValue ?? ''} />
    </div>
  );
}
function SelectField({ label, name, options, defaultValue }: any) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}</label>
      <select className="field" name={name} defaultValue={defaultValue ?? ''}>
        <option value="">—</option>
        {options.map((o: string) => <option key={o} value={o}>{o.replaceAll('_',' ')}</option>)}
      </select>
    </div>
  );
}
function Tile({ label, value, tone }: any) {
  return (
    <div className="card card-pad">
      <div className="label-sm">{label}</div>
      <div className="text-xl font-semibold mt-1">{value}</div>
      {tone && <StatusPill tone={tone} className="mt-1">{value}</StatusPill>}
    </div>
  );
}
