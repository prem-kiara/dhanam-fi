// Shared types for the dynamic questionnaire system.

export const FIELD_TYPES = [
  'TEXT', 'NUMBER', 'CURRENCY', 'DATE', 'TIME',
  'DROPDOWN', 'MULTISELECT', 'RADIO', 'YESNO',
  'FILE', 'IMAGE', 'GPS', 'SIGNATURE', 'REMARKS',
  'RATING', 'GRID',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  TEXT: 'Text',
  NUMBER: 'Number',
  CURRENCY: 'Currency (₹)',
  DATE: 'Date',
  TIME: 'Time',
  DROPDOWN: 'Dropdown',
  MULTISELECT: 'Multi-select',
  RADIO: 'Radio',
  YESNO: 'Yes / No',
  FILE: 'File upload',
  IMAGE: 'Image / Photo',
  GPS: 'GPS / Location',
  SIGNATURE: 'Signature',
  REMARKS: 'Remarks (long text)',
  RATING: 'Rating (1-5)',
  GRID: 'Grid / Table',
};

export type ConditionOp = 'eq' | 'neq' | 'in' | 'not_in' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'truthy' | 'falsy';

export type ShowWhen = {
  mode: 'all' | 'any';
  rules: { questionCode: string; op: ConditionOp; value?: unknown }[];
} | null;

export type QuestionConfig = {
  options?: { value: string; label: string }[]; // dropdown/radio/multiselect
  min?: number;
  max?: number;
  step?: number;
  pattern?: string;
  rows?: number;
  gridColumns?: { code: string; label: string; type: FieldType }[];
};

export type RiskImpact = {
  // Map answer value (or "*" wildcard) → score delta
  scoreMap?: Record<string, number>;
  // Optional flag tag if matched
  flagOnMatch?: string;
};

// Helper to evaluate showWhen against an answer map (questionCode → value)
export function evaluateShowWhen(
  showWhen: ShowWhen,
  answers: Record<string, unknown>,
): boolean {
  if (!showWhen || !showWhen.rules?.length) return true;
  const checks = showWhen.rules.map((r) => evalRule(r, answers));
  return showWhen.mode === 'all' ? checks.every(Boolean) : checks.some(Boolean);
}

function evalRule(
  r: { questionCode: string; op: ConditionOp; value?: unknown },
  answers: Record<string, unknown>,
): boolean {
  const a = answers[r.questionCode];
  switch (r.op) {
    case 'eq': return String(a ?? '') === String(r.value ?? '');
    case 'neq': return String(a ?? '') !== String(r.value ?? '');
    case 'in': return Array.isArray(r.value) ? r.value.map(String).includes(String(a ?? '')) : false;
    case 'not_in': return Array.isArray(r.value) ? !r.value.map(String).includes(String(a ?? '')) : true;
    case 'gt': return Number(a) > Number(r.value);
    case 'gte': return Number(a) >= Number(r.value);
    case 'lt': return Number(a) < Number(r.value);
    case 'lte': return Number(a) <= Number(r.value);
    case 'contains': return String(a ?? '').toLowerCase().includes(String(r.value ?? '').toLowerCase());
    case 'truthy': return Boolean(a) && a !== 'NO' && a !== 'false' && a !== '0';
    case 'falsy': return !Boolean(a) || a === 'NO' || a === 'false' || a === '0';
  }
}

export function computeQuestionScore(
  fieldType: FieldType,
  value: unknown,
  weightage: number,
  riskImpact: RiskImpact | null,
): number {
  if (riskImpact?.scoreMap) {
    const key = String(value ?? '');
    const direct = riskImpact.scoreMap[key];
    if (direct != null) return direct;
    const wildcard = riskImpact.scoreMap['*'];
    if (wildcard != null) return wildcard;
  }
  // Fallback: presence-based simple score using weightage.
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return 0;
  return weightage;
}
