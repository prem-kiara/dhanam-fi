import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { StatusPill } from '@/components/ui/status-pill';
import { CASE_STATUS_LABELS, STATUS_TONE, formatINR } from '@/lib/utils';
import { Download, ExternalLink, ArrowRight } from 'lucide-react';
import { buildSharePointFolderName } from '@/lib/cases';

export default async function FIPackPage({ params }: { params: { caseId: string } }) {
  await requireCapability('GENERATE_CREDIT_REPORT');
  const c = await prisma.case.findUnique({
    where: { id: params.caseId },
    include: {
      branch: true, product: true, customerType: true,
      creditAnalysis: true, riskScore: true,
      fiAssignments: {
        include: {
          template: { select: { code: true, name: true, _count: { select: { sections: true } } } },
          fieldOfficer: true,
          _count: { select: { responses: true } },
        },
      },
    },
  });
  if (!c) notFound();

  const folderName = c.documentFolderPath || buildSharePointFolderName(c.applicantName, c.branch?.code ?? 'NA');
  const fiSubmitted = c.fiAssignments.some((a) => a.status === 'SUBMITTED');
  const totalQs = c.fiAssignments.reduce((n, a) => n + (a.template._count.sections > 0 ? 0 : 0), 0);
  const totalResponses = c.fiAssignments.reduce((n, a) => n + a._count.responses, 0);

  return (
    <>
      <PageHeader
        title={`FI Pack · ${c.applicantName}`}
        description={`${c.caseNumber} · ${c.branch?.code} · ${c.product?.code}`}
        actions={<StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status]}</StatusPill>}
      />

      {/* Hero: download button */}
      <div className="card mb-4">
        <div className="card-pad bg-brand text-white rounded-t-lg flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-white/70">Download for SharePoint</div>
            <h2 className="text-xl font-semibold mt-1">FI Pack (.docx)</h2>
            <p className="text-sm text-white/80 mt-1">
              A polished Word document with every FI questionnaire response, applicant data, FOIR &amp; CRIF observations,
              risk score and red flags — formatted for the credit-analysis skill in Claude / Cowork to consume.
            </p>
          </div>
          <a href={`/api/cases/${c.id}/fi-pack`} className="btn btn-gold whitespace-nowrap">
            <Download size={16} className="mr-2" /> Download FI Pack
          </a>
        </div>
      </div>

      {/* Status summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <div className="card card-pad">
          <div className="label-sm">Field Inspections</div>
          <div className="text-xl font-semibold mt-1">{c.fiAssignments.length}</div>
          <div className="text-xs text-slate-500 mt-1">{fiSubmitted ? 'At least one submitted' : 'None submitted yet'}</div>
        </div>
        <div className="card card-pad">
          <div className="label-sm">Risk Band</div>
          <div className="text-xl font-semibold mt-1">{c.riskScore?.band ?? '—'}</div>
          {c.riskScore && <div className="text-xs text-slate-500 mt-1">Score {c.riskScore.totalScore.toFixed(1)} / 100</div>}
        </div>
        <div className="card card-pad">
          <div className="label-sm">Credit Analysis</div>
          <div className="text-xl font-semibold mt-1">
            {c.creditAnalysis?.foirAfter != null ? `FOIR ${c.creditAnalysis.foirAfter.toFixed(1)}%` : 'Pending'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Loan {formatINR(c.loanAmount)}</div>
        </div>
      </div>

      {/* Workflow */}
      <div className="card mb-4">
        <div className="card-pad border-b border-border font-semibold">Next Steps — manual handoff to credit-analysis skill</div>
        <div className="card-pad">
          <ol className="space-y-3 text-sm">
            <Step n={1} title="Download the FI Pack">
              Click <strong>Download FI Pack</strong> above. You&apos;ll get a Word document named:
              <br />
              <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">FI Pack - {c.applicantName} - {c.branch?.code} - {c.caseNumber}.docx</code>
            </Step>
            <Step n={2} title="Open SharePoint and find the customer folder">
              Open <strong>Dhanam Legal Repository → Documents → Credit</strong> and look for the folder named:
              <br />
              <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{folderName}</code>
              <br />
              <span className="text-slate-500">If the folder doesn&apos;t exist yet, create it. Make sure CRIF report and bank statements are in there.</span>
            </Step>
            <Step n={3} title="Drop the FI Pack into that folder">
              Just drag-and-drop. The skill will pick it up alongside the CRIF and bank statements next time it&apos;s run.
            </Step>
            <Step n={4} title="Run the credit-analysis skill in Claude.ai or Cowork">
              Open Claude.ai (or the Cowork desktop app) → trigger the <code>credit-analysis</code> skill →
              ask it to analyse this customer. The skill will read the FI Pack + CRIF + bank statements and produce
              the 5-section credit assessment report.
            </Step>
          </ol>

          <div className="mt-5 border-t border-border pt-4 text-xs text-slate-500">
            <strong>Why manual?</strong> The credit-analysis skill already lives in your Claude/Cowork workspace
            and works against your SharePoint repository. This app focuses on capturing structured FI data; the
            skill handles synthesis across CRIF, bank statements, and the FI Pack to produce the final report.
          </div>
        </div>
      </div>

      {/* What's in the FI Pack — preview / contents */}
      <div className="card">
        <div className="card-pad border-b border-border font-semibold">What&apos;s inside the FI Pack</div>
        <div className="card-pad text-sm text-slate-700">
          <ul className="space-y-1 list-disc list-inside">
            <li>Case basics — number, branch, product, customer type, loan amount, tenure</li>
            <li>Applicant + Co-applicant details (name, PAN, DOB, occupation, contact)</li>
            <li>Loan requirement &amp; property details (type, address, valuation context)</li>
            <li>FI risk score, band, and any triggered red flags</li>
            <li>Every FI questionnaire response, organised section-by-section in tables (question + answer)</li>
            <li>Credit Manager&apos;s FOIR calculation, CRIF observations, property/collateral analysis</li>
            <li>Credit Manager&apos;s recommendation (sanction / conditional / reject + amount + rate)</li>
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Photos and uploaded customer documents (Aadhaar, PAN, etc.) are <strong>not</strong> embedded in the pack —
            those stay in the app. The skill reads the customer&apos;s original CRIF and bank statements directly from SharePoint.
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
        <Link href={`/cases/${c.id}`} className="text-brand hover:underline inline-flex items-center gap-1">
          ← Back to case <ExternalLink size={12} />
        </Link>
        <span>·</span>
        <Link href={`/credit/${c.id}`} className="text-brand hover:underline inline-flex items-center gap-1">
          Open credit analysis <ArrowRight size={12} />
        </Link>
      </div>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="shrink-0 inline-grid place-items-center h-7 w-7 rounded-full bg-brand text-white text-xs font-bold">{n}</span>
      <div>
        <div className="font-medium">{title}</div>
        <div className="text-slate-600 mt-0.5">{children}</div>
      </div>
    </li>
  );
}
