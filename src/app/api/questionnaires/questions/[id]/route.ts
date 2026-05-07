import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const s = await getSession(); if (!s || !can(s.user.role, 'MANAGE_QUESTIONNAIRES')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const body = await req.json();
  await prisma.question.update({
    where: { id: params.id },
    data: {
      ...(body.code !== undefined ? { code: body.code } : {}),
      ...(body.text !== undefined ? { text: body.text } : {}),
      ...(body.helpText !== undefined ? { helpText: body.helpText } : {}),
      ...(body.fieldType !== undefined ? { fieldType: body.fieldType } : {}),
      ...(body.required !== undefined ? { required: body.required } : {}),
      ...(body.placeholder !== undefined ? { placeholder: body.placeholder } : {}),
      ...(body.defaultVal !== undefined ? { defaultVal: body.defaultVal } : {}),
      ...(body.config !== undefined ? { config: body.config } : {}),
      ...(body.showWhen !== undefined ? { showWhen: body.showWhen } : {}),
      ...(body.weightage !== undefined ? { weightage: body.weightage } : {}),
      ...(body.riskImpact !== undefined ? { riskImpact: body.riskImpact } : {}),
      ...(body.photoRequired !== undefined ? { photoRequired: body.photoRequired } : {}),
      ...(body.geoRequired !== undefined ? { geoRequired: body.geoRequired } : {}),
      ...(body.documentRequired !== undefined ? { documentRequired: body.documentRequired } : {}),
    },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const s = await getSession(); if (!s || !can(s.user.role, 'MANAGE_QUESTIONNAIRES')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  await prisma.question.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
