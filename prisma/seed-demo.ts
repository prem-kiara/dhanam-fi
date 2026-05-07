// Demo seed — creates a small set of sample users + cases in different states,
// so a fresh deploy isn't an empty app. Idempotent: skips entirely if any case
// already exists.
//
//   npm run seed:demo

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const existingCases = await prisma.case.count();
  if (existingCases > 0) {
    console.log(`Skipping demo seed — ${existingCases} case(s) already exist.`);
    return;
  }

  const branch = await prisma.branch.findFirst();
  if (!branch) throw new Error('No branch found. Run `npm run seed` first.');

  const lap = await prisma.loanProduct.findUnique({ where: { code: 'LAP' } });
  if (!lap) throw new Error('No LAP product found. Run `npm run seed` first.');

  const ctSal = await prisma.customerType.findUnique({ where: { code: 'SALARIED' } });
  const ctSE  = await prisma.customerType.findUnique({ where: { code: 'SELF_EMP' } });
  const ctCorp= await prisma.customerType.findUnique({ where: { code: 'CORP' } });

  // Create a small team if not present
  console.log('Creating demo users…');
  const hash = await bcrypt.hash('demo@123', 10);
  const mkUser = async (u: { username: string; email: string; fullName: string; role: string }) => {
    return prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: hash, mustChangePassword: false, isActive: true },
    });
  };

  const bm  = await mkUser({ username: 'bm.hsr',  email: 'bm@demo.dhanam.local',  fullName: 'Branch Manager (Demo)', role: 'BRANCH_MANAGER' });
  const cm  = await mkUser({ username: 'cm.demo', email: 'cm@demo.dhanam.local',  fullName: 'Credit Manager (Demo)', role: 'CREDIT_MANAGER' });
  const fo1 = await mkUser({ username: 'fo.1',    email: 'fo1@demo.dhanam.local', fullName: 'Field Officer 1 (Demo)', role: 'FIELD_OFFICER' });
  const fo2 = await mkUser({ username: 'fo.2',    email: 'fo2@demo.dhanam.local', fullName: 'Field Officer 2 (Demo)', role: 'FIELD_OFFICER' });
  const ops = await mkUser({ username: 'ops.1',   email: 'ops@demo.dhanam.local', fullName: 'Operations (Demo)', role: 'OPERATIONS' });
  const mgmt= await mkUser({ username: 'mgmt.1',  email: 'mgmt@demo.dhanam.local',fullName: 'Management (Demo)', role: 'MANAGEMENT' });

  // Map BM, FO, Ops to the seed branch
  for (const u of [bm, fo1, fo2, ops]) {
    await prisma.branchUser.upsert({
      where: { branchId_userId: { branchId: branch.id, userId: u.id } },
      update: {}, create: { branchId: branch.id, userId: u.id, isPrimary: true },
    });
  }
  console.log(`Demo users created (password for all: demo@123)`);

  // Helper: case factory
  let caseSeq = 1;
  const mkCase = async (over: Partial<{
    customerTypeId: string; productId: string; status: string;
    applicantName: string; loanAmount: number; tenure: number;
    propertyType: string; propertyCity: string;
  }>) => {
    const seq = String(caseSeq++).padStart(4, '0');
    return prisma.case.create({
      data: {
        caseNumber: `DH-DEMO-${seq}`,
        status: over.status ?? 'DRAFT',
        branchId: branch.id,
        customerTypeId: over.customerTypeId!,
        productId: over.productId ?? lap.id,
        applicantName: over.applicantName ?? 'Demo Applicant',
        applicantPhone: '+91-9000000001',
        applicantEmail: 'applicant@example.com',
        applicantPan: 'ABCDE1234F',
        applicantOccupation: 'Software Engineer',
        loanAmount: over.loanAmount ?? 2500000,
        tenureMonths: over.tenure ?? 120,
        loanPurpose: 'Home renovation',
        propertyType: over.propertyType ?? 'RESIDENTIAL',
        propertyAddress: '12, MG Road, Hosur',
        propertyCity: over.propertyCity ?? 'Hosur',
        propertyState: 'Tamil Nadu',
        propertyPincode: '635109',
        documentFolderPath: `${over.applicantName ?? 'Demo Applicant'} - ${branch.code}`,
        createdById: bm.id,
      },
    });
  };

  // 1. DRAFT — just created
  console.log('Creating cases…');
  await mkCase({
    customerTypeId: ctSal!.id,
    applicantName: 'Ravi Kumar',
    loanAmount: 1500000, tenure: 84,
  });

  // 2. ASSIGNED — FI assigned to FO1
  const tplSal = await prisma.questionnaireTemplate.findUnique({ where: { code: 'LAP_FI_SALARIED_V1' } });
  const c2 = await mkCase({
    customerTypeId: ctSal!.id, status: 'ASSIGNED',
    applicantName: 'Anitha Suresh',
    loanAmount: 2200000, tenure: 120,
  });
  await prisma.fIAssignment.create({
    data: { caseId: c2.id, templateId: tplSal!.id, fieldOfficerId: fo1.id, status: 'ASSIGNED' },
  });
  await prisma.caseTimelineEvent.create({
    data: { caseId: c2.id, eventType: 'FI_ASSIGNED', message: 'FI assigned to Field Officer 1 (Demo)', actorId: bm.id },
  });

  // 3. FI_IN_PROGRESS — FO1 has answered some questions
  const tplSE = await prisma.questionnaireTemplate.findUnique({ where: { code: 'LAP_FI_SELF_EMP_V1' } });
  const c3 = await mkCase({
    customerTypeId: ctSE!.id, status: 'FI_IN_PROGRESS',
    applicantName: 'Mahesh Chandran',
    loanAmount: 4500000, tenure: 144,
  });
  const a3 = await prisma.fIAssignment.create({
    data: { caseId: c3.id, templateId: tplSE!.id, fieldOfficerId: fo2.id, status: 'IN_PROGRESS', startedAt: new Date() },
  });
  // Pre-fill a few responses
  const someQs = await prisma.question.findMany({
    where: { section: { template: { id: tplSE!.id } } }, take: 5, orderBy: { orderIndex: 'asc' },
  });
  for (const q of someQs) {
    await prisma.fIResponse.create({
      data: { assignmentId: a3.id, questionId: q.id, valueText: 'YES', scoreContrib: 5 },
    });
  }
  await prisma.caseTimelineEvent.create({
    data: { caseId: c3.id, eventType: 'FI_IN_PROGRESS', message: 'FI started by FO2 (Demo)', actorId: fo2.id },
  });

  // 4. FI_SUBMITTED — ready for credit review
  const c4 = await mkCase({
    customerTypeId: ctSal!.id, status: 'FI_SUBMITTED',
    applicantName: 'Priya Venkatesh',
    loanAmount: 3000000, tenure: 120,
  });
  const a4 = await prisma.fIAssignment.create({
    data: { caseId: c4.id, templateId: tplSal!.id, fieldOfficerId: fo1.id, status: 'SUBMITTED', startedAt: new Date(Date.now() - 86400_000), submittedAt: new Date() },
  });
  // Pre-fill the FI outcome as POSITIVE
  const outcomeQ = await prisma.question.findFirst({
    where: { code: 'FI_OUTCOME', section: { template: { id: tplSal!.id } } },
  });
  if (outcomeQ) {
    await prisma.fIResponse.create({
      data: { assignmentId: a4.id, questionId: outcomeQ.id, valueText: 'POSITIVE', scoreContrib: 20 },
    });
  }
  // Compute a sample risk score
  await prisma.riskScore.create({
    data: { caseId: c4.id, totalScore: 82, band: 'LOW',
      breakdown: JSON.stringify([{ qCode: 'FI_OUTCOME', score: 20 }]),
      redFlags: JSON.stringify([]),
    },
  });
  await prisma.caseTimelineEvent.create({
    data: { caseId: c4.id, eventType: 'FI_SUBMITTED', message: 'FI submitted by FO1 (Demo)', actorId: fo1.id },
  });

  // 5. UNDER_CREDIT_REVIEW — credit analysis started
  const c5 = await mkCase({
    customerTypeId: ctSE!.id, status: 'UNDER_CREDIT_REVIEW',
    applicantName: 'Suresh Murthy',
    loanAmount: 5500000, tenure: 144,
  });
  await prisma.fIAssignment.create({
    data: { caseId: c5.id, templateId: tplSE!.id, fieldOfficerId: fo2.id, status: 'SUBMITTED', startedAt: new Date(Date.now() - 172800_000), submittedAt: new Date(Date.now() - 86400_000) },
  });
  await prisma.creditAnalysis.create({
    data: {
      caseId: c5.id,
      monthlyIncome: 110000, coAppMonthlyIncome: 35000, combinedIncome: 145000,
      totalEmiObligations: 28000, proposedEmi: 51000,
      foirCurrent: 19.31, foirAfter: 54.48, foirStatus: 'PASS',
      crifScore: 742, activeLoans: 2, activeNpas: 0,
      inquiries24mo: 3, newAccounts6mo: 1, bouncesCount: 0,
      propertyValuation: 8500000, occupancyType: 'SELF_OCCUPIED',
      propertyCondition: 'GOOD', accessRoad: 'GT_30_FT', areaClass: 'GOOD',
      liquidityRating: 'HIGH', legalRisk: 'LOW',
      manualRemarks: 'Strong banking history; FOIR within policy.',
      recommendation: 'SANCTION', recommendedAmount: 5500000, recommendedRate: 12.25,
      createdById: cm.id,
    },
  });
  await prisma.riskScore.create({
    data: { caseId: c5.id, totalScore: 76, band: 'MEDIUM',
      breakdown: JSON.stringify([]), redFlags: JSON.stringify([]) },
  });
  await prisma.caseTimelineEvent.create({
    data: { caseId: c5.id, eventType: 'CREDIT_ANALYSIS_SAVED', message: 'Credit analysis saved by Credit Manager (Demo)', actorId: cm.id },
  });

  // 6. APPROVED — full lifecycle done
  const c6 = await mkCase({
    customerTypeId: ctCorp!.id, status: 'APPROVED',
    applicantName: 'Sunrise Logistics LLP',
    loanAmount: 8500000, tenure: 120,
    propertyType: 'COMMERCIAL', propertyCity: 'Hosur',
  });
  await prisma.creditAnalysis.create({
    data: {
      caseId: c6.id,
      monthlyIncome: 380000, coAppMonthlyIncome: 0, combinedIncome: 380000,
      totalEmiObligations: 95000, proposedEmi: 110000,
      foirCurrent: 25.0, foirAfter: 53.95, foirStatus: 'PASS',
      crifScore: 768, activeLoans: 3, activeNpas: 0,
      inquiries24mo: 4, newAccounts6mo: 0, bouncesCount: 0,
      recommendation: 'SANCTION', recommendedAmount: 8500000, recommendedRate: 11.75,
      createdById: cm.id,
    },
  });
  await prisma.creditReport.create({
    data: {
      caseId: c6.id, provider: 'MANUAL_PASTE', inputPack: '(demo input pack)',
      page1Summary: 'Sunrise Logistics LLP applies for ₹85L LAP against commercial collateral.',
      page6Decision: 'Recommended: SANCTION ₹85,00,000 @ 11.75% p.a., tenure 120 months.',
      finalDecision: 'SANCTION', finalAmount: 8500000, finalRate: 11.75,
      justification: 'Strong banking history; FOIR comfortable; collateral commercially marketable.',
      generatedById: cm.id,
    },
  });
  await prisma.approvalAction.create({
    data: { caseId: c6.id, step: 'CREDIT_MGR', action: 'APPROVE', comments: 'All thresholds met.', actorId: cm.id },
  });
  await prisma.caseTimelineEvent.create({
    data: { caseId: c6.id, eventType: 'DECISION', message: 'SANCTION ₹85,00,000 @ 11.75% by Credit Manager (Demo)', actorId: cm.id },
  });

  // 7. REJECTED — case rejected
  const c7 = await mkCase({
    customerTypeId: ctSE!.id, status: 'REJECTED',
    applicantName: 'Ramesh Babu',
    loanAmount: 4500000, tenure: 120,
  });
  await prisma.creditAnalysis.create({
    data: {
      caseId: c7.id,
      monthlyIncome: 45000, totalEmiObligations: 38000, proposedEmi: 52000,
      foirCurrent: 84.4, foirAfter: 200.0, foirStatus: 'FAIL',
      crifScore: 612, activeLoans: 5, activeNpas: 1,
      bouncesCount: 4,
      manualRemarks: 'FOIR exceeds policy. Active NPA. Multiple bounces.',
      recommendation: 'REJECT', createdById: cm.id,
    },
  });
  await prisma.creditReport.create({
    data: {
      caseId: c7.id, provider: 'MANUAL_PASTE', inputPack: '(demo input pack)',
      finalDecision: 'REJECT',
      justification: 'FOIR breach + active NPA + bounces — high-risk profile.',
      generatedById: cm.id,
    },
  });
  await prisma.approvalAction.create({
    data: { caseId: c7.id, step: 'CREDIT_MGR', action: 'REJECT', comments: 'Multiple policy breaches.', actorId: cm.id },
  });

  console.log(`✓ Created 7 demo cases (DRAFT, ASSIGNED, FI_IN_PROGRESS, FI_SUBMITTED, UNDER_CREDIT_REVIEW, APPROVED, REJECTED)`);
  console.log('Demo logins (password = demo@123):');
  console.log('  bm.hsr   / Branch Manager');
  console.log('  cm.demo  / Credit Manager');
  console.log('  fo.1     / Field Officer');
  console.log('  fo.2     / Field Officer');
  console.log('  ops.1    / Operations');
  console.log('  mgmt.1   / Management');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
