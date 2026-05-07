import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const s = await getSession(); if (!s || !can(s.user.role, 'MANAGE_QUESTIONNAIRES')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await req.json();
  const last = await prisma.question.findFirst({ where: { sectionId: params.id }, orderBy: { orderIndex: 'desc' } });
  const q = await prisma.question.create({
    data: {
      sectionId: params.id,
      code: body.code || `Q${Date.now().toString(36)}`,
      text: body.text || 'New question',
      fieldType: body.fieldType || 'TEXT',
      orderIndex: (last?.orderIndex ?? -1) + 1,
    },
  });
  return NextResponse.json({ id: q.id });
}
