import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/server';
import { prisma } from '@/lib/db';
import { can } from '@/lib/rbac';
import { writeAudit } from '@/lib/audit';
import { buildFIPackDocx } from '@/lib/fi-pack/builder';

// Generates the FI Pack .docx for a case and returns it as a download.
// Available to users who can perform credit analysis OR view the case.
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const c = await prisma.case.findUnique({
    where: { id: params.id },
    include: {
      branch: true, product: true, customerType: true,
      creditAnalysis: true, riskScore: true,
      fiAssignments: {
        include: {
          template: { include: { sections: { orderBy: { orderIndex: 'asc' }, include: { questions: { orderBy: { orderIndex: 'asc' } } } } } },
          responses: true,
          fieldOfficer: true,
        },
        orderBy: { assignedAt: 'asc' },
      },
    },
  });
  if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Branch-scope check for non-privileged roles
  const role = session.user.role;
  if (!['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'CREDIT_MANAGER'].includes(role)) {
    const myBranches = (await prisma.branchUser.findMany({ where: { userId: session.user.id }, select: { branchId: true } })).map(b => b.branchId);
    if (!myBranches.includes(c.branchId)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const buffer = await buildFIPackDocx({
    legalEntity: process.env.LEGAL_ENTITY || 'Dhanam Investment and Finance Private Limited',
    case: c,
    assignments: c.fiAssignments,
    creditAnalysis: c.creditAnalysis,
    riskScore: c.riskScore,
    generatedAt: new Date(),
    generatedBy: session.user.name || session.user.username || '—',
  });

  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'FI_PACK_DOWNLOAD', entity: 'Case', entityId: c.id,
    message: `Downloaded FI Pack for ${c.caseNumber}`,
  });

  // Filename matches the SharePoint folder convention (Customer Name - BRANCH).docx
  const safeName = (c.applicantName || 'Applicant').replace(/[\/\\:*?"<>|]/g, '');
  const branchCode = c.branch?.code ?? 'NA';
  const fileName = `FI Pack - ${safeName} - ${branchCode} - ${c.caseNumber}.docx`;

  return new NextResponse(buffer as unknown as BodyInit, {
    status: 200,
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'content-disposition': `attachment; filename="${fileName}"`,
      'cache-control': 'no-store',
    },
  });
}
