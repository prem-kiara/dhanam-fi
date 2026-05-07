'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FIELD_TYPES, FIELD_TYPE_LABEL, type FieldType } from '@/lib/questionnaire/types';
import { Plus, Trash2, ChevronUp, ChevronDown, Settings2 } from 'lucide-react';
import { StatusPill } from '@/components/ui/status-pill';

type Question = {
  id: string;
  code: string;
  text: string;
  helpText?: string | null;
  fieldType: string;
  required: boolean;
  placeholder?: string | null;
  defaultVal?: string | null;
  config?: string | null;
  showWhen?: string | null;
  weightage: number;
  riskImpact?: string | null;
  photoRequired: boolean;
  geoRequired: boolean;
  documentRequired: boolean;
  orderIndex: number;
};

type Section = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  orderIndex: number;
  showWhen?: string | null;
  questions: Question[];
};

type Template = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  sections: Section[];
};

export function QuestionnaireBuilder({ template }: { template: Template }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [editingQ, setEditingQ] = useState<Question | null>(null);

  function call(fn: () => Promise<unknown>) {
    startTransition(async () => {
      try { await fn(); router.refresh(); } catch (e) { alert((e as Error).message); }
    });
  }

  async function api(path: string, body: unknown, method = 'POST') {
    const res = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `Request failed`);
    }
    return res.json();
  }

  const addSection = () =>
    call(() =>
      api(`/api/questionnaires/${template.id}/sections`, {
        code: `SEC_${template.sections.length + 1}`,
        name: `Section ${template.sections.length + 1}`,
      }),
    );

  const renameSection = (id: string, name: string) =>
    call(() => api(`/api/questionnaires/sections/${id}`, { name }, 'PATCH'));

  const deleteSection = (id: string) => {
    if (!confirm('Delete this section and all its questions?')) return;
    call(() => api(`/api/questionnaires/sections/${id}`, {}, 'DELETE'));
  };

  const moveSection = (id: string, dir: -1 | 1) =>
    call(() => api(`/api/questionnaires/sections/${id}/move`, { dir }));

  const addQuestion = (sectionId: string) =>
    call(() =>
      api(`/api/questionnaires/sections/${sectionId}/questions`, {
        code: `Q${Math.random().toString(36).slice(2, 6)}`,
        text: 'New question',
        fieldType: 'TEXT',
      }),
    );

  const deleteQuestion = (id: string) => {
    if (!confirm('Delete question?')) return;
    call(() => api(`/api/questionnaires/questions/${id}`, {}, 'DELETE'));
  };

  const moveQuestion = (id: string, dir: -1 | 1) =>
    call(() => api(`/api/questionnaires/questions/${id}/move`, { dir }));

  const togglePublish = () =>
    call(() =>
      api(`/api/questionnaires/${template.id}`, { isActive: !template.isActive }, 'PATCH'),
    );

  return (
    <div className="space-y-4">
      <div className="card card-pad flex items-center justify-between">
        <div>
          <div className="text-sm text-slate-600">
            {template.sections.length} section(s),
            {' '}
            {template.sections.reduce((n, s) => n + s.questions.length, 0)} question(s)
          </div>
          <div className="mt-1">
            {template.isActive ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="warning">Draft</StatusPill>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-secondary" onClick={addSection} disabled={busy}><Plus size={14} className="mr-1" /> Add Section</button>
          <button className="btn btn-primary" onClick={togglePublish} disabled={busy}>
            {template.isActive ? 'Mark Draft' : 'Publish'}
          </button>
        </div>
      </div>

      {template.sections.length === 0 && (
        <div className="card card-pad text-center text-slate-500">
          No sections yet. Click <strong>Add Section</strong> to start building this template.
        </div>
      )}

      {template.sections.map((s) => (
        <div key={s.id} className="card">
          <div className="card-pad border-b border-border flex items-center gap-2">
            <input
              className="font-semibold text-base flex-1 bg-transparent border-none focus:outline-none focus:bg-slate-50 px-1 rounded"
              defaultValue={s.name}
              onBlur={(e) => e.target.value !== s.name && renameSection(s.id, e.target.value)}
            />
            <button className="btn btn-ghost h-8 px-2" onClick={() => moveSection(s.id, -1)} disabled={busy}><ChevronUp size={14} /></button>
            <button className="btn btn-ghost h-8 px-2" onClick={() => moveSection(s.id, 1)} disabled={busy}><ChevronDown size={14} /></button>
            <button className="btn btn-ghost h-8 px-2 text-danger" onClick={() => deleteSection(s.id)} disabled={busy}><Trash2 size={14} /></button>
          </div>
          <div className="card-pad space-y-2">
            {s.questions.length === 0 && <div className="text-sm text-slate-500">No questions in this section.</div>}
            {s.questions.map((q) => (
              <div key={q.id} className="flex items-start gap-2 border border-border rounded-md p-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-500">{q.code} · {FIELD_TYPE_LABEL[q.fieldType as FieldType] ?? q.fieldType}</div>
                  <div className="font-medium">{q.text}</div>
                  <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    {q.required && <span className="text-amber-700">Required</span>}
                    {q.weightage > 0 && <span>Weight: {q.weightage}</span>}
                    {q.photoRequired && <span>📷 Photo</span>}
                    {q.geoRequired && <span>📍 GPS</span>}
                    {q.documentRequired && <span>📎 Doc</span>}
                    {q.showWhen && <span className="text-blue-700">Conditional</span>}
                  </div>
                </div>
                <button className="btn btn-ghost h-8 px-2" onClick={() => moveQuestion(q.id, -1)} disabled={busy}><ChevronUp size={14} /></button>
                <button className="btn btn-ghost h-8 px-2" onClick={() => moveQuestion(q.id, 1)} disabled={busy}><ChevronDown size={14} /></button>
                <button className="btn btn-ghost h-8 px-2" onClick={() => setEditingQ(q)} disabled={busy}><Settings2 size={14} /></button>
                <button className="btn btn-ghost h-8 px-2 text-danger" onClick={() => deleteQuestion(q.id)} disabled={busy}><Trash2 size={14} /></button>
              </div>
            ))}
            <button className="btn btn-secondary" onClick={() => addQuestion(s.id)} disabled={busy}>
              <Plus size={14} className="mr-1" /> Add question
            </button>
          </div>
        </div>
      ))}

      {editingQ && (
        <QuestionEditor
          question={editingQ}
          template={template}
          onClose={() => setEditingQ(null)}
          onSave={(payload) =>
            call(async () => {
              await api(`/api/questionnaires/questions/${editingQ.id}`, payload, 'PATCH');
              setEditingQ(null);
            })
          }
        />
      )}
    </div>
  );
}

function QuestionEditor({
  question, template, onClose, onSave,
}: {
  question: Question;
  template: Template;
  onClose: () => void;
  onSave: (p: any) => void;
}) {
  const [q, setQ] = useState<Question>(question);

  // Pre-decoded structures
  let cfg: any = {};
  try { cfg = q.config ? JSON.parse(q.config) : {}; } catch {}
  let showWhen: any = null;
  try { showWhen = q.showWhen ? JSON.parse(q.showWhen) : null; } catch {}
  let risk: any = {};
  try { risk = q.riskImpact ? JSON.parse(q.riskImpact) : {}; } catch {}

  // All earlier-section question codes (for conditional & risk)
  const earlierQuestions: { code: string; text: string }[] = [];
  for (const s of template.sections) {
    for (const oq of s.questions) {
      if (oq.id === q.id) break;
      earlierQuestions.push({ code: oq.code, text: oq.text });
    }
    if (s.questions.some((oq) => oq.id === q.id)) break;
  }

  function patch<K extends keyof Question>(k: K, v: Question[K]) {
    setQ((prev) => ({ ...prev, [k]: v }));
  }

  function setOptionsText(text: string) {
    const opts = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [val, lbl] = l.split('|').map((s) => s.trim());
      return { value: val, label: lbl ?? val };
    });
    cfg.options = opts;
    patch('config', JSON.stringify(cfg));
  }

  function save() {
    const payload: any = {
      code: q.code,
      text: q.text,
      helpText: q.helpText ?? null,
      fieldType: q.fieldType,
      required: q.required,
      placeholder: q.placeholder ?? null,
      defaultVal: q.defaultVal ?? null,
      config: q.config ?? null,
      showWhen: q.showWhen ?? null,
      weightage: Number(q.weightage) || 0,
      riskImpact: q.riskImpact ?? null,
      photoRequired: q.photoRequired,
      geoRequired: q.geoRequired,
      documentRequired: q.documentRequired,
    };
    onSave(payload);
  }

  const showOptions = ['DROPDOWN', 'MULTISELECT', 'RADIO'].includes(q.fieldType);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-4" onClick={onClose}>
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-elevated" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h3 className="font-semibold">Edit Question</h3>
          <button onClick={onClose} className="text-slate-500 text-sm">Close</button>
        </div>
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1"><label className="label-sm">Question text</label>
              <textarea className="field field-textarea" rows={2} value={q.text} onChange={(e) => patch('text', e.target.value)} /></div>
            <div className="space-y-1"><label className="label-sm">Code (internal)</label>
              <input className="field" value={q.code} onChange={(e) => patch('code', e.target.value)} /></div>
            <div className="space-y-1"><label className="label-sm">Field type</label>
              <select className="field" value={q.fieldType} onChange={(e) => patch('fieldType', e.target.value)}>
                {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
              </select>
            </div>
            <div className="space-y-1"><label className="label-sm">Help text</label>
              <input className="field" value={q.helpText ?? ''} onChange={(e) => patch('helpText', e.target.value || null)} /></div>
            <div className="space-y-1"><label className="label-sm">Placeholder</label>
              <input className="field" value={q.placeholder ?? ''} onChange={(e) => patch('placeholder', e.target.value || null)} /></div>
            <div className="space-y-1"><label className="label-sm">Default value</label>
              <input className="field" value={q.defaultVal ?? ''} onChange={(e) => patch('defaultVal', e.target.value || null)} /></div>
            <div className="space-y-1"><label className="label-sm">Weightage (max score)</label>
              <input className="field" type="number" value={q.weightage} onChange={(e) => patch('weightage', Number(e.target.value))} /></div>
          </div>

          {showOptions && (
            <div className="space-y-1">
              <label className="label-sm">Options (one per line, format: <code>value|Label</code>)</label>
              <textarea className="field field-textarea" rows={5}
                defaultValue={(cfg.options ?? []).map((o: any) => `${o.value}|${o.label}`).join('\n')}
                onBlur={(e) => setOptionsText(e.target.value)}
                placeholder={'YES|Yes\nNO|No\nNA|Not applicable'}
              />
            </div>
          )}

          <div className="flex flex-wrap gap-3 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={q.required} onChange={(e) => patch('required', e.target.checked)} /> Required</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={q.photoRequired} onChange={(e) => patch('photoRequired', e.target.checked)} /> Photo mandatory</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={q.geoRequired} onChange={(e) => patch('geoRequired', e.target.checked)} /> GPS mandatory</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={q.documentRequired} onChange={(e) => patch('documentRequired', e.target.checked)} /> Document mandatory</label>
          </div>

          <fieldset className="border border-border rounded-md p-3 space-y-2">
            <legend className="px-1 label-sm">Conditional visibility</legend>
            <p className="text-xs text-slate-500">Show this question only if rules below match. Mode: any/all.</p>
            <select className="field"
              value={showWhen?.mode ?? ''}
              onChange={(e) => {
                const mode = e.target.value;
                if (!mode) { patch('showWhen', null); return; }
                patch('showWhen', JSON.stringify({ mode, rules: showWhen?.rules ?? [] }));
              }}
            >
              <option value="">Always show</option>
              <option value="all">All rules must match</option>
              <option value="any">Any rule matches</option>
            </select>
            {showWhen && (
              <div className="space-y-2">
                {(showWhen.rules ?? []).map((r: any, idx: number) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <select className="field" value={r.questionCode}
                      onChange={(e) => {
                        showWhen.rules[idx].questionCode = e.target.value;
                        patch('showWhen', JSON.stringify(showWhen));
                      }}>
                      <option value="">Select question…</option>
                      {earlierQuestions.map(eq => <option key={eq.code} value={eq.code}>{eq.code} — {eq.text}</option>)}
                    </select>
                    <select className="field w-32" value={r.op}
                      onChange={(e) => { showWhen.rules[idx].op = e.target.value; patch('showWhen', JSON.stringify(showWhen)); }}>
                      <option value="eq">=</option>
                      <option value="neq">≠</option>
                      <option value="gt">&gt;</option>
                      <option value="lt">&lt;</option>
                      <option value="contains">contains</option>
                      <option value="truthy">is truthy</option>
                      <option value="falsy">is falsy</option>
                    </select>
                    <input className="field w-40" value={String(r.value ?? '')}
                      placeholder="value"
                      onChange={(e) => { showWhen.rules[idx].value = e.target.value; patch('showWhen', JSON.stringify(showWhen)); }} />
                    <button className="btn btn-ghost text-danger" onClick={() => {
                      showWhen.rules.splice(idx, 1);
                      patch('showWhen', JSON.stringify(showWhen));
                    }}>×</button>
                  </div>
                ))}
                <button className="btn btn-secondary"
                  onClick={() => {
                    showWhen.rules.push({ questionCode: '', op: 'eq', value: '' });
                    patch('showWhen', JSON.stringify(showWhen));
                  }}>
                  + Add rule
                </button>
              </div>
            )}
          </fieldset>

          <fieldset className="border border-border rounded-md p-3 space-y-2">
            <legend className="px-1 label-sm">Risk scoring (per-answer)</legend>
            <p className="text-xs text-slate-500">Map answer values to score deltas. Use <code>*</code> as wildcard.</p>
            <textarea className="field field-textarea" rows={4}
              defaultValue={Object.entries(risk.scoreMap ?? {}).map(([k, v]) => `${k}|${v}`).join('\n')}
              onBlur={(e) => {
                const map: Record<string, number> = {};
                for (const line of e.target.value.split('\n')) {
                  const [k, v] = line.split('|').map((s) => s.trim());
                  if (k && !isNaN(Number(v))) map[k] = Number(v);
                }
                patch('riskImpact', JSON.stringify({ ...risk, scoreMap: map }));
              }}
              placeholder={'YES|10\nNO|-5\n*|0'}
            />
          </fieldset>
        </div>
        <div className="p-4 border-t border-border flex items-center justify-end gap-2">
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>Save question</button>
        </div>
      </div>
    </div>
  );
}
