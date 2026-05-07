import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { formatDate, formatINR } from '@/lib/utils';
import { StatusPill } from '@/components/ui/status-pill';

export default async function ReportsListPage() {
  await requireSession();
  const reports = await prisma.creditReport.findMany({
    include: { case: { include: { branch: true, product: true } } },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
  return (
    <>
      <PageHeader title="Credit Reports" description="Generated 6-page reports across all cases." />
      <div className="table-wrap">
        <table className="table-base">
          <thead><tr>
            <th>Case</th><th>Applicant</th><th>Branch</th><th>Decision</th><th>Amount</th><th>Generated</th>
          </tr></thead>
          <tbody>
            {reports.length === 0 && <tr><td colSpan={6} className="text-center text-slate-500 py-8">No reports yet.</td></tr>}
            {reports.map(r => (
              <tr key={r.id}>
                <td><Link href={`/credit/reports/${r.caseId}`} className="text-brand hover:underline">{r.case.caseNumber}</Link></td>
                <td>{r.case.applicantName}</td>
                <td>{r.case.branch?.code}</td>
                <td>{r.finalDecision ? <StatusPill tone={r.finalDecision === 'SANCTION' ? 'success' : r.finalDecision === 'REJECT' ? 'danger' : 'warning'}>{r.finalDecision.replaceAll('_',' ')}</StatusPill> : '—'}</td>
                <td>{formatINR(r.finalAmount)}</td>
                <td className="text-xs text-slate-500">{formatDate(r.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
