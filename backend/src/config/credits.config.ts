// Nguồn sự thật phía server về chi phí credit của mỗi tác vụ AI.
// PHẢI khớp bảng `usageRows` trong frontend/src/app/components/PricingPage.tsx.
// submitAnswer (chấm Q&A text) và defense/:id/answer (chấm audio) = MIỄN PHÍ,
// đã gồm trong giá "bộ 5 câu" (GENERATE_QA) / giá trọn phiên (START_DEFENSE,
// START_SPEAKING — gồm cả câu hỏi đào sâu và chấm từng câu).

export const CREDIT_COSTS = {
  ANALYZE_DOCUMENT: 2, // POST /documents/:id/analyze — Phân tích Slide/Report
  GENERATE_ENGLISH_SET: 1, // POST /english/documents/:id/generate — Học từ vựng
  GENERATE_QA: 3, // POST /qa/generate — Tạo câu hỏi phản biện (bộ 5 câu)
  START_DEFENSE: 5, // POST /qa/defense/start — Mock Defense Voice (3 câu gốc + đào sâu)
  START_SPEAKING: 3, // POST /english/speaking/start — Luyện nói tiếng Anh theo chủ đề
  DEEP_INSIGHT: 1, // POST /dashboard/insights/deep — Phân tích tiến bộ sâu bằng AI trên Dashboard
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;
