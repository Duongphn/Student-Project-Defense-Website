# Spec: Học tiếng Anh từ tài liệu (AI-generated, hướng A)

Ngày: 2026-06-03
Branch: `feat/practice-sessions-qa-redesign`

## Mục tiêu

Trong trang **Học tiếng Anh** (`EnglishLearningPage`), cho phép người dùng chọn một
tài liệu **đã upload** rồi để AI (Gemini) sinh **từ vựng + mẫu câu** đúng chủ đề tài
liệu đó để luyện tập và ghi nhớ. Kết quả được **lưu vào DB theo tài liệu** (cache) và
**thay thế** nội dung tĩnh theo chuyên ngành khi một tài liệu đang được chọn.

## Quyết định kiến trúc (Hướng A)

Lưu mỗi bộ nội dung sinh ra trong một collection riêng `DocumentEnglishSet`, 1 bản ghi
cho mỗi `documentId`. Sinh lại = ghi đè bản ghi đó. Không tái dùng `VocabularyItem`
(unique index `word+category` dễ va chạm và không chứa được phrase).

## Mô hình dữ liệu

`DocumentEnglishSet`:
- `userId: ObjectId` (ref User, index)
- `documentId: ObjectId` (ref Document, unique)
- `sourceName: string` — tên tài liệu lúc sinh (hiển thị badge)
- `vocabulary: VocabEntry[]`
- `phrases: PhraseEntry[]`
- `generatedAt: Date`
- timestamps

`VocabEntry` (khớp interface `Vocabulary` ở FE): `{ word, phonetic, type, meaning, example, level('basic'|'intermediate'|'advanced') }`. `category` không lưu (suy ra `doc:<id>` khi cần).

`PhraseEntry` (khớp interface `Phrase` ở FE): `{ english, vietnamese, usage, situation }`.

## AI generation

`AIService.generateEnglishFromDocument(documentText: string): Promise<{ vocabulary, phrases }>`
- Trích text qua `DocumentTextExtractor` (đã có) trước khi gọi (controller làm).
- Gọi Gemini `gemini-2.5-flash` với structured output (Zod schema mới trong `ai.schemas.ts`).
- Số lượng mục tiêu: ~15–20 từ vựng + ~8–10 mẫu câu.
- `meaning`, `vietnamese`, `usage`, `situation` bằng tiếng Việt; `word`, `example`, `english` bằng tiếng Anh.
- AI tự gán `level` cho mỗi từ.
- Dùng `withRetry` + `sanitizeForPrompt` như các hàm AI hiện có.
- Nếu text quá ngắn (< ngưỡng, ví dụ 200 ký tự sau khi trích) → ném lỗi rõ ràng để controller trả 422.

## API (thêm vào `english.routes.ts`, đều sau `authMiddleware`)

- `GET  /english/documents/:documentId`
  - Trả `DocumentEnglishSet` đã cache của user. 404 nếu chưa có.
- `POST /english/documents/:documentId/generate`
  - Sinh & lưu (upsert). Query `?force=true` để sinh lại đè bản cũ.
  - Nếu đã có cache và không `force` → trả cache luôn (không gọi AI).
  - 404 nếu document không thuộc user; 422 nếu tài liệu không đủ text (vd `video`/rỗng).

Controller phải kiểm tra `document.userId === req.user._id`.

## Tiến độ học (progress)

Tái dùng `VocabularyProgress`. Dùng key `doc:<documentId>` trong
`learnedWordsBySpecialization`. `getProgress`/`updateProgress` hiện gọi
`normalizeSpecialization`, vốn loại bỏ giá trị lạ → cần cho phép key dạng `doc:<id>`
đi qua nguyên trạng. `totalWords` cho progress của tài liệu = số từ trong bộ đã sinh
(không phải số từ tĩnh theo chuyên ngành).

## Frontend (`EnglishLearningPage.tsx`)

- Thêm dropdown **"Tài liệu nguồn"** cạnh selector Chuyên ngành; nguồn từ `documentAPI.list()`.
  Option đầu là "— Không dùng tài liệu —" (giữ hành vi tĩnh hiện tại).
- Khi chọn tài liệu:
  - Gọi `GET /english/documents/:id`.
  - Nếu 404 (chưa sinh) → hiện nút **"Sinh nội dung từ tài liệu"**.
  - Nếu có → đổ `vocabulary`/`phrases` từ bộ AI (thay nội dung tĩnh), hiện badge
    **"Từ tài liệu: <tên>"** + nút **"Sinh lại"**.
- Khi bấm sinh / sinh lại → gọi `POST .../generate` (force khi sinh lại), hiện loading.
- Khi để trống tài liệu → giữ nguyên luồng tĩnh theo chuyên ngành.
- Progress: khi đang ở chế độ tài liệu, gọi `getProgress`/`learnWord` với specialization = `doc:<id>`.
- Level filter vẫn áp dụng client-side trên danh sách từ (đã có sẵn cơ chế lọc theo `vocab.level`).

## Xử lý lỗi / fallback

- Tài liệu `video` hoặc không trích đủ text → backend trả 422; FE báo
  "Tài liệu này không đủ nội dung chữ để sinh từ vựng" và giữ nội dung tĩnh.
- AI lỗi/timeout → `withRetry`; nếu vẫn lỗi, FE báo lỗi thân thiện, **không** xóa cache cũ.
- Tài liệu không thuộc user → 404.

## Ngoài phạm vi

- Sinh nội dung cho tài liệu video (audio→transcript) — dùng text extractor sẵn có thôi.
- Chỉnh sửa thủ công từ vựng Ams sinh ra.
- Luyện nói (tab Practice) vẫn như cũ.

## Tiêu chí hoàn thành

1. Chọn tài liệu PDF/PPT/outline đã upload → bấm sinh → thấy danh sách từ vựng + mẫu câu liên quan tài liệu.
2. Mở lại tài liệu đó → nội dung load từ cache (không gọi AI lại).
3. Bấm "Sinh lại" → nội dung được tạo mới, ghi đè.
4. Đánh dấu "đã học" trên từ của tài liệu → tiến độ lưu theo `doc:<id>`, không lẫn với chuyên ngành.
5. Bỏ chọn tài liệu → quay lại nội dung tĩnh theo chuyên ngành như cũ.
6. Tài liệu video/rỗng → báo lỗi thân thiện, giữ nội dung tĩnh.
