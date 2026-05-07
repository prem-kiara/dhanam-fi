import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound } from 'next/navigation';
import { QuestionnaireBuilder } from './builder';

export default async function TemplateBuilderPage({ params }: { params: { id: string } }) {
  await requireCapability('MANAGE_QUESTIONNAIRES');
  const template = await prisma.questionnaireTemplate.findUnique({
    where: { id: params.id },
    include: {
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: { questions: { orderBy: { orderIndex: 'asc' } } },
      },
      customerType: true,
      product: true,
    },
  });
  if (!template) notFound();
  return (
    <>
      <PageHeader
        title={template.name}
        description={`Code: ${template.code}${template.customerType ? ` · ${template.customerType.code}` : ''}${template.product ? ` · ${template.product.code}` : ''}${template.propertyType ? ` · ${template.propertyType}` : ''}`}
      />
      <QuestionnaireBuilder template={template as any} />
    </>
  );
}
