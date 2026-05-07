import { prisma } from '@/lib/db';

export type AuditEntry = {
  actorId?: string | null;
  actorRole?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  message: string;
  meta?: Record<string, unknown> | null;
};

export async function writeAudit(entry: AuditEntry) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? undefined,
        actorRole: entry.actorRole ?? undefined,
        ip: entry.ip ?? undefined,
        userAgent: entry.userAgent ?? undefined,
        action: entry.action,
        entity: entry.entity ?? undefined,
        entityId: entry.entityId ?? undefined,
        message: entry.message,
        meta: entry.meta ? JSON.stringify(entry.meta) : undefined,
      },
    });
  } catch (e) {
    // Audit must never crash the request — log to stderr and move on.
    console.error('[audit] write failed', e);
  }
}
