# Spec — Gemini-vision extraction fallback (PDF)

- **Ngày:** 2026-06-25
- **Trạng thái:** Đã duyệt design (chờ review spec) → tiếp theo: implementation plan
- **Loại:** Cải thiện pipeline trích xuất text (backend), additive
- **Nhánh:** `feat/vision-extraction-fallback` (off `master`)

---

## 1. Mục tiêu & phạm vi

### Mục tiêu
Khi một **PDF** đã upload nhưng text-layer (`pdf-parse`) trả về **rỗng hoặc quá ngắn** (PDF scan/ảnh), tự động gọi **Gemini vision** để OCR toàn bộ PDF sang Markdown (giữ heading, bảng, thứ tự đọc, tiếng Việt), thay vì để text rỗng + chỉ cảnh báo như hiện nay. Kết quả được **lưu trên Document** để chỉ chạy vision **một lần/tài liệu**.

### Non-goals (ngoài phạm vi v1)
- **PPTX / DOCX / TXT / video**: không đổi. (PPTX-vision cần render PPTX→PDF qua libreoffice headless — phụ thuộc deploy nặng → để follow-up.)
- **Upload ảnh rời (PNG/JPG)**: không thêm loại upload mới.
- Không làm dehyphenation / sửa thứ tự đọc / bỏ header-footer (Tier 3 — follow-up).
- Không đổi `DocumentTextExtractor` (parser thuần giữ nguyên).

### Quyết định đã chốt (brainstorm 2026-06-25)
| # | Quyết định | Chốt |
|---|---|---|
| 1 | Phạm vi file v1 | **Chỉ PDF** scan/ảnh |
| 2 | Lưu kết quả | **Persist trên Document** (chạy vision một lần/tài liệu) |
| 3 | Kiến trúc | **① Orchestrator ở AIService + `visionExtractor.service` riêng**; `DocumentTextExtractor` giữ nguyên |
| 4 | Đưa file cho Gemini | **Files API** (bền với PDF lớn), không inline |
| 5 | Model | `EXTRACTION_VISION_MODEL` mặc định `gemini-3.5-flash` |

---

## 2. Hiện trạng liên quan (grounding)

| Thành phần | File | Vai trò |
|---|---|---|
| Parser thuần | `backend/src/services/documentTextExtractor.service.ts` | `DocumentTextExtractor.extract(fileUrl, type)` → `{ plainText, sourceType, pagesOrSlides, warnings }`; cache in-memory 30′/LRU50, **chỉ cache non-empty**; `isTextTooShort` < 80 (`MIN_USEFUL_TEXT_LENGTH`); PDF qua `pdf-parse` v2.4.5 → cảnh báo "Nếu PDF scan ảnh, cần OCR..." khi text ngắn |
| Seam AI | `backend/src/services/ai.service.ts` | `AIService.extractDocumentContent(fileUrl, type)` + `extractTextFromFile(...)`; gọi từ `generateAnalysis`/`generateQuestions`/`gradeAnswer`/`evaluateSpokenAnswer`/English |
| Vision pattern | `backend/src/services/mediaAnalysis.service.ts` | Mẫu Files API: `ai.files.upload` → `waitForActiveFile` (poll `FileState`) → `generateContent` fileData → `ai.files.delete` trong `finally`; `withTimeout` |
| Document model | `backend/src/models/Document.ts` | fileUrl, type, status, score, analysisResult, name… (tài liệu **bất biến** sau upload) |
| Empty guard | `ai.service.ts` (generateQuestions) | `if (!extracted.plainText) throw ApiError.badRequest(...)` trước khi gọi AI |

Bài học liên quan: `[[extraction-empty-cache-bug]]` (đừng cache/persist rỗng), `[[mongoose-strips-unknown-fields]]` (field mới phải khai trong schema).

---

## 3. Kiến trúc — phương án ① (orchestrator + vision service)

```
caller (generateAnalysis/Questions/grade/spoken/english)
   │  truyền `document`
   ▼
AIService.extractDocumentContent(document)          ← document-aware orchestrator
   │
   ├─ 1. document.extractedText đã có? → trả luôn (cache vĩnh viễn)
   ├─ 2. DocumentTextExtractor.extract(fileUrl, type)   ← parser thuần, GIỮ NGUYÊN
   ├─ 3. type==='pdf' && isTextTooShort? → VisionExtractor.extractPdfWithVision(filePath)
   └─ 4. persist text cuối (nếu non-empty) lên Document → trả ExtractedDocumentContent
```

- **`DocumentTextExtractor`**: không đổi (text-layer thuần, vẫn có cache in-memory riêng).
- **Mới `visionExtractor.service.ts`**: cô lập mọi coupling Gemini cho vision OCR.
- **`AIService.extractDocumentContent`**: đổi chữ ký nhận `document` (object) thay vì `(fileUrl, type)`; điều phối 4 bước trên. `extractTextFromFile` cũng cập nhật tương ứng.

> Lý do ①: giữ parser thuần test được; cô lập Gemini; không phình `documentTextExtractor`.

---

## 4. Luồng dữ liệu chi tiết (`extractDocumentContent(document)`)

1. **Cache vĩnh viễn:** nếu `document.extractedText` (non-empty) → trả `{ plainText: document.extractedText, sourceType: document.type-map, pagesOrSlides: document.extractedPages ?? 0, warnings: [] }`. Không gọi gì thêm.
2. **Text-layer:** `const base = await DocumentTextExtractor.extract(document.fileUrl, document.type)`.
3. **Quyết định vision:** nếu `document.type === 'pdf'` (sourceType pdf) **và** `isTextTooShort(base.plainText)`:
   - `const vision = await VisionExtractor.extractPdfWithVision(resolveUploadPath(document.fileUrl))`.
   - Nếu `vision.text` **non-empty** → dùng `vision.text` làm `plainText`, `extractionMethod='vision'`, gộp `warnings` (giữ cảnh báo + thêm "Đã OCR bằng AI vision."); `pagesOrSlides` giữ từ `base` (pdf-parse đọc được số trang kể cả scan).
   - Nếu `vision.text` rỗng → giữ `base` (text rỗng + cảnh báo cũ), `extractionMethod` không set.
4. **Persist (chỉ khi plainText cuối non-empty):** `Document.updateOne({_id}, {$set: { extractedText, extractionMethod, extractedPages }})`.
5. **Trả** `ExtractedDocumentContent` (giữ shape cũ; method là metadata nội bộ, không bắt buộc lộ ra caller).

Callers đổi: truyền `document` thay vì `document.fileUrl, document.type`. (Các method trong `ai.service.ts` đều đã có `document` trong scope.)

> **Lưu ý null-doc:** `extractDocumentContent` luôn được gọi với một `Document` đã persist (có `_id`) — các caller như `gradeAnswer`/`evaluateSpokenAnswer` đã guard `document ? extract(...) : ''` trước khi gọi, nên nhánh không-có-document không xảy ra. `_id` cần cho bước persist (4).

---

## 5. `visionExtractor.service.ts` — contract + Gemini call

**Contract:** `extractPdfWithVision(filePath: string): Promise<{ text: string; warnings: string[] }>`

- Riêng instance `new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })` (mẫu `mediaAnalysis.service`).
- Model: `env.EXTRACTION_VISION_MODEL` (default `gemini-3.5-flash`).
- **Files API:** `ai.files.upload({ file: filePath, config: { mimeType: 'application/pdf' } })` → `waitForActiveFile` (poll `FileState.PROCESSING`→active/FAILED) → `ai.models.generateContent({ model, contents: [{ fileData: { fileUri, mimeType:'application/pdf' } }, { text: PROMPT }] })` → `response.text`. `ai.files.delete` trong `finally`.
- `withTimeout` (env `MEDIA_ANALYSIS_TIMEOUT_MS` hoặc env riêng) + `withRetry` cho lỗi tạm.
- **Prompt (rút gọn):** "Trích xuất TOÀN BỘ nội dung text của PDF này sang Markdown. Giữ đúng thứ tự đọc, heading, danh sách; chuyển bảng thành Markdown table. Giữ verbatim, đặc biệt tiếng Việt có dấu. KHÔNG bịa, KHÔNG tóm tắt, KHÔNG thêm bình luận. Chỉ trả nội dung text."
- Lỗi/timeout → trả `{ text: '', warnings: ['OCR vision thất bại: ...'] }` (không ném; orchestrator giữ hành vi text-layer).

---

## 6. Persistence trên `Document` (additive)

Field mới (khai cả interface + Mongoose schema):
| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `extractedText` | `string?` | Text trích cuối cùng (cache vĩnh viễn; chỉ set khi non-empty) |
| `extractionMethod` | `'text-layer' \| 'vision'`? | Cách trích ra `extractedText` |
| `extractedPages` | `number?` | Số trang/slide tại thời điểm trích |

- **Chỉ lưu khi non-empty** (theo `[[extraction-empty-cache-bug]]`).
- Tài liệu bất biến → không cần invalidate. Doc cũ: lazy-populate ở lần extract kế.
- Không xoá/đụng field cũ.

---

## 7. Trigger & threshold
Tái dùng `isTextTooShort` (< `MIN_USEFUL_TEXT_LENGTH` = 80). Chỉ kích hoạt vision khi `sourceType === 'pdf'`. Các loại khác đi đường cũ.

## 8. Quote-verification
`verifyQuote` chạy trên chính `plainText` đã trích (vision text khi scan). Câu hỏi/quote sinh từ cùng text → khớp nội bộ, không gãy. Nhất quán với hiện tại.

## 9. Chi phí / credit
Vision nằm trong extraction → thuộc luồng **đã reserve credit**, không phụ phí mới. Persistence → vision chỉ chạy **một lần/tài liệu**. Analysis async (fire-and-forget) nên latency vision không chặn người dùng; Q&A-gen lần đầu trên PDF scan chờ thêm một call vision (một lần duy nhất, chấp nhận được). Gemini flash rất rẻ (~6000 trang/\$1).

## 10. Error handling
| Tình huống | Xử lý |
|---|---|
| Vision lỗi/timeout/rỗng | Giữ kết quả text-layer (rỗng + cảnh báo cũ); `generateQuestions` vẫn guard 400 |
| Files API upload/processing fail | Coi như vision rỗng; cleanup file trong `finally` |
| Persist lỗi | Log, vẫn trả text cho caller (không chặn) |
| File không tồn tại | Như hiện tại (text-layer trả cảnh báo "Không tìm thấy file") |

## 11. Testing
- **Thuần / test được (assert + ts-node):** hàm quyết định `shouldUseVision(type, plainText)` (pdf & too-short → true); persist-skip-on-empty; prompt builder (chứa "Markdown"/"verbatim"/"không bịa").
- **Document model:** schema-path test cho 3 field mới (guard Mongoose-strip).
- **Vision service (gọi Gemini):** KHÔNG unit-test (đúng quy ước repo, như `mediaAnalysis`).
- Verify: backend `tsc --noEmit` clean + unit suite green.

## 12. Env mới
`EXTRACTION_VISION_MODEL` (zod default `gemini-3.5-flash`) trong `config/env.ts`.

---

## 13. Out of scope / follow-ups
- PPTX-vision (render PPTX→PDF qua libreoffice headless hoặc cloud convert).
- Upload ảnh rời (PNG/JPG) như loại tài liệu.
- Tier-3 cleanup: dehyphenation, bỏ header/footer/số trang, sửa thứ tự đọc đa cột (pdfjs cấp thấp).
- Persist text-layer cho MỌI loại (hiện chỉ persist khi đi qua orchestrator document-aware; cân nhắc mở rộng sau).

## 14. Tham chiếu tên mới
- `backend/src/services/visionExtractor.service.ts` — `VisionExtractor.extractPdfWithVision(filePath)`.
- `AIService.extractDocumentContent(document)` (đổi chữ ký từ `(fileUrl, type)`), `extractTextFromFile(document)` tương ứng.
- Hàm thuần `shouldUseVision(sourceType, plainText)` (nơi đặt: visionExtractor hoặc helper) + test.
- Document fields: `extractedText`, `extractionMethod`, `extractedPages`.
- Env: `EXTRACTION_VISION_MODEL` = `gemini-3.5-flash`.
