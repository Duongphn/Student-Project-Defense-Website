/**
 * Pure derivation helpers cho Dashboard "trung tâm tiến bộ".
 * Không import model/DB — controller fetch dữ liệu rồi gọi các hàm này.
 * Mọi điểm số chuẩn hóa về thang 0-10, làm tròn 1 chữ số.
 */

export type ProgressSource = 'analysis' | 'qa' | 'defense' | 'speaking';

export interface ProgressPoint {
  date: string; // ISO
  source: ProgressSource;
  score: number; // 0-10, 1 dp
  title: string;
  refId: string; // AnalysisResult._id | QASession._id
  documentId?: string; // deep-link mở lại trang Analysis
}

// Shape tối thiểu đọc từ AnalysisResult.find().lean() — section scores lưu 0-100.
export interface AnalysisLike {
  _id: unknown;
  documentId?: unknown;
  overallScore: number;
  createdAt: Date | string;
  report?: { score: number; suggestions?: unknown[]; improvements?: unknown[] };
  content?: { score: number; suggestions?: unknown[]; improvements?: unknown[] };
  performance?: { score: number | null; suggestions?: unknown[]; improvements?: unknown[] };
}

// Shape tối thiểu đọc từ QASession.find().lean().
export interface QASessionLike {
  _id: unknown;
  sessionKind: 'typed' | 'mock_defense' | 'english_speaking';
  averageScore: number;
  createdAt: Date | string;
  topic?: string;
  subjectLabel?: string;
  documentId?: unknown;
  answeredCount: number;
  totalQuestions: number;
}

export interface WeakSpot { label: string; occurrences: number; avgScore: number }
export interface Recommendation {
  text: string;
  targetPage: 'qa' | 'defense' | 'english' | 'analysis' | 'upload';
}
export interface FreeInsights {
  weakSpots: WeakSpot[];
  recurringSuggestions: string[];
  recommendations: Recommendation[];
  sampleSize: number;
}

const KIND_TO_SOURCE: Record<QASessionLike['sessionKind'], ProgressSource> = {
  typed: 'qa',
  mock_defense: 'defense',
  english_speaking: 'speaking',
};

const KIND_TITLE_FALLBACK: Record<QASessionLike['sessionKind'], string> = {
  typed: 'Q&A phản biện',
  mock_defense: 'Mock Defense',
  english_speaking: 'Luyện nói tiếng Anh',
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp10 = (n: number) => Math.min(10, Math.max(0, Number.isFinite(n) ? n : 0));
const toMs = (d: Date | string) => {
  const t = typeof d === 'string' ? Date.parse(d) : d?.getTime?.() ?? NaN;
  return Number.isNaN(t) ? 0 : t;
};

export function buildProgressPoints(analyses: AnalysisLike[], qaSessions: QASessionLike[]): ProgressPoint[] {
  const points: ProgressPoint[] = [];
  for (const a of analyses) {
    points.push({
      date: new Date(toMs(a.createdAt)).toISOString(),
      source: 'analysis',
      score: round1(clamp10(a.overallScore)),
      title: 'Phân tích tài liệu',
      refId: String(a._id),
      documentId: a.documentId ? String(a.documentId) : undefined,
    });
  }
  for (const s of qaSessions) {
    points.push({
      date: new Date(toMs(s.createdAt)).toISOString(),
      source: KIND_TO_SOURCE[s.sessionKind] ?? 'qa',
      score: round1(clamp10(s.averageScore)),
      title: s.topic || s.subjectLabel || KIND_TITLE_FALLBACK[s.sessionKind] || 'Luyện tập',
      refId: String(s._id),
      documentId: s.documentId ? String(s.documentId) : undefined,
    });
  }
  return points.sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
}

export function filterByRange(
  points: ProgressPoint[],
  range: '30d' | '90d' | 'all',
  nowMs: number,
): ProgressPoint[] {
  if (range === 'all') return points;
  const days = range === '30d' ? 30 : 90;
  const cutoff = nowMs - days * 86_400_000;
  return points.filter((p) => Date.parse(p.date) >= cutoff);
}

// Suggestion trong AnalysisResult là (string | { point: string })[].
const feedbackText = (x: unknown): string => {
  if (typeof x === 'string') return x.trim();
  if (x && typeof x === 'object' && typeof (x as { point?: unknown }).point === 'string') {
    return ((x as { point: string }).point).trim();
  }
  return '';
};

const SECTION_LABELS = [
  { key: 'report' as const, label: 'Báo cáo' },
  { key: 'content' as const, label: 'Nội dung' },
  { key: 'performance' as const, label: 'Phong thái' },
];

const SOURCE_WEAK_LABELS: Record<ProgressSource, string> = {
  analysis: 'Phân tích tài liệu', // không dùng làm weak-spot label (đã tách theo section)
  qa: 'Phản biện',
  defense: 'Trình bày Mock Defense',
  speaking: 'Speaking tiếng Anh',
};

const LABEL_TO_TARGET: Record<string, Recommendation['targetPage']> = {
  'Báo cáo': 'analysis',
  'Nội dung': 'analysis',
  'Phong thái': 'defense',
  'Phản biện': 'qa',
  'Trình bày Mock Defense': 'defense',
  'Speaking tiếng Anh': 'english',
};

export function buildFreeInsights(
  analyses: AnalysisLike[],
  qaSessions: QASessionLike[],
  opts: { windowSize?: number; threshold?: number } = {},
): FreeInsights {
  const windowSize = opts.windowSize ?? 10;
  const threshold = opts.threshold ?? 6;

  // Cửa sổ = windowSize lần luyện GẦN NHẤT trên cả 2 nguồn (sort desc theo createdAt).
  const merged: Array<{ kind: 'analysis'; item: AnalysisLike } | { kind: 'qa'; item: QASessionLike }> = [
    ...analyses.map((item) => ({ kind: 'analysis' as const, item })),
    ...qaSessions.map((item) => ({ kind: 'qa' as const, item })),
  ]
    .sort((a, b) => toMs(b.item.createdAt) - toMs(a.item.createdAt))
    .slice(0, windowSize);

  const sampleSize = merged.length;
  if (sampleSize === 0) {
    return {
      weakSpots: [],
      recurringSuggestions: [],
      recommendations: [
        { text: 'Tải tài liệu đầu tiên lên để AI phân tích và bắt đầu theo dõi tiến bộ.', targetPage: 'upload' },
      ],
      sampleSize: 0,
    };
  }

  // Gom điểm theo nhãn: section của analysis (0-100 → /10) + điểm phiên theo nguồn.
  const byLabel = new Map<string, number[]>();
  const push = (label: string, score10: number) => {
    const arr = byLabel.get(label) ?? [];
    arr.push(clamp10(score10));
    byLabel.set(label, arr);
  };
  const suggestionCounts = new Map<string, { count: number; original: string }>();

  for (const entry of merged) {
    if (entry.kind === 'analysis') {
      const a = entry.item;
      for (const { key, label } of SECTION_LABELS) {
        const section = a[key];
        if (section && typeof section.score === 'number') push(label, section.score / 10);
        for (const raw of [...(section?.suggestions ?? []), ...(section?.improvements ?? [])]) {
          const text = feedbackText(raw);
          if (!text) continue;
          const norm = text.toLowerCase();
          const cur = suggestionCounts.get(norm);
          if (cur) cur.count += 1;
          else suggestionCounts.set(norm, { count: 1, original: text });
        }
      }
    } else {
      const s = entry.item;
      push(SOURCE_WEAK_LABELS[KIND_TO_SOURCE[s.sessionKind] ?? 'qa'], s.averageScore);
    }
  }

  const weakSpots: WeakSpot[] = [];
  const allAvgs: Array<{ label: string; avg: number }> = [];
  for (const [label, scores] of byLabel) {
    const avg = round1(scores.reduce((s, x) => s + x, 0) / scores.length);
    allAvgs.push({ label, avg });
    if (scores.length >= 2 && avg < threshold) {
      weakSpots.push({ label, occurrences: scores.length, avgScore: avg });
    }
  }
  weakSpots.sort((a, b) => a.avgScore - b.avgScore);

  const recurringSuggestions = [...suggestionCounts.values()]
    .filter((v) => v.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((v) => v.original);

  const recommendations: Recommendation[] = weakSpots.slice(0, 3).map((w) => ({
    text: `${w.label} đang ở mức ${w.avgScore}/10 qua ${w.occurrences} lần gần nhất — nên luyện thêm.`,
    targetPage: LABEL_TO_TARGET[w.label] ?? 'qa',
  }));
  if (recommendations.length === 0) {
    // Có dữ liệu nhưng không có điểm yếu rõ → gợi ý duy trì mảng thấp nhất.
    const lowest = allAvgs.sort((a, b) => a.avg - b.avg)[0];
    recommendations.push({
      text: lowest
        ? `Phong độ ổn định! ${lowest.label} (${lowest.avg}/10) là mảng thấp nhất — luyện thêm để bứt phá.`
        : 'Tiếp tục luyện tập đều đặn để giữ phong độ.',
      targetPage: lowest ? (LABEL_TO_TARGET[lowest.label] ?? 'qa') : 'qa',
    });
  }

  return { weakSpots, recurringSuggestions, recommendations, sampleSize };
}

/** Text block tiếng Việt gọn cho prompt phân tích sâu — KHÔNG chứa nội dung tài liệu gốc. */
export function buildInsightSummary(points: ProgressPoint[], free: FreeInsights): string {
  const bySource = new Map<ProgressSource, ProgressPoint[]>();
  for (const p of points) {
    const arr = bySource.get(p.source) ?? [];
    arr.push(p);
    bySource.set(p.source, arr);
  }
  const sourceNames: Record<ProgressSource, string> = {
    analysis: 'Phân tích tài liệu',
    qa: 'Q&A phản biện',
    defense: 'Mock Defense (nói)',
    speaking: 'Luyện nói tiếng Anh',
  };
  const lines: string[] = [];
  for (const [source, pts] of bySource) {
    const recent = pts.slice(-8).map((p) => `${p.score}`).join(', ');
    lines.push(`- ${sourceNames[source]}: ${pts.length} lần, điểm gần nhất → cũ hơn: [${recent}]`);
  }
  if (free.weakSpots.length) {
    lines.push(`- Điểm yếu lặp lại: ${free.weakSpots.map((w) => `${w.label} (${w.avgScore}/10, ${w.occurrences} lần)`).join('; ')}`);
  }
  if (free.recurringSuggestions.length) {
    lines.push(`- Góp ý lặp lại từ các báo cáo: ${free.recurringSuggestions.join(' | ')}`);
  }
  return lines.join('\n').slice(0, 3500);
}
