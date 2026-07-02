import assert from 'assert';
import { zFollowUpQuestion } from '../src/services/ai.schemas';

// Valid object parses.
const ok = zFollowUpQuestion.parse({
  quote: 'hệ thống quản lý bảo vệ đồ án sinh viên trực tuyến',
  question: 'Bạn xử lý xung đột lịch bảo vệ thế nào?',
  difficulty: 'medium',
  category: 'Content',
});
assert.equal(ok.question, 'Bạn xử lý xung đột lịch bảo vệ thế nào?');
assert.equal(ok.difficulty, 'medium');

// quote optional → defaults to ''.
const noQuote = zFollowUpQuestion.parse({ question: 'Vì sao?', difficulty: 'easy', category: 'Evidence' });
assert.equal(noQuote.quote, '');

// Missing question → throws.
assert.throws(() => zFollowUpQuestion.parse({ difficulty: 'easy', category: 'Content' }));

// Bad difficulty → throws.
assert.throws(() => zFollowUpQuestion.parse({ question: 'Q', difficulty: 'trivial', category: 'Content' }));

console.log('followUp.schema tests passed');
