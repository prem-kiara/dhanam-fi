'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Printer, Save, FileText } from 'lucide-react';

type Existing = {
  rawOutput: string;
  page1Summary: string; page2Applicant: string; page3CoApplicant: string;
  page4CombinedFOIR: string; page5Risk: string; page6Decision: string;
  finalDecision: string; finalAmount: number | null; finalRate: number | null; justification: string;
};

export function ReportEditor({
  caseId, prompt, existing,
}: { caseId: string; prompt: string; existing: Existing | null }) {
  const router = useRouter();
  const [tab, setTab] = useState<'prompt' | 'paste' | 'render'>(existing ? 'render' : 'prompt');
  const [raw, setRaw] = useState(existing?.rawOutput ?? '');
  const [pages, setPages] = useState({
    page1Summary: existing?.page1Summary ?? '',
    page2Applicant: existing?.page2Applicant ?? '',
    page3CoApplicant: existing?.page3CoApplicant ?? '',
    page4CombinedFOIR: existing?.page4CombinedFOIR ?? '',
    page5Risk: existing?.page5Risk ?? '',
    page6Decision: existing?.page6Decision ?? '',
  });
  const [decision, setDecision] = useState({
    finalDecision: existing?.finalDecision ?? 'SANCTION',
    finalAmount: existing?.finalAmount ?? '',
    finalRate: existing?.finalRate ?? '',
    justification: existing?.justification ?? '',
  });
  const [busy, setBusy] = useState(false);

  function parsePages(text: string) {
    const out: Record<string, string> = {};
    const matches = [...text.matchAll(/(^|\n)#\s*Page\s*([1-6])(.*?)(?=\n#\s*Page\s*[1-6]|$)/gis)];
    const map: Record<string, keyof typeof pages> = {
      '1': 'page1Summary', '2': 'page2Applicant', '3': 'page3CoApplicant',
      '4': 'page4CombinedFOIR', '5': 'page5Risk', '6': 'page6Decision',
    };
    for (const m of matches) {
      const num = m[2];
      const body = (m[3] ?? '').trim();
      const key = map[num]; if (key) out[key] = body;
    }
    setPages(prev => ({ ...prev, ...out }));
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    alert('Copied to clipboard');
  }

  async function save() {
    setBusy(true);
    const res = await fetch(`/api/credit-reports/${caseId}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        rawOutput: raw,
        ...pages,
        finalDecision: decision.finalDecision,
        finalAmount: decision.finalAmount === '' ? null : Number(decision.finalAmount),
        finalRate: decision.finalRate === '' ? null : Number(decision.finalRate),
        justification: decision.justification,
      }),
    });
    setBusy(false);
    if (!res.ok) return alert('Save failed');
    setTab('render');
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="card flex items-center justify-between p-2">
        <div className="flex items-center gap-1">
          <TabBtn active={tab === 'prompt'} onClick={() => setTab('prompt')}>1. Generate prompt</TabBtn>
          <TabBtn active={tab === 'paste'} onClick={() => setTab('paste')}>2. Paste AI response</TabBtn>
          <TabBtn active={tab === 'render'} onClick={() => setTab('render')}>3. Render &amp; finalise</TabBtn>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-secondary" onClick={() => window.print()}><Printer size={14} className="mr-1" /> Print</button>
          <button className="btn btn-primary" onClick={save} disabled={busy}><Save size={14} className="mr-1" /> Save</button>
        </div>
      </div>

      {tab === 'prompt' && (
        <div className="card card-pad space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">AI Input Pack</h3>
            <button className="btn btn-secondary" onClick={() => copy(prompt)}><Copy size={14} className="mr-1" /> Copy prompt</button>
          </div>
          <p className="text-sm text-slate-500">
            Paste this into Claude.ai or Cowork. The model will produce a 6-page report with `# Page 1` … `# Page 6` markers.
          </p>
          <textarea readOnly className="field font-mono text-xs" rows={20} value={prompt} />
        </div>
      )}

      {tab === 'paste' && (
        <div className="card card-pad space-y-2">
          <h3 className="font-semibold">Paste AI Response</h3>
          <p className="text-sm text-slate-500">
            Paste the full response. Click <strong>Parse pages</strong> to split it into Page 1–6.
          </p>
          <textarea className="field font-mono text-xs" rows={18} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Paste the AI-generated 6-page report here…" />
          <div className="flex gap-2">
            <button className="btn btn-secondary" onClick={() => parsePages(raw)}><FileText size={14} className="mr-1" /> Parse pages</button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-2">
            {[
              ['page1Summary', 'Page 1 — Summary'],
              ['page2Applicant', 'Page 2 — Applicant Analysis'],
              ['page3CoApplicant', 'Page 3 — Co-applicant'],
              ['page4CombinedFOIR', 'Page 4 — Combined FOIR'],
              ['page5Risk', 'Page 5 — Risk & Red Flags'],
              ['page6Decision', 'Page 6 — Final Recommendation'],
            ].map(([key, label]) => (
              <div key={key as string} className="space-y-1">
                <label className="label-sm">{label}</label>
                <textarea className="field font-mono text-xs" rows={6}
                  value={(pages as any)[key]}
                  onChange={(e) => setPages(prev => ({ ...prev, [key as string]: e.target.value }))} />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2">
            <div className="space-y-1">
              <label className="label-sm">Final Decision</label>
              <select className="field" value={decision.finalDecision} onChange={(e) => setDecision({ ...decision, finalDecision: e.target.value })}>
                <option value="SANCTION">SANCTION</option>
                <option value="CONDITIONAL_APPROVAL">CONDITIONAL APPROVAL</option>
                <option value="REFER">REFER</option>
                <option value="REJECT">REJECT</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="label-sm">Final Amount (₹)</label>
              <input className="field" type="number" value={decision.finalAmount as any}
                onChange={(e) => setDecision({ ...decision, finalAmount: e.target.value as any })} />
            </div>
            <div className="space-y-1">
              <label className="label-sm">Final Rate (% p.a.)</label>
              <input className="field" type="number" step="0.05" value={decision.finalRate as any}
                onChange={(e) => setDecision({ ...decision, finalRate: e.target.value as any })} />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <label className="label-sm">Final Justification</label>
              <textarea className="field field-textarea" rows={3} value={decision.justification}
                onChange={(e) => setDecision({ ...decision, justification: e.target.value })} />
            </div>
          </div>
        </div>
      )}

      {tab === 'render' && (
        <div className="space-y-4 print:space-y-0">
          {[
            ['page1Summary', 'Page 1 — Applicant Summary, Loan Requirement, Collateral, Pros & Cons'],
            ['page2Applicant', 'Page 2 — Applicant Analysis'],
            ['page3CoApplicant', 'Page 3 — Co-applicant Analysis'],
            ['page4CombinedFOIR', 'Page 4 — Combined FOIR & Eligibility'],
            ['page5Risk', 'Page 5 — Risk Assessment & Red Flags'],
            ['page6Decision', 'Page 6 — Final Recommendation'],
          ].map(([key, label]) => (
            <ReportPage key={key as string} title={label as string} body={(pages as any)[key]} />
          ))}
          <div className="card card-pad print:hidden">
            <div className="font-semibold">Decision Summary</div>
            <div className="text-sm mt-1">
              <strong>{decision.finalDecision || '—'}</strong>
              {decision.finalAmount && <> · ₹{Number(decision.finalAmount).toLocaleString('en-IN')}</>}
              {decision.finalRate && <> @ {decision.finalRate}% p.a.</>}
            </div>
            {decision.justification && <p className="text-sm mt-2">{decision.justification}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function TabBtn({ active, children, onClick }: any) {
  return (
    <button onClick={onClick} className={`btn ${active ? 'btn-primary' : 'btn-ghost'}`}>{children}</button>
  );
}

function ReportPage({ title, body }: { title: string; body: string }) {
  return (
    <div className="card card-pad report-page page-break-before">
      <div className="border-b border-border pb-2 mb-3">
        <div className="text-xs text-slate-500 uppercase tracking-wide">Dhanam Investment and Finance Private Limited</div>
        <h2 className="font-semibold text-lg">{title}</h2>
      </div>
      {body
        ? <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{body}</pre>
        : <p className="text-slate-400 text-sm italic">No content yet — paste &amp; parse the AI response.</p>}
    </div>
  );
}
