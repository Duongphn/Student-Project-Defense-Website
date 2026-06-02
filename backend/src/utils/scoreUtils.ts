/**
 * Derive the "Thuyết trình" (present) skill score (0-10) from a document's analysis,
 * EXCLUDING the AI-estimated qaScore. The real "Phản biện" score comes from completed
 * Q&A practice instead. Section scores are stored 0-100; we renormalize over the
 * usable sections (skipping performance when no video).
 *
 * Mirrors frontend computePresentScore so server and client agree.
 */
interface AnalysisLike {
  report?: { score?: number | null } | null;
  content?: { score?: number | null } | null;
  performance?: { score?: number | null; skipped?: boolean } | null;
}

export function presentScoreFromAnalysis(analysis: AnalysisLike | null | undefined): number {
  if (!analysis) return 0;

  const sections: Array<{ score: number; weight: number }> = [];
  const push = (raw: number | null | undefined, weight: number, skipped?: boolean) => {
    if (skipped) return;
    if (typeof raw !== 'number' || Number.isNaN(raw)) return;
    sections.push({ score: raw, weight });
  };

  push(analysis.report?.score, 40);
  push(analysis.content?.score, 25);
  push(analysis.performance?.score, 20, analysis.performance?.skipped ?? undefined);

  if (sections.length === 0) return 0;

  const totalWeight = sections.reduce((s, x) => s + x.weight, 0);
  const weighted = sections.reduce((s, x) => s + x.score * x.weight, 0) / totalWeight; // 0-100
  return Math.round((weighted / 10) * 10) / 10; // 0-10, 1 decimal
}

export function verdictBand(score: number): string {
  if (score >= 8.5) return 'Xuất sắc';
  if (score >= 7) return 'Khá';
  if (score >= 5.5) return 'Trung bình';
  return 'Cần cải thiện';
}
