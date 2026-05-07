import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { formatDateTime } from '@/lib/utils';

export default async function AuditLogsPage({ searchParams }: { searchParams: { q?: string; action?: string } }) {
  await requireCapability('VIEW_AUDIT_LOGS');
  const where: any = {};
  if (searchParams.action) where.action = searchParams.action;
  if (searchParams.q) where.message = { contains: searchParams.q };
  const logs = await prisma.auditLog.findMany({
    where,
    include: { actor: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  const distinctActions = (await prisma.auditLog.findMany({ select: { action: true }, distinct: ['action'], take: 50 })).map(a => a.action);
  return (
    <>
      <PageHeader title="Audit Logs" description="Append-only log of system actions. Cannot be deleted or modified." />
      <form className="card card-pad mb-3 flex gap-3 items-end">
        <div className="space-y-1">
          <label className="label-sm">Search</label>
          <input className="field" name="q" defaultValue={searchParams.q ?? ''} />
        </div>
        <div className="space-y-1">
          <label className="label-sm">Action</label>
          <select className="field" name="action" defaultValue={searchParams.action ?? ''}>
            <option value="">All</option>
            {distinctActions.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <button className="btn btn-secondary">Filter</button>
      </form>
      <div className="table-wrap">
        <table className="table-base">
          <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Entity</th><th>Message</th></tr></thead>
          <tbody>
            {logs.map(l => (
              <tr key={l.id}>
                <td className="text-xs text-slate-600 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                <td>{l.actor?.fullName ?? '—'}</td>
                <td className="text-xs">{l.actorRole ?? '—'}</td>
                <td className="font-mono text-xs">{l.action}</td>
                <td className="text-xs">{l.entity ?? '—'}</td>
                <td className="text-sm">{l.message}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={6} className="text-center text-slate-500 py-8">No matching logs.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
