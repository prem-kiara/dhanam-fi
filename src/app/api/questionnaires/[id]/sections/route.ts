import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session || !can(session.user.role, 'MANAGE_QUESTIONNAIRES'))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await req.json();
  const last = await prisma.questionnaireSection.findFirst({
    where: { templateId: params.id }, orderBy: { orderIndex: 'desc' },
  });
  const s = await prisma.questionnaireSection.create({
    data: {
      templateId: params.id,
      code: body.code || `SEC_${Date.now().toString(36)}`,
      name: body.name || 'New section',
      orderIndex: (last?.orderIndex ?? -1) + 1,
    },
  });
  return NextResponse.json({ id: s.id });
}
