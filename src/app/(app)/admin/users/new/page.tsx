import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { ROLES } from '@/lib/rbac';
import { ROLE_LABELS, generateTempPassword } from '@/lib/utils';
import { hashPassword } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';

async function createUser(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_USERS');
  const data = {
    username: String(formData.get('username') || '').toLowerCase().trim(),
    email: String(formData.get('email') || '').toLowerCase().trim(),
    fullName: String(formData.get('fullName') || '').trim(),
    phone: String(formData.get('phone') || '').trim() || null,
    role: String(formData.get('role') || ''),
  };
  const branchIds = formData.getAll('branchIds').map(String);

  if (!data.username || !data.email || !data.fullName || !data.role) {
    throw new Error('Missing required fields');
  }
  if (!ROLES.includes(data.role as any)) throw new Error('Invalid role');

  const tempPassword = generateTempPassword(10);
  const passwordHash = await hashPassword(tempPassword);

  const user = await prisma.user.create({
    data: {
      ...data,
      passwordHash,
      mustChangePassword: true,
      isActive: true,
      createdById: session.user.id,
      branches: {
        create: branchIds.map((id) => ({ branchId: id })),
      },
    },
  });

  await prisma.passwordReset.create({
    data: {
      userId: user.id,
      newTempHash: passwordHash,
      revealedById: session.user.id,
      reason: 'INITIAL_CREATE',
    },
  });

  await writeAudit({
    actorId: session.user.id,
    actorRole: session.user.role,
    action: 'USER_CREATE',
    entity: 'User',
    entityId: user.id,
    message: `Created user ${user.fullName} (${user.username}, role=${user.role})`,
  });

  redirect(`/admin/users/${user.id}?tempPassword=${encodeURIComponent(tempPassword)}`);
}

export default async function NewUserPage() {
  await requireCapability('MANAGE_USERS');
  const branches = await prisma.branch.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });

  return (
    <>
      <PageHeader title="New User" description="A temporary password is generated and shown ONCE on the next screen." />
      <form action={createUser} className="card card-pad space-y-4 max-w-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full name" name="fullName" required />
          <Field label="Username" name="username" required placeholder="lowercase, no spaces" />
          <Field label="Email" name="email" type="email" required />
          <Field label="Phone" name="phone" type="tel" />
          <div className="space-y-1">
            <label className="label-sm">Role</label>
            <select name="role" required className="field">
              <option value="">Select role…</option>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="label-sm">Branches</label>
            <div className="flex flex-wrap gap-2">
              {branches.length === 0 && <p className="text-sm text-slate-500">No branches yet — add one first.</p>}
              {branches.map((b) => (
                <label key={b.id} className="inline-flex items-center gap-2 text-sm border rounded-md px-2 py-1">
                  <input type="checkbox" name="branchIds" value={b.id} />
                  <span>{b.code} · {b.name}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <SubmitButton>Create user</SubmitButton>
        </div>
      </form>
    </>
  );
}

function Field({
  label, name, type = 'text', required, placeholder, defaultValue,
}: {
  label: string; name: string; type?: string; required?: boolean; placeholder?: string; defaultValue?: string;
}) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}{required && <span className="text-danger"> *</span>}</label>
      <input className="field" name={name} type={type} required={required} placeholder={placeholder} defaultValue={defaultValue} />
    </div>
  );
}
