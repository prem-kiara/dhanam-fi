import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';

async function create(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_QUESTIONNAIRES');
  const t = await prisma.questionnaireTemplate.create({
    data: {
      code: String(formData.get('code') || '').toUpperCase().trim(),
      name: String(formData.get('name') || '').trim(),
      description: String(formData.get('description') || '').trim() || null,
      customerTypeId: (String(formData.get('customerTypeId') || '') || null) as any,
      productId: (String(formData.get('productId') || '') || null) as any,
      propertyType: String(formData.get('propertyType') || '').trim() || null,
      applicantType: String(formData.get('applicantType') || '').trim() || null,
    },
  });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'QNAIRE_CREATE', entity: 'QuestionnaireTemplate', entityId: t.id,
    message: `Created questionnaire template ${t.code}`,
  });
  redirect(`/admin/questionnaires/${t.id}`);
}

export default async function NewTemplatePage() {
  await requireCapability('MANAGE_QUESTIONNAIRES');
  const [customerTypes, products] = await Promise.all([
    prisma.customerType.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.loanProduct.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
  ]);
  return (
    <>
      <PageHeader title="New Questionnaire Template" />
      <form action={create} className="card card-pad space-y-4 max-w-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1"><label className="label-sm">Code *</label><input className="field" name="code" required placeholder="LAP_SE_RES" /></div>
          <div className="space-y-1"><label className="label-sm">Name *</label><input className="field" name="name" required placeholder="LAP — Self-employed (Residential)" /></div>
          <div className="space-y-1">
            <label className="label-sm">Customer Type</label>
            <select name="customerTypeId" className="field"><option value="">All</option>{customerTypes.map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select>
          </div>
          <div className="space-y-1">
            <label className="label-sm">Loan Product</label>
            <select name="productId" className="field"><option value="">All</option>{products.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select>
          </div>
          <div className="space-y-1">
            <label className="label-sm">Property Type</label>
            <select name="propertyType" className="field">
              <option value="">All</option>
              <option value="RESIDENTIAL">Residential</option>
              <option value="COMMERCIAL">Commercial</option>
              <option value="INDUSTRIAL">Industrial</option>
              <option value="VACANT_LAND">Vacant land</option>
              <option value="MIXED_USE">Mixed-use</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="label-sm">Applicant Type</label>
            <select name="applicantType" className="field">
              <option value="">All</option>
              <option value="APPLICANT">Applicant</option>
              <option value="CO_APPLICANT">Co-applicant</option>
              <option value="BUSINESS">Business</option>
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2"><label className="label-sm">Description</label><textarea className="field field-textarea" name="description" /></div>
        </div>
        <SubmitButton>Create &amp; configure</SubmitButton>
      </form>
    </>
  );
}
