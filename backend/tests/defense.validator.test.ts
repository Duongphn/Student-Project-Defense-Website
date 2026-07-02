import assert from 'assert';
import { startDefenseSchema, defenseAnswerSchema } from '../src/validators/defense.validator';

// start: hợp lệ đầy đủ.
const a = startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 90 });
assert.equal(a.success, true);

// start: sessionId optional.
const b = startDefenseSchema.safeParse({ documentId: 'doc1', sessionId: 's1', language: 'en', timePerQuestion: 60 });
assert.equal(b.success, true);

// start: majorId/subjectId optional — chấp nhận khi có.
const s = startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 90, majorId: 'cntt', subjectId: 'dbi202' });
assert.equal(s.success, true);
assert.equal(s.success && s.data.majorId, 'cntt');
assert.equal(s.success && s.data.subjectId, 'dbi202');

// start: bỏ trống mã môn vẫn hợp lệ (tùy chọn).
assert.equal(startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 90 }).success, true);

// start: thiếu documentId → fail.
assert.equal(startDefenseSchema.safeParse({ language: 'vi', timePerQuestion: 90 }).success, false);

// start: language lạ → fail.
assert.equal(startDefenseSchema.safeParse({ documentId: 'doc1', language: 'fr', timePerQuestion: 90 }).success, false);

// start: timePerQuestion ngoài bộ 60/90/120 → fail.
assert.equal(startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 45 }).success, false);

// answer: questionIndex từ multipart là string → coerce về number.
const c = defenseAnswerSchema.safeParse({ questionIndex: '2' });
assert.equal(c.success, true);
assert.equal(c.success && c.data.questionIndex, 2);

// answer: index của lượt sau lượt thứ 3 (multi-turn) vẫn hợp lệ.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '5' }).success, true);

// answer: vượt trần an toàn (>=20) → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '20' }).success, false);

// answer: âm → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '-1' }).success, false);

// answer: không phải số → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: 'abc' }).success, false);

console.log('defense.validator tests passed');
