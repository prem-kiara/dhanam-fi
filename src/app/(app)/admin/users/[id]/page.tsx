import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { notFound, redirect } from 'next/navigation';
import { ROLES } from '@/lib/rbac';
import { ROLE_LABELS, formatDate, generateTempPassword } from '@/lib/utils';
import { hashPassword } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { SubmitButton } from '@/components/submit-button';

async function updateUser(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_USERS');
  const id = String(formData.get('id'));
  const role = String(formData.get('role'));
  if (!ROLES.includes(role as any)) throw new Error('Invalid role');
  const branchIds = formData.getAll('branchIds').map(String);

  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: {
        fullName: String(formData.get('fullName') || ''),
        email: String(formData.get('email') || '').toLowerCase().trim(),
        phone: String(formData.get('phone') || '').trim() || null,
        role,
      },
    }),
    prisma.branchUser.deleteMany({ where: { userId: id } }),
    ...branchIds.map((bid) =>
      prisma.branchUser.create({ data: { userId: id, branchId: bid } }),
    ),
  ]);

  await writeAudit({
    actorId: session.user.id,
    actorRole: session.user.role,
    action: 'USER_UPDATE',
    entity: 'User',
    entityId: id,
    message: `Updated user (role=${role}, branches=${branchIds.length})`,
  });
  redirect(`/admin/users/${id}`);
}

async function toggleActive(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_USERS');
  const id = String(formData.get('id'));
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) return;
  await prisma.user.update({ where: { id }, data: { isActive: !u.isActive } });
  await writeAudit({
    actorId: session.user.id,
    actorRole: session.user.role,
    action: u.isActive ? 'USER_DISABLE' : 'USER_ENABLE',
    entity: 'User',
    entityId: id,
    message: `${u.isActive ? 'Disabled' : 'Enabled'} ${u.fullName}`,
  });
  redirect(`/admin/users/${id}`);
}

async function resetAndReveal(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_USERS');
  const id = String(formData.get('id'));
  const reason = String(formData.get('reason') || 'Admin-initiated reset');
  const temp = generateTempPassword(10);
  const hash = await hashPassword(temp);

  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { passwordHash: hash, mustChangePassword: true },
    }),
    prisma.passwordReset.create({
      data: { userId: id, newTempHash: hash, revealedById: session.user.id, reason },
    }),
  ]);
  await writeAudit({
    actorId: session.user.id,
    actorRole: session.user.role,
    action: 'PWD_RESET_REVEAL',
    entity: 'User',
    entityId: id,
    message: `Reset & revealed temp password (reason: ${reason})`,
  });
  redirect(`/admin/users/${id}?tempPassword=${encodeURIComponent(temp)}`);
}

export default async function EditUserPage({
  params, searchParams,
}: {
  params: { id: string };
  searchParams: { tempPassword?: string };
}) {
  await requireCapability('MANAGE_USERS');
  const user = await prisma.user.findUnique({
    where: { id: params.id },
    include: { branches: true, passwordResets: { orderBy: { revealedAt: 'desc' }, take: 5 } },
  });
  if (!user) notFound();
  const branches = await prisma.branch.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });
  const userBranchIds = new Set(user.branches.map((b) => b.branchId));
  const tempPassword = searchParams.tempPassword;

  return (
    <>
      <PageHeader
        title={user.fullName}
        description={`@${user.username} · ${ROLE_LABELS[user.role] ?? user.role}`}
        actions={
          user.isActive ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="danger">Disabled</StatusPill>
        }
      />

      {tempPassword && (
        <div className="card card-pad mb-4 border-amber-300 bg-amber-50">
          <div className="font-medium text-amber-900">Temporary password (shown ONCE)</div>
          <div className="text-sm text-amber-900 mt-1">
            Hand this to the user securely. They&apos;ll be required to change it on next login. After leaving
            this page, neither you nor anyone else can retrieve this password.
          </div>
          <div className="mt-2 font-mono text-lg bg-white border border-amber-300 px-3 py-2 rounded inline-block select-all">
            {tempPassword}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form action={updateUser} className="card card-pad space-y-4 lg:col-span-2">
          <input type="hidden" name="id" value={user.id} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="label-sm">Full name</label>
              <input className="field" name="fullName" defaultValue={user.fullName} required />
            </div>
            <div className="space-y-1">
              <label className="label-sm">Email</label>
              <input className="field" name="email" type="email" defaultValue={user.email} required />
            </div>
            <div className="space-y-1">
              <label className="label-sm">Username</label>
              <input className="field" value={user.username} disabled />
            </div>
            <div className="space-y-1">
              <label className="label-sm">Phone</label>
              <input className="field" name="phone" defaultValue={user.phone ?? ''} />
            </div>
            <div className="space-y-1">
              <label className="label-sm">Role</label>
              <select className="field" name="role" defaultValue={user.role} required>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="label-sm">Branches</label>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => (
                <label key={b.id} className="inline-flex items-center gap-2 text-sm border rounded-md px-2 py-1">
                  <input type="checkbox" name="branchIds" value={b.id} defaultChecked={userBranchIds.has(b.id)} />
                  <span>{b.code} · {b.name}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <SubmitButton>Save changes</SubmitButton>
          </div>
        </form>

        <aside className="space-y-4">
          <form action={resetAndReveal} className="card card-pad space-y-3">
            <div>
              <h3 className="font-semibold">Reset &amp; reveal password</h3>
              <p className="text-xs text-slate-500 mt-1">
                Generates a fresh random temp password, shown ONCE. User must change it on next login. This action is audit-logged.
              </p>
            </div>
            <input type="hidden" name="id" value={user.id} />
            <div className="space-y-1">
              <label className="label-sm">Reason</label>
              <input className="field" name="reason" placeholder="e.g. user lost password" />
            </div>
            <SubmitButton variant="gold">Reset &amp; reveal</SubmitButton>
          </form>

          <form action={toggleActive} className="card card-pad space-y-2">
            <h3 className="font-semibold">{user.isActive ? 'Disable account' : 'Enable account'}</h3>
            <p className="text-xs text-slate-500">
              {user.isActive
                ? 'Disabling immediately blocks login. Existing data is retained.'
                : 'Re-enable login. The user keeps their existing password.'}
            </p>
            <input type="hidden" name="id" value={user.id} />
            <SubmitButton variant={user.isActive ? 'danger' : 'secondary'}>
              {user.isActive ? 'Disable' : 'Enable'}
            </SubmitButton>
          </form>

          <div className="card card-pad">
            <h3 className="font-semibold mb-2">Recent password resets</h3>
            {user.passwordResets.length === 0 && <p className="text-xs text-slate-500">No resets yet.</p>}
            <ul className="text-xs text-slate-600 space-y-1">
              {user.passwordResets.map((r) => (
                <li key={r.id}>{formatDate(r.revealedAt)} — {r.reason ?? '—'}</li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
