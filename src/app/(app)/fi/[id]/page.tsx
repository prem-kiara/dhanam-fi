import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound } from 'next/navigation';
import { FIRunner } from './runner';
import { StatusPill } from '@/components/ui/status-pill';
import { formatINR } from '@/lib/utils';

export default async function FIRunnerPage({ params }: { params: { id: string } }) {
  const session = await requireSession();
  const a = await prisma.fIAssignment.findUnique({
    where: { id: params.id },
    include: {
      case: { include: { branch: true, product: true, customerType: true } },
      template: { include: { sections: { orderBy: { orderIndex: 'asc' }, include: { questions: { orderBy: { orderIndex: 'asc' } } } } } },
      responses: true,
      photos: true,
      gpsPoints: true,
    },
  });
  if (!a) notFound();

  const responses: Record<string, { valueText?: string | null; valueJson?: string | null }> = {};
  for (const r of a.responses) {
    const q = a.template.sections.flatMap((s) => s.questions).find((q) => q.id === r.questionId);
    if (q) responses[q.code] = { valueText: r.valueText, valueJson: r.valueJson };
  }

  return (
    <>
      <PageHeader
        title={`FI · ${a.case.applicantName}`}
        description={`${a.case.caseNumber} · ${a.template.name}`}
        actions={<StatusPill tone={a.status === 'SUBMITTED' ? 'success' : 'warning'}>{a.status}</StatusPill>}
      />
      <div className="card card-pad mb-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <div><div className="label-sm">Branch</div><div>{a.case.branch?.code}</div></div>
        <div><div className="label-sm">Product</div><div>{a.case.product?.code}</div></div>
        <div><div className="label-sm">Amount</div><div>{formatINR(a.case.loanAmount)}</div></div>
        <div><div className="label-sm">Property</div><div>{a.case.propertyType ?? '—'}</div></div>
        <div className="sm:col-span-4"><div className="label-sm">Property address</div><div>{a.case.propertyAddress ?? '—'}</div></div>
      </div>

      <FIRunner
        assignmentId={a.id}
        readonly={a.status === 'SUBMITTED' || (session.user.role === 'FIELD_OFFICER' && session.user.id !== a.fieldOfficerId)}
        sections={a.template.sections.map((s) => ({
          id: s.id, code: s.code, name: s.name, description: s.description,
          showWhen: s.showWhen, orderIndex: s.orderIndex,
          questions: s.questions.map((q) => ({
            id: q.id, code: q.code, text: q.text, helpText: q.helpText, fieldType: q.fieldType,
            required: q.required, placeholder: q.placeholder, defaultVal: q.defaultVal,
            config: q.config, showWhen: q.showWhen, weightage: q.weightage, riskImpact: q.riskImpact,
            photoRequired: q.photoRequired, geoRequired: q.geoRequired, documentRequired: q.documentRequired,
          })),
        }))}
        initialAnswers={responses}
      />
    </>
  );
}
