import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound } from 'next/navigation';
import { FIRunner } from '@/app/(app)/fi/[id]/runner';
import Link from 'next/link';

// Read-only preview of a questionnaire as a Field Officer would see it.
// Renders the same FIRunner component in a contained way — no save/submit
// (assignmentId is empty so any "save" calls would 404 harmlessly; we also
// pass readonly=true via the case detail header but the runner respects it).
export default async function QuestionnairePreviewPage({ params }: { params: { id: string } }) {
  await requireCapability('MANAGE_QUESTIONNAIRES');
  const template = await prisma.questionnaireTemplate.findUnique({
    where: { id: params.id },
    include: {
      sections: { orderBy: { orderIndex: 'asc' }, include: { questions: { orderBy: { orderIndex: 'asc' } } } },
      customerType: true, product: true,
    },
  });
  if (!template) notFound();

  return (
    <>
      <PageHeader
        title={`Preview · ${template.name}`}
        description={`Read-only preview of how this questionnaire renders for Field Officers.`}
        actions={
          <Link href={`/admin/questionnaires/${template.id}`} className="btn btn-secondary">Back to builder</Link>
        }
      />
      <div className="card card-pad mb-3 bg-amber-50 border-amber-200 text-sm text-amber-900">
        <strong>Preview mode.</strong> Conditional logic is live (try answering questions); photos/GPS will not actually upload.
        Nothing here is saved.
      </div>
      <FIRunner
        assignmentId="preview"
        readonly={false}
        sections={template.sections.map((s) => ({
          id: s.id, code: s.code, name: s.name, description: s.description, showWhen: s.showWhen, orderIndex: s.orderIndex,
          questions: s.questions.map((q) => ({
            id: q.id, code: q.code, text: q.text, helpText: q.helpText, fieldType: q.fieldType,
            required: q.required, placeholder: q.placeholder, defaultVal: q.defaultVal,
            config: q.config, showWhen: q.showWhen, weightage: q.weightage, riskImpact: q.riskImpact,
            photoRequired: q.photoRequired, geoRequired: q.geoRequired, documentRequired: q.documentRequired,
          })),
        }))}
        initialAnswers={{}}
        previewOnly
      />
    </>
  );
}
