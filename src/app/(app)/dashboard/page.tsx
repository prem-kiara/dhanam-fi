import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { StatusPill } from '@/components/ui/status-pill';
import { PageHeader } from '@/components/page-header';
import { CASE_STATUS_LABELS, STATUS_TONE, formatINR } from '@/lib/utils';
import Link from 'next/link';

export default async function DashboardPage() {
  const session = await requireSession();
  const role = session.user.role;
  const userId = session.user.id;

  // Branch scope (non-admins see only their branches)
  const branchIds = ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'].includes(role)
    ? null
    : (await prisma.branchUser.findMany({ where: { userId }, select: { branchId: true } })).map(
        (b) => b.branchId,
      );

  const where = branchIds ? { branchId: { in: branchIds } } : {};

  const [
    totalCases,
    fiPending,
    creditPending,
    approved,
    rejected,
    recent,
    byStatus,
  ] = await Promise.all([
    prisma.case.count({ where }),
    prisma.case.count({ where: { ...where, status: { in: ['ASSIGNED', 'FI_IN_PROGRESS'] } } }),
    prisma.case.count({ where: { ...where, status: { in: ['FI_SUBMITTED', 'UNDER_CREDIT_REVIEW'] } } }),
    prisma.case.count({ where: { ...where, status: { in: ['APPROVED', 'CONDITIONAL_APPROVAL', 'DISBURSED'] } } }),
    prisma.case.count({ where: { ...where, status: 'REJECTED' } }),
    prisma.case.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 8,
      include: { branch: true, product: true },
    }),
    prisma.case.groupBy({ by: ['status'], where, _count: true }),
  ]);

  const tiles = [
    { label: 'Total Cases', value: totalCases, tone: 'neutral' as const, href: '/cases' },
    { label: 'FI Pending', value: fiPending, tone: 'warning' as const, href: '/fi' },
    { label: 'Awaiting Credit', value: creditPending, tone: 'info' as const, href: '/credit' },
    { label: 'Approved', value: approved, tone: 'success' as const, href: '/cases?status=APPROVED' },
    { label: 'Rejected', value: rejected, tone: 'danger' as const, href: '/cases?status=REJECTED' },
  ];

  return (
    <>
      <PageHeader title="Dashboard" description={`Welcome, ${session.user.name}`} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card card-pad hover:shadow-elevated transition">
            <div className="label-sm">{t.label}</div>
            <div className="text-2xl font-semibold mt-1">{t.value}</div>
            <StatusPill tone={t.tone} className="mt-2">{t.label}</StatusPill>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 card">
          <div className="card-pad border-b border-border flex items-center justify-between">
            <h2 className="font-semibold">Recent Cases</h2>
            <Link href="/cases" className="text-sm text-brand hover:underline">View all</Link>
          </div>
          <div className="table-wrap rounded-t-none border-0">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Case #</th>
                  <th>Applicant</th>
                  <th>Branch</th>
                  <th>Product</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-slate-500 py-8">No cases yet.</td></tr>
                )}
                {recent.map((c) => (
                  <tr key={c.id}>
                    <td><Link className="text-brand hover:underline" href={`/cases/${c.id}`}>{c.caseNumber}</Link></td>
                    <td>{c.applicantName}</td>
                    <td>{c.branch?.code}</td>
                    <td>{c.product?.code}</td>
                    <td className="text-right tabular-nums">{formatINR(c.loanAmount)}</td>
                    <td><StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status] ?? c.status}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-pad border-b border-border">
            <h2 className="font-semibold">Pipeline by Status</h2>
          </div>
          <div className="card-pad space-y-2">
            {byStatus.length === 0 && <div className="text-sm text-slate-500">No data yet.</div>}
            {byStatus.map((b) => (
              <div key={b.status} className="flex items-center justify-between text-sm">
                <StatusPill tone={STATUS_TONE[b.status] ?? 'neutral'}>{CASE_STATUS_LABELS[b.status] ?? b.status}</StatusPill>
                <span className="font-medium tabular-nums">{b._count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
