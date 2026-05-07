import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';
import { writeAudit } from '@/lib/audit';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session || !can(session.user.role, 'MANAGE_QUESTIONNAIRES'))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await req.json();
  const t = await prisma.questionnaireTemplate.update({
    where: { id: params.id },
    data: {
      ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
      ...(body.name ? { name: body.name } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
    },
  });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'QNAIRE_UPDATE', entity: 'QuestionnaireTemplate', entityId: t.id,
    message: `Updated template (active=${t.isActive})`,
  });
  return NextResponse.json({ ok: true });
}
