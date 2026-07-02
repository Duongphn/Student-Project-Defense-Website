# Thiết kế: Nâng cấp giọng đọc Mock Defense bằng Gemini TTS

- **Ngày:** 2026-06-25
- **Phạm vi:** Tính năng "Bảo vệ thử bằng giọng nói" (`mock_defense`) — màn `DefenseRoom`.
- **Trạng thái:** Đã chốt hướng qua brainstorming, chờ review spec.

## 1. Bối cảnh & vấn đề

Mock Defense hiện đọc câu hỏi bằng **Web Speech API của trình duyệt**
(`frontend/src/app/components/defense/tts.ts` → `speakQuestion`). Vấn đề:

1. **Đọc sai từ tiếng Anh trong câu tiếng Việt.** `speakQuestion` chọn đúng một
   giọng `vi-*` và đọc toàn bộ câu bằng giọng đó (`tts.ts:13-16`). Khi câu hỏi lẫn
   thuật ngữ tiếng Anh (MongoDB, API, framework…), giọng Việt cố phát âm theo phiên
   âm tiếng Việt → nghe sai. Web Speech `SpeechSynthesisUtterance` chỉ một ngôn ngữ
   cho cả câu, không chuyển ngôn ngữ giữa chừng.
2. **Giọng chưa tự nhiên.** Chất lượng giọng phụ thuộc hoàn toàn vào OS/trình duyệt
   của người dùng; nhiều máy giọng Việt rất "máy móc", khó nghe.

### Sự thật quan trọng về phạm vi (đã xác minh trong code)

- **Chỉ một nơi có đọc tiếng:** `DefenseRoom.tsx:96` gọi
  `speakQuestion(question.question, language)`. Phiên chat (`mock_defense_chat`) là
  chat chữ, KHÔNG đọc. `EnglishLearningPage` có TTS riêng cho phát âm — ngoài phạm vi.
- **Mock Defense luôn cố định `class_presentation`:** `startDefense`
  (`defense.controller.ts:53-61`) luôn sinh câu hỏi ở chế độ `class_presentation`,
  đúng 3 câu, bất kể `presentationMode` của user. Mỗi câu được gắn
  `asker ∈ {"Giảng viên", "Bạn cùng lớp"}` (`QASession.questions[].asker`).
- **Persona đã render theo `asker`:** `DefenseRoom.tsx:57-65` (`personaFor`) đã hiển
  thị avatar/tên theo `asker`. → "Giọng theo role" ở đây cụ thể là **Giảng viên ↔
  Bạn cùng lớp**, tự đổi theo từng câu.
- `QASession` **không** lưu `presentationMode` và **không cần** thêm → tránh thay đổi
  schema (và tránh bẫy "Mongoose strips unknown fields").

## 2. Quyết định (chốt qua brainstorming)

| Hạng mục | Quyết định |
|---|---|
| Engine giọng | **Cloud TTS** (thay Web Speech) |
| Nhà cung cấp | **Gemini TTS** — model `gemini-2.5-flash-preview-tts`, dùng SDK `@google/genai` sẵn có |
| Tính phí | **Miễn phí** — không reserve/refund credit cho TTS |
| Chọn giọng | **Tự động theo role** — không thêm UI; backend chọn giọng theo `asker` mỗi câu |

**Vì sao Gemini TTS giải quyết cả hai vấn đề:** model đa ngôn ngữ thật sự — đọc đúng
"MongoDB", "API"… ngay trong câu tiếng Việt — và là giọng neural tự nhiên, đồng nhất
trên mọi máy (vì sinh ở server).

## 3. Kiến trúc tổng thể

```
DefenseRoom (mount) ──(prefetch song song cả 3 câu)──► GET /api/qa/defense/:id/tts/:i
DefenseRoom (stage 'asking', câu i)
   └─ speakQuestion({ defenseId, questionIndex:i, text, lang })
        ├─ có audio (cache/prefetch) → phát <audio> WAV → onended → bật ghi âm
        └─ lỗi/không có   → fallback Web Speech (hành vi cũ)

Backend GET /defense/:id/tts/:i
   └─ đọc session → text = questions[i].question
                    role = asker==="Bạn cùng lớp" ? classmate : lecturer
   └─ tts.service.synthesizeSpeech(text, role, language)
        └─ Gemini TTS → PCM 24kHz mono → bọc header WAV → audio/wav (cache theo :id:i)
```

## 4. Backend

### 4.1 Service mới: `backend/src/services/tts.service.ts`

- Khởi tạo client riêng: `new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })` (theo đúng
  mẫu `ai.service.ts:34`; không refactor `ai.service.ts`).
- Kiểu role: `type DefenseVoiceRole = 'lecturer' | 'classmate'`
  (mở rộng sau: `'committee' | 'judge'` cho `thesis_defense`/`competition`).
- **Bảng giọng (env-overridable):**
  - `lecturer` (Giảng viên) → mặc định `Kore` (chắc, ấm, có thẩm quyền)
  - `classmate` (Bạn cùng lớp) → mặc định `Leda` (trẻ, thoải mái)
  - *(tương lai)* `committee` → `Charon`/`Orus`; `judge` → `Fenrir`
- **Chỉ dẫn phong cách** (prefix ngôn ngữ tự nhiên theo cú pháp style của Gemini TTS:
  `"<chỉ dẫn>: <nội dung được đọc>"`). Ví dụ lecturer:
  `Đọc câu hỏi sau như một giảng viên thân thiện nhưng nghiêm túc, rõ ràng, tốc độ vừa
  phải, phát âm các thuật ngữ tiếng Anh một cách tự nhiên: "<question>"`.
  classmate: giọng trẻ trung, gần gũi, tự nhiên.
- `async synthesizeSpeech(text, role, language): Promise<Buffer>`:
  1. Dựng `styledText` từ chỉ dẫn phong cách + text.
  2. `ai.models.generateContent({ model: env.TTS_MODEL, contents: styledText,
     config: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: {
     prebuiltVoiceConfig: { voiceName } } } } })`.
  3. Lấy base64 PCM tại `response.candidates[0].content.parts[0].inlineData.data`,
     decode → Buffer (PCM 16-bit, 24kHz, mono).
  4. `pcmToWav(pcm)` → Buffer WAV. Bọc bằng `withRetry` (util sẵn có) cho lỗi tạm thời.
- **Helper thuần (unit-test được):** `pcmToWav(pcm, sampleRate=24000, channels=1,
  bitsPerSample=16): Buffer` — thêm header RIFF/WAVE 44 byte với kích thước đúng.
- **Lưu ý xác minh khi implement:** kiểm tra đúng shape phản hồi AUDIO và hỗ trợ
  `speechConfig`/`responseModalities` của `@google/genai@2.10.0`; xác nhận tên giọng
  (`Kore`, `Leda`…) hợp lệ trong API hiện hành.

### 4.2 Controller: `getDefenseQuestionTTS` trong `defense.controller.ts`

- Route: `GET /defense/:id/tts/:questionIndex` (binary `audio/wav`).
- Tải session `{ _id, userId, sessionKind: 'mock_defense' }`. Không có → 404.
- Validate `questionIndex` trong `[0, questions.length)`. Sai → 400.
- `text = question.question`; `role = asker==="Bạn cùng lớp" ? 'classmate' :
  'lecturer'`; `language = session.language || 'vi'`.
- **Tắt cloud TTS:** nếu `env.TTS_PROVIDER !== 'gemini'` hoặc thiếu `GEMINI_API_KEY`
  → `res.status(204).end()` (frontend tự fallback Web Speech).
- **Cache trong RAM (LRU, có giới hạn)** theo khoá `${id}:${questionIndex}` (câu hỏi
  bất biến) → nghe lại/prefetch không gọi API lần nữa.
- Thành công: header `Content-Type: audio/wav`, `Cache-Control: private, max-age=...`,
  gửi Buffer. Lỗi synthesize → 502 (frontend fallback).
- **Không** reserve/refund credit (miễn phí).

### 4.3 Route: `backend/src/routes/qa.routes.ts`

- Thêm vào cụm Mock Defense (dưới `authMiddleware` router-level):
  `router.get('/defense/:id/tts/:questionIndex', ttsLimiter, defenseController.getDefenseQuestionTTS);`
- `ttsLimiter`: rate limit nhẹ (vd 30/phút) — đủ cho 3 câu + prefetch + nghe lại,
  vẫn chặn lạm dụng.

### 4.4 Env: `backend/src/config/env.ts` (+ `.env.example`)

- `TTS_PROVIDER` (default `'gemini'`; đặt `'browser'` để tắt cloud TTS toàn cục)
- `TTS_MODEL` (default `'gemini-2.5-flash-preview-tts'` — pin được vì là model preview)
- `TTS_VOICE_LECTURER` (default `'Kore'`)
- `TTS_VOICE_CLASSMATE` (default `'Leda'`)

## 5. Frontend

### 5.1 Viết lại `frontend/src/app/components/defense/tts.ts`

- Giữ `speakQuestionBrowser(text, lang)` = bản hiện tại (đường fallback).
- `fetchQuestionAudio(defenseId, i): Promise<string | null>` — gọi endpoint, trả
  object URL của blob WAV, hoặc `null` nếu 204/không OK. Cache module-level
  `Map<"id:i", objectURL>`; có hàm revoke khi dọn.
- `prefetchQuestionAudio(defenseId, i)` — gọi `fetchQuestionAudio` rồi bỏ kết quả vào
  cache (fire-and-forget).
- `speakQuestion({ defenseId, questionIndex, text, lang }): Promise<void>`:
  - Lấy audio (cache → fetch); có → phát qua `HTMLAudioElement`, resolve khi
    `ended`/`error`; giữ safety-net 30s. Không có → `speakQuestionBrowser`.
  - Lưu Audio element hiện hành ở module để `cancelSpeech` dừng được.
- `cancelSpeech()` — dừng cả `<audio>` đang phát LẪN `speechSynthesis`.

### 5.2 `frontend/src/services/api.ts`

- Thêm `defenseAPI.fetchTTS(id, i): Promise<Blob | null>` — `fetch` kèm auth header,
  `response.ok ? response.blob() : null` (204 → null).

### 5.3 `DefenseRoom.tsx`

- Khi **mount**: prefetch **song song cả 3 câu** (`prefetchQuestionAudio`) — số câu cố
  định và nhỏ, nên cách này giấu gần hết độ trễ; mỗi `'asking'` dùng cache → gần như
  tức thì.
- `'asking'` (`:96`): thay `speakQuestion(question.question, language)` bằng
  `speakQuestion({ defenseId, questionIndex: currentIndex, text: question.question, lang: language })`.
  Có thể thêm nhãn nhỏ *"đang chuẩn bị giọng đọc…"* trong lúc chờ audio câu chưa kịp
  prefetch.
- Cleanup unmount: `cancelSpeech()` + revoke các object URL (tránh rò bộ nhớ).

## 6. Xử lý lỗi & fallback

- Bất kỳ lỗi nào (synthesize/fetch/quota/preview lỗi) → **fallback Web Speech** (hành
  vi cũ); phiên không bao giờ vỡ. Quan trọng vì TTS miễn phí + model preview.
- `TTS_PROVIDER=browser` → endpoint 204 → luôn dùng giọng trình duyệt (công tắc tắt
  nhanh cho vận hành).
- Giữ safety-net 30s ở cả hai đường.

## 7. Không thay đổi schema

Không sửa `QASession`. Role suy ra từ `question.asker` sẵn có. Audio không lưu DB —
cache RAM ở backend + object URL ở client (đúng tinh thần "không lưu audio" hiện tại).

## 8. Kiểm thử

- **Backend** (harness `backend/tests/run.ts`, thêm file test; mock lời gọi Gemini):
  - `pcmToWav`: header RIFF/WAVE 44 byte, các trường kích thước/`sampleRate`/`byteRate`
    đúng.
  - Mapping role: `asker="Bạn cùng lớp"` → `classmate`; còn lại → `lecturer`.
  - Controller: session+index hợp lệ → `audio/wav`; index sai → 400; session lạ/không
    có → 404; `TTS_PROVIDER=browser` → 204.
- **Frontend** (không có test runner): `tsc --noEmit` + `vite build`; thủ công: chạy
  app, mở Mock Defense tiếng Việt với tài liệu có thuật ngữ tiếng Anh → kiểm tra giọng
  tự nhiên + đọc đúng tiếng Anh + đổi giọng Giảng viên/Bạn cùng lớp theo câu; ngắt
  mạng → xác nhận fallback Web Speech.

## 9. Rủi ro & việc cần xác minh khi implement

- Xác nhận shape phản hồi AUDIO + hỗ trợ `speechConfig` của `@google/genai@2.10.0`.
- Xác nhận tên giọng prebuilt hợp lệ (`Kore`, `Leda`…); chỉnh nếu cần.
- Độ trễ TTS (~1–3s/câu) — đã giấu bằng prefetch khi mount; câu đầu có thể chờ ngắn.
- `gemini-2.5-flash-preview-tts` là model **preview** → pin qua `TTS_MODEL`; fallback
  che được khi quota/preview lỗi.

## 10. Tuân thủ quy ước dự án (GitNexus)

Trước khi sửa, chạy `gitnexus_impact` cho các symbol đụng tới (`speakQuestion`,
`cancelSpeech`, `submitDefenseAnswer`/`startDefense` nếu liên quan, `DefenseRoom`); báo
blast radius; chạy `gitnexus_detect_changes()` trước khi commit.
