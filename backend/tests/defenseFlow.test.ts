import assert from 'assert';
import {
  decideNextTurn,
  extractWeakCriteria,
  buildFollowUpPrompt,
  FOLLOWUP_SCORE_THRESHOLD,
} from '../src/services/defenseFlow';

const root = (over: any = {}) => ({ isFollowUp: false, aiScore: 9, gradingStatus: 'done', ...over });
const followup = (over: any = {}) => ({ isFollowUp: true, aiScore: 9, gradingStatus: 'done', ...over });

// Weak root (score < 7) with turn budget + roots remaining → follow-up on it.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 4 })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'serve_followup', parentIndex: 0 },
);

// Strong root (score >= 7) → skip to next root.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 8 })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Last turn is a follow-up → never chain; serve next root.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 4 }), followup({ aiScore: 3 })], rootQueueLength: 1, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Weak root but max turns reached → no follow-up, fall to root/done.
assert.deepEqual(
  decideNextTurn({ questions: [root(), root(), root(), root({ aiScore: 2 }), root(), root()], rootQueueLength: 0, maxTurns: 6 }),
  { kind: 'done' },
);

// Weak root, max turns reached, roots still queued → done. maxTurns là HARD CAP tổng
// số lượt (đổi ở 20ed331c: FE chỉ render đúng maxTurns chấm tiến độ, lượt dư mất chấm).
assert.deepEqual(
  decideNextTurn({ questions: [root(), root(), root(), root(), root(), root({ aiScore: 2 })], rootQueueLength: 1, maxTurns: 6 }),
  { kind: 'done' },
);

// Failed grading (no transcript) → no follow-up even if "score" low; go to next root.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 0, gradingStatus: 'failed' })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Last turn not yet graded → await_existing.
assert.deepEqual(
  decideNextTurn({ questions: [root({ gradingStatus: 'pending' })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'await_existing', index: 0 },
);

// No roots left, last strong → done.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 8 })], rootQueueLength: 0, maxTurns: 6 }),
  { kind: 'done' },
);

assert.equal(FOLLOWUP_SCORE_THRESHOLD, 7);

// extractWeakCriteria: keep score < 7, sort ascending, prefer label then name.
const weak = extractWeakCriteria([
  { label: 'Chiều sâu', score: 30 } as any,
  { label: 'Liên quan', score: 80 } as any,
  { name: 'Bằng chứng', score: 50 } as any,
]);
assert.deepEqual(weak.map((w) => w.name), ['Chiều sâu', 'Bằng chứng']);
assert.ok(weak[0].score <= weak[1].score, 'sorted ascending');

// buildFollowUpPrompt: contains the document, last transcript, weakness, language rule, categories.
const prompt = buildFollowUpPrompt({
  history: [{ question: 'Mục tiêu?', asker: 'Giảng viên', transcript: 'Ơ, em làm web ạ.' }],
  lastTranscript: 'Ơ, em làm web ạ.',
  weakCriteria: [{ name: 'Chiều sâu', score: 30 }],
  aiFeedback: 'Câu trả lời còn chung chung.',
  documentText: 'Hệ thống quản lý bảo vệ đồ án sinh viên.',
  subjectBlock: '',
  categories: ['Content', 'Structure', 'Evidence', 'Visual', 'Delivery'],
  language: 'vi',
});
assert.ok(prompt.includes('Ơ, em làm web ạ.'), 'prompt includes last transcript');
assert.ok(prompt.includes('Chiều sâu'), 'prompt includes weak criterion');
assert.ok(prompt.toLowerCase().includes('vietnamese'), 'prompt states language rule');
assert.ok(prompt.includes('Content'), 'prompt lists allowed categories');
assert.ok(/quote/i.test(prompt), 'prompt demands a verbatim quote');

const promptEn = buildFollowUpPrompt({
  history: [], lastTranscript: 'I built a web app.', weakCriteria: [], aiFeedback: '',
  documentText: 'doc', subjectBlock: '', categories: ['Content'], language: 'en',
});
assert.ok(promptEn.toLowerCase().includes('english'), 'en prompt states English rule');

console.log('defenseFlow tests passed');
