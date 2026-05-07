import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { ROLE_LABELS, formatDate } from '@/lib/utils';
import Link from 'next/link';

export default async function UsersPage() {
  await requireCapability('MANAGE_USERS');
  const users = await prisma.user.findMany({
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    include: { branches: { include: { branch: true } } },
  });

  return (
    <>
      <PageHeader
        title="Users"
        description="Create users, assign roles & branches, reset passwords."
        actions={<Link href="/admin/users/new" className="btn btn-primary">New User</Link>}
      />
      <div className="table-wrap">
        <table className="table-base">
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Email</th>
              <th>Role</th>
              <th>Branches</th>
              <th>Status</th>
              <th>Last login</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="font-medium">{u.fullName}</td>
                <td>{u.username}</td>
                <td>{u.email}</td>
                <td>{ROLE_LABELS[u.role] ?? u.role}</td>
                <td className="text-xs text-slate-600">
                  {u.branches.map((b) => b.branch.code).join(', ') || '—'}
                </td>
                <td>
                  {u.isActive ? (
                    <StatusPill tone="success">Active</StatusPill>
                  ) : (
                    <StatusPill tone="danger">Disabled</StatusPill>
                  )}
                  {u.mustChangePassword && (
                    <StatusPill tone="warning" className="ml-1">Must reset</StatusPill>
                  )}
                </td>
                <td className="text-xs text-slate-600">{u.lastLoginAt ? formatDate(u.lastLoginAt) : '—'}</td>
                <td>
                  <Link href={`/admin/users/${u.id}`} className="text-brand hover:underline text-sm">Manage</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
