import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { readStoredFile } from '@/lib/storage';
import { prisma } from '@/lib/db';

// Serve a stored file. Auth required. Verifies the requested path is referenced
// by SOMETHING in our DB (Document or Photo) — prevents arbitrary directory probing.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  const url = new URL(req.url);
  const path = url.searchParams.get('p');
  if (!path) return NextResponse.json({ error: 'Missing path' }, { status: 400 });

  // Path must be referenced by a Document or Photo row owned by something the user can see.
  const [doc, photo] = await Promise.all([
    prisma.document.findFirst({ where: { storagePath: path }, include: { case: { include: { branch: true } } } }),
    prisma.photo.findFirst({ where: { storagePath: path }, include: { assignment: { include: { case: { include: { branch: true } } } } } }),
  ]);
  if (!doc && !photo) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Branch-scope check: non-admin users only see files in their branches.
  const role = session.user.role;
  const isPrivileged = ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'].includes(role);
  if (!isPrivileged) {
    const caseBranchId = doc?.case?.branchId ?? photo?.assignment?.case?.branchId;
    const myBranches = (await prisma.branchUser.findMany({ where: { userId: session.user.id }, select: { branchId: true } })).map(b => b.branchId);
    if (!caseBranchId || !myBranches.includes(caseBranchId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  try {
    const { bytes } = await readStoredFile(path);
    const fileName = doc?.fileName ?? photo?.fileName ?? 'file';
    const mimeType = doc?.mimeType ?? photo?.mimeType ?? 'application/octet-stream';
    // Buffer works at runtime in Next; the BodyInit lib type just doesn't list it.
    return new NextResponse(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        'content-type': mimeType,
        'content-disposition': `inline; filename="${fileName.replace(/"/g, '')}"`,
        'cache-control': 'private, max-age=300',
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Read failed' }, { status: 500 });
  }
}
