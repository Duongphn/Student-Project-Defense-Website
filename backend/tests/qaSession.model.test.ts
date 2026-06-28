import assert from 'assert';
import { QASession } from '../src/models/QASession';

// New optional fields validate and round-trip (validateSync — no DB needed).
const doc = new QASession({
  userId: '507f1f77bcf86cd799439011',
  sessionKind: 'mock_defense',
  maxTurns: 6,
  conversationComplete: false,
  questions: [
    { question: 'Root?', difficulty: 'easy', category: 'Content', isFollowUp: false },
    { question: 'Probe?', difficulty: 'medium', category: 'Content', isFollowUp: true, parentIndex: 0 },
  ],
  rootQueue: [
    { question: 'Root 2?', difficulty: 'easy', category: 'Structure' },
  ],
});
const err = doc.validateSync();
assert.equal(err, undefined, 'new fields must validate');
assert.equal(doc.questions[1].isFollowUp, true);
assert.equal(doc.questions[1].parentIndex, 0);
assert.equal(doc.rootQueue.length, 1);
assert.equal(doc.maxTurns, 6);

// Backward compat: an old-style doc with no new fields still validates.
const legacy = new QASession({
  userId: '507f1f77bcf86cd799439011',
  sessionKind: 'mock_defense',
  questions: [{ question: 'Q', difficulty: 'easy', category: 'Content' }],
});
assert.equal(legacy.validateSync(), undefined, 'legacy doc must validate');
assert.equal(legacy.questions[0].isFollowUp, undefined);

console.log('qaSession.model tests passed');
