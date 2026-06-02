import assert from 'assert';
import {
  MAJORS,
  getSubjectContext,
  getSubjectLabel,
  getTaxonomy,
  buildSubjectPromptBlock,
} from '../src/config/subjects.config';

// Taxonomy phủ đúng 2 nhóm ngành đợt đầu.
assert.equal(MAJORS.length, 2);
assert.ok(MAJORS.find((m) => m.id === 'cntt'));
assert.ok(MAJORS.find((m) => m.id === 'qtkd'));

// getSubjectContext: id hợp lệ trả pack đầy đủ.
const ktpm = getSubjectContext('cntt', 'ktpm');
assert.ok(ktpm, 'ktpm context must exist');
assert.ok(ktpm!.examinerPersona.length > 0);
assert.ok(Array.isArray(ktpm!.focusKeywords) && ktpm!.focusKeywords.length >= 4);
assert.ok(ktpm!.rubricEmphasis.length > 0);

// id rác / thiếu → undefined (fallback generic).
assert.equal(getSubjectContext('cntt', 'khong-ton-tai'), undefined);
assert.equal(getSubjectContext('xxx', 'ktpm'), undefined);
assert.equal(getSubjectContext(undefined, undefined), undefined);
assert.equal(getSubjectContext('cntt', undefined), undefined);

// getSubjectLabel snapshot tên.
assert.equal(getSubjectLabel('cntt', 'ktpm'), 'Kỹ thuật phần mềm');
assert.equal(getSubjectLabel('cntt', 'xxx'), undefined);

// getTaxonomy: chỉ id/label, KHÔNG lộ context pack.
const tax = getTaxonomy();
assert.equal(tax.length, 2);
const cntt = tax.find((m) => m.id === 'cntt')!;
assert.ok(cntt.subjects.length >= 5);
assert.ok(cntt.subjects.every((s) => 'id' in s && 'label' in s));
assert.equal((cntt.subjects[0] as any).context, undefined, 'taxonomy must not leak context');

// buildSubjectPromptBlock: có context → chuỗi chứa persona + keywords; undefined → rỗng.
const block = buildSubjectPromptBlock(ktpm);
assert.ok(block.includes(ktpm!.examinerPersona));
assert.ok(ktpm!.focusKeywords.every((k) => block.includes(k)));
assert.equal(buildSubjectPromptBlock(undefined), '');

console.log('subjects.config tests passed');
