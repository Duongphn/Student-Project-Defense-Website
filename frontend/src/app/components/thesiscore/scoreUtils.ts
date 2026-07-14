/**
 * Derive the "Thuyết trình" (present) skill score from a document's analysis,
 * EXCLUDING the AI-estimated qaScore. The real "Phản biện" (rebuttal) score comes
 * from completed Q&A practice instead (see backend getDocumentQAScore).
 *
 * Section weights mirror the backend rubric per presentationMode, minus Q&A
 * (see backend/src/utils/scoreUtils.ts — server and client must agree):
 *   thesis_defense      report 40 : content 25 : performance 20
 *   class_presentation  report 35 : content 25 : performance 20
 *   competition         report 30 : content 25 : performance 20
 * Renormalized to the usable sections; when performance is skipped (no video),
 * its weight is redistributed to the rest. Missing/unknown mode → thesis_defense.
 */
interface AnalysisLike {
  presentationMode?: string | null;
  report?: { score?: number | null } | null;
  content?: { score?: number | null } | null;
  performance?: { score?: number | null; skipped?: boolean } | null;
}

const SECTION_WEIGHTS: Record<string, { report: number; content: number; performance: number }> = {
  thesis_defense: { report: 40, content: 25, performance: 20 },
  class_presentation: { report: 35, content: 25, performance: 20 },
  competition: { report: 30, content: 25, performance: 20 },
};

/** Returns a 0-10 present score (1 decimal), or 0 when no section data is available. */
export function computePresentScore(analysis: AnalysisLike | null | undefined): number {
  if (!analysis) return 0;

  const weights = SECTION_WEIGHTS[analysis.presentationMode || ''] || SECTION_WEIGHTS.thesis_defense;

  const sections: Array<{ score: number; weight: number }> = [];
  const push = (raw: number | null | undefined, weight: number, skipped?: boolean) => {
    if (skipped) return;
    if (typeof raw !== 'number' || Number.isNaN(raw)) return;
    sections.push({ score: raw, weight }); // raw is 0-100
  };

  push(analysis.report?.score, weights.report);
  push(analysis.content?.score, weights.content);
  push(analysis.performance?.score, weights.performance, analysis.performance?.skipped);

  if (sections.length === 0) return 0;

  const totalWeight = sections.reduce((s, x) => s + x.weight, 0);
  const weighted = sections.reduce((s, x) => s + x.score * x.weight, 0) / totalWeight; // 0-100
  return Math.round((weighted / 10) * 10) / 10; // 0-10, 1 decimal
}
