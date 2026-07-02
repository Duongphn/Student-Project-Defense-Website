import assert from 'assert';
import { buildQaCriteriaScore } from '../src/utils/qaGrading';
import { QA_ANSWER_RUBRIC } from '../src/config/rubrics.config';

// Điểm 10 tất cả criteria → aiScore 10, score hiển thị 100.
const perfect = buildQaCriteriaScore(QA_ANSWER_RUBRIC.map((c) => ({ key: c.key, score: 10 })));
assert.equal(perfect.aiScore, 10);
assert.equal(perfect.criteria.length, QA_ANSWER_RUBRIC.length);
assert.ok(perfect.criteria.every((c) => c.score === 100));

// Thiếu criterion → criterion đó 0 điểm nhưng vẫn xuất hiện đủ hàng.
const partial = buildQaCriteriaScore([{ key: QA_ANSWER_RUBRIC[0].key, score: 10 }]);
assert.equal(partial.criteria.length, QA_ANSWER_RUBRIC.length);
assert.equal(partial.criteria[0].score, 100);
assert.equal(partial.criteria[1].score, 0);
assert.ok(partial.aiScore < 10 && partial.aiScore > 0);

// Score ngoài khoảng → clamp 0-10.
const clamped = buildQaCriteriaScore(QA_ANSWER_RUBRIC.map((c) => ({ key: c.key, score: 99 })));
assert.equal(clamped.aiScore, 10);

// Key lạ bị bỏ qua, không crash.
const junk = buildQaCriteriaScore([{ key: 'nonsense', score: 10 }]);
assert.equal(junk.aiScore, 0);

// evidence/reasoning được giữ lại.
const withMeta = buildQaCriteriaScore([{ key: QA_ANSWER_RUBRIC[0].key, score: 5, evidence: 'E', reasoning: 'R' }]);
assert.equal(withMeta.criteria[0].evidence, 'E');
assert.equal(withMeta.criteria[0].reasoning, 'R');

console.log('qaGrading tests passed');
