// backend/tests/tts.helpers.test.ts
import assert from 'assert';
import { pcmToWav, roleFromAsker, resolveTtsRequest, buildTtsPrompt } from '../src/services/tts.helpers';

// ── roleFromAsker ───────────────────────────────────────────────────────────
assert.equal(roleFromAsker('Bạn cùng lớp'), 'classmate');
assert.equal(roleFromAsker('Giảng viên'), 'lecturer');
assert.equal(roleFromAsker(undefined), 'lecturer'); // thiếu asker → giảng viên
assert.equal(roleFromAsker('linh tinh'), 'lecturer');

// ── pcmToWav: header RIFF/WAVE 44 byte đúng ─────────────────────────────────
const pcm = Buffer.from([1, 2, 3, 4]);
const wav = pcmToWav(pcm, 24000, 1, 16);
assert.equal(wav.length, 44 + 4);
assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
assert.equal(wav.toString('ascii', 12, 16), 'fmt ');
assert.equal(wav.toString('ascii', 36, 40), 'data');
assert.equal(wav.readUInt32LE(4), 36 + 4);      // RIFF chunk size = 36 + dataLen
assert.equal(wav.readUInt16LE(20), 1);           // audioFormat = PCM
assert.equal(wav.readUInt16LE(22), 1);           // channels = 1
assert.equal(wav.readUInt32LE(24), 24000);       // sampleRate
assert.equal(wav.readUInt32LE(28), 24000 * 2);   // byteRate (mono 16-bit = 2 byte/mẫu)
assert.equal(wav.readUInt16LE(32), 2);           // blockAlign
assert.equal(wav.readUInt16LE(34), 16);          // bitsPerSample
assert.equal(wav.readUInt32LE(40), 4);           // data size
assert.deepEqual(wav.subarray(44), pcm);         // payload nguyên vẹn

// ── resolveTtsRequest ───────────────────────────────────────────────────────
const questions = [
  { question: 'Mục tiêu đề tài là gì?', asker: 'Giảng viên' },
  { question: 'Bạn dùng MongoDB để làm gì?', asker: 'Bạn cùng lớp' },
];
const r0 = resolveTtsRequest(questions, 'vi', 0);
assert.equal(r0.text, 'Mục tiêu đề tài là gì?');
assert.equal(r0.role, 'lecturer');
assert.equal(r0.language, 'vi');
const r1 = resolveTtsRequest(questions, undefined, 1);
assert.equal(r1.role, 'classmate');
assert.equal(r1.language, 'vi');                 // language mặc định 'vi'
assert.throws(() => resolveTtsRequest(questions, 'vi', 2), RangeError);
assert.throws(() => resolveTtsRequest(questions, 'vi', -1), RangeError);

// ── buildTtsPrompt: chứa text + chỉ dẫn persona ─────────────────────────────
const p = buildTtsPrompt('Hello MongoDB?', 'lecturer', 'vi');
assert.ok(p.includes('Hello MongoDB?'), 'prompt phải chứa nội dung câu hỏi');
assert.ok(p.toLowerCase().includes('giảng viên'), 'prompt lecturer phải nhắc giảng viên');

const pEn = buildTtsPrompt('What is your dataset?', 'classmate', 'en');
assert.ok(pEn.includes('What is your dataset?'), 'prompt en phải chứa nội dung câu hỏi');
assert.ok(pEn.toLowerCase().includes('classmate'), 'prompt classmate/en phải nhắc classmate');

console.log('tts.helpers tests passed');
