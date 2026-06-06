// backend/tests/rubrics.config.test.ts
import assert from 'assert';
import { getRubric, scoreToLevel, RUBRICS, QA_ANSWER_RUBRIC, renderRubricForPrompt } from '../src/config/rubrics.config';
import { getSubjectContext } from '../src/config/subjects.config';

const modes = ['thesis_defense', 'class_presentation', 'competition'] as const;

for (const mode of modes) {
  const rubric = getRubric(mode);

  // Section weights cộng = 100.
  const sectionTotal = rubric.sections.reduce((s, sec) => s + sec.weight, 0);
  assert.equal(sectionTotal, 100, `${mode}: section weights must sum to 100 (got ${sectionTotal})`);

  const seenSectionKeys = new Set<string>();
  for (const sec of rubric.sections) {
    assert.ok(!seenSectionKeys.has(sec.key), `${mode}: duplicate section key ${sec.key}`);
    seenSectionKeys.add(sec.key);

    // Criteria weights/section cộng = 100.
    const critTotal = sec.criteria.reduce((s, c) => s + c.weight, 0);
    assert.equal(critTotal, 100, `${mode}/${sec.key}: criteria weights must sum to 100 (got ${critTotal})`);

    const seenCritKeys = new Set<string>();
    for (const c of sec.criteria) {
      assert.ok(!seenCritKeys.has(c.key), `${mode}/${sec.key}: duplicate criterion key ${c.key}`);
      seenCritKeys.add(c.key);

      // Mọi criterion có anchors mốc 3/5/7/9.
      const scores = c.anchors.map((a) => a.score).sort((x, y) => x - y);
      assert.deepEqual(scores, [3, 5, 7, 9], `${mode}/${sec.key}/${c.key}: anchors must be 3,5,7,9`);
      assert.ok(c.anchors.every((a) => a.descriptor.trim().length > 0), `${mode}/${sec.key}/${c.key}: empty descriptor`);
      assert.ok(c.name.trim().length > 0 && c.evidenceHint.trim().length > 0);
    }
  }
}

// scoreToLevel ranh giới.
assert.equal(scoreToLevel(9), 'Excellent');
assert.equal(scoreToLevel(8.5), 'Excellent');
assert.equal(scoreToLevel(7), 'Good');
assert.equal(scoreToLevel(5), 'Average');
assert.equal(scoreToLevel(4.9), 'Weak');
assert.equal(scoreToLevel(0), 'Weak');

assert.ok(RUBRICS.thesis_defense, 'thesis_defense rubric must exist');

const qaTotal = QA_ANSWER_RUBRIC.reduce((s, c) => s + c.weight, 0);
assert.equal(qaTotal, 100, `QA_ANSWER_RUBRIC weights must sum to 100 (got ${qaTotal})`);
assert.deepEqual(QA_ANSWER_RUBRIC.map((c) => c.key), ['relevance', 'depth', 'clarity', 'evidence']);
for (const c of QA_ANSWER_RUBRIC) {
  assert.deepEqual(c.anchors.map((a) => a.score).sort((x, y) => x - y), [3, 5, 7, 9]);
}

const rendered = renderRubricForPrompt('thesis_defense');
assert.ok(rendered.includes('key="methodology"'), 'rendered rubric must list criterion keys');
assert.ok(rendered.includes('Phương pháp nghiên cứu'));
assert.ok(rendered.includes('9='), 'rendered rubric must include band anchors');

const withSubject = renderRubricForPrompt('thesis_defense', getSubjectContext('cntt', 'attt'));
assert.ok(withSubject.includes('SUBJECT SPECIALIZATION'));
assert.ok(withSubject.includes('mô hình đe dọa'), 'subject focus keywords must appear');

console.log('rubrics.config tests passed');
