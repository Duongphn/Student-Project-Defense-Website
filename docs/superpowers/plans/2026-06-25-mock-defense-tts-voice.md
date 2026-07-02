# Mock Defense — Gemini TTS Voice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay giọng đọc câu hỏi Mock Defense từ Web Speech của trình duyệt sang Gemini TTS — đọc đúng từ tiếng Anh lẫn trong câu tiếng Việt, giọng tự nhiên hơn, và tự chọn giọng theo persona người hỏi (Giảng viên ↔ Bạn cùng lớp).

**Architecture:** Backend thêm `tts.service` gọi Gemini TTS (`gemini-2.5-flash-preview-tts`) trả WAV, qua endpoint `GET /api/qa/defense/:id/tts/:questionIndex` (cache RAM, chọn giọng theo `question.asker`). Frontend `tts.ts` tải & phát WAV, prefetch cả 3 câu khi mount, và **tự fallback về Web Speech** khi lỗi/server tắt TTS.

**Tech Stack:** Node + Express + TypeScript (ts-node, CommonJS) · `@google/genai@2.10.0` · MongoDB/Mongoose · React + Vite (alias `@/` → `src/`) · test backend = script `assert` chạy qua `ts-node`.

## Global Constraints

- **Không trừ credit cho TTS** — endpoint TTS KHÔNG gọi `creditService.reserve/refund`.
- **Không đổi schema** `QASession` — role suy ra từ `question.asker` sẵn có.
- **Bắt buộc fallback:** mọi lỗi TTS (synthesize/fetch/quota/204) → Web Speech của trình duyệt; phiên không bao giờ vỡ.
- **Model preview pin qua env:** `TTS_MODEL` mặc định `gemini-2.5-flash-preview-tts`.
- **Công tắc tắt:** `TTS_PROVIDER=browser` → endpoint trả `204` → luôn dùng giọng trình duyệt.
- **Audio không lưu DB** — cache RAM ở backend, object URL ở client (đúng tinh thần "không lưu audio").
- **Giọng theo role (env-overridable):** lecturer (`Giảng viên`) = `TTS_VOICE_LECTURER` (mặc định `Kore`); classmate (`Bạn cùng lớp`) = `TTS_VOICE_CLASSMATE` (mặc định `Leda`).
- **Frontend không có test runner** → verify bằng `npx tsc --noEmit` + `npm run build` + chạy app thủ công.
- **Quy ước GitNexus (CLAUDE.md):** chạy `gitnexus_impact` cho mỗi symbol sửa TRƯỚC khi sửa; chạy `gitnexus_detect_changes` TRƯỚC mỗi commit. Symbol rủi ro duy nhất là `speakQuestion` (đổi chữ ký) — caller duy nhất là `DefenseRoom` (đã xác minh bằng grep), nên blast radius = d=1.
- **Style:** comment tiếng Việt như code xung quanh; import frontend dùng alias `@/`.

## File Structure

| File | Vai trò | Tạo/Sửa |
|---|---|---|
| `backend/src/services/tts.helpers.ts` | Hàm thuần, **không import env**: role mapping, prompt builder, PCM→WAV, resolve request | Create |
| `backend/src/services/tts.service.ts` | Import env + Gemini client; `voiceForRole`, `synthesizeSpeech` | Create |
| `backend/src/config/env.ts` | Thêm 4 biến TTS | Modify |
| `backend/src/controllers/defense.controller.ts` | Thêm handler `getDefenseQuestionTTS` + cache RAM | Modify |
| `backend/src/routes/qa.routes.ts` | Thêm route GET tts | Modify |
| `backend/tests/tts.helpers.test.ts` | Unit test cho `tts.helpers` | Create |
| `frontend/src/services/api.ts` | Thêm `defenseAPI.fetchTTS` (fetch binary) | Modify |
| `frontend/src/app/components/defense/tts.ts` | Viết lại: tải/phát WAV + prefetch + fallback | Modify |
| `frontend/src/app/components/defense/DefenseRoom.tsx` | Đổi sang luồng mới + prefetch khi mount | Modify |

---

### Task 1: Backend TTS helpers + service

**Files:**
- Create: `backend/src/services/tts.helpers.ts`
- Create: `backend/src/services/tts.service.ts`
- Modify: `backend/src/config/env.ts`
- Test: `backend/tests/tts.helpers.test.ts`

**Interfaces:**
- Consumes: `withRetry` từ `backend/src/utils/retry.ts` — `withRetry<T>(fn: () => Promise<T>, opts?) => Promise<T>`. `env` từ `backend/src/config/env.ts`. `GoogleGenAI`, `Modality` từ `@google/genai`.
- Produces:
  - `tts.helpers.ts`: `type DefenseVoiceRole = 'lecturer' | 'classmate'`; `interface TtsRequest { text: string; role: DefenseVoiceRole; language: 'vi' | 'en' }`; `roleFromAsker(asker?: string): DefenseVoiceRole`; `buildTtsPrompt(text: string, role: DefenseVoiceRole, language: 'vi' | 'en'): string`; `pcmToWav(pcm: Buffer, sampleRate?: number, channels?: number, bitsPerSample?: number): Buffer`; `resolveTtsRequest(questions: { question: string; asker?: string }[], language: 'vi' | 'en' | undefined, questionIndex: number): TtsRequest` (ném `RangeError` nếu index ngoài phạm vi).
  - `tts.service.ts`: `voiceForRole(role: DefenseVoiceRole): string`; `synthesizeSpeech(text: string, role: DefenseVoiceRole, language: 'vi' | 'en'): Promise<Buffer>` (WAV).

- [ ] **Step 1: Thêm biến env (config scaffolding cho service)**

Trong `backend/src/config/env.ts`, thêm vào object `z.object({ ... })` (ngay sau dòng `GEMINI_API_KEY: ...`, dòng 37):

```ts
  // ── Text-to-Speech (Mock Defense) ─────────────────────────────────────────
  // 'gemini' = đọc bằng Gemini TTS; 'browser' = tắt cloud TTS, FE dùng Web Speech.
  TTS_PROVIDER: z.enum(['gemini', 'browser']).default('gemini'),
  // Model preview → pin được để swap khi GA.
  TTS_MODEL: z.string().default('gemini-2.5-flash-preview-tts'),
  // Tên giọng prebuilt của Gemini TTS theo persona người hỏi.
  TTS_VOICE_LECTURER: z.string().default('Kore'),
  TTS_VOICE_CLASSMATE: z.string().default('Leda'),
```

- [ ] **Step 2: Viết test thất bại cho `tts.helpers`**

Tạo `backend/tests/tts.helpers.test.ts`:

```ts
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

console.log('tts.helpers tests passed');
```

- [ ] **Step 3: Chạy test để xác nhận FAIL**

Run: `cd backend && npx ts-node tests/tts.helpers.test.ts`
Expected: FAIL — `Cannot find module '../src/services/tts.helpers'`.

- [ ] **Step 4: Viết `tts.helpers.ts` (hàm thuần, KHÔNG import env)**

Tạo `backend/src/services/tts.helpers.ts`:

```ts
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
```

- [ ] **Step 5: Chạy test để xác nhận PASS**

Run: `cd backend && npx ts-node tests/tts.helpers.test.ts`
Expected: PASS — in `tts.helpers tests passed`.

- [ ] **Step 6: Viết `tts.service.ts` (env + Gemini)**

Tạo `backend/src/services/tts.service.ts`:

```ts
import { GoogleGenAI, Modality } from '@google/genai';
import { env } from '../config/env';
import { withRetry } from '../utils/retry';
import { DefenseVoiceRole, buildTtsPrompt, pcmToWav } from './tts.helpers';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

// Tên giọng prebuilt theo role (đổi được qua env).
export function voiceForRole(role: DefenseVoiceRole): string {
  return role === 'classmate' ? env.TTS_VOICE_CLASSMATE : env.TTS_VOICE_LECTURER;
}

// Gọi Gemini TTS → Buffer WAV. Ném lỗi nếu API không trả audio (caller fallback).
export async function synthesizeSpeech(
  text: string,
  role: DefenseVoiceRole,
  language: 'vi' | 'en',
): Promise<Buffer> {
  const voiceName = voiceForRole(role);
  const prompt = buildTtsPrompt(text, role, language);
  const res = await withRetry(() =>
    ai.models.generateContent({
      model: env.TTS_MODEL,
      contents: prompt,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    }),
  );
  const data = res.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!data) throw new Error('Gemini TTS không trả audio');
  return pcmToWav(Buffer.from(data, 'base64'));
}
```

- [ ] **Step 7: Build backend để xác nhận type khớp SDK**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors. (Xác nhận `responseModalities`/`speechConfig`/`Modality` đúng với `@google/genai@2.10.0`.)

- [ ] **Step 8: Commit**

```bash
cd "C:/Student Project Defense Website/.claude/worktrees/mock-defense-tts-voice"
git add backend/src/config/env.ts backend/src/services/tts.helpers.ts backend/src/services/tts.service.ts backend/tests/tts.helpers.test.ts
git commit -m "feat(defense-tts): add Gemini TTS service + WAV/role helpers"
```

---

### Task 2: Backend endpoint `GET /defense/:id/tts/:questionIndex`

**Files:**
- Modify: `backend/src/controllers/defense.controller.ts`
- Modify: `backend/src/routes/qa.routes.ts`

**Interfaces:**
- Consumes: `resolveTtsRequest` từ `tts.helpers.ts`; `synthesizeSpeech` từ `tts.service.ts`; `env` từ `config/env`; `QASession`, `ApiError`, `asyncHandler`, `AuthRequest` (đã import sẵn trong controller); `rateLimit` từ `middleware/rateLimit.middleware`.
- Produces: `getDefenseQuestionTTS` (Express handler) export từ `defense.controller.ts`; route `GET /qa/defense/:id/tts/:questionIndex`.

- [ ] **Step 1: (GitNexus) impact trước khi sửa controller/route**

Run: `gitnexus_impact({ target: "submitDefenseAnswer", direction: "upstream" })` và `gitnexus_impact({ target: "qa.routes", direction: "upstream" })` — chỉ THÊM symbol mới (không sửa symbol cũ), nên kỳ vọng risk thấp; báo blast radius cho người dùng. (Không có symbol cũ nào bị đổi chữ ký trong task này.)

- [ ] **Step 2: Thêm import `env` vào controller**

Trong `backend/src/controllers/defense.controller.ts`, thêm sau dòng `import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';` (dòng 13):

```ts
import { env } from '../config/env';
import { resolveTtsRequest } from '../services/tts.helpers';
import { synthesizeSpeech } from '../services/tts.service';
```

- [ ] **Step 3: Thêm cache RAM + handler vào cuối controller**

Thêm vào cuối `backend/src/controllers/defense.controller.ts` (sau `getDefenseReport`):

```ts
// Cache WAV theo "sessionId:questionIndex" — câu hỏi bất biến nên audio tái dùng
// được cho nghe lại/prefetch mà không gọi lại Gemini. Bounded (xoá cũ nhất khi đầy).
const TTS_CACHE = new Map<string, Buffer>();
const TTS_CACHE_MAX = 200;

function ttsCacheSet(key: string, wav: Buffer): void {
  if (TTS_CACHE.size >= TTS_CACHE_MAX) {
    const oldest = TTS_CACHE.keys().next().value;
    if (oldest !== undefined) TTS_CACHE.delete(oldest);
  }
  TTS_CACHE.set(key, wav);
}

// Đọc câu hỏi bằng Gemini TTS. Trả audio/wav. Miễn phí (không trừ credit).
// TTS_PROVIDER=browser → 204 để frontend dùng giọng trình duyệt.
export const getDefenseQuestionTTS = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (env.TTS_PROVIDER !== 'gemini') {
    res.status(204).end();
    return;
  }

  const questionIndex = Number(req.params.questionIndex);
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user!._id,
    sessionKind: 'mock_defense',
  })
    .select('questions language')
    .lean();
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  let info;
  try {
    info = resolveTtsRequest(session.questions as { question: string; asker?: string }[], session.language, questionIndex);
  } catch {
    throw ApiError.badRequest('questionIndex khong hop le');
  }

  const cacheKey = `${req.params.id}:${questionIndex}`;
  let wav = TTS_CACHE.get(cacheKey);
  if (!wav) {
    try {
      wav = await synthesizeSpeech(info.text, info.role, info.language);
    } catch (err) {
      console.error('[defense.tts] synthesize failed', err);
      // 500 → frontend bắt lỗi và fallback Web Speech (không vỡ phiên).
      throw ApiError.internal('Khong tao duoc giong doc');
    }
    ttsCacheSet(cacheKey, wav);
  }

  res.set('Content-Type', 'audio/wav');
  res.set('Cache-Control', 'private, max-age=86400');
  res.send(wav);
});
```

- [ ] **Step 4: Đăng ký route**

Trong `backend/src/routes/qa.routes.ts`, thêm dưới dòng `router.get('/defense/:id/report', ...)` (dòng 28):

```ts
// Đọc câu hỏi bằng giọng (Gemini TTS). Rate limit nhẹ: 3 câu + prefetch + nghe lại.
const ttsLimiter = rateLimit({ windowMs: 60 * 1000, max: 30 });
router.get('/defense/:id/tts/:questionIndex', ttsLimiter, defenseController.getDefenseQuestionTTS);
```

- [ ] **Step 5: Build backend**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Chạy lại toàn bộ unit test (đảm bảo không hồi quy)**

Run: `cd backend && npm run test:unit`
Expected: tất cả PASS, gồm `tts.helpers.test.ts`.

- [ ] **Step 7: Kiểm thử thủ công endpoint (cần backend chạy + 1 phiên mock_defense)**

Khởi động backend (`npm run dev`), đăng nhập lấy access token, tạo 1 phiên Mock Defense, rồi:

```bash
# Thay TOKEN, SESSION_ID. Lưu file rồi mở nghe.
curl -s -H "Authorization: Bearer TOKEN" \
  "http://localhost:5000/api/qa/defense/SESSION_ID/tts/0" -o q0.wav -w "%{http_code} %{content_type}\n"
# Kỳ vọng: 200 audio/wav, file q0.wav phát được, đọc đúng giọng Giảng viên/Bạn cùng lớp.
# Index sai → 400; session lạ → 404.
```

(Tùy chọn) đặt `TTS_PROVIDER=browser` trong `.env`, restart, gọi lại → kỳ vọng `204`.

- [ ] **Step 8: (GitNexus) detect_changes rồi commit**

Run: `gitnexus_detect_changes()` — xác nhận chỉ `defense.controller.ts` + `qa.routes.ts` đổi.

```bash
git add backend/src/controllers/defense.controller.ts backend/src/routes/qa.routes.ts
git commit -m "feat(defense-tts): add GET /defense/:id/tts/:i endpoint (free, cached)"
```

---

### Task 3: Frontend audio module (`api.ts` + `tts.ts`)

**Files:**
- Modify: `frontend/src/services/api.ts`
- Modify: `frontend/src/app/components/defense/tts.ts`

**Interfaces:**
- Consumes: token helpers nội bộ trong `api.ts` (`getAccessToken`, `isTokenNearExpiry`, `refreshAccessToken`, `API_BASE`, `DEFAULT_TIMEOUT_MS`); `defenseAPI.fetchTTS` từ `api.ts`.
- Produces:
  - `api.ts`: `defenseAPI.fetchTTS(id: string, questionIndex: number): Promise<Blob | null>`.
  - `tts.ts`: `interface SpeakOptions { defenseId: string; questionIndex: number; text: string; lang: 'vi' | 'en' }`; `speakQuestion(opts: SpeakOptions): Promise<void>`; `prefetchQuestionAudio(defenseId: string, questionIndex: number): void`; `cancelSpeech(): void`; `clearAudioCache(): void`.

- [ ] **Step 1: (GitNexus) impact cho `speakQuestion` (đổi chữ ký)**

Run: `gitnexus_impact({ target: "speakQuestion", direction: "upstream" })`
Expected/đã biết: caller duy nhất là `DefenseRoom` (d=1) — báo cho người dùng. `cancelSpeech` giữ nguyên chữ ký.

- [ ] **Step 2: Thêm `fetchTTS` vào `api.ts`**

Trong `frontend/src/services/api.ts`, thêm hàm helper ngay TRƯỚC `export const defenseAPI = {` (dòng 428):

```ts
// Tải audio TTS (binary). KHÔNG dùng fetchAPI vì nó parse JSON. Trả Blob, hoặc
// null khi server tắt TTS (204) / lỗi / mạng → caller tự fallback Web Speech.
async function fetchTTSAudio(path: string): Promise<Blob | null> {
  let token = getAccessToken();
  if (token && isTokenNearExpiry()) {
    try { token = await refreshAccessToken(); } catch { token = null; }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    let res = await fetch(`${API_BASE}${path}`, { headers, credentials: 'include', signal: controller.signal });
    if (res.status === 401) {
      try {
        const newToken = await refreshAccessToken();
        res = await fetch(`${API_BASE}${path}`, {
          headers: { Authorization: `Bearer ${newToken}` },
          credentials: 'include',
          signal: controller.signal,
        });
      } catch {
        return null;
      }
    }
    if (res.status === 204 || !res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null; // mạng/timeout → fallback
  } finally {
    clearTimeout(timer);
  }
}
```

Rồi thêm phương thức vào object `defenseAPI` (sau `getReport`, dòng 438):

```ts
  fetchTTS: (id: string, questionIndex: number): Promise<Blob | null> =>
    fetchTTSAudio(`/qa/defense/${id}/tts/${questionIndex}`),
```

- [ ] **Step 3: Viết lại `tts.ts`**

Thay TOÀN BỘ nội dung `frontend/src/app/components/defense/tts.ts` bằng:

```ts
import { defenseAPI } from '@/services/api';

/**
 * Đọc câu hỏi Mock Defense. Ưu tiên giọng Gemini (qua backend, đọc đúng từ tiếng
 * Anh + giọng theo persona). Lỗi/không có TTS → fallback Web Speech của trình
 * duyệt. Resolve khi đọc xong.
 */

// Cache object URL theo "defenseId:questionIndex" để prefetch/nghe lại không tải lại.
const audioCache = new Map<string, string>();
let currentAudio: HTMLAudioElement | null = null;

function cacheKey(defenseId: string, i: number): string {
  return `${defenseId}:${i}`;
}

// Lấy (hoặc tải + cache) object URL audio cho 1 câu. null nếu server không trả audio.
async function getAudioUrl(defenseId: string, questionIndex: number): Promise<string | null> {
  const key = cacheKey(defenseId, questionIndex);
  const cached = audioCache.get(key);
  if (cached) return cached;
  const blob = await defenseAPI.fetchTTS(defenseId, questionIndex);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  audioCache.set(key, url);
  return url;
}

// Prefetch audio (fire-and-forget) — nuốt lỗi để không chặn UI.
export function prefetchQuestionAudio(defenseId: string, questionIndex: number): void {
  getAudioUrl(defenseId, questionIndex).catch(() => {});
}

// Phát object URL; resolve khi xong/lỗi. Safety-net 30s tránh treo flow.
function playUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    currentAudio = audio;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (currentAudio === audio) currentAudio = null;
      resolve();
    };
    audio.onended = finish;
    audio.onerror = finish;
    // Autoplay bị chặn → reject → finish ngay (không treo).
    audio.play().catch(finish);
    setTimeout(finish, 30_000);
  });
}

export interface SpeakOptions {
  defenseId: string;
  questionIndex: number;
  text: string;
  lang: 'vi' | 'en';
}

export async function speakQuestion(opts: SpeakOptions): Promise<void> {
  cancelSpeech();
  let url: string | null = null;
  try {
    url = await getAudioUrl(opts.defenseId, opts.questionIndex);
  } catch {
    url = null;
  }
  if (url) {
    await playUrl(url);
    return;
  }
  await speakQuestionBrowser(opts.text, opts.lang);
}

// Fallback: Web Speech của trình duyệt (giữ logic bản gốc).
function speakQuestionBrowser(text: string, lang: 'vi' | 'en'): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    const prefix = lang === 'vi' ? 'vi' : 'en';
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (voice) utter.voice = voice;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
    setTimeout(finish, 30_000);
  });
}

export function cancelSpeech(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

// Giải phóng object URL đã cache — gọi khi rời phòng để tránh rò bộ nhớ.
export function clearAudioCache(): void {
  for (const url of audioCache.values()) URL.revokeObjectURL(url);
  audioCache.clear();
}
```

- [ ] **Step 4: Typecheck frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: lỗi DUY NHẤT (nếu có) là ở `DefenseRoom.tsx` vì còn gọi `speakQuestion(question.question, language)` theo chữ ký cũ — sẽ sửa ở Task 4. Không có lỗi nào trong `tts.ts`/`api.ts`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/services/api.ts frontend/src/app/components/defense/tts.ts
git commit -m "feat(defense-tts): frontend TTS fetch/play module with browser fallback"
```

---

### Task 4: Tích hợp `DefenseRoom` (prefetch + luồng mới)

**Files:**
- Modify: `frontend/src/app/components/defense/DefenseRoom.tsx`

**Interfaces:**
- Consumes: `speakQuestion(opts: SpeakOptions)`, `cancelSpeech()`, `prefetchQuestionAudio(defenseId, i)`, `clearAudioCache()` từ `./tts`. Props sẵn có: `defenseId`, `questions`, `language`, `currentIndex` (state).
- Produces: không export mới.

- [ ] **Step 1: Cập nhật import từ `./tts`**

Trong `frontend/src/app/components/defense/DefenseRoom.tsx`, đổi dòng 6:

```ts
import { speakQuestion, cancelSpeech, prefetchQuestionAudio, clearAudioCache } from './tts';
```

- [ ] **Step 2: Đổi lời gọi `speakQuestion` sang chữ ký mới**

Trong effect giai đoạn hỏi (dòng 96), đổi:

```ts
      await speakQuestion(question.question, language);
```

thành:

```ts
      await speakQuestion({ defenseId, questionIndex: currentIndex, text: question.question, lang: language });
```

- [ ] **Step 3: Prefetch audio cả 3 câu khi mount + dọn cache khi unmount**

Thêm một `useEffect` chạy-một-lần ngay sau khai báo `const judge = personaFor(question.asker);` (dòng 89) — TRƯỚC effect 'asking' hiện có:

```ts
  // Prefetch giọng đọc tất cả câu khi vào phòng để giấu độ trễ TTS (số câu cố định,
  // nhỏ). Dọn object URL khi rời phòng để tránh rò bộ nhớ.
  useEffect(() => {
    questions.forEach((_, i) => prefetchQuestionAudio(defenseId, i));
    return () => {
      cancelSpeech();
      clearAudioCache();
    };
    // Chỉ chạy một lần khi mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
```

- [ ] **Step 4: Typecheck frontend (giờ phải sạch)**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Build frontend**

Run: `cd frontend && npm run build`
Expected: build thành công.

- [ ] **Step 6: Kiểm thử thủ công đầu-cuối**

Chạy app (backend `npm run dev` + frontend `npm run dev`), đăng nhập (tài khoản test trong memory), mở Mock Defense:
1. Chọn **tiếng Việt**, tài liệu có thuật ngữ tiếng Anh (MongoDB, API…). Vào phòng → câu hỏi đọc bằng **giọng Gemini tự nhiên**, phát âm đúng từ tiếng Anh.
2. Xác nhận **đổi giọng** giữa câu của `Giảng viên` và `Bạn cùng lớp` (đối chiếu avatar persona).
3. Sau khi đọc xong → tự bật ghi âm (hành vi cũ giữ nguyên).
4. **Fallback:** trong DevTools chặn request `*/tts/*` (hoặc đặt `TTS_PROVIDER=browser` rồi restart backend) → vào phòng vẫn đọc được bằng giọng trình duyệt, phiên không vỡ.

- [ ] **Step 7: (GitNexus) detect_changes + cập nhật index, rồi commit**

Run: `gitnexus_detect_changes()` — xác nhận chỉ `DefenseRoom.tsx` đổi.

```bash
git add frontend/src/app/components/defense/DefenseRoom.tsx
git commit -m "feat(defense-tts): wire DefenseRoom to Gemini TTS with prefetch"
```

---

## Self-Review

**Spec coverage:**
- §2 Gemini TTS provider/model/free/giọng-theo-role → Task 1 (service/voice map) + Task 2 (endpoint free).
- §4 Backend (service, controller, route, env) → Task 1 + Task 2.
- §5 Frontend (api.ts, tts.ts, DefenseRoom prefetch) → Task 3 + Task 4.
- §6 Fallback + 204 switch → Task 2 (204), Task 3 (`speakQuestion` fallback), Task 4 (manual verify).
- §7 Không đổi schema → đã tuân thủ (không có task đụng `QASession.ts`).
- §8 Kiểm thử → Task 1 (unit `tts.helpers`), Task 2 (build + curl), Task 4 (tsc + build + e2e thủ công).
- §9 Rủi ro (preview model, SDK shape, tên giọng, độ trễ) → Task 1 Step 7 (tsc xác nhận shape), Task 2 Step 7 (curl xác nhận giọng), prefetch ở Task 4.

**Placeholder scan:** Không có TBD/TODO; mọi step có code/command thật. Kiểm thử controller (Task 2) cố ý dùng build + curl thủ công (codebase không có harness integration cho Express); core logic `resolveTtsRequest` đã được test tự động ở Task 1.

**Type consistency:** `DefenseVoiceRole`, `TtsRequest`, `roleFromAsker`, `buildTtsPrompt`, `pcmToWav`, `resolveTtsRequest` (helpers) ↔ `voiceForRole`, `synthesizeSpeech` (service) ↔ `getDefenseQuestionTTS` (controller) ↔ `defenseAPI.fetchTTS` ↔ `SpeakOptions`/`speakQuestion`/`prefetchQuestionAudio`/`clearAudioCache` (tts.ts) ↔ DefenseRoom — tên & chữ ký nhất quán xuyên suốt.
