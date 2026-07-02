import assert from 'assert';
import {
  MAJORS,
  getSubjectContext,
  getSubjectLabel,
  getTaxonomy,
  buildSubjectPromptBlock,
} from '../src/config/subjects.config';

// Taxonomy phủ đúng 4 ngành FPT (sinh từ docs/subjects).
assert.equal(MAJORS.length, 4);
for (const id of ['kdqt', 'truyen-thong', 'marketing', 'cntt']) {
  assert.ok(MAJORS.find((m) => m.id === id), `major ${id} must exist`);
}

// Mọi môn phải có context pack hợp lệ (4 trường schema), id duy nhất, label không rỗng.
const seen = new Set<string>();
for (const major of MAJORS) {
  assert.ok(major.subjects.length > 0, `major ${major.id} must have subjects`);
  for (const s of major.subjects) {
    const compound = `${major.id}/${s.id}`;
    assert.ok(!seen.has(compound), `duplicate subject ${compound}`);
    seen.add(compound);
    assert.ok(s.label.length > 0, `subject ${compound} must have label`);
    assert.ok(s.context.examinerPersona.length > 0, `subject ${compound} persona`);
    assert.ok(
      Array.isArray(s.context.focusKeywords) && s.context.focusKeywords.length >= 4,
      `subject ${compound} must have >=4 focus keywords`,
    );
    assert.ok(s.context.rubricEmphasis.length > 0, `subject ${compound} rubric`);
  }
}

// getSubjectContext: id hợp lệ trả pack đầy đủ.
const mgt103 = getSubjectContext('kdqt', 'mgt103');
assert.ok(mgt103, 'mgt103 context must exist');
assert.ok(mgt103!.examinerPersona.length > 0);
assert.ok(Array.isArray(mgt103!.focusKeywords) && mgt103!.focusKeywords.length >= 4);
assert.ok(mgt103!.rubricEmphasis.length > 0);

// id rác / thiếu → undefined (fallback generic).
assert.equal(getSubjectContext('kdqt', 'khong-ton-tai'), undefined);
assert.equal(getSubjectContext('xxx', 'mgt103'), undefined);
assert.equal(getSubjectContext(undefined, undefined), undefined);
assert.equal(getSubjectContext('kdqt', undefined), undefined);

// getSubjectLabel snapshot tên.
assert.equal(getSubjectLabel('kdqt', 'mgt103'), 'MGT103 — Nhập môn quản lý');
assert.equal(getSubjectLabel('kdqt', 'xxx'), undefined);

// getTaxonomy: chỉ id/label, KHÔNG lộ context pack.
const tax = getTaxonomy();
assert.equal(tax.length, 4);
const cntt = tax.find((m) => m.id === 'cntt')!;
assert.ok(cntt.subjects.length >= 5);
assert.ok(cntt.subjects.every((s) => 'id' in s && 'label' in s));
assert.equal((cntt.subjects[0] as any).context, undefined, 'taxonomy must not leak context');

// buildSubjectPromptBlock: có context → chuỗi chứa persona + keywords; undefined → rỗng.
const block = buildSubjectPromptBlock(mgt103);
assert.ok(block.includes(mgt103!.examinerPersona));
assert.ok(mgt103!.focusKeywords.every((k) => block.includes(k)));
assert.equal(buildSubjectPromptBlock(undefined), '');

console.log('subjects.config tests passed');
