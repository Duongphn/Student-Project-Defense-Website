# Plan: Học tiếng Anh từ tài liệu (Hướng A)

Spec: `docs/superpowers/specs/2026-06-03-english-from-document-design.md`
Branch: `feat/practice-sessions-qa-redesign`

Thực thi bằng subagent-driven-development. Mỗi task: implement → spec review → code quality review → commit.

---

## Task 1 — Backend: Model + AI generation

**Files:**
- `backend/src/models/DocumentEnglishSet.ts` (mới)
- `backend/src/services/ai.schemas.ts` (thêm schema)
- `backend/src/services/ai.service.ts` (thêm method)

**Việc:**
1. Tạo model `DocumentEnglishSet` theo spec (userId index, documentId unique, sourceName, vocabulary[], phrases[], generatedAt, timestamps). Sub-schema cho vocab/phrase với đủ field; `level` enum basic/intermediate/advanced.
2. Trong `ai.schemas.ts`: thêm Zod schema `zEnglishSet` = `{ vocabulary: VocabEntry[], phrases: PhraseEntry[] }` và `englishSetResponseSchema` (responseSchema cho Gemini structured output) theo đúng cách các schema hiện có được khai báo trong file này.
3. Trong `ai.service.ts`: thêm `static async generateEnglishFromDocument(documentText: string)`:
   - sanitize text bằng `sanitizeForPrompt`, cắt theo `MAX_DOC_CHARS`.
   - prompt yêu cầu sinh 15–20 từ vựng + 8–10 mẫu câu, tiếng Việt cho nghĩa/usage/situation/vietnamese, tiếng Anh cho word/example/english, tự gán level. Liên quan trực tiếp nội dung tài liệu.
   - gọi `ai.models.generateContent` với `responseSchema` = `englishSetResponseSchema`, parse + validate qua `zEnglishSet` (theo pattern `generateQuestions`).
   - bọc `withRetry`.
   - nếu `documentText.trim().length < 200` → throw Error có message rõ ("Tài liệu không đủ nội dung chữ").

**Test:** thêm test cho `generateEnglishFromDocument` nếu repo có pattern test cho ai.service (kiểm tra `backend/tests`); nếu phải gọi Gemini thật thì test ở mức schema/validation hoặc theo cách các method AI khác đang được test. Build TS phải pass (`npm run build` trong backend nếu có script).

**Context:** Đọc các method `generateQuestions`/`gradeAnswer` trong `ai.service.ts` và schema tương ứng trong `ai.schemas.ts` để bám đúng pattern (cách dùng GoogleGenAI, responseSchema, withRetry, safeJsonParse).

---

## Task 2 — Backend: Progress cho key `doc:<id>`

**Files:**
- `backend/src/controllers/english.controller.ts`

**Việc:**
1. Cho phép `normalizeSpecialization` (hoặc thêm nhánh trước khi gọi nó trong `getProgress`/`updateProgress`) chấp nhận giá trị bắt đầu bằng `doc:` và trả nguyên trạng (không fallback).
2. `getProgress`/`updateProgress`: khi specialization là `doc:<id>`, `totalWords` lấy từ số `vocabulary` của `DocumentEnglishSet` tương ứng (load model). Nếu không tìm thấy set → totalWords = 0.
3. Giữ nguyên hành vi cũ cho specialization chuyên ngành/general.

**Test:** nếu có test controller english thì cập nhật; nếu không, đảm bảo build pass và logic đọc kỹ.

**Context:** Hàm `normalizeSpecialization`, `getProgress`, `updateProgress` hiện tại trong file. Lưu ý progress dùng `learnedWordsBySpecialization: Map`.

---

## Task 3 — Backend: Controller + Routes cho document English set

**Files:**
- `backend/src/controllers/english.controller.ts`
- `backend/src/routes/english.routes.ts`

**Việc:**
1. Thêm handler `getDocumentEnglishSet`:
   - load `DocumentModel` theo `req.params.documentId`; 404 nếu không có hoặc `userId` khác user.
   - load `DocumentEnglishSet` theo documentId; 404 nếu chưa có; trả set.
2. Thêm handler `generateDocumentEnglishSet`:
   - kiểm tra document thuộc user (404 nếu không).
   - nếu đã có set và không `req.query.force` → trả set sẵn (không gọi AI).
   - ngược lại: `DocumentTextExtractor`/`AIService.extractTextFromFile(document.fileUrl, document.type)` để lấy text → `AIService.generateEnglishFromDocument(text)`.
   - bắt lỗi "không đủ nội dung" → trả 422 với message thân thiện.
   - upsert `DocumentEnglishSet` (ghi đè vocabulary/phrases/sourceName/generatedAt). Trả set.
   - tạo `Activity` (type `english`) ghi nhận đã sinh nội dung (tùy chọn, theo pattern Activity hiện có).
3. Routes: `GET /documents/:documentId`, `POST /documents/:documentId/generate`.

**Test:** build pass; nếu repo có integration test cho english routes thì thêm.

**Context:** Cách `document.controller.ts`/`analysis` lấy text từ document (`AIService.extractTextFromFile` hoặc `extractDocumentContent`), pattern `asyncHandler`, `AuthRequest`. Model `DocumentModel` ở `models/Document.ts`.

---

## Task 4 — Frontend: API + UI tích hợp

**Files:**
- `frontend/src/services/api.ts`
- `frontend/src/app/components/EnglishLearningPage.tsx`

**Việc:**
1. `api.ts`: thêm vào `englishAPI`:
   - `getDocumentSet(documentId)` → GET `/english/documents/:id`
   - `generateDocumentSet(documentId, force?)` → POST `/english/documents/:id/generate(?force=true)`
2. `EnglishLearningPage.tsx`:
   - State: `documents` (từ `documentAPI.list()`), `selectedDocumentId` ('' = không dùng), `docSet`, `docLoading`, `docError`.
   - Load danh sách tài liệu khi mount.
   - Dropdown "Tài liệu nguồn" với option đầu "— Không dùng tài liệu —".
   - Khi chọn tài liệu: GET set; 404 → state "chưa sinh" hiện nút "Sinh nội dung từ tài liệu"; có → set `vocabulary`/`phrases` từ docSet, badge "Từ tài liệu: <tên>" + nút "Sinh lại".
   - Nút sinh/sinh lại → POST generate (force khi sinh lại), loading; lỗi 422 → báo thân thiện + tự bỏ chọn tài liệu (về tĩnh) hoặc giữ thông báo.
   - Khi chế độ tài liệu: `toggleLearned`/progress dùng specialization = `doc:<selectedDocumentId>`; khi không có tài liệu → dùng `selectedSpecialization` như cũ.
   - Khi bỏ chọn tài liệu → reload nội dung tĩnh theo chuyên ngành (như effect hiện tại).
   - Giữ level filter hoạt động trên cả vocab AI.

**Test:** không có test FE bắt buộc; đảm bảo `npm run build`/tsc FE pass và không lỗi type.

**Context:** Đọc kỹ `EnglishLearningPage.tsx` hiện tại (đặc biệt 2 useEffect load data, `toggleLearned`, `playAudio`, dropdown layout) và `documentAPI`/`englishAPI` trong `api.ts`. Bám theo phong cách Tailwind + motion sẵn có.

---

## Sau cùng

- Final code review toàn bộ thay đổi.
- `finishing-a-development-branch`.
- Re-run `npx gitnexus analyze` (hook tự chạy sau commit nếu có).
