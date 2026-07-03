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
  assert.ok(summary.includes('từ cũ → gần nhất'), 'nhãn thứ tự thời gian phải là "từ cũ → gần nhất" (data sort tăng dần)');
  assert.ok(summary.length < 4000, 'summary gọn cho prompt');
}

console.log('✓ progressData: all tests passed');
