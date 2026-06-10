import assert from 'assert';
import { startDefenseSchema, defenseAnswerSchema } from '../src/validators/defense.validator';

// start: hợp lệ đầy đủ.
const a = startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 90 });
assert.equal(a.success, true);

// start: sessionId optional.
const b = startDefenseSchema.safeParse({ documentId: 'doc1', sessionId: 's1', language: 'en', timePerQuestion: 60 });
assert.equal(b.success, true);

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

// answer: âm → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '-1' }).success, false);

// answer: không phải số → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: 'abc' }).success, false);

console.log('defense.validator tests passed');
