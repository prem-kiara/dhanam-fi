'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { evaluateShowWhen, type ShowWhen } from '@/lib/questionnaire/types';
import { Camera, MapPin, Save, Send } from 'lucide-react';

type Q = {
  id: string; code: string; text: string; helpText?: string | null; fieldType: string;
  required: boolean; placeholder?: string | null; defaultVal?: string | null;
  config?: string | null; showWhen?: string | null; weightage: number; riskImpact?: string | null;
  photoRequired: boolean; geoRequired: boolean; documentRequired: boolean;
};
type Section = { id: string; code: string; name: string; description?: string | null; showWhen?: string | null; orderIndex: number; questions: Q[] };

export function FIRunner({
  assignmentId, sections, initialAnswers, readonly,
}: {
  assignmentId: string;
  sections: Section[];
  initialAnswers: Record<string, { valueText?: string | null; valueJson?: string | null }>;
  readonly: boolean;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, any>>(() => {
    const out: Record<string, any> = {};
    for (const [code, r] of Object.entries(initialAnswers)) {
      out[code] = r.valueJson ? safeParse(r.valueJson) : r.valueText ?? '';
    }
    return out;
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // Local draft persistence (offline-friendly)
  useEffect(() => {
    const key = `fi-draft-${assignmentId}`;
    const raw = localStorage.getItem(key);
    if (raw) try { setAnswers((a) => ({ ...safeParse(raw), ...a })); } catch {}
  }, [assignmentId]);
  useEffect(() => {
    const key = `fi-draft-${assignmentId}`;
    localStorage.setItem(key, JSON.stringify(answers));
  }, [answers, assignmentId]);

  const setAnswer = (code: string, v: any) => setAnswers((a) => ({ ...a, [code]: v }));

  async function save(submit = false) {
    setSaving(true); setStatus(null);
    const payload = {
      submit,
      answers: Object.entries(answers).map(([code, value]) => {
        const q = allQuestions.find((q) => q.code === code);
        if (!q) return null;
        const isJson = ['MULTISELECT', 'GRID', 'GPS', 'SIGNATURE'].includes(q.fieldType);
        return {
          questionId: q.id,
          valueText: !isJson ? (value == null ? null : String(value)) : null,
          valueJson: isJson ? JSON.stringify(value ?? null) : null,
        };
      }).filter(Boolean),
    };
    try {
      const res = await fetch(`/api/fi/${assignmentId}/save`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Save failed');
      setStatus(submit ? 'Submitted!' : 'Saved');
      if (submit) {
        localStorage.removeItem(`fi-draft-${assignmentId}`);
        setTimeout(() => router.refresh(), 600);
      }
    } catch (e: any) {
      setStatus(`Error: ${e.message}`);
    } finally {
      setSaving(false);
    }
  }

  const allQuestions = useMemo(() => sections.flatMap((s) => s.questions), [sections]);

  function isVisible(showWhen: string | null | undefined): boolean {
    if (!showWhen) return true;
    return evaluateShowWhen(safeParse<ShowWhen>(showWhen, null), answers);
  }

  return (
    <div className="space-y-4 pb-24">
      {sections.filter(s => isVisible(s.showWhen)).map((s) => (
        <div key={s.id} className="card">
          <div className="card-pad border-b border-border">
            <div className="font-semibold">{s.name}</div>
            {s.description && <div className="text-xs text-slate-500 mt-1">{s.description}</div>}
          </div>
          <div className="card-pad space-y-4">
            {s.questions.filter(q => isVisible(q.showWhen)).map((q) => (
              <QuestionRow
                key={q.id}
                q={q}
                value={answers[q.code]}
                onChange={(v) => setAnswer(q.code, v)}
                readonly={readonly}
              />
            ))}
          </div>
        </div>
      ))}

      {!readonly && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-border p-3 flex items-center gap-2 z-30 shadow-elevated">
          <button className="btn btn-secondary flex-1" onClick={() => save(false)} disabled={saving}>
            <Save size={14} className="mr-1" /> Save draft
          </button>
          <button className="btn btn-primary flex-1" onClick={() => save(true)} disabled={saving}>
            <Send size={14} className="mr-1" /> Submit FI
          </button>
          {status && <span className="text-xs text-slate-500">{status}</span>}
        </div>
      )}
    </div>
  );
}

function QuestionRow({ q, value, onChange, readonly }: { q: Q; value: any; onChange: (v: any) => void; readonly: boolean }) {
  const cfg = safeParse<{ options?: { value: string; label: string }[] }>(q.config, {});
  const opts = cfg.options ?? [];

  const common = `field ${readonly ? 'opacity-70 pointer-events-none' : ''}`;

  let control: React.ReactNode = null;
  switch (q.fieldType) {
    case 'TEXT':
      control = <input className={common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={q.placeholder ?? ''} />; break;
    case 'NUMBER':
    case 'CURRENCY':
      control = <input className={common} type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={q.placeholder ?? ''} />; break;
    case 'DATE':
      control = <input className={common} type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />; break;
    case 'TIME':
      control = <input className={common} type="time" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />; break;
    case 'DROPDOWN':
      control = (
        <select className={common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ); break;
    case 'RADIO':
      control = (
        <div className="flex flex-wrap gap-2">
          {opts.map(o => (
            <label key={o.value} className="inline-flex items-center gap-2 text-sm border rounded-md px-2 py-1">
              <input type="radio" disabled={readonly} name={q.code} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      ); break;
    case 'MULTISELECT': {
      const arr: string[] = Array.isArray(value) ? value : [];
      control = (
        <div className="flex flex-wrap gap-2">
          {opts.map(o => (
            <label key={o.value} className="inline-flex items-center gap-2 text-sm border rounded-md px-2 py-1">
              <input type="checkbox" disabled={readonly} checked={arr.includes(o.value)}
                onChange={(e) => onChange(e.target.checked ? [...arr, o.value] : arr.filter(x => x !== o.value))} />
              {o.label}
            </label>
          ))}
        </div>
      );
      break;
    }
    case 'YESNO':
      control = (
        <div className="flex gap-2">
          {['YES', 'NO'].map(v => (
            <button type="button" key={v} disabled={readonly}
              className={`btn ${value === v ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onChange(v)}>{v}</button>
          ))}
        </div>
      ); break;
    case 'REMARKS':
      control = <textarea className={`${common} field-textarea`} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />; break;
    case 'RATING':
      control = (
        <div className="flex gap-1">
          {[1,2,3,4,5].map(n => (
            <button type="button" key={n} disabled={readonly}
              className={`h-9 w-9 rounded-md border ${value === String(n) ? 'bg-gold text-white border-gold' : 'border-border bg-white'}`}
              onClick={() => onChange(String(n))}>{n}</button>
          ))}
        </div>
      ); break;
    case 'GPS':
      control = <GpsControl value={value} onChange={onChange} readonly={readonly} />; break;
    case 'IMAGE':
    case 'FILE':
      control = (
        <input
          className={common}
          type="file" accept={q.fieldType === 'IMAGE' ? 'image/*' : '*/*'}
          capture={q.fieldType === 'IMAGE' ? 'environment' as any : undefined}
          disabled={readonly}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => onChange({ name: f.name, size: f.size, dataUrl: reader.result, capturedAt: new Date().toISOString() });
            reader.readAsDataURL(f);
          }}
        />
      ); break;
    case 'SIGNATURE':
      control = <div className="text-xs text-slate-500 italic">Signature capture in mobile app — placeholder.</div>; break;
    case 'GRID':
      control = <textarea className={`${common} field-textarea`} placeholder="Enter rows as JSON / freeform" rows={3} value={typeof value === 'string' ? value : JSON.stringify(value ?? '')} onChange={(e) => onChange(e.target.value)} />; break;
    default:
      control = <input className={common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }

  return (
    <div className="border-b border-border last:border-b-0 pb-3 last:pb-0 space-y-2">
      <div>
        <div className="text-sm font-medium text-slate-800">
          {q.text} {q.required && <span className="text-danger">*</span>}
        </div>
        {q.helpText && <div className="text-xs text-slate-500">{q.helpText}</div>}
      </div>
      {control}
      <div className="flex gap-2 text-xs text-slate-500">
        {q.photoRequired && <span className="inline-flex items-center gap-1"><Camera size={12} /> Photo required</span>}
        {q.geoRequired && <span className="inline-flex items-center gap-1"><MapPin size={12} /> GPS required</span>}
      </div>
    </div>
  );
}

function GpsControl({ value, onChange, readonly }: { value: any; onChange: (v: any) => void; readonly: boolean }) {
  const v = value && typeof value === 'object' ? value : null;
  function capture() {
    if (!navigator.geolocation) return alert('GPS not available');
    navigator.geolocation.getCurrentPosition((pos) => {
      onChange({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        capturedAt: new Date().toISOString(),
        mapsLink: `https://maps.google.com/?q=${pos.coords.latitude},${pos.coords.longitude}`,
      });
    }, (e) => alert(`GPS error: ${e.message}`), { enableHighAccuracy: true, timeout: 15000 });
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-secondary" onClick={capture} disabled={readonly}>
        <MapPin size={14} className="mr-1" /> {v ? 'Re-capture GPS' : 'Capture GPS'}
      </button>
      {v && (
        <div className="text-xs text-slate-600">
          {v.latitude?.toFixed(5)}, {v.longitude?.toFixed(5)} (±{v.accuracy?.toFixed(0)}m) ·
          <a className="text-brand hover:underline ml-1" href={v.mapsLink} target="_blank" rel="noreferrer">Open in Maps</a>
        </div>
      )}
    </div>
  );
}

function safeParse<T>(s: string | null | undefined, fb?: T): T {
  if (!s) return fb as T;
  try { return JSON.parse(s); } catch { return fb as T; }
}
