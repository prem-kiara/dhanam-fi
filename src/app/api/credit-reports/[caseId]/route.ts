import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';
import { writeAudit } from '@/lib/audit';
import { recordTimeline } from '@/lib/cases';
import { buildCreditReportPrompt } from '@/lib/credit-report/prompt';

export async function POST(req: NextRequest, { params }: { params: { caseId: string } }) {
  const session = await getSession();
  if (!session || !can(session.user.role, 'GENERATE_CREDIT_REPORT'))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await req.json();

  const c = await prisma.case.findUnique({
    where: { id: params.caseId },
    include: {
      branch: true, product: true, customerType: true,
      creditAnalysis: true, riskScore: true,
      fiAssignments: { include: { template: { include: { sections: { include: { questions: true } } } }, responses: true } },
    },
  });
  if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const inputPack = buildCreditReportPrompt(c as any);
  const final = String(body.finalDecision || '').toUpperCase();
  const newCaseStatus = final === 'SANCTION' ? 'APPROVED'
    : final === 'CONDITIONAL_APPROVAL' ? 'CONDITIONAL_APPROVAL'
    : final === 'REJECT' ? 'REJECTED' : 'UNDER_CREDIT_REVIEW';

  const r = await prisma.creditReport.upsert({
    where: { caseId: params.caseId },
    create: {
      caseId: params.caseId, provider: 'MANUAL_PASTE', inputPack,
      rawOutput: body.rawOutput ?? null,
      page1Summary: body.page1Summary ?? null,
      page2Applicant: body.page2Applicant ?? null,
      page3CoApplicant: body.page3CoApplicant ?? null,
      page4CombinedFOIR: body.page4CombinedFOIR ?? null,
      page5Risk: body.page5Risk ?? null,
      page6Decision: body.page6Decision ?? null,
      finalDecision: body.finalDecision ?? null,
      finalAmount: body.finalAmount ?? null,
      finalRate: body.finalRate ?? null,
      justification: body.justification ?? null,
      generatedById: session.user.id,
    },
    update: {
      inputPack,
      rawOutput: body.rawOutput ?? null,
      page1Summary: body.page1Summary ?? null,
      page2Applicant: body.page2Applicant ?? null,
      page3CoApplicant: body.page3CoApplicant ?? null,
      page4CombinedFOIR: body.page4CombinedFOIR ?? null,
      page5Risk: body.page5Risk ?? null,
      page6Decision: body.page6Decision ?? null,
      finalDecision: body.finalDecision ?? null,
      finalAmount: body.finalAmount ?? null,
      finalRate: body.finalRate ?? null,
      justification: body.justification ?? null,
    },
  });
  if (final && newCaseStatus !== c.status) {
    await prisma.case.update({ where: { id: c.id }, data: { status: newCaseStatus, decidedAt: new Date() } });
    await recordTimeline(c.id, 'DECISION', `Decision: ${final}`, session.user.id);
  }
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'CREDIT_REPORT_SAVE', entity: 'CreditReport', entityId: r.id,
    message: `Saved credit report (decision=${body.finalDecision ?? '—'})`,
  });
  return NextResponse.json({ ok: true });
}
