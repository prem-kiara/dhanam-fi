import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound } from 'next/navigation';
import { buildCreditReportPrompt } from '@/lib/credit-report/prompt';
import { ReportEditor } from './editor';

export default async function CreditReportPage({ params }: { params: { caseId: string } }) {
  await requireCapability('GENERATE_CREDIT_REPORT');
  const c = await prisma.case.findUnique({
    where: { id: params.caseId },
    include: {
      branch: true, product: true, customerType: true,
      creditAnalysis: true, riskScore: true, creditReport: true,
      fiAssignments: {
        include: {
          template: { include: { sections: { include: { questions: true } } } },
          responses: true,
        },
      },
    },
  });
  if (!c) notFound();
  const prompt = buildCreditReportPrompt(c as any);

  return (
    <>
      <PageHeader
        title={`6-Page Credit Report · ${c.applicantName}`}
        description={`${c.caseNumber} · ${c.branch?.code} · ${c.product?.code}`}
      />
      <ReportEditor
        caseId={c.id}
        prompt={prompt}
        existing={c.creditReport ? {
          rawOutput: c.creditReport.rawOutput ?? '',
          page1Summary: c.creditReport.page1Summary ?? '',
          page2Applicant: c.creditReport.page2Applicant ?? '',
          page3CoApplicant: c.creditReport.page3CoApplicant ?? '',
          page4CombinedFOIR: c.creditReport.page4CombinedFOIR ?? '',
          page5Risk: c.creditReport.page5Risk ?? '',
          page6Decision: c.creditReport.page6Decision ?? '',
          finalDecision: c.creditReport.finalDecision ?? '',
          finalAmount: c.creditReport.finalAmount ?? null,
          finalRate: c.creditReport.finalRate ?? null,
          justification: c.creditReport.justification ?? '',
        } : null}
      />
    </>
  );
}
