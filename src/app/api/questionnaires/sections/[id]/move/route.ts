import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const s = await getSession(); if (!s || !can(s.user.role, 'MANAGE_QUESTIONNAIRES')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { dir } = await req.json();
  const cur = await prisma.questionnaireSection.findUnique({ where: { id: params.id } });
  if (!cur) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const sibling = await prisma.questionnaireSection.findFirst({
    where: {
      templateId: cur.templateId,
      orderIndex: dir === 1 ? { gt: cur.orderIndex } : { lt: cur.orderIndex },
    },
    orderBy: { orderIndex: dir === 1 ? 'asc' : 'desc' },
  });
  if (!sibling) return NextResponse.json({ ok: true });
  await prisma.$transaction([
    prisma.questionnaireSection.update({ where: { id: cur.id }, data: { orderIndex: sibling.orderIndex } }),
    prisma.questionnaireSection.update({ where: { id: sibling.id }, data: { orderIndex: cur.orderIndex } }),
  ]);
  return NextResponse.json({ ok: true });
}
