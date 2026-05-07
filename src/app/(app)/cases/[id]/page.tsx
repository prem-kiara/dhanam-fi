import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { StatusPill } from '@/components/ui/status-pill';
import { CASE_STATUS_LABELS, STATUS_TONE, formatDate, formatDateTime, formatINR } from '@/lib/utils';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { can } from '@/lib/rbac';

export default async function CaseDetailPage({ params }: { params: { id: string } }) {
  const session = await requireSession();
  const c = await prisma.case.findUnique({
    where: { id: params.id },
    include: {
      branch: true, product: true, customerType: true,
      fiAssignments: { include: { fieldOfficer: true, template: true }, orderBy: { assignedAt: 'desc' } },
      documents: { orderBy: { uploadedAt: 'desc' } },
      timeline: { orderBy: { createdAt: 'desc' }, take: 30 },
      riskScore: true, creditAnalysis: true, creditReport: true,
      approvals: { include: { actor: true }, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!c) notFound();

  return (
    <>
      <PageHeader
        title={`${c.caseNumber} · ${c.applicantName}`}
        description={`${c.branch?.code} · ${c.product?.code} · ${c.customerType?.name}`}
        actions={<StatusPill tone={STATUS_TONE[c.status] ?? 'neutral'}>{CASE_STATUS_LABELS[c.status] ?? c.status}</StatusPill>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="card">
            <div className="card-pad border-b border-border font-semibold">Loan Summary</div>
            <div className="card-pad grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <KV label="Amount" value={formatINR(c.loanAmount)} />
              <KV label="Tenure" value={`${c.tenureMonths} months`} />
              <KV label="Purpose" value={c.loanPurpose ?? '—'} />
              <KV label="Property" value={c.propertyType ?? '—'} />
              <KV label="Property Address" value={c.propertyAddress ?? '—'} className="col-span-2" />
              <KV label="City / State" value={`${c.propertyCity ?? '—'} / ${c.propertyState ?? '—'}`} />
              <KV label="Pincode" value={c.propertyPincode ?? '—'} />
            </div>
          </div>

          <div className="card">
            <div className="card-pad border-b border-border font-semibold">Applicant &amp; Co-applicant</div>
            <div className="card-pad grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <div className="font-medium">{c.applicantName}</div>
                <div className="text-slate-600 text-xs">{c.applicantOccupation ?? '—'}</div>
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  <div>📞 {c.applicantPhone ?? '—'}</div>
                  <div>✉️ {c.applicantEmail ?? '—'}</div>
                  <div>PAN: {c.applicantPan ?? '—'}</div>
                  <div>DOB: {c.applicantDob ? formatDate(c.applicantDob) : '—'}</div>
                </div>
              </div>
              <div>
                <div className="font-medium">{c.coApplicantName ?? <span className="text-slate-400">No co-applicant</span>}</div>
                {c.coApplicantName && <>
                  <div className="text-slate-600 text-xs">{c.coApplicantRelation ?? '—'}</div>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <div>📞 {c.coApplicantPhone ?? '—'}</div>
                    <div>PAN: {c.coApplicantPan ?? '—'}</div>
                  </div>
                </>}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-pad border-b border-border font-semibold flex items-center justify-between">
              <span>Field Inspection Assignments</span>
              {can(session.user.role, 'ASSIGN_FI') && (
                <Link href={`/cases/${c.id}/assign-fi`} className="btn btn-primary h-8">Assign FI</Link>
              )}
            </div>
            <div className="card-pad space-y-2 text-sm">
              {c.fiAssignments.length === 0 && <div className="text-slate-500">No FI assignments yet.</div>}
              {c.fiAssignments.map((a) => (
                <div key={a.id} className="flex items-center justify-between border border-border rounded-md p-3">
                  <div>
                    <div className="font-medium">{a.template.name}</div>
                    <div className="text-xs text-slate-500">FO: {a.fieldOfficer.fullName} · {formatDate(a.assignedAt)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill tone={a.status === 'SUBMITTED' ? 'success' : a.status === 'IN_PROGRESS' ? 'warning' : 'info'}>
                      {a.status}
                    </StatusPill>
                    <Link href={`/fi/${a.id}`} className="text-brand text-sm hover:underline">Open</Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-pad border-b border-border font-semibold">Documents</div>
            <div className="card-pad text-sm space-y-1">
              {c.documents.length === 0 && <div className="text-slate-500">No documents yet.</div>}
              {c.documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between border-b last:border-b-0 border-border py-2">
                  <div>
                    <div className="font-medium">{d.fileName}</div>
                    <div className="text-xs text-slate-500">{d.category} · {(d.sizeBytes / 1024).toFixed(0)} KB · {formatDateTime(d.uploadedAt)}</div>
                  </div>
                  <a href={d.url ?? '#'} className="text-brand text-sm hover:underline" target="_blank" rel="noreferrer">View</a>
                </div>
              ))}
              <div className="text-xs text-slate-500 pt-2">
                Folder: <span className="font-mono">{c.documentFolderPath}</span>
              </div>
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="card card-pad text-sm">
            <div className="label-sm">Risk Score</div>
            {c.riskScore ? (
              <>
                <div className="text-3xl font-semibold mt-1">{c.riskScore.totalScore.toFixed(0)}</div>
                <StatusPill tone={c.riskScore.band === 'LOW' ? 'success' : c.riskScore.band === 'MEDIUM' ? 'warning' : 'danger'}>
                  {c.riskScore.band} risk
                </StatusPill>
              </>
            ) : <div className="text-slate-400 mt-1">Not computed</div>}
          </div>

          <div className="card card-pad text-sm space-y-2">
            <div className="font-semibold">Credit</div>
            {c.creditAnalysis ? (
              <>
                <div className="text-xs">FOIR (current): <span className="font-medium">{c.creditAnalysis.foirCurrent?.toFixed(1) ?? '—'}%</span></div>
                <div className="text-xs">FOIR (after): <span className="font-medium">{c.creditAnalysis.foirAfter?.toFixed(1) ?? '—'}%</span></div>
                <div className="text-xs">CRIF: <span className="font-medium">{c.creditAnalysis.crifScore ?? '—'}</span></div>
                <Link href={`/credit/${c.id}`} className="btn btn-secondary w-full mt-2">Open analysis</Link>
              </>
            ) : (
              can(session.user.role, 'PERFORM_CREDIT_ANALYSIS') && (
                <Link href={`/credit/${c.id}`} className="btn btn-secondary w-full">Start analysis</Link>
              )
            )}
            {c.creditReport && (
              <Link href={`/credit/reports/${c.id}`} className="btn btn-primary w-full">View 6-page Report</Link>
            )}
          </div>

          <div className="card">
            <div className="card-pad border-b border-border font-semibold text-sm">Timeline</div>
            <div className="card-pad text-xs space-y-2 max-h-72 overflow-y-auto">
              {c.timeline.length === 0 && <div className="text-slate-500">No events.</div>}
              {c.timeline.map((t) => (
                <div key={t.id}>
                  <div className="text-slate-700">{t.message}</div>
                  <div className="text-slate-400">{formatDateTime(t.createdAt)} · {t.eventType}</div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

function KV({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="label-sm">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
