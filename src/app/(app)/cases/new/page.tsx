import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';
import { generateCaseNumber } from '@/lib/utils';
import { buildSharePointFolderName, recordTimeline, userBranchScope } from '@/lib/cases';

async function create(formData: FormData) {
  'use server';
  const session = await requireCapability('CREATE_CASE');
  const branchId = String(formData.get('branchId'));
  const product = await prisma.loanProduct.findUnique({ where: { id: String(formData.get('productId')) } });
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!product || !branch) throw new Error('Invalid product or branch');

  const applicantName = String(formData.get('applicantName') || '').trim();
  const folder = buildSharePointFolderName(applicantName, branch.code);

  const c = await prisma.case.create({
    data: {
      caseNumber: generateCaseNumber(),
      status: 'DRAFT',
      branchId,
      customerTypeId: String(formData.get('customerTypeId')),
      productId: product.id,
      applicantName,
      applicantPhone: String(formData.get('applicantPhone') || '').trim() || null,
      applicantEmail: String(formData.get('applicantEmail') || '').trim() || null,
      applicantPan: String(formData.get('applicantPan') || '').trim() || null,
      applicantDob: formData.get('applicantDob') ? new Date(String(formData.get('applicantDob'))) : null,
      applicantOccupation: String(formData.get('applicantOccupation') || '').trim() || null,
      coApplicantName: String(formData.get('coApplicantName') || '').trim() || null,
      coApplicantPhone: String(formData.get('coApplicantPhone') || '').trim() || null,
      coApplicantPan: String(formData.get('coApplicantPan') || '').trim() || null,
      coApplicantRelation: String(formData.get('coApplicantRelation') || '').trim() || null,
      loanAmount: parseFloat(String(formData.get('loanAmount') || '0')),
      tenureMonths: parseInt(String(formData.get('tenureMonths') || '0')),
      loanPurpose: String(formData.get('loanPurpose') || '').trim() || null,
      propertyType: String(formData.get('propertyType') || '').trim() || null,
      propertyAddress: String(formData.get('propertyAddress') || '').trim() || null,
      propertyCity: String(formData.get('propertyCity') || '').trim() || null,
      propertyState: String(formData.get('propertyState') || '').trim() || null,
      propertyPincode: String(formData.get('propertyPincode') || '').trim() || null,
      documentFolderPath: folder,
      createdById: session.user.id,
    },
  });

  await recordTimeline(c.id, 'CASE_CREATED', `Case created by ${session.user.name}`, session.user.id);
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'CASE_CREATE', entity: 'Case', entityId: c.id,
    message: `Created case ${c.caseNumber} for ${c.applicantName}`,
  });
  redirect(`/cases/${c.id}`);
}

export default async function NewCasePage() {
  const session = await requireCapability('CREATE_CASE');
  const branchIds = await userBranchScope(session.user.id, session.user.role);
  const [branches, customerTypes, products] = await Promise.all([
    prisma.branch.findMany({
      where: { isActive: true, ...(branchIds ? { id: { in: branchIds } } : {}) },
      orderBy: { code: 'asc' },
    }),
    prisma.customerType.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.loanProduct.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
  ]);

  return (
    <>
      <PageHeader title="New Case" />
      <form action={create} className="space-y-4">
        <Card title="Applicant">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Full Name *" name="applicantName" required />
            <Field label="Phone" name="applicantPhone" type="tel" />
            <Field label="Email" name="applicantEmail" type="email" />
            <Field label="PAN" name="applicantPan" placeholder="ABCDE1234F" />
            <Field label="DOB" name="applicantDob" type="date" />
            <Field label="Occupation" name="applicantOccupation" />
          </div>
        </Card>

        <Card title="Co-applicant (optional)">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Full Name" name="coApplicantName" />
            <Field label="Phone" name="coApplicantPhone" type="tel" />
            <Field label="PAN" name="coApplicantPan" />
            <Field label="Relationship" name="coApplicantRelation" placeholder="Spouse / Father / …" />
          </div>
        </Card>

        <Card title="Loan & Branch">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="Branch *" name="branchId" options={branches.map(b => ({ value: b.id, label: `${b.code} · ${b.name}` }))} required />
            <Select label="Customer Type *" name="customerTypeId" options={customerTypes.map(c => ({ value: c.id, label: `${c.code} · ${c.name}` }))} required />
            <Select label="Product *" name="productId" options={products.map(p => ({ value: p.id, label: `${p.code} · ${p.name}` }))} required />
            <Field label="Loan Amount (INR) *" name="loanAmount" type="number" required />
            <Field label="Tenure (months) *" name="tenureMonths" type="number" required />
            <Field label="Loan Purpose" name="loanPurpose" />
          </div>
        </Card>

        <Card title="Property">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="Property Type" name="propertyType" options={[
              { value: '', label: '—' },
              { value: 'RESIDENTIAL', label: 'Residential' },
              { value: 'COMMERCIAL', label: 'Commercial' },
              { value: 'INDUSTRIAL', label: 'Industrial' },
              { value: 'VACANT_LAND', label: 'Vacant Land' },
              { value: 'MIXED_USE', label: 'Mixed-use' },
            ]} />
            <Field label="City" name="propertyCity" />
            <Field label="State" name="propertyState" />
            <Field label="Pincode" name="propertyPincode" />
            <div className="space-y-1 sm:col-span-3">
              <label className="label-sm">Property Address</label>
              <textarea className="field field-textarea" name="propertyAddress" />
            </div>
          </div>
        </Card>

        <SubmitButton>Create case</SubmitButton>
      </form>
    </>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card">
      <div className="card-pad border-b border-border font-semibold">{title}</div>
      <div className="card-pad">{children}</div>
    </div>
  );
}
function Field({ label, name, type = 'text', required, placeholder }: any) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}</label>
      <input className="field" name={name} type={type} required={required} placeholder={placeholder} />
    </div>
  );
}
function Select({ label, name, options, required }: any) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}</label>
      <select className="field" name={name} required={required}>
        <option value="">Select…</option>
        {options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
