'use client';
import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Trash2, FileText } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';

const CATEGORIES = [
  { v: 'AADHAAR', l: 'Aadhaar' },
  { v: 'PAN', l: 'PAN' },
  { v: 'BANK_STATEMENT', l: 'Bank Statement' },
  { v: 'PROPERTY', l: 'Property document' },
  { v: 'SALARY_SLIP', l: 'Salary slip' },
  { v: 'GST', l: 'GST proof' },
  { v: 'BUSINESS', l: 'Business proof' },
  { v: 'FI_PHOTO', l: 'FI photo' },
  { v: 'OTHER', l: 'Other' },
];

type Doc = {
  id: string; fileName: string; category: string; label: string | null;
  sizeBytes: number; mimeType: string; url: string | null; uploadedAt: string;
};

export function DocumentUploader({
  caseId, initialDocs, canDelete,
}: {
  caseId: string;
  initialDocs: Doc[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [category, setCategory] = useState('OTHER');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setErr(null); setBusy(true);
    try {
      const fd = new FormData();
      fd.append('caseId', caseId);
      fd.append('category', category);
      if (label) fd.append('label', label);
      fd.append('file', file);
      const res = await fetch('/api/documents/upload', { method: 'POST', body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Upload failed');
      // Optimistic insert
      setDocs((prev) => [{
        id: j.id, fileName: file.name, category, label: label || null,
        sizeBytes: file.size, mimeType: file.type || 'application/octet-stream',
        url: j.url, uploadedAt: new Date().toISOString(),
      }, ...prev]);
      setLabel('');
      if (inputRef.current) inputRef.current.value = '';
      router.refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('Delete this document?')) return;
    const res = await fetch(`/api/documents/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return alert(j.error || 'Delete failed');
    }
    setDocs((prev) => prev.filter((d) => d.id !== id));
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="border border-dashed border-border rounded-md p-3 bg-slate-50">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label className="label-sm">Category</label>
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value)} disabled={busy}>
              {CATEGORIES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}
            </select>
          </div>
          <div className="space-y-1 flex-1 min-w-[180px]">
            <label className="label-sm">Label (optional)</label>
            <input className="field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. HDFC SB acct (Apr-Sep)" disabled={busy} />
          </div>
          <div className="space-y-1">
            <label className="label-sm">File</label>
            <label className="btn btn-primary cursor-pointer">
              <Upload size={14} className="mr-1" /> {busy ? 'Uploading…' : 'Choose & upload'}
              <input
                ref={inputRef}
                type="file"
                className="hidden"
                disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }}
              />
            </label>
          </div>
        </div>
        {err && <p className="text-xs text-danger mt-2">{err}</p>}
        <p className="text-xs text-slate-500 mt-2">Max 20 MB per file. Stored under <code>uploads/{'{Customer Name - Branch}'}/</code>.</p>
      </div>

      <div className="text-sm">
        {docs.length === 0 && <div className="text-slate-500 py-2">No documents yet.</div>}
        {docs.map((d) => (
          <div key={d.id} className="flex items-center justify-between border-b last:border-b-0 border-border py-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={16} className="text-slate-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium truncate">{d.fileName}</div>
                <div className="text-xs text-slate-500">
                  {d.category}{d.label ? ` · ${d.label}` : ''} · {(d.sizeBytes / 1024).toFixed(0)} KB · {formatDateTime(d.uploadedAt)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {d.url && <a href={d.url} target="_blank" rel="noreferrer" className="text-brand text-sm hover:underline">View</a>}
              {canDelete && (
                <button onClick={() => remove(d.id)} className="text-danger hover:opacity-80" title="Delete"><Trash2 size={14} /></button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
