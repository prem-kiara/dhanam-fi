import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { CASE_STATUS_LABELS, STATUS_TONE, formatDate, formatINR } from '@/lib/utils';
import { userBranchScope } from '@/lib/cases';
import Link from 'next/link';
import { can } from '@/lib/rbac';

export default async function CasesPage({ searchParams }: { searchParams: { status?: string; q?: string } }) {
  const session = await requireSession();
  const branchIds = await userBranchScope(session.user.id, session.user.role);
  const where: any = {};
  if (branchIds) where.branchId = { in: branchIds };
  if (searchParams.status) where.status = searchParams.status;
  if (searchParams.q) where.OR = [
    { caseNumber: { contains: searchParams.q } },
    { applicantName: { contains: searchParams.q } },
    { applicantPhone: { contains: searchParams.q } },
  ];
  const cases = await prisma.case.findMany({
    where,
    include: { branch: true, product: true, customerType: true },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });

  return (
    <>
      <PageHeader
        title="Cases"
        description="All loan cases visible to you, scoped to your branch."
        actions={
          can(session.user.role, 'CREATE_CASE') && (
            <Link href="/cases/new" className="btn btn-primary">New Case</Link>
          )
        }
      />
      <form className="card card-pad mb-3 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="label-sm">Search</label>
          <input className="field" name="q" defaultValue={searchParams.q ?? ''} placeholder="case #, name, phone" />
        </div>
        <div className="space-y-1">
          <label className="label-sm">Status</label>
          <select className="field" name="status" defaultValue={searchParams.status ?? ''}>
            <option value="">All</option>
            {Object.entries(CASE_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <button className="btn btn-secondary">Filter</button>
      </form>

      <div className="table-wrap">
        <table className="table-base">
          <thead><tr>
            <th>Case #</th><th>Applicant</th><th>Branch</th><th>Product</th>
            <th className="text-right">Amount</th><th>Tenure</th>
            <th>Status</th><th>Updated</th>
          </tr></thead>
          <tbody>
            {cases.length === 0 && <tr><td colSpan={8} className="text-center text-slate-500 py-8">No cases match the filter.</td></tr>}
            {cases.map((c) => (
              <tr key={c.id}>
                <td><Link className="text-brand hover:underline" href={`/cases/${c.id}`}>{c.caseNumber}</Link></td>
                <td>
                  <div className="font-medium">{c.applicantName}</div>
                  <div className="text-xs text-slate-500">{c.applicantPhone ?? '—'}</div>
                </td>
                <td>{c.branch?.code}</td>
                <td>{c.product?.code}</td>
                <td className="text-right tabular-nums">{formatINR(c.loanAmount)}</td>
                <td className="text-xs">{c.tenureMonths} mo</td>
                <td><StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status] ?? c.status}</StatusPill></td>
                <td className="text-xs text-slate-500">{formatDate(c.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
