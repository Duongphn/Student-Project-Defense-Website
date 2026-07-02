// backend/tests/aggregateScores.test.ts
import assert from 'assert';
import { getRubric, aggregateScores } from '../src/config/rubrics.config';

const rubric = getRubric('thesis_defense');

// Tất cả criterion = 7/10 → mọi section = 70/100 → overall = 7.0.
const allSeven: Record<string, number> = {};
for (const sec of rubric.sections) for (const c of sec.criteria) allSeven[c.key] = 7;

const full = aggregateScores(rubric, allSeven, { noVideo: false });
assert.equal(full.sections.find((s) => s.key === 'report')!.score, 70);
assert.equal(full.overallScore, 7.0);
assert.equal(full.sections.find((s) => s.key === 'performance')!.skipped, false);
assert.equal(full.qaScore, 70);

// noVideo → performance skipped, score null, trọng số tái phân bổ; overall vẫn 7.0 (đồng đều).
const noVid = aggregateScores(rubric, allSeven, { noVideo: true });
const perf = noVid.sections.find((s) => s.key === 'performance')!;
assert.equal(perf.skipped, true);
assert.equal(perf.score, null);
assert.equal(noVid.overallScore, 7.0);

// Thiếu key → coi như 0. Bỏ hết điểm report → report = 0.
const dropReport: Record<string, number> = { ...allSeven };
for (const c of rubric.sections.find((s) => s.key === 'report')!.criteria) delete dropReport[c.key];
const dropped = aggregateScores(rubric, dropReport, { noVideo: false });
assert.equal(dropped.sections.find((s) => s.key === 'report')!.score, 0);

// Clamp: điểm vượt 10 vẫn quy về 100.
const over: Record<string, number> = {};
for (const sec of rubric.sections) for (const c of sec.criteria) over[c.key] = 99;
const clamped = aggregateScores(rubric, over, { noVideo: false });
assert.equal(clamped.sections.find((s) => s.key === 'content')!.score, 100);
assert.equal(clamped.overallScore, 10);

console.log('aggregateScores tests passed');
