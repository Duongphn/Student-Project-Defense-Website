# Nâng chất lượng AI + chọn ngôn ngữ feedback + giọng thân thiện

Ngày: 2026-06-21
Trạng thái: Đã duyệt thiết kế

## Mục tiêu

1. Nâng chất lượng nhận xét và câu hỏi AI (ưu tiên chất lượng trước, chi phí sau).
2. Cho người dùng chọn ngôn ngữ feedback (EN/VI) theo từng lần.
3. Giọng feedback thân thiện hơn: gần gũi/động viên, bớt thuật ngữ học thuật, góp ý mềm mỏng (không emoji).

## Quyết định nền tảng

- **Một lựa chọn ngôn ngữ mỗi lần** điều khiển cả ngôn ngữ câu hỏi/câu trả lời lẫn ngôn ngữ feedback (đi cùng nhau).
- Nơi chọn: **theo từng lần** (analyze / start Q&A / start defense), không phải cài đặt hồ sơ.
- Phạm vi: **mọi feedback AI sinh viên đọc** — nhận xét phân tích, chấm câu trả lời gõ, chấm câu trả lời nói.
- Đổi ngôn ngữ = phân tích lại = gọi AI mới = tốn credit như hiện tại. Mặc định `vi`.

## Bước 1 — Nâng model

`backend/src/config/env.ts` + `.env`:

| Biến | Mới | Lý do |
|------|-----|------|
| `GRADING_MODEL` | gemini-2.5-pro | Nhận xét/chấm điểm |
| `QUESTION_MODEL` | gemini-2.5-pro | Câu hỏi sắc hơn |
| `MEDIA_ANALYSIS_MODEL` | giữ gemini-2.5-flash | Audio/video nhanh/rẻ |

## Bước 2 — Cấu hình sinh (thinking + temperature)

Hằng số `GEN_TUNING` ở đầu `ai.service.ts`, merge vào mỗi `generateContent`:

```ts
const GEN_TUNING = {
  analysis:  { temperature: 0.4, thinkingConfig: { thinkingBudget: 4096 } },
  questions: { temperature: 0.9, thinkingConfig: { thinkingBudget: 2048 } },
  grade:     { temperature: 0.3, thinkingConfig: { thinkingBudget: 2048 } },
  spoken:    { temperature: 0.3, thinkingConfig: { thinkingBudget: 1024 } },
} as const;
```

## Cách A — Helper dùng chung

`ai.service.ts`:

```ts
type FeedbackLanguage = 'vi' | 'en';
function buildFeedbackStyleBlock(lang: FeedbackLanguage): string;
```

Khối gồm NGÔN NGỮ (viết mọi nội dung đánh giá bằng vi/en bất kể ngôn ngữ tài liệu; trích dẫn nguyên văn giữ ngôn ngữ gốc) + GIỌNG ĐIỆU (gần gũi/động viên + bớt thuật ngữ + góp ý mềm mỏng, không emoji).

Thay thế: rule 9+10 trong `generateAnalysis`, "Feedback in Vietnamese" trong `gradeAnswer`, "Write aiFeedback...in Vietnamese" trong `evaluateSpokenAnswer`.

## Thread tham số service

| Hàm | Chữ ký mới |
|-----|-----------|
| `generateAnalysis` | `(document, presentationMode, subjectContext, feedbackLanguage = 'vi')` |
| `gradeAnswer` | `(questionObj, answer, document, feedbackLanguage = 'vi')` |
| `evaluateSpokenAnswer` | dùng lại `language` cho cả feedback (không thêm param) |

## Controllers / Models / Validators

- `analysis.controller.analyzeDocument`: đọc `feedbackLanguage` từ body (default `vi`) → thread qua `processAnalysisJob` → `generateAnalysis`; lưu lên `AnalysisResult`.
- `AnalysisResult` model: thêm field `feedbackLanguage?: 'vi'|'en'`.
- Validator analyze: `feedbackLanguage: z.enum(['vi','en']).optional().default('vi')`.
- `qa.controller.generateQuestions`: đọc `language` → `forcedLanguage` + lưu `language` lên session.
- `qa.controller.submitAnswer`: truyền `session.language || 'vi'` vào `gradeAnswer`.
- `qa.validator.generateQuestionsSchema`: thêm `language` enum optional default `vi`.
- `defense.controller`: đã truyền `session.language` vào spoken — không sửa.
- `QASession.language`: đã tồn tại — không sửa model.

## Frontend (chốt file ở plan)

- Toggle VI/EN cạnh nút Phân tích → gửi `feedbackLanguage`.
- Toggle VI/EN khi bắt đầu Q&A gõ tay → gửi `language`.
- Defense: kiểm tra FE gửi `language`.
- Tùy chọn: badge ngôn ngữ trên kết quả nhận xét.

## Kiểm thử

- Unit test `buildFeedbackStyleBlock` (vi/en marker + cụm giọng điệu).
- Mở rộng test validator (qa language, analyze feedbackLanguage).
- Không gọi AI thật.

## Rủi ro

- Tham số đều có default → backward compatible; phân tích cũ vẫn hiển thị bình thường.
- Pro đắt/chậm hơn flash ~10× — đánh đổi đã chấp nhận (chất lượng trước).
- Chạy `gitnexus_impact` trước khi sửa các hàm điểm nóng; `gitnexus_detect_changes` trước khi commit.
