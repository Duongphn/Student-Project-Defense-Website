import assert from 'assert';
import { mapLanguageDetected, normalizeMediaAnalysisPayload } from '../src/services/mediaAnalysis.normalizer';

const full = normalizeMediaAnalysisPayload({
  languageDetected: 'Vietnamese',
  transcript: 'Xin chao. This is a test.',
  transcriptConfidence: 1.5,
  speech: {
    speakingSpeedWpm: 145,
    fillerWordCount: -3,
    fillerWords: ['ừm', '', 'like'],
  },
  visual: {
    facePresenceRate: 88,
    lightingQuality: 'good',
  },
  gaze: {
    eyeContactRate: 0.72,
    confidence: 2,
    limitations: ['estimate only'],
  },
  warnings: ['poor audio'],
});

assert.equal(full.languageDetected, 'vi');
assert.equal(full.transcriptConfidence, 1);
assert.equal(full.speech?.speakingSpeedWpm, 145);
assert.equal(full.speech?.fillerWordCount, 0);
assert.deepEqual(full.speech?.fillerWords, ['ừm', 'like']);
assert.equal(full.visual?.facePresenceRate, 0.88);
assert.equal(full.gaze?.confidence, 1);
assert.deepEqual(full.warnings, ['poor audio']);

const partial = normalizeMediaAnalysisPayload({
  languageDetected: 'mixed Vietnamese and English',
  visual: {},
});

assert.equal(partial.languageDetected, 'mixed');
assert.equal(partial.speech?.speakingSpeedWpm, undefined);
assert.deepEqual(partial.warnings, []);

assert.equal(mapLanguageDetected('English'), 'en');
assert.equal(mapLanguageDetected(''), 'unknown');
assert.equal(mapLanguageDetected(undefined), 'unknown');

console.log('mediaAnalysis.normalizer tests passed');
