import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';
import { writeJSON } from '@/lib/json';

async function create(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_PRODUCTS');
  const docs = String(formData.get('requiredDocuments') || '').split('\n').map(s => s.trim()).filter(Boolean);
  const product = await prisma.loanProduct.create({
    data: {
      code: String(formData.get('code') || '').toUpperCase().trim(),
      name: String(formData.get('name') || '').trim(),
      description: String(formData.get('description') || '').trim() || null,
      foirMaxPercent: parseFloat(String(formData.get('foirMaxPercent') || '65')),
      ltvMaxPercent: parseFloat(String(formData.get('ltvMaxPercent') || '70')),
      requiredDocuments: writeJSON(docs.map(d => ({ code: d.toUpperCase().replace(/\s+/g,'_'), name: d, mandatory: true }))),
    },
  });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'PRODUCT_CREATE', entity: 'LoanProduct', entityId: product.id,
    message: `Created product ${product.code}`,
  });
  redirect(`/admin/loan-products/${product.id}`);
}

export default async function NewProductPage() {
  await requireCapability('MANAGE_PRODUCTS');
  return (
    <>
      <PageHeader title="New Loan Product" />
      <form action={create} className="card card-pad space-y-4 max-w-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Code" name="code" required placeholder="LAP" />
          <Field label="Name" name="name" required placeholder="Loan Against Property" />
          <Field label="FOIR Max %" name="foirMaxPercent" type="number" defaultValue="65" />
          <Field label="LTV Max %" name="ltvMaxPercent" type="number" defaultValue="70" />
          <div className="space-y-1 sm:col-span-2">
            <label className="label-sm">Description</label>
            <textarea className="field field-textarea" name="description" />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="label-sm">Required documents (one per line)</label>
            <textarea className="field field-textarea" name="requiredDocuments" placeholder={`Aadhaar\nPAN\nBank Statement (last 6 months)\nProperty Deed`} rows={6} />
          </div>
        </div>
        <SubmitButton>Create product</SubmitButton>
      </form>
    </>
  );
}
function Field({ label, name, type = 'text', required, placeholder, defaultValue }: any) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}{required && <span className="text-danger"> *</span>}</label>
      <input className="field" name={name} type={type} required={required} placeholder={placeholder} defaultValue={defaultValue} />
    </div>
  );
}
