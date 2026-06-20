// backend/tests/feedbackStyle.test.ts
import assert from 'assert';
import { buildFeedbackStyleBlock } from '../src/services/feedbackStyle';

// VI block: nhắc viết bằng tiếng Việt, KHÔNG nhắc tiếng Anh là ngôn ngữ đích.
const vi = buildFeedbackStyleBlock('vi');
assert.ok(/Vietnamese/.test(vi), 'VI block phải nêu Vietnamese là ngôn ngữ đích');
assert.ok(/LANGUAGE:/.test(vi) && /TONE:/.test(vi), 'VI block phải có cả LANGUAGE và TONE');

// EN block: ngôn ngữ đích là English.
const en = buildFeedbackStyleBlock('en');
assert.ok(/in English/.test(en), 'EN block phải nêu English là ngôn ngữ đích');
assert.ok(!/in Vietnamese/.test(en), 'EN block KHÔNG được yêu cầu viết bằng tiếng Việt');

// Giọng điệu (chung cả hai ngôn ngữ): gần gũi/động viên + bớt thuật ngữ + góp ý mềm + không emoji.
for (const [lang, block] of [['vi', vi], ['en', en]] as const) {
  assert.ok(/mentor/i.test(block), `${lang}: phải có giọng mentor gần gũi`);
  assert.ok(/jargon/i.test(block), `${lang}: phải nhắc tránh thuật ngữ`);
  assert.ok(/opportunit/i.test(block), `${lang}: phải đóng khung điểm yếu thành cơ hội cải thiện`);
  assert.ok(/Do NOT use emojis/i.test(block), `${lang}: phải cấm emoji`);
}

console.log('✓ feedbackStyle.test.ts passed');
