import assert from 'assert';
import { createFeedbackSchema, updateFeedbackStatusSchema } from '../src/validators/feedback.validator';

const ok = createFeedbackSchema.safeParse({ type: 'bug', content: '  Có lỗi ở trang upload  ' });
assert.equal(ok.success, true);
assert.equal(ok.success && ok.data.content, 'Có lỗi ở trang upload');
assert.equal(ok.success && ok.data.type, 'bug');

assert.equal(createFeedbackSchema.safeParse({ type: 'spam', content: 'x' }).success, false);
assert.equal(createFeedbackSchema.safeParse({ type: 'other', content: '   ' }).success, false);
assert.equal(createFeedbackSchema.safeParse({ type: 'suggestion' }).success, false);
assert.equal(createFeedbackSchema.safeParse({ type: 'other', content: 'a'.repeat(2001) }).success, false);

assert.equal(updateFeedbackStatusSchema.safeParse({ status: 'resolved' }).success, true);
assert.equal(updateFeedbackStatusSchema.safeParse({ status: 'new' }).success, true);
assert.equal(updateFeedbackStatusSchema.safeParse({ status: 'done' }).success, false);

console.log('feedback.validator tests passed');
