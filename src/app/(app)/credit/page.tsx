import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { CASE_STATUS_LABELS, STATUS_TONE, formatINR } from '@/lib/utils';
import Link from 'next/link';
import { userBranchScope } from '@/lib/cases';

export default async function CreditQueuePage() {
  const session = await requireSession();
  const branchIds = await userBranchScope(session.user.id, session.user.role);
  const where: any = { status: { in: ['FI_SUBMITTED', 'UNDER_CREDIT_REVIEW'] } };
  if (branchIds) where.branchId = { in: branchIds };
  const cases = await prisma.case.findMany({
    where,
    include: { branch: true, product: true, riskScore: true, creditAnalysis: true },
    orderBy: { submittedAt: 'asc' },
  });
  return (
    <>
      <PageHeader title="Credit Analysis Queue" description="Cases awaiting credit review." />
      <div className="table-wrap">
        <table className="table-base">
          <thead><tr>
            <th>Case</th><th>Applicant</th><th>Branch</th><th>Product</th>
            <th className="text-right">Amount</th><th>Risk</th><th>FOIR</th><th>Status</th>
          </tr></thead>
          <tbody>
            {cases.length === 0 && <tr><td colSpan={8} className="text-center text-slate-500 py-8">No cases pending credit review.</td></tr>}
            {cases.map(c => (
              <tr key={c.id}>
                <td><Link href={`/credit/${c.id}`} className="text-brand hover:underline">{c.caseNumber}</Link></td>
                <td>{c.applicantName}</td>
                <td>{c.branch?.code}</td>
                <td>{c.product?.code}</td>
                <td className="text-right tabular-nums">{formatINR(c.loanAmount)}</td>
                <td>{c.riskScore ? <StatusPill tone={c.riskScore.band === 'LOW' ? 'success' : c.riskScore.band === 'MEDIUM' ? 'warning' : 'danger'}>{c.riskScore.band}</StatusPill> : '—'}</td>
                <td>{c.creditAnalysis?.foirAfter?.toFixed(1) ?? '—'}%</td>
                <td><StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status]}</StatusPill></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
