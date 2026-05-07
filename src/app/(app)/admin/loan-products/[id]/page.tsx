import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound, redirect } from 'next/navigation';
import { writeAudit } from '@/lib/audit';
import { SubmitButton } from '@/components/submit-button';
import { readJSON, writeJSON } from '@/lib/json';

async function update(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_PRODUCTS');
  const id = String(formData.get('id'));
  const docs = String(formData.get('requiredDocuments') || '').split('\n').map(s => s.trim()).filter(Boolean);
  await prisma.loanProduct.update({
    where: { id },
    data: {
      name: String(formData.get('name') || '').trim(),
      description: String(formData.get('description') || '').trim() || null,
      foirMaxPercent: parseFloat(String(formData.get('foirMaxPercent') || '65')),
      ltvMaxPercent: parseFloat(String(formData.get('ltvMaxPercent') || '70')),
      isActive: formData.get('isActive') === 'on',
      requiredDocuments: writeJSON(docs.map(d => ({ code: d.toUpperCase().replace(/\s+/g,'_'), name: d, mandatory: true }))),
    },
  });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'PRODUCT_UPDATE', entity: 'LoanProduct', entityId: id,
    message: `Updated product`,
  });
  redirect(`/admin/loan-products/${id}`);
}

export default async function EditProductPage({ params }: { params: { id: string } }) {
  await requireCapability('MANAGE_PRODUCTS');
  const product = await prisma.loanProduct.findUnique({ where: { id: params.id } });
  if (!product) notFound();
  const docs = readJSON<{name: string}[]>(product.requiredDocuments, []);
  return (
    <>
      <PageHeader title={`${product.code} · ${product.name}`} />
      <form action={update} className="card card-pad space-y-4 max-w-2xl">
        <input type="hidden" name="id" value={product.id} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1"><label className="label-sm">Code</label><input className="field" disabled value={product.code} /></div>
          <div className="space-y-1"><label className="label-sm">Name</label><input className="field" name="name" required defaultValue={product.name} /></div>
          <div className="space-y-1"><label className="label-sm">FOIR Max %</label><input className="field" name="foirMaxPercent" type="number" defaultValue={product.foirMaxPercent} /></div>
          <div className="space-y-1"><label className="label-sm">LTV Max %</label><input className="field" name="ltvMaxPercent" type="number" defaultValue={product.ltvMaxPercent} /></div>
          <div className="space-y-1 sm:col-span-2"><label className="label-sm">Description</label><textarea className="field field-textarea" name="description" defaultValue={product.description ?? ''} /></div>
          <div className="space-y-1 sm:col-span-2">
            <label className="label-sm">Required documents (one per line)</label>
            <textarea className="field field-textarea" name="requiredDocuments" rows={6}
              defaultValue={docs.map(d => d.name).join('\n')} />
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={product.isActive} /> Active
        </label>
        <SubmitButton>Save</SubmitButton>
      </form>
    </>
  );
}
