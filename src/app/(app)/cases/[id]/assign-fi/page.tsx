import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect, notFound } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';
import { recordTimeline } from '@/lib/cases';
import { notify } from '@/lib/notify';

async function assign(formData: FormData) {
  'use server';
  const session = await requireCapability('ASSIGN_FI');
  const caseId = String(formData.get('caseId'));
  const templateId = String(formData.get('templateId'));
  const fieldOfficerId = String(formData.get('fieldOfficerId'));

  const a = await prisma.fIAssignment.create({
    data: {
      caseId, templateId, fieldOfficerId,
      status: 'ASSIGNED',
    },
  });
  await prisma.case.update({ where: { id: caseId }, data: { status: 'ASSIGNED' } });
  await recordTimeline(caseId, 'FI_ASSIGNED', `FI assigned to ${(await prisma.user.findUnique({ where: { id: fieldOfficerId } }))?.fullName}`, session.user.id);
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'FI_ASSIGN', entity: 'FIAssignment', entityId: a.id,
    message: `Assigned FI`,
  });
  // Notify the FO
  const c = await prisma.case.findUnique({ where: { id: caseId } });
  await notify({
    userId: fieldOfficerId, type: 'CASE_ASSIGNED',
    title: 'New FI assigned',
    body: `Case ${c?.caseNumber} for ${c?.applicantName} has been assigned to you for Field Inspection.`,
    link: `/fi/${a.id}`,
  });
  redirect(`/cases/${caseId}`);
}

export default async function AssignFIPage({ params }: { params: { id: string } }) {
  await requireCapability('ASSIGN_FI');
  const c = await prisma.case.findUnique({
    where: { id: params.id },
    include: { product: true, customerType: true },
  });
  if (!c) notFound();

  // Pick templates matching the case's customer type AND product (with wildcards).
  const templates = await prisma.questionnaireTemplate.findMany({
    where: {
      isActive: true,
      OR: [
        { customerTypeId: c.customerTypeId, productId: c.productId },
        { customerTypeId: c.customerTypeId, productId: null },
        { customerTypeId: null, productId: c.productId },
        { customerTypeId: null, productId: null },
      ],
    },
    orderBy: { name: 'asc' },
  });
  const fieldOfficers = await prisma.user.findMany({
    where: { role: 'FIELD_OFFICER', isActive: true },
    orderBy: { fullName: 'asc' },
    include: { branches: true },
  });
  const branchScoped = fieldOfficers.filter((u) => u.branches.some((b) => b.branchId === c.branchId));

  return (
    <>
      <PageHeader title="Assign Field Inspection" description={`Case ${c.caseNumber} · ${c.applicantName}`} />
      <form action={assign} className="card card-pad space-y-4 max-w-2xl">
        <input type="hidden" name="caseId" value={c.id} />
        <div className="space-y-1">
          <label className="label-sm">Questionnaire template *</label>
          <select className="field" name="templateId" required>
            <option value="">Select template…</option>
            {templates.map(t => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
          </select>
          {templates.length === 0 && <p className="text-xs text-amber-700">No active templates match this case&apos;s customer type and product. Create one first.</p>}
        </div>
        <div className="space-y-1">
          <label className="label-sm">Field officer *</label>
          <select className="field" name="fieldOfficerId" required>
            <option value="">Select field officer…</option>
            {branchScoped.length === 0 && <option disabled>No FOs assigned to this branch</option>}
            {branchScoped.map(u => <option key={u.id} value={u.id}>{u.fullName} (@{u.username})</option>)}
          </select>
        </div>
        <SubmitButton>Assign</SubmitButton>
      </form>
    </>
  );
}
