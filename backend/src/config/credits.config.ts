// Nguồn sự thật phía server về chi phí credit của mỗi tác vụ AI.
// PHẢI khớp bảng `usageRows` trong frontend/src/app/components/PricingPage.tsx.
// submitAnswer (chấm Q&A text) và defense/:id/answer (chấm audio) = MIỄN PHÍ,
// đã gồm trong giá "bộ 5 câu" (GENERATE_QA) / "phiên 3 câu" (START_DEFENSE).

export const CREDIT_COSTS = {
  ANALYZE_DOCUMENT: 2, // POST /documents/:id/analyze — Phân tích Slide/Report
  GENERATE_ENGLISH_SET: 1, // POST /english/documents/:id/generate — Học từ vựng
  GENERATE_QA: 3, // POST /qa/generate — Tạo câu hỏi phản biện (bộ 5 câu)
  START_DEFENSE: 5, // POST /qa/defense/start — Mock Defense Voice (phiên 3 câu)
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;
