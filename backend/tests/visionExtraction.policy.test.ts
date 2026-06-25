import assert from 'assert';
import { shouldUseVision } from '../src/services/visionExtraction.policy';

// pdf + empty → true
assert.equal(shouldUseVision('pdf', ''), true);
// pdf + short (<80) → true
assert.equal(shouldUseVision('pdf', 'chỉ vài chữ trên trang scan'), true);
// pdf + exactly 80 chars → false (matches isTextTooShort: length < 80)
assert.equal(shouldUseVision('pdf', 'a'.repeat(80)), false);
// pdf + long → false
assert.equal(shouldUseVision('pdf', 'a'.repeat(200)), false);
// non-pdf short → false (v1 = pdf only)
assert.equal(shouldUseVision('pptx', ''), false);
assert.equal(shouldUseVision('txt', 'hi'), false);
assert.equal(shouldUseVision('docx', ''), false);

console.log('visionExtraction.policy tests passed');
