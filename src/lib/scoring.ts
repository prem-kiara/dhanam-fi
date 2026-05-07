import { prisma } from '@/lib/db';
import { computeQuestionScore, type RiskImpact } from '@/lib/questionnaire/types';
import { readJSON } from '@/lib/json';

// Bands per Dhanam policy
export const BANDS = {
  LOW:     { min: 80, label: 'LOW' },
  MEDIUM:  { min: 60, label: 'MEDIUM' },
  HIGH:    { min: 0,  label: 'HIGH' },
};

export function bandFor(score: number): string {
  if (score >= 80) return 'LOW';
  if (score >= 60) return 'MEDIUM';
  return 'HIGH';
}

export async function recomputeRiskScore(caseId: string): Promise<{ totalScore: number; band: string; breakdown: any[]; redFlags: string[] }> {
  const assignments = await prisma.fIAssignment.findMany({
    where: { caseId },
    include: {
      template: { include: { sections: { include: { questions: true } } } },
      responses: true,
    },
  });

  let total = 0;
  let max = 0;
  const breakdown: any[] = [];
  const redFlags: string[] = [];

  for (const a of assignments) {
    const allQs = a.template.sections.flatMap((s) => s.questions);
    for (const q of allQs) {
      const r = a.responses.find((rr) => rr.questionId === q.id);
      const value = r?.valueText ?? (r?.valueJson ? readJSON(r.valueJson, null) : null);
      const ri = readJSON<RiskImpact | null>(q.riskImpact, null);
      const sc = computeQuestionScore(q.fieldType as any, value, q.weightage, ri);
      total += sc;
      max += Math.max(q.weightage, 0);
      if (sc !== 0) breakdown.push({ qCode: q.code, qText: q.text, score: sc, max: q.weightage });
      if (ri?.flagOnMatch && sc !== 0) redFlags.push(ri.flagOnMatch);
    }
  }

  const normalized = max > 0 ? Math.max(0, Math.min(100, (total / max) * 100)) : 0;
  const band = bandFor(normalized);

  await prisma.riskScore.upsert({
    where: { caseId },
    create: { caseId, totalScore: normalized, band, breakdown: JSON.stringify(breakdown), redFlags: JSON.stringify(redFlags) },
    update: { totalScore: normalized, band, breakdown: JSON.stringify(breakdown), redFlags: JSON.stringify(redFlags), computedAt: new Date() },
  });

  return { totalScore: normalized, band, breakdown, redFlags };
}

// EMI calculator: standard amortizing formula
export function emiFor(principal: number, annualRatePct: number, months: number): number {
  if (!principal || !months) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / months;
  return (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}
