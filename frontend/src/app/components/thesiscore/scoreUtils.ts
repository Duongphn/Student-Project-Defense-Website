/**
 * Derive the "Thuyết trình" (present) skill score from a document's analysis,
 * EXCLUDING the AI-estimated qaScore. The real "Phản biện" (rebuttal) score comes
 * from completed Q&A practice instead (see backend getDocumentQAScore).
 *
 * Base weights mirror the live thesis_defense weighting minus Q&A:
 *   report 40 : content 25 : performance 20  (renormalized to the usable sections)
 * When performance is skipped (no video), its weight is redistributed to the rest.
 */
interface AnalysisLike {
  report?: { score?: number | null } | null;
  content?: { score?: number | null } | null;
  performance?: { score?: number | null; skipped?: boolean } | null;
}

/** Returns a 0-10 present score (1 decimal), or 0 when no section data is available. */
export function computePresentScore(analysis: AnalysisLike | null | undefined): number {
  if (!analysis) return 0;

  const sections: Array<{ score: number; weight: number }> = [];
  const push = (raw: number | null | undefined, weight: number, skipped?: boolean) => {
    if (skipped) return;
    if (typeof raw !== 'number' || Number.isNaN(raw)) return;
    sections.push({ score: raw, weight }); // raw is 0-100
  };

  push(analysis.report?.score, 40);
  push(analysis.content?.score, 25);
  push(analysis.performance?.score, 20, analysis.performance?.skipped);

  if (sections.length === 0) return 0;

  const totalWeight = sections.reduce((s, x) => s + x.weight, 0);
  const weighted = sections.reduce((s, x) => s + x.score * x.weight, 0) / totalWeight; // 0-100
  return Math.round((weighted / 10) * 10) / 10; // 0-10, 1 decimal
}
