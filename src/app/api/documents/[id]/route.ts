import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { writeAudit } from '@/lib/audit';

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  const doc = await prisma.document.findUnique({ where: { id: params.id }, include: { case: true } });
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const role = session.user.role;
  // Only Admin/Super or the original uploader can delete
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
  if (!isAdmin && doc.uploadedById !== session.user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  await prisma.document.delete({ where: { id: doc.id } });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'DOC_DELETE', entity: 'Document', entityId: doc.id,
    message: `Deleted ${doc.fileName} from case ${doc.case.caseNumber}`,
  });
  return NextResponse.json({ ok: true });
}
