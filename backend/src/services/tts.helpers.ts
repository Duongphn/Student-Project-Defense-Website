// Hàm thuần cho TTS Mock Defense. KHÔNG import env/SDK để test được mà không
// kích hoạt validate env (env.ts gọi process.exit khi thiếu key) hay gọi mạng.

export type DefenseVoiceRole = 'lecturer' | 'classmate';

export interface TtsRequest {
  text: string;
  role: DefenseVoiceRole;
  language: 'vi' | 'en';
}

// Mock Defense luôn chế độ class_presentation → chỉ hai persona. Khớp personaFor
// ở frontend: thiếu/không khớp asker → mặc định 'Giảng viên' (lecturer).
export function roleFromAsker(asker?: string): DefenseVoiceRole {
  return asker === 'Bạn cùng lớp' ? 'classmate' : 'lecturer';
}

// Cú pháp điều khiển phong cách của Gemini TTS: "<chỉ dẫn>: <nội dung đọc>".
// Model áp phong cách và chỉ đọc phần trong ngoặc kép. Thay " trong text bằng '
// để không phá cấu trúc.
export function buildTtsPrompt(text: string, role: DefenseVoiceRole, language: 'vi' | 'en'): string {
  const personaVi = role === 'classmate'
    ? 'một bạn cùng lớp đang đặt câu hỏi, giọng trẻ trung, thoải mái, tự nhiên'
    : 'một giảng viên đang đặt câu hỏi, giọng rõ ràng, điềm tĩnh, thân thiện nhưng nghiêm túc';
  const personaEn = role === 'classmate'
    ? 'a fellow classmate asking a question, in a youthful, relaxed, natural voice'
    : 'a lecturer asking a question, in a clear, calm, friendly but serious voice';
  const safe = text.replace(/"/g, "'");
  return language === 'vi'
    ? `Đọc câu hỏi sau như ${personaVi}, tốc độ vừa phải, phát âm các thuật ngữ tiếng Anh một cách tự nhiên: "${safe}"`
    : `Read the following question as ${personaEn}, at a moderate pace, pronouncing any technical terms naturally: "${safe}"`;
}

// Bọc PCM 16-bit little-endian thành WAV (thêm header RIFF/WAVE 44 byte).
// Gemini TTS trả audio/L16 24kHz mono → wrap để browser phát qua <audio>.
export function pcmToWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);           // độ dài fmt chunk
  header.writeUInt16LE(1, 20);            // audioFormat = 1 (PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// Suy ra text + role + language cho 1 câu hỏi. Ném RangeError nếu index sai để
// controller map sang 400.
export function resolveTtsRequest(
  questions: { question: string; asker?: string }[],
  language: 'vi' | 'en' | undefined,
  questionIndex: number,
): TtsRequest {
  if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= questions.length) {
    throw new RangeError('questionIndex ngoài phạm vi');
  }
  const q = questions[questionIndex];
  return { text: q.question, role: roleFromAsker(q.asker), language: language || 'vi' };
}
