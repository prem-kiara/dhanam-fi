import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';
import { StatusPill } from '@/components/ui/status-pill';

async function create(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_CUSTOMERS');
  const ct = await prisma.customerType.create({
    data: {
      code: String(formData.get('code') || '').toUpperCase().trim(),
      name: String(formData.get('name') || '').trim(),
      description: String(formData.get('description') || '').trim() || null,
    },
  });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'CUSTOMER_TYPE_CREATE', entity: 'CustomerType', entityId: ct.id,
    message: `Created customer type ${ct.code}`,
  });
  redirect('/admin/customer-types');
}

async function toggle(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_CUSTOMERS');
  const id = String(formData.get('id'));
  const ct = await prisma.customerType.findUnique({ where: { id } });
  if (!ct) return;
  await prisma.customerType.update({ where: { id }, data: { isActive: !ct.isActive } });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'CUSTOMER_TYPE_TOGGLE', entity: 'CustomerType', entityId: id,
    message: `${ct.isActive ? 'Disabled' : 'Enabled'} ${ct.code}`,
  });
  redirect('/admin/customer-types');
}

export default async function CustomerTypesPage() {
  await requireCapability('MANAGE_CUSTOMERS');
  const types = await prisma.customerType.findMany({ orderBy: { code: 'asc' } });
  return (
    <>
      <PageHeader title="Customer Types" description="Profiles like Salaried, Self-Employed, MSME — each can drive different questionnaires." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form action={create} className="card card-pad space-y-3 lg:col-span-1 self-start">
          <h3 className="font-semibold">Add type</h3>
          <div className="space-y-1">
            <label className="label-sm">Code</label>
            <input name="code" className="field" required placeholder="SELF_EMP" />
          </div>
          <div className="space-y-1">
            <label className="label-sm">Name</label>
            <input name="name" className="field" required placeholder="Self-employed" />
          </div>
          <div className="space-y-1">
            <label className="label-sm">Description</label>
            <textarea name="description" className="field field-textarea" />
          </div>
          <SubmitButton>Create</SubmitButton>
        </form>

        <div className="lg:col-span-2 table-wrap self-start">
          <table className="table-base">
            <thead><tr><th>Code</th><th>Name</th><th>Description</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {types.map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.code}</td>
                  <td>{t.name}</td>
                  <td className="text-slate-600 text-xs">{t.description ?? '—'}</td>
                  <td>{t.isActive ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="neutral">Inactive</StatusPill>}</td>
                  <td>
                    <form action={toggle}>
                      <input type="hidden" name="id" value={t.id} />
                      <button className="text-sm text-brand hover:underline">{t.isActive ? 'Disable' : 'Enable'}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
