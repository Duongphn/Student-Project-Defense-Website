# Dashboard Progress Hub Implementation Plan (Phase 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biến Dashboard thành trung tâm tiến bộ: biểu đồ gộp 4 nguồn điểm, lịch sử luyện tập hợp nhất mở lại được báo cáo gốc, gợi ý cải thiện miễn phí + phân tích sâu AI (1 credit).

**Architecture:** Backend thêm 4 endpoint vào `dashboard.routes.ts`, logic derivation thuần đặt trong `utils/progressData.ts` (test được không cần DB). Kết quả AI sâu lưu vào collection mới `ProgressInsight` (1 doc/user, upsert). Frontend thêm 3 component mới vào `thesiscore/` và tích hợp vào `Dashboard.tsx`; mở lại báo cáo cũ qua localStorage key (pattern `analysisDocumentId` sẵn có).

**Tech Stack:** Express + Mongoose + @google/genai (backend), React + recharts + motion (frontend), zod validate AI output.

**Spec:** `docs/superpowers/specs/2026-07-03-dashboard-progress-hub-ux-polish-design.md` (Giai đoạn 1). Giai đoạn 2 (polish sweep) sẽ có plan riêng sau khi plan này hoàn tất.

## Global Constraints

- Điểm chuẩn hóa về thang **0–10, làm tròn 1 chữ số** tại backend (AnalysisResult.overallScore đã 0–10; section scores report/content/performance lưu 0–100 → chia 10; QASession.averageScore đã 0–10).
- Nguồn: `analysis` (AnalysisResult), `qa` (QASession sessionKind typed, hoàn thành theo `completedQAFilter`), `defense` (mock_defense, `answeredCount > 0`), `speaking` (english_speaking, `answeredCount > 0`).
- Chi phí deep insight: **1 credit** — thêm vào `CREDIT_COSTS` và PHẢI thêm dòng tương ứng vào `usageRows` của `PricingPage.tsx` (comment trong credits.config bắt buộc khớp).
- Credit theo pattern chuẩn: `assertSufficient` → `reserve` (atomic, trước AI) → `refund` trong catch. Copy nguyên văn message lỗi từ `english.controller.ts:277-279`.
- Mongoose: mọi field mới phải khai báo đầy đủ trong schema (dự án từng bị strip field lạ).
- Frontend KHÔNG có test runner: verify bằng `npx tsc --noEmit` + `npx vite build` (chạy trong `frontend/`), screenshot chrome-devtools ở 375px + desktop.
- Backend test: file `backend/tests/<name>.test.ts` chạy độc lập bằng `node -r ts-node/register tests/<name>.test.ts` (cwd `backend/`); chạy toàn bộ: `npm test -- --unit`.
- UI copy tiếng Việt; focus ring dùng CSS `outline` (class `tc-focus`), KHÔNG box-shadow; responsive dùng `fluid()/fz/sp/usePhone` từ `@/app/lib/responsive`; lưới chống tràn `repeat(auto-fit, minmax(min(100%, Npx), 1fr))`.
- Không thêm dependency mới (recharts, motion, zod, lucide-react đều đã có).
- Quy trình GitNexus (CLAUDE.md): chạy `gitnexus_impact({target, direction: "upstream"})` trước khi sửa symbol ĐÃ TỒN TẠI; `gitnexus_detect_changes()` trước MỖI commit; cảnh báo user nếu risk HIGH/CRITICAL.
- Commit message kết thúc bằng trailer Co-Authored-By/Claude-Session như các commit trước trong repo.

---

### Task 1: Pure derivation utils — `progressData.ts` (TDD)

**Files:**
- Create: `backend/src/utils/progressData.ts`
- Test: `backend/tests/progressData.test.ts`

**Interfaces:**
- Consumes: không phụ thuộc task nào (pure functions, không import model/DB).
- Produces (Task 2, 3, 4 dùng):
  - `type ProgressSource = 'analysis' | 'qa' | 'defense' | 'speaking'`
  - `interface ProgressPoint { date: string; source: ProgressSource; score: number; title: string; refId: string; documentId?: string }`
  - `interface FreeInsights { weakSpots: WeakSpot[]; recurringSuggestions: string[]; recommendations: Recommendation[]; sampleSize: number }`
  - `buildProgressPoints(analyses: AnalysisLike[], qaSessions: QASessionLike[]): ProgressPoint[]` — sort tăng dần theo date
  - `filterByRange(points: ProgressPoint[], range: '30d' | '90d' | 'all', nowMs: number): ProgressPoint[]`
  - `buildFreeInsights(analyses: AnalysisLike[], qaSessions: QASessionLike[], opts?: { windowSize?: number; threshold?: number }): FreeInsights`
  - `buildInsightSummary(points: ProgressPoint[], free: FreeInsights): string` — text block tiếng Việt cho prompt AI

- [ ] **Step 1: Viết test fail trước**

Tạo `backend/tests/progressData.test.ts`:

```ts
/**
 * Unit test thuần cho utils/progressData — không cần DB.
 * Chạy: node -r ts-node/register tests/progressData.test.ts
 */
import assert from 'assert';
import {
  buildProgressPoints,
  filterByRange,
  buildFreeInsights,
  buildInsightSummary,
} from '../src/utils/progressData';

const DAY = 86_400_000;
const NOW = Date.parse('2026-07-03T00:00:00.000Z');
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();

// ── buildProgressPoints ────────────────────────────────────────────────────────
{
  const analyses = [
    { _id: 'a1', documentId: 'd1', overallScore: 7.25, createdAt: iso(10) },
    { _id: 'a2', documentId: 'd2', overallScore: 8, createdAt: iso(2) },
  ];
  const qa = [
    { _id: 'q1', sessionKind: 'typed' as const, averageScore: 6.5, createdAt: iso(5), subjectLabel: 'CSDL', answeredCount: 5, totalQuestions: 5 },
    { _id: 'q2', sessionKind: 'mock_defense' as const, averageScore: 7.1, createdAt: iso(3), answeredCount: 3, totalQuestions: 3 },
    { _id: 'q3', sessionKind: 'english_speaking' as const, averageScore: 5.9, createdAt: iso(1), topic: 'Microservices', answeredCount: 2, totalQuestions: 2 },
  ];
  const points = buildProgressPoints(analyses as any, qa as any);

  assert.strictEqual(points.length, 5, 'gộp đủ 5 điểm');
  // Sort tăng dần theo thời gian: a1(10d) → q1(5d) → q2(3d) → a2(2d) → q3(1d)
  assert.deepStrictEqual(points.map((p) => p.refId), ['a1', 'q1', 'q2', 'a2', 'q3']);
  assert.deepStrictEqual(points.map((p) => p.source), ['analysis', 'qa', 'defense', 'analysis', 'speaking']);
  assert.strictEqual(points[0].score, 7.3, 'làm tròn 1 chữ số');
  assert.strictEqual(points[0].documentId, 'd1');
  assert.strictEqual(points[1].title, 'CSDL', 'typed lấy subjectLabel');
  assert.strictEqual(points[4].title, 'Microservices', 'speaking lấy topic');
}

// ── filterByRange ──────────────────────────────────────────────────────────────
{
  const points = buildProgressPoints(
    [{ _id: 'a1', documentId: 'd1', overallScore: 7, createdAt: iso(100) }] as any,
    [{ _id: 'q1', sessionKind: 'typed', averageScore: 6, createdAt: iso(10), answeredCount: 1, totalQuestions: 1 }] as any,
  );
  assert.strictEqual(filterByRange(points, 'all', NOW).length, 2);
  assert.strictEqual(filterByRange(points, '90d', NOW).length, 1);
  assert.strictEqual(filterByRange(points, '30d', NOW).length, 1);
}

// ── buildFreeInsights: weak spots lặp lại dưới ngưỡng ─────────────────────────
{
  // 2 analysis đều có report score thấp (40/100 → 4.0) → weak spot 'Báo cáo'
  const analyses = [
    {
      _id: 'a1', documentId: 'd1', overallScore: 5, createdAt: iso(4),
      report: { score: 40, suggestions: ['Bổ sung số liệu thực nghiệm'] },
      content: { score: 80, suggestions: [] },
      performance: { score: null, suggestions: [] },
    },
    {
      _id: 'a2', documentId: 'd2', overallScore: 5.5, createdAt: iso(2),
      report: { score: 45, suggestions: [{ point: 'Bổ sung số liệu thực nghiệm' }] },
      content: { score: 85, suggestions: [] },
      performance: { score: null, suggestions: [] },
    },
  ];
  const qa = [
    { _id: 'q1', sessionKind: 'typed' as const, averageScore: 4.5, createdAt: iso(3), answeredCount: 5, totalQuestions: 5 },
    { _id: 'q2', sessionKind: 'typed' as const, averageScore: 5.0, createdAt: iso(1), answeredCount: 5, totalQuestions: 5 },
  ];
  const free = buildFreeInsights(analyses as any, qa as any);

  assert.strictEqual(free.sampleSize, 4, 'cửa sổ gồm 2 analysis + 2 QA');
  const labels = free.weakSpots.map((w) => w.label);
  assert.ok(labels.includes('Báo cáo'), `weak spot Báo cáo, got ${JSON.stringify(labels)}`);
  assert.ok(labels.includes('Phản biện'), 'weak spot Phản biện (QA avg < 6, 2 lần)');
  assert.ok(!labels.includes('Nội dung'), 'Nội dung 8.0-8.5 không phải weak spot');
  // Suggestion lặp 2 lần (string + {point}) → recurring
  assert.ok(
    free.recurringSuggestions.includes('Bổ sung số liệu thực nghiệm'),
    `recurring suggestions, got ${JSON.stringify(free.recurringSuggestions)}`,
  );
  // Recommendation trỏ đúng trang
  const targets = free.recommendations.map((r) => r.targetPage);
  assert.ok(targets.includes('qa'), 'Phản biện yếu → gợi ý trang qa');
  assert.ok(targets.includes('analysis'), 'Báo cáo yếu → gợi ý trang analysis');
}

// ── buildFreeInsights: không có dữ liệu ───────────────────────────────────────
{
  const free = buildFreeInsights([], []);
  assert.strictEqual(free.sampleSize, 0);
  assert.strictEqual(free.weakSpots.length, 0);
  assert.strictEqual(free.recommendations.length, 1, 'chỉ 1 gợi ý bắt đầu');
  assert.strictEqual(free.recommendations[0].targetPage, 'upload');
}

// ── buildFreeInsights: có dữ liệu nhưng không có điểm yếu ─────────────────────
{
  const qa = [
    { _id: 'q1', sessionKind: 'typed' as const, averageScore: 8.5, createdAt: iso(3), answeredCount: 5, totalQuestions: 5 },
    { _id: 'q2', sessionKind: 'typed' as const, averageScore: 9.0, createdAt: iso(1), answeredCount: 5, totalQuestions: 5 },
  ];
  const free = buildFreeInsights([], qa as any);
  assert.strictEqual(free.weakSpots.length, 0);
  assert.ok(free.recommendations.length >= 1, 'vẫn có gợi ý duy trì');
}

// ── buildInsightSummary ───────────────────────────────────────────────────────
{
  const analyses = [{ _id: 'a1', documentId: 'd1', overallScore: 7, createdAt: iso(2) }];
  const qa = [{ _id: 'q1', sessionKind: 'typed' as const, averageScore: 4, createdAt: iso(1), answeredCount: 5, totalQuestions: 5 }];
  const points = buildProgressPoints(analyses as any, qa as any);
  const free = buildFreeInsights(analyses as any, qa as any);
  const summary = buildInsightSummary(points, free);
  assert.ok(summary.includes('7'), 'summary chứa điểm analysis');
  assert.ok(summary.length < 4000, 'summary gọn cho prompt');
}

console.log('✓ progressData: all tests passed');
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

```powershell
cd "C:\Student Project Defense Website\backend"; node -r ts-node/register tests/progressData.test.ts
```
Expected: FAIL — `Cannot find module '../src/utils/progressData'`.

- [ ] **Step 3: Viết implementation**

Tạo `backend/src/utils/progressData.ts`:

```ts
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
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

```powershell
cd "C:\Student Project Defense Website\backend"; node -r ts-node/register tests/progressData.test.ts
```
Expected: `✓ progressData: all tests passed`

- [ ] **Step 5: Backend build + toàn bộ unit test vẫn xanh**

```powershell
cd "C:\Student Project Defense Website\backend"; npx tsc --noEmit; npm test -- --unit
```
Expected: 0 lỗi tsc; tất cả test PASS.

- [ ] **Step 6: gitnexus_detect_changes rồi commit**

Chạy `gitnexus_detect_changes({scope: "all", repo: "Student Project Defense Website"})` — expected: chỉ symbol mới trong `progressData.ts`, risk none/low.

```bash
git add backend/src/utils/progressData.ts backend/tests/progressData.test.ts
git commit -m "feat(dashboard): pure progress derivation utils (points, range, free insights)"
```

---

### Task 2: Endpoints `GET /dashboard/progress` + `GET /dashboard/history`

**Files:**
- Modify: `backend/src/controllers/dashboard.controller.ts` (thêm handler cuối file)
- Modify: `backend/src/routes/dashboard.routes.ts`

**Interfaces:**
- Consumes: Task 1 (`buildProgressPoints`, `filterByRange`, `ProgressSource`, `ProgressPoint`), `completedQAFilter` (`utils/qaFilters`), `parsePagination` (`utils/pagination`).
- Produces:
  - `GET /api/dashboard/progress?range=30d|90d|all` → `{ success: true, data: ProgressPoint[] }` (tăng dần theo date)
  - `GET /api/dashboard/history?offset=&limit=&source=` → `{ success: true, data: { items: ProgressPoint[], total: number } }` (giảm dần theo date)
  - Helper nội bộ `fetchProgressInputs(userId)` — Task 3/4 tái dùng cho insights.

- [ ] **Step 1: Impact check trước khi sửa file có sẵn**

Chạy `gitnexus_impact({target: "getActivities", direction: "upstream", repo: "Student Project Defense Website"})` (đại diện cho dashboard.controller — ta chỉ THÊM handler mới, không sửa handler cũ). Expected: risk thấp; báo lại user nếu HIGH/CRITICAL.

- [ ] **Step 2: Thêm handler vào `dashboard.controller.ts`**

Thêm import ở đầu file (giữ nguyên các import cũ):

```ts
import {
  buildProgressPoints,
  filterByRange,
  ProgressSource,
} from '../utils/progressData';
```

Thêm cuối file:

```ts
// ── Trung tâm tiến bộ: điểm hợp nhất 4 nguồn ──────────────────────────────────
// analysis = AnalysisResult; qa = QASession typed HOÀN THÀNH (completedQAFilter);
// defense/speaking = QASession nói có ít nhất 1 câu đã trả lời.
const SPOKEN_KINDS = ['mock_defense', 'english_speaking'] as const;

const fetchProgressInputs = async (userId: unknown, richSelect = false) => {
  const analysisSelect = richSelect
    ? 'overallScore createdAt documentId report content performance'
    : 'overallScore createdAt documentId';
  const [analyses, qaSessions] = await Promise.all([
    AnalysisResult.find({ userId }).select(analysisSelect).lean(),
    QASession.find({
      $or: [
        completedQAFilter(userId),
        { userId, sessionKind: { $in: SPOKEN_KINDS }, answeredCount: { $gt: 0 } },
      ],
    })
      .select('sessionKind averageScore createdAt topic subjectLabel documentId answeredCount totalQuestions')
      .lean(),
  ]);
  return { analyses, qaSessions };
};

export const getProgress = asyncHandler(async (req: AuthRequest, res: Response) => {
  const range = req.query.range === '30d' ? '30d' : req.query.range === '90d' ? '90d' : 'all';
  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id);
  const points = filterByRange(buildProgressPoints(analyses as any, qaSessions as any), range, Date.now());
  res.json({ success: true, data: points });
});

const HISTORY_SOURCES: ProgressSource[] = ['analysis', 'qa', 'defense', 'speaking'];

export const getHistory = asyncHandler(async (req: AuthRequest, res: Response) => {
  const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
  const { offset } = parsePagination(req);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 10;
  const source = HISTORY_SOURCES.includes(req.query.source as ProgressSource)
    ? (req.query.source as ProgressSource)
    : undefined;

  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id);
  let points = buildProgressPoints(analyses as any, qaSessions as any).reverse(); // mới nhất trước
  if (source) points = points.filter((p) => p.source === source);

  res.json({
    success: true,
    data: { items: points.slice(offset, offset + limit), total: points.length },
  });
});
```

- [ ] **Step 3: Đăng ký route trong `dashboard.routes.ts`**

```ts
router.get('/progress', dashboardController.getProgress);
router.get('/history', dashboardController.getHistory);
```
(thêm sau dòng `router.get('/activities', ...)`)

- [ ] **Step 4: Build + verify bằng API thật**

```powershell
cd "C:\Student Project Defense Website\backend"; npx tsc --noEmit
```
Expected: 0 lỗi.

Khởi động backend (cần MongoDB local 27017 — xem memory "Running app locally"), rồi login bằng tài khoản test nội bộ (memory "Test accounts") để lấy accessToken:

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/login -ContentType 'application/json' -Body (@{ email = $env:TEST_EMAIL; password = $env:TEST_PASSWORD } | ConvertTo-Json)
$h = @{ Authorization = "Bearer $($login.data.accessToken)" }
Invoke-RestMethod -Uri 'http://localhost:5000/api/dashboard/progress?range=all' -Headers $h | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri 'http://localhost:5000/api/dashboard/history?limit=5' -Headers $h | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri 'http://localhost:5000/api/dashboard/history?source=defense' -Headers $h | ConvertTo-Json -Depth 5
```
Expected: `data` là mảng điểm 0-10 sort đúng chiều; user test có dữ liệu defense → items chỉ chứa source=defense; user không dữ liệu → mảng rỗng, không lỗi.

- [ ] **Step 5: detect_changes + commit**

`gitnexus_detect_changes({scope: "all", repo: "Student Project Defense Website"})` — expected: chỉ dashboard controller/routes; không đụng handler cũ.

```bash
git add backend/src/controllers/dashboard.controller.ts backend/src/routes/dashboard.routes.ts
git commit -m "feat(dashboard): unified progress + practice history endpoints"
```

---

### Task 3: Model `ProgressInsight` + credit config + `GET /dashboard/insights`

**Files:**
- Create: `backend/src/models/ProgressInsight.ts`
- Modify: `backend/src/config/credits.config.ts`
- Modify: `backend/src/controllers/dashboard.controller.ts`
- Modify: `backend/src/routes/dashboard.routes.ts`

**Interfaces:**
- Consumes: Task 1 (`buildFreeInsights`), Task 2 (`fetchProgressInputs`).
- Produces:
  - Model `ProgressInsight` — fields: `userId (unique)`, `overview: string`, `actions: {title, detail}[]`, `roadmap: string`, `sampleSize: number`, timestamps. Task 4 upsert vào đây.
  - `CREDIT_COSTS.DEEP_INSIGHT = 1`
  - `GET /api/dashboard/insights` → `{ success: true, data: { free: FreeInsights, deep: { overview, actions, roadmap, createdAt } | null } }`

- [ ] **Step 1: Tạo model**

`backend/src/models/ProgressInsight.ts`:

```ts
import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

// Kết quả "Phân tích sâu bằng AI" trên Dashboard — mỗi user giữ đúng 1 bản mới nhất
// (upsert khi generate lại). Tách khỏi User để không phình user document.
export interface IProgressInsight extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  overview: string;
  actions: { title: string; detail: string }[];
  roadmap: string;
  sampleSize: number;
  createdAt: Date;
  updatedAt: Date;
}

const actionSchema = new Schema(
  {
    title: { type: String, required: true },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

const progressInsightSchema = new Schema<IProgressInsight>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    overview: { type: String, default: '' },
    actions: { type: [actionSchema], default: [] },
    roadmap: { type: String, default: '' },
    sampleSize: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ProgressInsight = mongoose.model<IProgressInsight>('ProgressInsight', progressInsightSchema);
```

- [ ] **Step 2: Thêm chi phí vào `credits.config.ts`**

Thêm dòng vào object `CREDIT_COSTS` (giữ comment đầu file):

```ts
  DEEP_INSIGHT: 1, // POST /dashboard/insights/deep — Phân tích tiến bộ sâu bằng AI trên Dashboard
```

- [ ] **Step 3: Thêm `getInsights` vào dashboard.controller.ts**

Thêm import:

```ts
import { ProgressInsight } from '../models/ProgressInsight';
import { buildFreeInsights, buildInsightSummary } from '../utils/progressData';
```
(gộp `buildFreeInsights, buildInsightSummary` vào dòng import progressData sẵn có từ Task 2)

Thêm handler:

```ts
export const getInsights = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id, true);
  const free = buildFreeInsights(analyses as any, qaSessions as any);
  const deep = await ProgressInsight.findOne({ userId: req.user!._id }).lean();
  res.json({
    success: true,
    data: {
      free,
      deep: deep
        ? { overview: deep.overview, actions: deep.actions, roadmap: deep.roadmap, createdAt: deep.createdAt }
        : null,
    },
  });
});
```

Route trong `dashboard.routes.ts`:

```ts
router.get('/insights', dashboardController.getInsights);
```

- [ ] **Step 4: Build + verify**

```powershell
cd "C:\Student Project Defense Website\backend"; npx tsc --noEmit
```
Rồi với server chạy + `$h` từ Task 2 Step 4:

```powershell
Invoke-RestMethod -Uri 'http://localhost:5000/api/dashboard/insights' -Headers $h | ConvertTo-Json -Depth 6
```
Expected: `data.free.sampleSize` ≥ 0, `data.deep` = null (chưa generate), user trống → recommendations có đúng 1 mục targetPage `upload`.

- [ ] **Step 5: detect_changes + commit**

```bash
git add backend/src/models/ProgressInsight.ts backend/src/config/credits.config.ts backend/src/controllers/dashboard.controller.ts backend/src/routes/dashboard.routes.ts
git commit -m "feat(dashboard): free insights endpoint + ProgressInsight model + DEEP_INSIGHT credit cost"
```

---

### Task 4: AI deep insight — `POST /dashboard/insights/deep` + PricingPage row

**Files:**
- Modify: `backend/src/services/ai.schemas.ts` (thêm schema + zod cuối các nhóm tương ứng)
- Modify: `backend/src/services/ai.service.ts` (thêm static method)
- Modify: `backend/src/controllers/dashboard.controller.ts`
- Modify: `backend/src/routes/dashboard.routes.ts`
- Modify: `frontend/src/app/components/PricingPage.tsx` (usageRows)

**Interfaces:**
- Consumes: Task 1 (`buildInsightSummary`, `buildProgressPoints`, `buildFreeInsights`), Task 2 (`fetchProgressInputs`), Task 3 (`ProgressInsight`, `CREDIT_COSTS.DEEP_INSIGHT`), credit.service (`assertSufficient`, `reserve`, `refund`).
- Produces:
  - `AIService.generateProgressInsight(summary: string): Promise<{ overview: string; actions: { title: string; detail: string }[]; roadmap: string }>`
  - `POST /api/dashboard/insights/deep` → `{ success: true, data: { overview, actions, roadmap, createdAt } }`; 402 khi thiếu credit; 400 khi chưa có dữ liệu luyện tập.

- [ ] **Step 1: Impact check**

`gitnexus_impact({target: "AIService", direction: "upstream", repo: "Student Project Defense Website"})` — AIService có nhiều caller; ta CHỈ THÊM method mới, không sửa method cũ. Báo user nếu HIGH/CRITICAL rồi tiếp tục với nguyên tắc additive-only.

- [ ] **Step 2: Thêm schema vào `ai.schemas.ts`**

Cạnh `followUpQuestionSchema` (nhóm genai schema):

```ts
export const progressInsightResponseSchema = {
  type: Type.OBJECT,
  required: ['overview', 'actions', 'roadmap'],
  properties: {
    overview: { type: Type.STRING, description: 'Nhận xét tổng quan 2-3 câu về xu hướng tiến bộ của sinh viên' },
    actions: {
      type: Type.ARRAY,
      description: '3-5 hành động cải thiện cụ thể, sắp theo độ ưu tiên',
      items: {
        type: Type.OBJECT,
        required: ['title', 'detail'],
        properties: {
          title: { type: Type.STRING, description: 'Tên hành động, ngắn gọn' },
          detail: { type: Type.STRING, description: 'Cách thực hiện cụ thể trong app hoặc khi luyện tập' },
        },
      },
    },
    roadmap: { type: Type.STRING, description: 'Lộ trình luyện tập gợi ý cho 1-2 tuần tới' },
  },
};
```

Cạnh `zFollowUpQuestion` (nhóm zod):

```ts
export const zProgressInsight = z.object({
  overview: z.string().default(''),
  actions: z
    .array(z.object({ title: z.string(), detail: z.string().optional().default('') }))
    .default([]),
  roadmap: z.string().default(''),
});
```

- [ ] **Step 3: Thêm method vào `ai.service.ts`**

Thêm `progressInsightResponseSchema, zProgressInsight` vào import từ `./ai.schemas`. Thêm static method vào class `AIService` (cạnh `generateFollowUpQuestion`):

```ts
  // ── Phân tích tiến bộ sâu cho Dashboard (summary đã ẩn nội dung tài liệu gốc) ──
  static async generateProgressInsight(
    summary: string,
  ): Promise<{ overview: string; actions: { title: string; detail: string }[]; roadmap: string }> {
    const prompt = `Bạn là huấn luyện viên kỹ năng thuyết trình & phản biện cho sinh viên đại học Việt Nam.
Dưới đây là dữ liệu luyện tập gần đây của một sinh viên trên nền tảng ThesisCore
(điểm thang 0-10; các nguồn: phân tích tài liệu, Q&A phản biện, Mock Defense nói, luyện nói tiếng Anh):

${sanitizeForPrompt(summary)}

Hãy trả JSON đúng schema với:
- "overview": 2-3 câu nhận xét tổng quan về xu hướng (tiến bộ/chững lại/không đều), giọng khích lệ nhưng thẳng thắn.
- "actions": 3-5 hành động cải thiện CỤ THỂ, ưu tiên điểm yếu lặp lại, mỗi hành động nói rõ luyện bằng tính năng nào (Q&A phản biện / Mock Defense / Luyện nói tiếng Anh / cải thiện tài liệu rồi phân tích lại).
- "roadmap": lộ trình ngắn 1-2 tuần tới, 2-3 câu.
Viết hoàn toàn bằng tiếng Việt.`;

    const resp = await withRetry(() =>
      genContent({
        model: GRADING_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: progressInsightResponseSchema as any,
          ...GEN_TUNING.analysis,
        },
      }),
    );

    try {
      const parsed = zProgressInsight.parse(safeJsonParse(resp.text || '{}'));
      if (!parsed.overview.trim() || parsed.actions.length === 0) {
        throw new Error('AI progress insight trả nội dung rỗng');
      }
      return parsed;
    } catch (e) {
      logger.error({ err: e, responseText: resp.text?.slice(0, 500) }, '[ai.generateProgressInsight] schema validation failed');
      throw new Error('AI không tạo được phân tích tiến bộ hợp lệ');
    }
  }
```

Lưu ý: `sanitizeForPrompt`, `safeJsonParse`, `withRetry`, `genContent`, `GRADING_MODEL`, `GEN_TUNING`, `logger` đều đã có trong file — không import thêm ngoài 2 schema.

- [ ] **Step 4: Endpoint + rate limit**

`dashboard.controller.ts` — thêm import:

```ts
import * as creditService from '../services/credit.service';
import { CREDIT_COSTS } from '../config/credits.config';
import { AIService } from '../services/ai.service';
import { ApiError } from '../utils/ApiError';
import { buildProgressPoints as buildPoints } from '../utils/progressData';
```
(LƯU Ý: `buildProgressPoints` đã import ở Task 2 — KHÔNG import trùng; chỉ thêm creditService/CREDIT_COSTS/AIService/ApiError vào các dòng import hiện có.)

Thêm handler:

```ts
export const generateDeepInsight = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { analyses, qaSessions } = await fetchProgressInputs(req.user!._id, true);
  const free = buildFreeInsights(analyses as any, qaSessions as any);
  if (free.sampleSize === 0) {
    throw ApiError.badRequest('Chưa có dữ liệu luyện tập để phân tích. Hãy hoàn thành ít nhất một lần luyện trước.');
  }

  creditService.assertSufficient(req.user!, CREDIT_COSTS.DEEP_INSIGHT);
  const isAdmin = !!req.user!.isAdmin;
  const reservation = await creditService.reserve(req.user!._id, CREDIT_COSTS.DEEP_INSIGHT, isAdmin);
  if (!reservation.ok) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${CREDIT_COSTS.DEEP_INSIGHT}, bạn còn ${reservation.balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }

  try {
    const points = buildProgressPoints(analyses as any, qaSessions as any);
    const insight = await AIService.generateProgressInsight(buildInsightSummary(points, free));
    const saved = await ProgressInsight.findOneAndUpdate(
      { userId: req.user!._id },
      { ...insight, sampleSize: free.sampleSize },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({
      success: true,
      data: { overview: saved!.overview, actions: saved!.actions, roadmap: saved!.roadmap, createdAt: saved!.createdAt },
    });
  } catch (err) {
    await creditService.refund(req.user!._id, CREDIT_COSTS.DEEP_INSIGHT, isAdmin);
    throw err;
  }
});
```

`dashboard.routes.ts` — thêm limiter giống english.routes:

```ts
import rateLimit from 'express-rate-limit';

const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.post('/insights/deep', aiLimiter, dashboardController.generateDeepInsight);
```

- [ ] **Step 5: PricingPage usageRows**

Trong `frontend/src/app/components/PricingPage.tsx`, thêm một phần tử vào mảng `usageRows` (sau row Mock Defense / row cuối cùng có cost > 0, giữ đúng shape `{feat, desc, cost, unit, Icon, tintBg, tintFg}` — copy Icon/tint từ một row hiện có cùng tông, ví dụ dùng `Icon: Zap`, `tintBg: 'bg-blue-50'`, `tintFg: 'text-blue-600'` nếu các row khác dùng pattern này — đọc 2 row liền trước để khớp giá trị thực tế):

```ts
  {
    feat: 'Phân tích tiến bộ sâu bằng AI',
    desc: 'AI tổng hợp toàn bộ lịch sử luyện tập và đề xuất lộ trình cải thiện trên Dashboard.',
    cost: 1,
    unit: 'lần',
    Icon: Zap,
    tintBg: 'bg-blue-50',
    tintFg: 'text-blue-600',
  },
```

- [ ] **Step 6: Verify end-to-end credit flow**

```powershell
cd "C:\Student Project Defense Website\backend"; npx tsc --noEmit
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit
```

Với server chạy + `$h` (tài khoản test THƯỜNG, không admin, có dữ liệu luyện tập):

```powershell
$before = (Invoke-RestMethod -Uri 'http://localhost:5000/api/users/me' -Headers $h).data.credits
Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/dashboard/insights/deep' -Headers $h | ConvertTo-Json -Depth 6
$after = (Invoke-RestMethod -Uri 'http://localhost:5000/api/users/me' -Headers $h).data.credits
"$before -> $after"
```
Expected: response có overview/actions/roadmap tiếng Việt; credits giảm đúng 1; `GET /dashboard/insights` giờ trả `deep` khác null. Gọi lại khi credits = 0 → HTTP 402 với message "Không đủ credit". (Refund path: tắt mạng/API key sai → credits KHÔNG đổi.)

- [ ] **Step 7: detect_changes + commit**

```bash
git add backend/src/services/ai.schemas.ts backend/src/services/ai.service.ts backend/src/controllers/dashboard.controller.ts backend/src/routes/dashboard.routes.ts frontend/src/app/components/PricingPage.tsx
git commit -m "feat(dashboard): AI deep progress insight (1 credit, reserve/refund) + pricing row"
```

---

### Task 5: Frontend API client + deep-link mở lại báo cáo cũ

**Files:**
- Modify: `frontend/src/services/api.ts` (mở rộng `dashboardAPI`, dòng 539-544)
- Modify: `frontend/src/app/components/defense/MockDefensePage.tsx`
- Modify: `frontend/src/app/components/EnglishLearningPage.tsx`
- Modify: `frontend/src/app/components/QASimulatorPage.tsx`

**Interfaces:**
- Consumes: endpoint Task 2/3/4.
- Produces (Task 6/7/8 dùng):
  - Types export từ `api.ts`: `ProgressSource`, `ProgressPoint`, `HistoryResponse`, `InsightsResponse`, `DeepInsight`
  - `dashboardAPI.getProgress(range)`, `.getHistory({offset, limit, source})`, `.getInsights()`, `.generateDeepInsight()`
  - localStorage deep-link keys: `defenseOpenReportId` (MockDefensePage), `speakingOpenReportId` (EnglishLearningPage), `qaOpenSessionId` (QASimulatorPage) — set key rồi navigate là mở đúng báo cáo.

- [ ] **Step 1: Impact check**

`gitnexus_impact({target: "MockDefensePage", direction: "upstream"})` và `gitnexus_impact({target: "QASimulatorPage", direction: "upstream"})` — expected LOW (page component, caller duy nhất là ManualPageRenderer). Báo user nếu khác.

- [ ] **Step 2: Mở rộng `dashboardAPI` trong `api.ts`**

Thêm types ngay trên `export const dashboardAPI`:

```ts
export type ProgressSource = 'analysis' | 'qa' | 'defense' | 'speaking';
export interface ProgressPoint {
  date: string;
  source: ProgressSource;
  score: number;
  title: string;
  refId: string;
  documentId?: string;
}
export interface HistoryResponse { items: ProgressPoint[]; total: number }
export interface DeepInsight {
  overview: string;
  actions: { title: string; detail: string }[];
  roadmap: string;
  createdAt: string;
}
export interface InsightsResponse {
  free: {
    weakSpots: { label: string; occurrences: number; avgScore: number }[];
    recurringSuggestions: string[];
    recommendations: { text: string; targetPage: 'qa' | 'defense' | 'english' | 'analysis' | 'upload' }[];
    sampleSize: number;
  };
  deep: DeepInsight | null;
}
```

Thay object `dashboardAPI` bằng:

```ts
export const dashboardAPI = {
  getStats: () => fetchAPI('/dashboard/stats'),
  getScoreHistory: () => fetchAPI('/dashboard/score-history'),
  getSkills: () => fetchAPI('/dashboard/skills'),
  getActivities: () => fetchAPI('/dashboard/activities'),
  getProgress: (range: '30d' | '90d' | 'all' = 'all'): Promise<ProgressPoint[]> =>
    fetchAPI(`/dashboard/progress?range=${range}`).then((r) => r.data ?? r),
  getHistory: (params: { offset?: number; limit?: number; source?: ProgressSource } = {}): Promise<HistoryResponse> => {
    const q = new URLSearchParams();
    if (params.offset) q.set('offset', String(params.offset));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.source) q.set('source', params.source);
    const qs = q.toString();
    return fetchAPI(`/dashboard/history${qs ? `?${qs}` : ''}`).then((r) => r.data ?? r);
  },
  getInsights: (): Promise<InsightsResponse> =>
    fetchAPI('/dashboard/insights').then((r) => r.data ?? r),
  // AI chạy lâu hơn request thường → nới timeout riêng cho call này.
  generateDeepInsight: (): Promise<DeepInsight> =>
    fetchAPI('/dashboard/insights/deep', { method: 'POST' }, { timeoutMs: 180_000 }).then((r) => r.data ?? r),
};
```

LƯU Ý: kiểm tra các method khác của `dashboardAPI` hiện trả `fetchAPI(...)` thô hay `.data` — nếu fetchAPI đã unwrap `data` sẵn (xem các consumer như `dashboardAPI.getStats()` trong Dashboard.tsx dùng `st?.bestScore` trực tiếp), bỏ `.then((r) => r.data ?? r)` cho đồng nhất với convention thực tế của file. Convention thực tế thắng đoạn code trên.

- [ ] **Step 3: Deep-link `MockDefensePage.tsx`**

Thêm helper trên component + đổi 2 useState đầu:

```ts
// Mở thẳng report khi được điều hướng từ lịch sử luyện tập trên Dashboard.
const readOpenReportId = (key: string): string => {
  try {
    const id = localStorage.getItem(key);
    if (id) localStorage.removeItem(key);
    return id || '';
  } catch {
    return '';
  }
};

export function MockDefensePage({ onNavigate }: { onNavigate: (page: PageType) => void }) {
  const [initialReportId] = useState(() => readOpenReportId('defenseOpenReportId'));
  const [phase, setPhase] = useState<Phase>(initialReportId ? 'report' : 'setup');
  const [defenseId, setDefenseId] = useState(initialReportId);
  // ...phần còn lại giữ nguyên
```

- [ ] **Step 4: Deep-link `EnglishLearningPage.tsx`**

Đổi khởi tạo state speaking (dòng ~185), dùng cùng helper (copy hàm `readOpenReportId` vào file này, trên component):

```ts
  const [speaking, setSpeaking] = useState<SpeakingState>(() => {
    const id = readOpenReportId('speakingOpenReportId');
    return id ? { ...SPEAKING_IDLE, phase: 'report', id } : SPEAKING_IDLE;
  });
```
(DefenseReport chỉ cần `defenseId` — questions/recordings rỗng chấp nhận được, giống luồng `handleOpenReport` của MockDefensePage.)

- [ ] **Step 5: Deep-link `QASimulatorPage.tsx`**

Thêm useEffect SAU định nghĩa `resumeSession` (~dòng 316):

```ts
  // Mở lại phiên Q&A cũ khi điều hướng từ lịch sử luyện tập trên Dashboard.
  useEffect(() => {
    const openId = localStorage.getItem('qaOpenSessionId');
    if (openId) {
      localStorage.removeItem('qaOpenSessionId');
      resumeSession(openId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
```

- [ ] **Step 6: Verify**

```powershell
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit; npx vite build
```
Expected: pass cả hai. Manual: chạy app, vào Console đặt `localStorage.setItem('defenseOpenReportId', '<id phiên defense có thật>')` rồi điều hướng tới /defense → mở thẳng report.

- [ ] **Step 7: detect_changes + commit**

```bash
git add frontend/src/services/api.ts frontend/src/app/components/defense/MockDefensePage.tsx frontend/src/app/components/EnglishLearningPage.tsx frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(dashboard): progress API client + deep-link reopen for defense/speaking/qa reports"
```

---

### Task 6: Component `UnifiedProgressChart`

**Files:**
- Create: `frontend/src/app/components/thesiscore/UnifiedProgressChart.tsx`

**Interfaces:**
- Consumes: `ProgressPoint`, `ProgressSource` từ `@/services/api` (Task 5); `TCCard` từ `./primitives`; recharts.
- Produces: `<UnifiedProgressChart points={ProgressPoint[]} range={'30d'|'90d'|'all'} onRangeChange={(r) => void} />` — tự quản lý toggle nguồn nội bộ. Export thêm `SOURCE_META` (Task 7 dùng lại màu/nhãn/icon).

- [ ] **Step 1: Viết component**

```tsx
import { useMemo, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import { TCCard } from './primitives';
import type { ProgressPoint, ProgressSource } from '@/services/api';
import { fz } from '@/app/lib/responsive';

// Nhãn + màu cho 4 nguồn điểm — Task 7 (lịch sử) tái dùng để đồng bộ màu.
export const SOURCE_META: Record<ProgressSource, { label: string; color: string }> = {
  analysis: { label: 'Phân tích', color: '#2563EB' },
  qa: { label: 'Q&A', color: '#7C3AED' },
  defense: { label: 'Defense', color: '#F97316' },
  speaking: { label: 'Speaking', color: '#0D9488' },
};

const RANGES: { value: '30d' | '90d' | 'all'; label: string }[] = [
  { value: '30d', label: '30 ngày' },
  { value: '90d', label: '90 ngày' },
  { value: 'all', label: 'Tất cả' },
];

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

interface Row { dateMs: number; analysis?: number; qa?: number; defense?: number; speaking?: number; title?: string }

export function UnifiedProgressChart({
  points,
  range,
  onRangeChange,
}: {
  points: ProgressPoint[];
  range: '30d' | '90d' | 'all';
  onRangeChange: (r: '30d' | '90d' | 'all') => void;
}) {
  const [hidden, setHidden] = useState<Set<ProgressSource>>(new Set());
  const toggle = (s: ProgressSource) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  // Mỗi point một row (các nguồn khác undefined) — Line connectNulls nối trend từng nguồn.
  const rows = useMemo<Row[]>(
    () =>
      points.map((p) => ({
        dateMs: Date.parse(p.date),
        [p.source]: p.score,
        title: p.title,
      })),
    [points],
  );

  const sources = Object.keys(SOURCE_META) as ProgressSource[];
  const visibleSources = sources.filter((s) => !hidden.has(s) && points.some((p) => p.source === s));

  return (
    <TCCard style={{ padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Tiến bộ của bạn</h3>
        <div role="group" aria-label="Khoảng thời gian" style={{ display: 'flex', gap: 4 }}>
          {RANGES.map((r) => (
            <button
              key={r.value}
              onClick={() => onRangeChange(r.value)}
              className="tc-focus"
              aria-pressed={range === r.value}
              style={{
                padding: '6px 12px', borderRadius: 999, border: '1px solid var(--tc-border-soft)',
                fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                background: range === r.value ? 'var(--tc-gradient-hero)' : '#fff',
                color: range === r.value ? '#fff' : 'var(--tc-text-3)',
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chip bật/tắt từng nguồn */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {sources.map((s) => {
          const has = points.some((p) => p.source === s);
          const active = has && !hidden.has(s);
          return (
            <button
              key={s}
              onClick={() => has && toggle(s)}
              disabled={!has}
              className="tc-focus"
              aria-pressed={active}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 11px',
                borderRadius: 999, border: '1px solid var(--tc-border-soft)', fontSize: 12,
                fontWeight: 600, fontFamily: 'inherit', cursor: has ? 'pointer' : 'not-allowed',
                background: active ? `${SOURCE_META[s].color}14` : '#fff',
                color: active ? SOURCE_META[s].color : '#9CA3AF',
                opacity: has ? 1 : 0.5,
              }}
            >
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: has ? SOURCE_META[s].color : '#D1D5DB' }} />
              {SOURCE_META[s].label}
            </button>
          );
        })}
      </div>

      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
            <XAxis
              type="number" dataKey="dateMs" domain={['dataMin', 'dataMax']} scale="time"
              tickFormatter={fmtDate} tick={{ fontSize: 11, fill: '#9CA3AF' }} tickLine={false} axisLine={false}
            />
            <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#9CA3AF' }} tickLine={false} axisLine={false} />
            <Tooltip
              labelFormatter={(v) => fmtDate(Number(v))}
              formatter={(value: number, name: string) => [`${value}/10`, SOURCE_META[name as ProgressSource]?.label ?? name]}
            />
            {visibleSources.map((s) => (
              <Line
                key={s} type="monotone" dataKey={s} connectNulls
                stroke={SOURCE_META[s].color} strokeWidth={2.5}
                dot={{ r: 4, fill: SOURCE_META[s].color, strokeWidth: 0 }}
                activeDot={{ r: 6 }} isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </TCCard>
  );
}
```

LƯU Ý: đọc `primitives.tsx` để xác nhận `TCCard` nhận prop `style` — nếu API khác (ví dụ className), khớp theo cách `ProgressChart.tsx` hiện dùng `TCCard`.

- [ ] **Step 2: Verify build**

```powershell
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit
```
Expected: 0 lỗi (component chưa được render — tích hợp ở Task 8).

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/thesiscore/UnifiedProgressChart.tsx
git commit -m "feat(dashboard): unified 4-source progress chart component"
```

---

### Task 7: Components `InsightsPanel` + `PracticeHistoryList`

**Files:**
- Create: `frontend/src/app/components/thesiscore/InsightsPanel.tsx`
- Create: `frontend/src/app/components/thesiscore/PracticeHistoryList.tsx`

**Interfaces:**
- Consumes: `InsightsResponse`, `DeepInsight`, `ProgressPoint`, `ProgressSource` (Task 5); `SOURCE_META` (Task 6); `TCCard` (`./primitives`); `relativeDay` (`./dashboardData`); `PageType` (`@/app/App`).
- Produces:
  - `<InsightsPanel insights={InsightsResponse | null} generating={boolean} credits={number} isAdmin={boolean} onGenerateDeep={() => void} onNavigate={(page: PageType) => void} />`
  - `<PracticeHistoryList items={ProgressPoint[]} total={number} filter={ProgressSource | 'all'} loadingMore={boolean} onFilterChange={(f) => void} onLoadMore={() => void} onOpen={(item: ProgressPoint) => void} />`

- [ ] **Step 1: Viết `InsightsPanel.tsx`**

```tsx
import { Sparkles, TrendingDown, ArrowRight, Loader2 } from 'lucide-react';
import { TCCard } from './primitives';
import { relativeDay } from './dashboardData';
import type { InsightsResponse } from '@/services/api';
import type { PageType } from '@/app/App';
import { fz } from '@/app/lib/responsive';

const TARGET_LABEL: Record<string, string> = {
  qa: 'Luyện Q&A',
  defense: 'Vào Mock Defense',
  english: 'Luyện tiếng Anh',
  analysis: 'Xem phân tích',
  upload: 'Tải tài liệu lên',
};

export function InsightsPanel({
  insights,
  generating,
  credits,
  isAdmin,
  onGenerateDeep,
  onNavigate,
}: {
  insights: InsightsResponse | null;
  generating: boolean;
  credits: number;
  isAdmin: boolean;
  onGenerateDeep: () => void;
  onNavigate: (page: PageType) => void;
}) {
  if (!insights) return null;
  const { free, deep } = insights;
  const canAfford = isAdmin || credits >= 1;

  return (
    <TCCard style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Sparkles size={18} aria-hidden="true" style={{ color: '#7C3AED' }} />
        Gợi ý cải thiện
      </h3>

      {/* Tầng miễn phí */}
      {free.weakSpots.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--tc-text-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Điểm yếu lặp lại
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {free.weakSpots.map((w) => (
              <span key={w.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 999, background: '#FEF2F2', color: '#DC2626', fontSize: 12, fontWeight: 700 }}>
                <TrendingDown size={12} aria-hidden="true" />
                {w.label} {w.avgScore}/10
              </span>
            ))}
          </div>
        </div>
      )}

      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {free.recommendations.map((r, i) => (
          <li key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: fz.body, color: 'var(--tc-text-2)', flex: '1 1 200px' }}>{r.text}</span>
            <button
              onClick={() => onNavigate(r.targetPage as PageType)}
              className="tc-focus"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#1D4ED8', background: 'transparent', border: 0, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
            >
              {TARGET_LABEL[r.targetPage] ?? 'Mở'}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      {/* Tầng AI sâu */}
      <div style={{ borderTop: '1px solid var(--tc-border-soft)', paddingTop: 14 }}>
        {deep ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, fontSize: fz.body, color: 'var(--tc-text-2)' }}>{deep.overview}</p>
            <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {deep.actions.map((a, i) => (
                <li key={i} style={{ fontSize: fz.body, color: 'var(--tc-text-2)' }}>
                  <strong>{a.title}</strong>{a.detail ? ` — ${a.detail}` : ''}
                </li>
              ))}
            </ol>
            {deep.roadmap && <p style={{ margin: 0, fontSize: fz.body, color: 'var(--tc-text-3)' }}>{deep.roadmap}</p>}
            <span style={{ fontSize: 12, color: 'var(--tc-text-3)' }}>Tạo {relativeDay(deep.createdAt).toLowerCase()}</span>
          </div>
        ) : (
          <p style={{ margin: '0 0 10px', fontSize: fz.body, color: 'var(--tc-text-3)' }}>
            AI đọc toàn bộ lịch sử luyện tập của bạn và đề xuất lộ trình cải thiện riêng.
          </p>
        )}

        {free.sampleSize > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
            <button
              onClick={onGenerateDeep}
              disabled={generating || !canAfford}
              className="tc-focus"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px',
                background: generating || !canAfford ? '#E5E7EB' : 'var(--tc-gradient-hero)',
                color: generating || !canAfford ? '#6B7280' : '#fff',
                fontWeight: 700, fontSize: 13, borderRadius: 12, border: 0,
                cursor: generating || !canAfford ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
              }}
            >
              {generating ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
              {generating ? 'Đang phân tích...' : deep ? 'Phân tích lại (1 credit)' : 'Phân tích sâu bằng AI (1 credit)'}
            </button>
            {!canAfford && (
              <button onClick={() => onNavigate('pricing')} className="tc-focus" style={{ fontSize: 12, fontWeight: 700, color: '#1D4ED8', background: 'transparent', border: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
                Nạp credit →
              </button>
            )}
          </div>
        )}
      </div>
    </TCCard>
  );
}
```

- [ ] **Step 2: Viết `PracticeHistoryList.tsx`**

```tsx
import { ChevronRight, Loader2 } from 'lucide-react';
import { TCCard } from './primitives';
import { relativeDay } from './dashboardData';
import { SOURCE_META } from './UnifiedProgressChart';
import type { ProgressPoint, ProgressSource } from '@/services/api';
import { fz } from '@/app/lib/responsive';

type Filter = ProgressSource | 'all';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'analysis', label: 'Phân tích' },
  { value: 'qa', label: 'Q&A' },
  { value: 'defense', label: 'Defense' },
  { value: 'speaking', label: 'Speaking' },
];

export function PracticeHistoryList({
  items,
  total,
  filter,
  loadingMore,
  onFilterChange,
  onLoadMore,
  onOpen,
}: {
  items: ProgressPoint[];
  total: number;
  filter: Filter;
  loadingMore: boolean;
  onFilterChange: (f: Filter) => void;
  onLoadMore: () => void;
  onOpen: (item: ProgressPoint) => void;
}) {
  return (
    <TCCard style={{ padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h3 style={{ fontSize: fz.h3, fontWeight: 800, margin: 0 }}>Lịch sử luyện tập</h3>
        <div role="group" aria-label="Lọc theo loại" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => onFilterChange(f.value)}
              className="tc-focus"
              aria-pressed={filter === f.value}
              style={{
                padding: '5px 11px', borderRadius: 999, border: '1px solid var(--tc-border-soft)',
                fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                background: filter === f.value ? 'var(--tc-gradient-hero)' : '#fff',
                color: filter === f.value ? '#fff' : 'var(--tc-text-3)',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <p style={{ margin: 0, padding: '24px 0', textAlign: 'center', color: 'var(--tc-text-3)', fontSize: fz.body }}>
          Chưa có lần luyện tập nào{filter !== 'all' ? ' cho bộ lọc này' : ''}.
        </p>
      ) : (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {items.map((item) => (
            <li key={item.refId} style={{ borderTop: '1px solid var(--tc-border-soft)' }}>
              <button
                onClick={() => onOpen(item)}
                className="tc-focus"
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56,
                  padding: '10px 4px', background: 'transparent', border: 0, cursor: 'pointer',
                  fontFamily: 'inherit', textAlign: 'left',
                }}
              >
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0, background: SOURCE_META[item.source].color }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: fz.body, fontWeight: 600, color: 'var(--tc-text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.title}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--tc-text-3)' }}>
                    {SOURCE_META[item.source].label} · {relativeDay(item.date)}
                  </span>
                </span>
                <span style={{ fontSize: 14, fontWeight: 800, color: SOURCE_META[item.source].color, flexShrink: 0 }}>
                  {item.score}/10
                </span>
                <ChevronRight size={16} aria-hidden="true" style={{ color: '#9CA3AF', flexShrink: 0 }} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length < total && (
        <button
          onClick={onLoadMore}
          disabled={loadingMore}
          className="tc-focus"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%',
            marginTop: 10, padding: '11px 0', borderRadius: 12, border: '1px solid var(--tc-border-soft)',
            background: '#fff', fontSize: 13, fontWeight: 700, color: '#1D4ED8',
            cursor: loadingMore ? 'wait' : 'pointer', fontFamily: 'inherit',
          }}
        >
          {loadingMore && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          Xem thêm ({items.length}/{total})
        </button>
      )}
    </TCCard>
  );
}
```

- [ ] **Step 3: Verify + commit**

```powershell
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit
```

```bash
git add frontend/src/app/components/thesiscore/InsightsPanel.tsx frontend/src/app/components/thesiscore/PracticeHistoryList.tsx
git commit -m "feat(dashboard): insights panel + unified practice history components"
```

---

### Task 8: Tích hợp vào `Dashboard.tsx` + verify toàn trang

**Files:**
- Modify: `frontend/src/app/components/Dashboard.tsx`

**Interfaces:**
- Consumes: mọi thứ Task 5-7 produce.
- Produces: Dashboard hoàn chỉnh — mỗi khối (chart / insights / history) tự tải, tự lỗi, tự retry độc lập.

- [ ] **Step 1: Impact check**

`gitnexus_impact({target: "Dashboard", direction: "upstream"})` — expected: caller là ManualPageRenderer (LOW). Báo user nếu khác.

- [ ] **Step 2: Tích hợp**

Trong `Dashboard.tsx`:

1. Thêm import:

```ts
import { dashboardAPI as dash, type ProgressPoint, type ProgressSource, type InsightsResponse } from '@/services/api';
import { UnifiedProgressChart } from '@/app/components/thesiscore/UnifiedProgressChart';
import { InsightsPanel } from '@/app/components/thesiscore/InsightsPanel';
import { PracticeHistoryList } from '@/app/components/thesiscore/PracticeHistoryList';
import { toast } from 'sonner';
```
(`dashboardAPI` đã import sẵn — không cần alias `dash`, dùng thẳng `dashboardAPI`; kiểm tra `sonner` đã dùng ở page khác — nếu convention là `import { toast } from 'sonner'` thì giữ, nếu khác thì theo convention hiện có.)

2. Thêm state + loader theo KHỐI (không gộp vào `load()` hiện tại — mỗi khối độc lập):

```ts
  // ── Trung tâm tiến bộ: mỗi khối tải/lỗi độc lập, không kéo sập cả trang ──
  const [range, setRange] = useState<'30d' | '90d' | 'all'>('all');
  const [progress, setProgress] = useState<ProgressPoint[] | null>(null);
  const [progressError, setProgressError] = useState(false);

  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [generatingDeep, setGeneratingDeep] = useState(false);

  const [histFilter, setHistFilter] = useState<ProgressSource | 'all'>('all');
  const [histItems, setHistItems] = useState<ProgressPoint[]>([]);
  const [histTotal, setHistTotal] = useState(0);
  const [histLoadingMore, setHistLoadingMore] = useState(false);

  const loadProgress = (r: '30d' | '90d' | 'all') => {
    setProgressError(false);
    dashboardAPI.getProgress(r).then(setProgress).catch(() => setProgressError(true));
  };
  useEffect(() => { loadProgress(range); }, [range]);

  useEffect(() => {
    dashboardAPI.getInsights().then(setInsights).catch(() => setInsights(null));
  }, []);

  const loadHistory = (filter: ProgressSource | 'all', offset: number, append: boolean) => {
    if (append) setHistLoadingMore(true);
    dashboardAPI
      .getHistory({ offset, limit: 10, source: filter === 'all' ? undefined : filter })
      .then((r) => {
        setHistItems((prev) => (append ? [...prev, ...r.items] : r.items));
        setHistTotal(r.total);
      })
      .catch(() => { if (!append) { setHistItems([]); setHistTotal(0); } })
      .finally(() => setHistLoadingMore(false));
  };
  useEffect(() => { loadHistory(histFilter, 0, false); }, [histFilter]);

  const handleGenerateDeep = async () => {
    setGeneratingDeep(true);
    try {
      const deep = await dashboardAPI.generateDeepInsight();
      setInsights((prev) => (prev ? { ...prev, deep } : prev));
      toast.success('Đã tạo phân tích tiến bộ mới');
    } catch (e: any) {
      toast.error(e?.message || 'Không tạo được phân tích. Credit đã được hoàn nếu bị trừ.');
    } finally {
      setGeneratingDeep(false);
    }
  };

  const openHistoryItem = (item: ProgressPoint) => {
    if (item.source === 'analysis') {
      if (item.documentId) localStorage.setItem('analysisDocumentId', item.documentId);
      onNavigate('analysis');
    } else if (item.source === 'defense') {
      localStorage.setItem('defenseOpenReportId', item.refId);
      onNavigate('defense');
    } else if (item.source === 'speaking') {
      localStorage.setItem('speakingOpenReportId', item.refId);
      onNavigate('english');
    } else {
      localStorage.setItem('qaOpenSessionId', item.refId);
      onNavigate('qa');
    }
  };
```

3. Trong JSX, thay `<ProgressChart data={trend} overallNow={overallNow} />` (dòng ~145) bằng khối:

```tsx
            {progressError ? (
              <TCCardErrorBlock onRetry={() => loadProgress(range)} />
            ) : progress === null ? (
              <div style={{ height: 340, borderRadius: 16, background: '#F3F4F6' }} className="animate-pulse" />
            ) : (
              <UnifiedProgressChart points={progress} range={range} onRangeChange={setRange} />
            )}
```

với helper nhỏ khai báo trong cùng file (trên component `Dashboard`):

```tsx
function TCCardErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: 260, borderRadius: 16, border: '1px solid var(--tc-border-soft)', background: '#fff', padding: 24, textAlign: 'center' }}>
      <div>
        <p style={{ margin: '0 0 12px', color: 'var(--tc-text-3)', fontSize: 14 }}>Không tải được khối này.</p>
        <button onClick={onRetry} className="tc-focus" style={{ padding: '9px 18px', borderRadius: 10, border: '1px solid var(--tc-border-soft)', background: '#fff', fontWeight: 700, fontSize: 13, color: '#1D4ED8', cursor: 'pointer', fontFamily: 'inherit' }}>
          Thử lại
        </button>
      </div>
    </div>
  );
}
```

4. Thêm 2 khối mới SAU insight row (sau `</Reveal>` của progress/skills, trước "Session list"):

```tsx
          <Reveal preset="fadeUp" deps={[insights, histItems]} as="div" style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'minmax(0, 1fr) minmax(0, 1.55fr)', gap: 16, marginBottom: 32 }}>
            <InsightsPanel
              insights={insights}
              generating={generatingDeep}
              credits={user?.credits ?? 0}
              isAdmin={!!user?.isAdmin}
              onGenerateDeep={handleGenerateDeep}
              onNavigate={onNavigate}
            />
            <PracticeHistoryList
              items={histItems}
              total={histTotal}
              filter={histFilter}
              loadingMore={histLoadingMore}
              onFilterChange={setHistFilter}
              onLoadMore={() => loadHistory(histFilter, histItems.length, true)}
              onOpen={openHistoryItem}
            />
          </Reveal>
```

LƯU Ý:
- `UserProfile` phải có `credits` — kiểm tra `contexts/AuthContext.tsx`; nếu chưa có field này thì kiểm tra Header/PricingPage lấy credits từ đâu và dùng đúng nguồn đó.
- Giữ nguyên `SkillSnapshot`, session list, empty state tổng (`sessions.length === 0`) — khi user hoàn toàn mới, các khối mới cũng rỗng nên nằm sau nhánh EmptyState hiện có là hợp lý (chỉ render khi có sessions). Quyết định: 2 khối mới đặt TRONG nhánh `<>...</>` (đã có dữ liệu) — user mới thấy EmptyState 3 bước như cũ.
- Import `ProgressChart` cũ sẽ KHÔNG còn được dùng → xóa import đó + `buildTrend/overallNow` nếu không còn tham chiếu (orphan do thay đổi của chính mình; `skillSeries` vẫn dùng cho SkillSnapshot thì giữ).

- [ ] **Step 3: Verify build + chạy thật**

```powershell
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit; npx vite build
```
Expected: pass.

Chạy app (backend + frontend, xem memory "Running app locally"), login tài khoản test có dữ liệu:
- Chart hiện điểm nhiều nguồn, chip toggle hoạt động, đổi range gọi lại API.
- InsightsPanel hiện weak spots + recommendations; bấm "Phân tích sâu bằng AI (1 credit)" → loading → kết quả hiện + credits giảm 1 (kiểm tra Header).
- History: lọc từng nguồn, "Xem thêm" nối trang, bấm item defense → mở đúng DefenseReport; item analysis → trang Analysis đúng tài liệu; item qa → mở lại phiên Q&A.
- Login user MỚI (chưa có dữ liệu) → vẫn thấy EmptyState "Chưa có buổi luyện tập nào", không crash, không khối rỗng vô nghĩa.

- [ ] **Step 4: Screenshot mobile + desktop**

Dùng chrome-devtools MCP: emulate 375px → screenshot Dashboard (đủ 3 khối mới); desktop 1280 → screenshot. Kiểm tra: không tràn ngang, chip bấm được, chữ đọc được.

- [ ] **Step 5: Chạy full test backend + detect_changes + commit**

```powershell
cd "C:\Student Project Defense Website\backend"; npm test -- --unit
```

`gitnexus_detect_changes({scope: "all", repo: "Student Project Defense Website"})` — expected: chỉ Dashboard.tsx thay đổi trong task này.

```bash
git add frontend/src/app/components/Dashboard.tsx
git commit -m "feat(dashboard): integrate progress hub (unified chart, insights, history) into Dashboard"
```

- [ ] **Step 6: Cập nhật GitNexus index**

```bash
npx gitnexus analyze --embeddings
```

---

## Self-Review đã chạy (kết quả)

1. **Spec coverage:** progress 4 nguồn (Task 1-2, 6), history mở lại báo cáo (Task 2, 5, 7, 8), insights miễn phí (Task 1, 3, 7), deep AI 1 credit reserve/refund + lưu ProgressInsight (Task 3-4), PricingPage khớp credits.config (Task 4), skeleton/empty/error theo khối + mobile (Task 8), user cũ không crash (empty arrays, Task 2 Step 4 + Task 8 Step 3). Spec mục 5 (polish sweep Giai đoạn 2) và cập nhật OnboardingTour → **plan riêng tiếp theo**, không thuộc plan này.
2. **Placeholder scan:** các chỗ "LƯU Ý: kiểm tra convention thực tế" là chỉ dẫn khớp convention có điều kiện rõ ràng (fetchAPI unwrap, TCCard props, credits trên UserProfile) — người thực thi xác minh 1 dòng code có thật rồi chọn nhánh; không phải TBD.
3. **Type consistency:** `ProgressPoint/ProgressSource/FreeInsights` định nghĩa ở Task 1 (backend) và Task 5 (frontend mirror) — field trùng tên/kiểu; `SOURCE_META` export từ Task 6, dùng ở Task 7; localStorage keys thống nhất giữa Task 5 và Task 8 (`defenseOpenReportId`, `speakingOpenReportId`, `qaOpenSessionId`, `analysisDocumentId`).
