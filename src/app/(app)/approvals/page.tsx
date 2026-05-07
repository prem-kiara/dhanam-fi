import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import Link from 'next/link';
import { CASE_STATUS_LABELS, STATUS_TONE, formatINR } from '@/lib/utils';
import { userBranchScope } from '@/lib/cases';
import { writeAudit } from '@/lib/audit';
import { recordTimeline } from '@/lib/cases';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';
import { can } from '@/lib/rbac';

async function decide(formData: FormData) {
  'use server';
  const session = await requireSession();
  const caseId = String(formData.get('caseId'));
  const action = String(formData.get('action')); // APPROVE | REJECT | CONDITIONAL
  const comments = String(formData.get('comments') || '');
  const c = await prisma.case.findUnique({ where: { id: caseId } });
  if (!c) return;

  const step =
    can(session.user.role, 'APPROVE_SENIOR_LEVEL') ? 'SENIOR_CREDIT' :
    can(session.user.role, 'APPROVE_CREDIT_LEVEL') ? 'CREDIT_MGR' :
    can(session.user.role, 'APPROVE_BRANCH_LEVEL') ? 'BRANCH_MGR' : null;
  if (!step) return;

  await prisma.approvalAction.create({
    data: { caseId, step, action, comments, actorId: session.user.id },
  });
  const newStatus =
    action === 'APPROVE' ? 'APPROVED' :
    action === 'REJECT' ? 'REJECTED' :
    'CONDITIONAL_APPROVAL';
  await prisma.case.update({ where: { id: caseId }, data: { status: newStatus, decidedAt: new Date() } });
  await recordTimeline(caseId, 'APPROVAL', `${step} ${action} by ${session.user.name}`, session.user.id);
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: `APPROVAL_${action}`, entity: 'Case', entityId: caseId,
    message: `${step} ${action}: ${comments?.slice(0, 80)}`,
  });
  redirect('/approvals');
}

export default async function ApprovalsPage() {
  const session = await requireSession();
  const branchIds = await userBranchScope(session.user.id, session.user.role);
  const where: any = { status: { in: ['UNDER_CREDIT_REVIEW'] } };
  if (branchIds) where.branchId = { in: branchIds };
  const cases = await prisma.case.findMany({
    where,
    include: { branch: true, product: true, creditReport: true, creditAnalysis: true, riskScore: true },
    orderBy: { updatedAt: 'desc' },
  });
  return (
    <>
      <PageHeader title="Approvals" description="Cases awaiting your approval action." />
      <div className="space-y-3">
        {cases.length === 0 && <div className="card card-pad text-slate-500">No pending approvals.</div>}
        {cases.map(c => (
          <div key={c.id} className="card card-pad">
            <div className="flex flex-wrap items-start gap-3 justify-between">
              <div>
                <div className="font-semibold">{c.applicantName} · <Link href={`/cases/${c.id}`} className="text-brand hover:underline">{c.caseNumber}</Link></div>
                <div className="text-xs text-slate-500 mt-1">{c.branch?.code} · {c.product?.code} · {formatINR(c.loanAmount)} / {c.tenureMonths}mo</div>
                <div className="flex gap-2 mt-2">
                  <StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status]}</StatusPill>
                  {c.riskScore && <StatusPill tone={c.riskScore.band === 'LOW' ? 'success' : c.riskScore.band === 'HIGH' ? 'danger' : 'warning'}>Risk {c.riskScore.band}</StatusPill>}
                  {c.creditAnalysis?.foirAfter != null && <StatusPill tone={(c.creditAnalysis.foirStatus === 'PASS') ? 'success' : 'danger'}>FOIR {c.creditAnalysis.foirAfter.toFixed(1)}%</StatusPill>}
                  {c.creditReport?.finalDecision && <StatusPill tone="info">{c.creditReport.finalDecision}</StatusPill>}
                </div>
              </div>
              <form action={decide} className="flex flex-col sm:flex-row gap-2 items-end">
                <input type="hidden" name="caseId" value={c.id} />
                <input className="field min-w-[200px]" name="comments" placeholder="Comments (optional)" />
                <select className="field" name="action" defaultValue="APPROVE">
                  <option value="APPROVE">Approve</option>
                  <option value="CONDITIONAL">Conditional</option>
                  <option value="REJECT">Reject</option>
                </select>
                <SubmitButton>Submit decision</SubmitButton>
              </form>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
