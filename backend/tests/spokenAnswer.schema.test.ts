import assert from 'assert';
import { zSpokenAnswer } from '../src/services/ai.schemas';

// Parse output đầy đủ.
const full = zSpokenAnswer.safeParse({
  transcript: 'ơ thì nhóm em dùng MongoDB vì ờ nó linh hoạt',
  criteria: [{ key: 'relevance', evidence: 'e', reasoning: 'r', score: 7 }],
  aiFeedback: 'Khá ổn',
  betterAnswer: 'Nhóm em chọn MongoDB vì...',
  delivery: { fillerWords: '2 lần (ơ, ờ)', pace: 'Hơi nhanh', lengthAssessment: 'Hơi ngắn', confidence: 'Khá tự tin' },
});
assert.equal(full.success, true);
assert.equal(full.success && full.data.delivery.fillerWords, '2 lần (ơ, ờ)');

// Thiếu delivery → default object rỗng, không crash.
const noDelivery = zSpokenAnswer.safeParse({
  transcript: 't',
  criteria: [],
  aiFeedback: '',
  betterAnswer: '',
});
assert.equal(noDelivery.success, true);
assert.equal(noDelivery.success && noDelivery.data.delivery.pace, '');

// Thiếu transcript → default ''.
const noTranscript = zSpokenAnswer.safeParse({ criteria: [], aiFeedback: '', betterAnswer: '' });
assert.equal(noTranscript.success, true);
assert.equal(noTranscript.success && noTranscript.data.transcript, '');

// score dạng string → coerce (kế thừa zGradeAnswer).
const coerce = zSpokenAnswer.safeParse({
  transcript: 't', criteria: [{ key: 'depth', score: '8' }], aiFeedback: '', betterAnswer: '',
});
assert.equal(coerce.success, true);
assert.equal(coerce.success && coerce.data.criteria[0].score, 8);

console.log('spokenAnswer schema tests passed');
