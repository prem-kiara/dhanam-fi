import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import Link from 'next/link';

export default async function BranchesPage() {
  await requireCapability('MANAGE_BRANCHES');
  const branches = await prisma.branch.findMany({
    orderBy: { code: 'asc' },
    include: { _count: { select: { users: true, cases: true } } },
  });

  return (
    <>
      <PageHeader
        title="Branches"
        description="Branch codes, regions, and managers."
        actions={<Link href="/admin/branches/new" className="btn btn-primary">New Branch</Link>}
      />
      <div className="table-wrap">
        <table className="table-base">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Region</th>
              <th>State</th>
              <th>Users</th>
              <th>Cases</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id}>
                <td className="font-medium">{b.code}</td>
                <td>{b.name}</td>
                <td>{b.region ?? '—'}</td>
                <td>{b.state ?? '—'}</td>
                <td>{b._count.users}</td>
                <td>{b._count.cases}</td>
                <td>{b.isActive ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="neutral">Inactive</StatusPill>}</td>
                <td><Link href={`/admin/branches/${b.id}`} className="text-brand text-sm hover:underline">Edit</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
