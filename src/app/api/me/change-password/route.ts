import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { hashPassword, verifyPassword } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { writeAudit } from '@/lib/audit';
import { z } from 'zod';

const Body = z.object({
  current: z.string().min(1),
  next: z.string().min(8),
});

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  const ok = await verifyPassword(parsed.data.current, user.passwordHash);
  if (!ok) return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });

  const newHash = await hashPassword(parsed.data.next);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newHash, mustChangePassword: false },
  });

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: 'PWD_CHANGE_SELF',
    entity: 'User',
    entityId: user.id,
    message: `${user.fullName} changed their own password`,
  });

  return NextResponse.json({ ok: true });
}
