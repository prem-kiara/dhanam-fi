import { prisma } from '@/lib/db';

export const CASE_STATUSES = [
  'DRAFT', 'ASSIGNED', 'FI_IN_PROGRESS', 'FI_SUBMITTED',
  'UNDER_CREDIT_REVIEW', 'APPROVED', 'REJECTED',
  'CONDITIONAL_APPROVAL', 'DISBURSED', 'CLOSED',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export async function userBranchScope(userId: string, role: string) {
  if (['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'].includes(role)) return null; // no scope
  const links = await prisma.branchUser.findMany({
    where: { userId }, select: { branchId: true },
  });
  return links.map((l) => l.branchId);
}

export function buildSharePointFolderName(customerName: string, branchCode: string) {
  const safe = customerName.replace(/[\/\\:*?"<>|]/g, '').trim();
  return `${safe} - ${branchCode}`;
}

export async function recordTimeline(caseId: string, eventType: string, message: string, actorId?: string, meta?: Record<string, unknown>) {
  await prisma.caseTimelineEvent.create({
    data: { caseId, eventType, message, actorId: actorId ?? undefined, meta: meta ? JSON.stringify(meta) as any : undefined },
  });
}
