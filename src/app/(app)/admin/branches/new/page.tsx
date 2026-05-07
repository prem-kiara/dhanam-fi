import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';

async function createBranch(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_BRANCHES');
  const branch = await prisma.branch.create({
    data: {
      code: String(formData.get('code') || '').toUpperCase().trim(),
      name: String(formData.get('name') || '').trim(),
      region: String(formData.get('region') || '').trim() || null,
      state: String(formData.get('state') || '').trim() || null,
      address: String(formData.get('address') || '').trim() || null,
      isActive: true,
    },
  });
  await writeAudit({
    actorId: session.user.id,
    actorRole: session.user.role,
    action: 'BRANCH_CREATE',
    entity: 'Branch',
    entityId: branch.id,
    message: `Created branch ${branch.code} - ${branch.name}`,
  });
  redirect('/admin/branches');
}

export default async function NewBranchPage() {
  await requireCapability('MANAGE_BRANCHES');
  return (
    <>
      <PageHeader title="New Branch" />
      <form action={createBranch} className="card card-pad space-y-4 max-w-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Code" name="code" required placeholder="MUM-HO" />
          <Field label="Name" name="name" required placeholder="Mumbai Head Office" />
          <Field label="Region" name="region" placeholder="West" />
          <Field label="State" name="state" placeholder="Maharashtra" />
          <div className="space-y-1 sm:col-span-2">
            <label className="label-sm">Address</label>
            <textarea className="field field-textarea" name="address" />
          </div>
        </div>
        <SubmitButton>Create branch</SubmitButton>
      </form>
    </>
  );
}

function Field({ label, name, required, placeholder }: { label: string; name: string; required?: boolean; placeholder?: string }) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}{required && <span className="text-danger"> *</span>}</label>
      <input className="field" name={name} required={required} placeholder={placeholder} />
    </div>
  );
}
