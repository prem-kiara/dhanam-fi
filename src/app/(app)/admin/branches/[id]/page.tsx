import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound, redirect } from 'next/navigation';
import { writeAudit } from '@/lib/audit';
import { SubmitButton } from '@/components/submit-button';

async function update(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_BRANCHES');
  const id = String(formData.get('id'));
  await prisma.branch.update({
    where: { id },
    data: {
      name: String(formData.get('name') || '').trim(),
      region: String(formData.get('region') || '').trim() || null,
      state: String(formData.get('state') || '').trim() || null,
      address: String(formData.get('address') || '').trim() || null,
      isActive: formData.get('isActive') === 'on',
    },
  });
  // Update product enablement
  const allProducts = await prisma.loanProduct.findMany();
  const enabledIds = new Set(formData.getAll('productIds').map(String));
  await prisma.$transaction([
    ...allProducts.map((p) =>
      prisma.branchProduct.upsert({
        where: { branchId_productId: { branchId: id, productId: p.id } },
        create: { branchId: id, productId: p.id, enabled: enabledIds.has(p.id) },
        update: { enabled: enabledIds.has(p.id) },
      }),
    ),
  ]);
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'BRANCH_UPDATE', entity: 'Branch', entityId: id,
    message: `Updated branch (${enabledIds.size} products enabled)`,
  });
  redirect(`/admin/branches/${id}`);
}

export default async function BranchEditPage({ params }: { params: { id: string } }) {
  await requireCapability('MANAGE_BRANCHES');
  const branch = await prisma.branch.findUnique({
    where: { id: params.id },
    include: { productAccess: true },
  });
  if (!branch) notFound();
  const products = await prisma.loanProduct.findMany({ orderBy: { code: 'asc' } });
  const enabledIds = new Set(branch.productAccess.filter((p) => p.enabled).map((p) => p.productId));

  return (
    <>
      <PageHeader title={`${branch.code} · ${branch.name}`} description="Edit branch & product access" />
      <form action={update} className="card card-pad space-y-4 max-w-3xl">
        <input type="hidden" name="id" value={branch.id} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="label-sm">Code</label>
            <input className="field" value={branch.code} disabled />
          </div>
          <div className="space-y-1">
            <label className="label-sm">Name</label>
            <input className="field" name="name" defaultValue={branch.name} required />
          </div>
          <div className="space-y-1">
            <label className="label-sm">Region</label>
            <input className="field" name="region" defaultValue={branch.region ?? ''} />
          </div>
          <div className="space-y-1">
            <label className="label-sm">State</label>
            <input className="field" name="state" defaultValue={branch.state ?? ''} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="label-sm">Address</label>
            <textarea className="field field-textarea" name="address" defaultValue={branch.address ?? ''} />
          </div>
        </div>

        <div className="space-y-2">
          <label className="label-sm">Loan Products available at this branch</label>
          <div className="flex flex-wrap gap-2">
            {products.length === 0 && <p className="text-sm text-slate-500">No products yet.</p>}
            {products.map((p) => (
              <label key={p.id} className="inline-flex items-center gap-2 text-sm border rounded-md px-2 py-1">
                <input type="checkbox" name="productIds" value={p.id} defaultChecked={enabledIds.has(p.id)} />
                <span>{p.code} · {p.name}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={branch.isActive} /> Active
        </label>
        <SubmitButton>Save</SubmitButton>
      </form>
    </>
  );
}
