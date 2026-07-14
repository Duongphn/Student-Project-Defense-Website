// backend/tests/scoreUtils.test.ts
// presentScoreFromAnalysis phải dùng trọng số section theo ĐÚNG rubric của
// presentationMode (thesis 40/25/20, class_presentation 35/25/20, competition
// 30/25/20 — sau khi loại QA), không hardcode trọng số thesis cho mọi mode.
import assert from 'assert';
import { presentScoreFromAnalysis, verdictBand } from '../src/utils/scoreUtils';

const base = {
  report: { score: 90 },
  content: { score: 50 },
  performance: { score: 50 },
};

// thesis_defense: (90*40 + 50*25 + 50*20) / 85 = 68.82 → 6.9
assert.equal(presentScoreFromAnalysis({ ...base, presentationMode: 'thesis_defense' }), 6.9);
// Analysis cũ chưa lưu mode → fallback thesis, giữ nguyên hành vi cũ.
assert.equal(presentScoreFromAnalysis(base), 6.9);
assert.equal(presentScoreFromAnalysis({ ...base, presentationMode: 'nonsense' as any }), 6.9);

// class_presentation: (90*35 + 50*25 + 50*20) / 80 = 67.5 → 6.8
assert.equal(presentScoreFromAnalysis({ ...base, presentationMode: 'class_presentation' }), 6.8);

// competition: (90*30 + 50*25 + 50*20) / 75 = 66 → 6.6
assert.equal(presentScoreFromAnalysis({ ...base, presentationMode: 'competition' }), 6.6);

// Skip video: trọng số performance được renormalize cho phần còn lại.
// competition không video: (90*30 + 50*25) / 55 = 71.8 → 7.2
assert.equal(
  presentScoreFromAnalysis({
    report: { score: 90 },
    content: { score: 50 },
    performance: { score: 50, skipped: true },
    presentationMode: 'competition',
  }),
  7.2,
);

// Không có section nào → 0.
assert.equal(presentScoreFromAnalysis(null), 0);
assert.equal(presentScoreFromAnalysis({}), 0);

// verdictBand giữ nguyên ngưỡng chuẩn (đồng bộ với FE tokens.verdictBand).
assert.equal(verdictBand(8.5), 'Xuất sắc');
assert.equal(verdictBand(8.4), 'Khá');
assert.equal(verdictBand(7), 'Khá');
assert.equal(verdictBand(6.9), 'Trung bình');
assert.equal(verdictBand(5.5), 'Trung bình');
assert.equal(verdictBand(5.4), 'Cần cải thiện');

console.log('scoreUtils.test.ts OK');
