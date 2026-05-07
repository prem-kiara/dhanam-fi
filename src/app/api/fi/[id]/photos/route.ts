import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { saveDocument, publicUrlFor } from '@/lib/storage';
import { buildSharePointFolderName } from '@/lib/cases';
import { writeAudit } from '@/lib/audit';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per photo

// POST a photo file for an FI assignment.
// Body: multipart with `file`, `category` (e.g. PROP_FRONT, APPLICANT, BUSINESS),
//       and optional `questionCode`, `latitude`, `longitude`.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const a = await prisma.fIAssignment.findUnique({
    where: { id: params.id },
    include: { case: { include: { branch: true } } },
  });
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // FOs can only upload to their own assignment; admins/managers may also upload.
  if (session.user.role === 'FIELD_OFFICER' && a.fieldOfficerId !== session.user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (a.status === 'SUBMITTED' && session.user.role === 'FIELD_OFFICER') {
    return NextResponse.json({ error: 'FI already submitted — cannot add photos' }, { status: 400 });
  }

  const form = await req.formData();
  const file = form.get('file') as File | null;
  if (!file) return NextResponse.json({ error: 'file required' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: `Max ${MAX_BYTES/(1024*1024)} MB per photo` }, { status: 413 });

  const category = String(form.get('category') || 'OTHER');
  const questionCode = (form.get('questionCode') ? String(form.get('questionCode')) : null);
  const lat = form.get('latitude') ? Number(form.get('latitude')) : null;
  const lng = form.get('longitude') ? Number(form.get('longitude')) : null;

  const folder = a.case.documentFolderPath || buildSharePointFolderName(a.case.applicantName, a.case.branch?.code || 'NA');
  const bytes = Buffer.from(await file.arrayBuffer());
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `FI-${a.id.slice(-6)}-${category}-${stamp}-${file.name}`;

  const saved = await saveDocument({
    caseFolder: `${folder}/FI-photos`,
    fileName,
    contentType: file.type || 'image/jpeg',
    bytes,
  });

  const photo = await prisma.photo.create({
    data: {
      assignmentId: a.id,
      category,
      storageProvider: saved.provider,
      storagePath: saved.storagePath,
      url: saved.url ?? publicUrlFor(saved.storagePath),
      fileName,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: bytes.length,
      takenAt: new Date(),
      latitude: lat ?? undefined,
      longitude: lng ?? undefined,
      watermarkText: `${a.case.caseNumber} · ${a.case.applicantName}`,
    },
  });

  // If a questionCode was provided, append photo id to that response's photoIds list
  if (questionCode) {
    const q = await prisma.question.findFirst({
      where: { code: questionCode, section: { template: { fiAssignments: { some: { id: a.id } } } } },
    });
    if (q) {
      const existing = await prisma.fIResponse.findUnique({
        where: { assignmentId_questionId: { assignmentId: a.id, questionId: q.id } },
      });
      const ids = existing?.photoIds ? safeJSON<string[]>(existing.photoIds, []) : [];
      ids.push(photo.id);
      await prisma.fIResponse.upsert({
        where: { assignmentId_questionId: { assignmentId: a.id, questionId: q.id } },
        create: {
          assignmentId: a.id, questionId: q.id,
          valueText: photo.url, // store URL as the value for IMAGE questions
          photoIds: JSON.stringify(ids),
        },
        update: { valueText: photo.url, photoIds: JSON.stringify(ids) },
      });
    }
  }

  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'FI_PHOTO_UPLOAD', entity: 'Photo', entityId: photo.id,
    message: `${category} photo for FI ${a.id.slice(-6)} (${a.case.caseNumber})`,
  });

  return NextResponse.json({ ok: true, id: photo.id, url: photo.url, fileName });
}

function safeJSON<T>(s: string | null | undefined, fb: T): T {
  if (!s) return fb;
  try { return JSON.parse(s) as T; } catch { return fb; }
}
