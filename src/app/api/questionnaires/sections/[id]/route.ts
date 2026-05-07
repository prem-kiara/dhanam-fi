import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const s = await getSession(); if (!s || !can(s.user.role, 'MANAGE_QUESTIONNAIRES')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await req.json();
  await prisma.questionnaireSection.update({
    where: { id: params.id },
    data: {
      ...(body.name ? { name: body.name } : {}),
      ...(body.code ? { code: body.code } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.showWhen !== undefined ? { showWhen: body.showWhen } : {}),
    },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const s = await getSession(); if (!s || !can(s.user.role, 'MANAGE_QUESTIONNAIRES')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  await prisma.questionnaireSection.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
