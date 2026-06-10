import { QA_ANSWER_RUBRIC } from '../config/rubrics.config';

export interface ParsedCriterion {
  key: string;
  evidence?: string;
  reasoning?: string;
  score: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Render khối rubric Q&A cho prompt chấm điểm — dùng chung gradeAnswer & evaluateSpokenAnswer. */
export function renderQaRubricBlock(): string {
  return QA_ANSWER_RUBRIC.map((c) =>
    `- key="${c.key}" — ${c.label} (${c.sublabel}, weight ${c.weight}%). Anchors: ${c.anchors.map((a) => `${a.score}=${a.descriptor}`).join('  ')}`
  ).join('\n');
}

/**
 * Map criteria AI trả về (key/score 0-10) sang criteria FE đọc được
 * (label/sublabel/score 0-100) và tính aiScore 0-10 theo trọng số QA_ANSWER_RUBRIC.
 * Dùng chung cho gradeAnswer (gõ tay) và evaluateSpokenAnswer (giọng nói).
 */
export function buildQaCriteriaScore(parsed: ParsedCriterion[]) {
  const byKey = new Map(parsed.map((c) => [c.key, c]));
  const weightTotal = QA_ANSWER_RUBRIC.reduce((s, c) => s + c.weight, 0) || 1;

  const criteria = QA_ANSWER_RUBRIC.map((rc) => {
    const ai = byKey.get(rc.key);
    const score10 = ai ? clamp(toNumber(ai.score), 0, 10) : 0;
    return {
      key: rc.key,
      label: rc.label,
      sublabel: rc.sublabel,
      score: Math.round(score10 * 10), // 0-100 cho FE (CriterionBar dùng /100)
      evidence: ai?.evidence || '',
      reasoning: ai?.reasoning || '',
    };
  });

  // aiScore 0-10 = weighted average của criteria (0-10) theo trọng số rubric.
  const aiScore = Math.round(
    clamp(criteria.reduce((s, c, i) => s + (c.score / 10) * QA_ANSWER_RUBRIC[i].weight, 0) / weightTotal, 0, 10) * 10,
  ) / 10;

  return { aiScore, criteria };
}
