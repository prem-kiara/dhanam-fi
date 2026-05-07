import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { StatusPill } from '@/components/ui/status-pill';

export default async function QuestionnairesPage() {
  await requireCapability('MANAGE_QUESTIONNAIRES');
  const templates = await prisma.questionnaireTemplate.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      customerType: true,
      product: true,
      _count: { select: { sections: true } },
    },
  });
  return (
    <>
      <PageHeader
        title="Questionnaire Templates"
        description="Define dynamic FI forms with sections, questions, conditional logic and risk scoring."
        actions={<Link href="/admin/questionnaires/new" className="btn btn-primary">New Template</Link>}
      />
      <div className="table-wrap">
        <table className="table-base">
          <thead><tr>
            <th>Code</th><th>Name</th><th>Customer Type</th><th>Product</th><th>Property</th>
            <th>Sections</th><th>Status</th><th></th>
          </tr></thead>
          <tbody>
            {templates.length === 0 && <tr><td colSpan={8} className="text-center text-slate-500 py-8">No templates yet.</td></tr>}
            {templates.map((t) => (
              <tr key={t.id}>
                <td className="font-medium">{t.code}</td>
                <td>{t.name}</td>
                <td>{t.customerType?.code ?? '*'}</td>
                <td>{t.product?.code ?? '*'}</td>
                <td>{t.propertyType ?? '*'}</td>
                <td>{t._count.sections}</td>
                <td>{t.isActive ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="neutral">Draft</StatusPill>}</td>
                <td><Link href={`/admin/questionnaires/${t.id}`} className="text-brand text-sm hover:underline">Edit</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
