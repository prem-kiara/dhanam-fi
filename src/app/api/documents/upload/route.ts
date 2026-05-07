import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { saveDocument, publicUrlFor } from '@/lib/storage';
import { writeAudit } from '@/lib/audit';
import { recordTimeline, buildSharePointFolderName } from '@/lib/cases';

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const form = await req.formData();
  const caseId = String(form.get('caseId') || '');
  const category = String(form.get('category') || 'OTHER');
  const label = String(form.get('label') || '') || null;
  const file = form.get('file') as File | null;
  if (!caseId || !file) return NextResponse.json({ error: 'caseId and file are required' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: `File exceeds ${MAX_BYTES / (1024*1024)} MB limit` }, { status: 413 });

  const c = await prisma.case.findUnique({ where: { id: caseId }, include: { branch: true } });
  if (!c) return NextResponse.json({ error: 'Case not found' }, { status: 404 });

  // Branch-scope: non-admins must own the case branch
  const role = session.user.role;
  if (!['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'].includes(role)) {
    const myBranches = (await prisma.branchUser.findMany({ where: { userId: session.user.id }, select: { branchId: true } })).map(b => b.branchId);
    if (!myBranches.includes(c.branchId)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const folder = c.documentFolderPath || buildSharePointFolderName(c.applicantName, c.branch?.code || 'NA');
  const bytes = Buffer.from(await file.arrayBuffer());

  const saved = await saveDocument({
    caseFolder: folder,
    fileName: file.name,
    contentType: file.type || 'application/octet-stream',
    bytes,
  });

  const doc = await prisma.document.create({
    data: {
      caseId, category, label,
      storageProvider: saved.provider,
      storagePath: saved.storagePath,
      url: saved.url ?? publicUrlFor(saved.storagePath),
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: bytes.length,
      uploadedById: session.user.id,
    },
  });

  await recordTimeline(caseId, 'DOC_UPLOADED', `${category}: ${file.name} uploaded by ${session.user.name}`, session.user.id);
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'DOC_UPLOAD', entity: 'Document', entityId: doc.id,
    message: `Uploaded ${file.name} (${category}) to case ${c.caseNumber}`,
  });

  return NextResponse.json({ ok: true, id: doc.id, url: doc.url });
}
