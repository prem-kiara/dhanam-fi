import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { writeAudit } from '@/lib/audit';
import { recordTimeline } from '@/lib/cases';
import { recomputeRiskScore } from '@/lib/scoring';
import { computeQuestionScore, type RiskImpact } from '@/lib/questionnaire/types';
import { readJSON } from '@/lib/json';
import { notifyMany } from '@/lib/notify';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  const { submit, answers } = await req.json();
  const a = await prisma.fIAssignment.findUnique({ where: { id: params.id }, include: { case: true } });
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  // FOs can only save their own assignment
  if (session.user.role === 'FIELD_OFFICER' && a.fieldOfficerId !== session.user.id)
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  // Move to IN_PROGRESS on first save
  if (a.status === 'ASSIGNED') {
    await prisma.fIAssignment.update({
      where: { id: a.id },
      data: { status: 'IN_PROGRESS', startedAt: new Date() },
    });
    await prisma.case.update({ where: { id: a.caseId }, data: { status: 'FI_IN_PROGRESS' } });
  }

  // Upsert each response
  const allQs = await prisma.question.findMany({ where: { id: { in: (answers ?? []).map((r: any) => r.questionId) } } });
  for (const r of (answers ?? [])) {
    const q = allQs.find((qq) => qq.id === r.questionId);
    if (!q) continue;
    const ri = readJSON<RiskImpact | null>(q.riskImpact, null);
    const value = r.valueJson ? readJSON(r.valueJson, null) : r.valueText;
    const sc = computeQuestionScore(q.fieldType as any, value, q.weightage, ri);
    await prisma.fIResponse.upsert({
      where: { assignmentId_questionId: { assignmentId: a.id, questionId: q.id } },
      create: { assignmentId: a.id, questionId: q.id, valueText: r.valueText ?? null, valueJson: r.valueJson ?? null, scoreContrib: sc },
      update: { valueText: r.valueText ?? null, valueJson: r.valueJson ?? null, scoreContrib: sc },
    });
  }

  await recomputeRiskScore(a.caseId);

  if (submit) {
    await prisma.fIAssignment.update({
      where: { id: a.id }, data: { status: 'SUBMITTED', submittedAt: new Date() },
    });
    await prisma.case.update({
      where: { id: a.caseId },
      data: { status: 'FI_SUBMITTED', submittedAt: new Date() },
    });
    await recordTimeline(a.caseId, 'FI_SUBMITTED', `FI submitted by ${session.user.name}`, session.user.id);
    await writeAudit({
      actorId: session.user.id, actorRole: session.user.role,
      action: 'FI_SUBMIT', entity: 'FIAssignment', entityId: a.id,
      message: `Submitted FI for case ${a.case.caseNumber}`,
    });

    // Notify credit managers
    const cms = await prisma.user.findMany({ where: { role: 'CREDIT_MANAGER', isActive: true } });
    await notifyMany(cms.map(c => c.id), {
      type: 'FI_SUBMITTED',
      title: 'FI ready for credit review',
      body: `Field Inspection for case ${a.case.caseNumber} (${a.case.applicantName}) is now complete and ready for your credit analysis.`,
      link: `/credit/${a.caseId}`,
    });
  }

  return NextResponse.json({ ok: true });
}
