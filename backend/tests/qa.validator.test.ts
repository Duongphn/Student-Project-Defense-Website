import assert from 'assert';
import { generateQuestionsSchema } from '../src/validators/qa.validator';

// Thiếu majorId/subjectId vẫn hợp lệ (backward compatible).
const a = generateQuestionsSchema.safeParse({ count: 5, difficulty: 'mixed' });
assert.equal(a.success, true);
assert.equal(a.success && a.data.majorId, undefined);

// Có majorId/subjectId thì parse đúng.
const b = generateQuestionsSchema.safeParse({
  count: 3, difficulty: 'easy', documentId: 'abc', majorId: 'cntt', subjectId: 'sdn302',
});
assert.equal(b.success, true);
assert.equal(b.success && b.data.majorId, 'cntt');
assert.equal(b.success && b.data.subjectId, 'sdn302');

// majorId sai kiểu → fail.
assert.equal(generateQuestionsSchema.safeParse({ majorId: 123 }).success, false);

// sessionId hợp lệ khi là string, và optional.
const c = generateQuestionsSchema.safeParse({ documentId: 'abc', sessionId: 'sess123' });
assert.equal(c.success, true);
assert.equal(c.success && c.data.sessionId, 'sess123');

// Thiếu sessionId vẫn hợp lệ.
const d = generateQuestionsSchema.safeParse({ count: 5, difficulty: 'mixed' });
assert.equal(d.success, true);
assert.equal(d.success && d.data.sessionId, undefined);

// sessionId sai kiểu → fail.
assert.equal(generateQuestionsSchema.safeParse({ sessionId: 999 }).success, false);

// language: mặc định 'vi' khi không gửi.
const e = generateQuestionsSchema.safeParse({ count: 5, difficulty: 'mixed' });
assert.equal(e.success && e.data.language, 'vi');

// language: nhận 'en'.
const f = generateQuestionsSchema.safeParse({ count: 5, difficulty: 'mixed', language: 'en' });
assert.equal(f.success && f.data.language, 'en');

// language sai giá trị → fail.
assert.equal(generateQuestionsSchema.safeParse({ language: 'fr' }).success, false);

console.log('qa.validator tests passed');
