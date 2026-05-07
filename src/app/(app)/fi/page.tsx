import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { formatDate, formatINR } from '@/lib/utils';
import Link from 'next/link';

export default async function FIInboxPage() {
  const session = await requireSession();
  const isFO = session.user.role === 'FIELD_OFFICER';
  const where: any = {};
  if (isFO) where.fieldOfficerId = session.user.id;

  const assignments = await prisma.fIAssignment.findMany({
    where,
    include: { case: { include: { branch: true, product: true } }, fieldOfficer: true, template: true },
    orderBy: [{ status: 'asc' }, { assignedAt: 'desc' }],
    take: 200,
  });

  return (
    <>
      <PageHeader title="Field Inspection" description={isFO ? 'Your assigned cases' : 'All FI assignments'} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {assignments.length === 0 && <div className="card card-pad text-slate-500">No assignments.</div>}
        {assignments.map((a) => (
          <Link key={a.id} href={`/fi/${a.id}`} className="card card-pad hover:shadow-elevated transition">
            <div className="flex items-center justify-between">
              <div className="font-semibold">{a.case.applicantName}</div>
              <StatusPill tone={a.status === 'SUBMITTED' ? 'success' : a.status === 'IN_PROGRESS' ? 'warning' : 'info'}>{a.status}</StatusPill>
            </div>
            <div className="text-xs text-slate-500 mt-1">{a.case.caseNumber} · {a.case.branch?.code} · {a.case.product?.code}</div>
            <div className="text-sm mt-2">{a.template.name}</div>
            <div className="flex items-center justify-between text-xs text-slate-500 mt-3">
              <span>{formatINR(a.case.loanAmount)}</span>
              <span>Assigned {formatDate(a.assignedAt)}</span>
            </div>
            {!isFO && <div className="text-xs text-slate-500 mt-1">FO: {a.fieldOfficer.fullName}</div>}
          </Link>
        ))}
      </div>
    </>
  );
}
