import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { formatINR, CASE_STATUS_LABELS, STATUS_TONE } from '@/lib/utils';
import { StatusPill } from '@/components/ui/status-pill';
import { userBranchScope } from '@/lib/cases';
import { Download } from 'lucide-react';

export default async function FIPackListPage() {
  const session = await requireSession();
  const branchIds = await userBranchScope(session.user.id, session.user.role);
  const where: any = {
    status: { in: ['FI_SUBMITTED', 'UNDER_CREDIT_REVIEW', 'APPROVED', 'CONDITIONAL_APPROVAL', 'REJECTED', 'DISBURSED'] },
  };
  if (branchIds) where.branchId = { in: branchIds };

  const cases = await prisma.case.findMany({
    where,
    include: { branch: true, product: true, riskScore: true, creditAnalysis: true },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });

  return (
    <>
      <PageHeader title="FI Packs" description="Cases with FI complete — download the .docx and drop it into the customer's SharePoint folder." />
      <div className="card card-pad mb-3 bg-amber-50 border-amber-200 text-sm text-amber-900">
        <strong>How this works:</strong> Click any case → click <strong>Download FI Pack</strong> → drop the file into the customer&apos;s
        SharePoint folder under <code>Dhanam Legal Repository / Documents / Credit / &#123;Customer Name - Branch&#125;/</code> →
        run the <code>credit-analysis</code> skill in Claude.ai or Cowork.
      </div>
      <div className="table-wrap">
        <table className="table-base">
          <thead><tr>
            <th>Case</th><th>Applicant</th><th>Branch</th><th>Amount</th>
            <th>Risk</th><th>FOIR</th><th>Status</th><th></th>
          </tr></thead>
          <tbody>
            {cases.length === 0 && <tr><td colSpan={8} className="text-center text-slate-500 py-8">No cases yet.</td></tr>}
            {cases.map(c => (
              <tr key={c.id}>
                <td><Link href={`/credit/reports/${c.id}`} className="text-brand hover:underline">{c.caseNumber}</Link></td>
                <td>{c.applicantName}</td>
                <td>{c.branch?.code}</td>
                <td>{formatINR(c.loanAmount)}</td>
                <td>{c.riskScore ? <StatusPill tone={c.riskScore.band === 'LOW' ? 'success' : c.riskScore.band === 'HIGH' ? 'danger' : 'warning'}>{c.riskScore.band}</StatusPill> : '—'}</td>
                <td>{c.creditAnalysis?.foirAfter != null ? `${c.creditAnalysis.foirAfter.toFixed(1)}%` : '—'}</td>
                <td><StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status]}</StatusPill></td>
                <td>
                  <a href={`/api/cases/${c.id}/fi-pack`} className="text-brand text-sm hover:underline inline-flex items-center gap-1">
                    <Download size={12} /> .docx
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
