# Design: Trung tâm Tiến bộ trên Dashboard + Polish UX toàn trang

- **Ngày:** 2026-07-03
- **Trạng thái:** Đã duyệt thiết kế, chờ lập kế hoạch triển khai
- **Phạm vi:** Phương án A — Giai đoạn 1 xây Dashboard "trung tâm tiến bộ", Giai đoạn 2 polish UX từng trang bằng pattern sinh ra từ Giai đoạn 1

## 1. Bối cảnh & Mục tiêu

ThesisCore đã có đủ các luồng luyện tập (upload → AI phân tích → Q&A → Mock Defense → English Speaking) nhưng dữ liệu tiến bộ bị phân mảnh:

- `GET /dashboard/score-history` chỉ đọc điểm từ `AnalysisResult` (phân tích tài liệu), bỏ qua Q&A / Defense / Speaking.
- Skills chỉ là snapshot lần gần nhất, không có xu hướng.
- Không có nơi xem lại toàn bộ các lần luyện tập; báo cáo cũ nằm rải rác từng trang.
- Không có gợi ý "nên luyện gì tiếp theo".

**Mục tiêu người dùng đã chốt:**

1. Biểu đồ tiến độ toàn diện gộp đủ 4 nguồn điểm.
2. Lịch sử luyện tập tập trung, mở lại được báo cáo cũ.
3. Gợi ý cải thiện cá nhân hóa: mặc định miễn phí (tổng hợp dữ liệu sẵn có) + nút "Phân tích sâu bằng AI" trừ credit.
4. Polish UX 4 mảng: mobile, loading/empty/error states, điều hướng & onboarding, tốc độ & độ mượt.

**Vị trí:** nâng cấp Dashboard hiện có, KHÔNG thêm trang mới.

## 2. Thực tế dữ liệu (đã xác minh trong code)

- 4 nguồn điểm chỉ nằm trong **2 collection**:
  - `AnalysisResult` — phân tích tài liệu, `overallScore`, section scores (`report/content/performance`, thang 0–100), `strengths`/`suggestions`.
  - `QASession` — `sessionKind: 'typed' | 'mock_defense' | 'english_speaking'`, `averageScore` (thang 0–10), criteria (thang 0–100), feedback từng câu. Chỉ tính session đã hoàn thành (dùng `completedQAFilter` sẵn có).
- Credit system đã có pattern chuẩn: `assertSufficient` + reserve/refund atomic tại mọi endpoint AI (xem `credits.service`).
- Frontend không có test runner; kiểm chứng bằng `tsc --noEmit` + `vite build` + screenshot chrome-devtools (375px cho mobile).
- Dashboard hiện tại: `frontend/src/app/components/Dashboard.tsx` (wrapper ~164 dòng) + `dashboard.controller.ts` với 4 endpoint (`stats`, `score-history`, `skills`, `activities`).

## 3. Giai đoạn 1 — Backend: API tiến bộ hợp nhất

Mở rộng `dashboard.routes.ts` / `dashboard.controller.ts`. Không đổi hành vi endpoint cũ đang chạy.

### 3.1 `GET /api/dashboard/progress`

- Gộp `AnalysisResult` + `QASession` hoàn thành (cả 3 kind), chuẩn hóa điểm về thang **0–10**.
- Trả mảng điểm theo thời gian: `{ date, source: 'analysis' | 'qa' | 'defense' | 'speaking', score, title, refId }`.
- Query: `?range=30d | 90d | all` (mặc định `all`).
- `score-history` cũ giữ nguyên cho tới khi frontend chuyển hẳn sang `progress`, sau đó xóa cả endpoint cũ lẫn client call (không để endpoint mồ côi).

### 3.2 `GET /api/dashboard/history`

- Danh sách hợp nhất mọi lần luyện tập, sort mới → cũ, phân trang (`parsePagination` sẵn có), lọc `?source=`.
- Mỗi item: `{ id, source, title, score, date, refId }` — đủ để frontend điều hướng mở lại báo cáo gốc (analysis → trang Analysis; defense/speaking → Defense Report; typed Q&A → session cũ).

### 3.3 `GET /api/dashboard/insights` (miễn phí, không gọi AI)

- Tổng hợp on-the-fly từ dữ liệu sẵn có, cửa sổ N lần luyện gần nhất (mặc định 10):
  - Tiêu chí điểm thấp lặp lại (xuất hiện ≥ 2 lần dưới ngưỡng mặc định 6/10).
  - Weaknesses/suggestions lặp lại trong các báo cáo đã lưu.
  - Gợi ý bước luyện tiếp theo, map tiêu chí yếu → tính năng tương ứng (Phản biện yếu → Q&A Simulator, Phong thái yếu → Mock Defense/upload video, Tiếng Anh yếu → English).
- Trả `{ weakSpots: [...], recommendations: [{ text, targetPage }], sampleSize }`. Dữ liệu trống → mảng rỗng, không lỗi.

### 3.4 `POST /api/dashboard/insights/deep` (AI, trừ credit)

- **Giá: 1 credit.** Dùng đúng pattern reserve-before-AI → refund nếu AI fail.
- Input cho Gemini: tóm tắt lịch sử gần đây (điểm theo nguồn, tiêu chí yếu, weaknesses đã lưu) — KHÔNG gửi lại nội dung tài liệu gốc.
- Output: lời khuyên cá nhân hóa có cấu trúc (nhận xét tổng quan, 3–5 hành động cụ thể, lộ trình ngắn).
- **Lưu kết quả** vào collection mới `ProgressInsight` (một document mới nhất mỗi user, index theo `userId`) kèm `createdAt`; `GET /insights` trả kèm deep insight mới nhất nếu có. Chỉ tốn credit khi người dùng chủ động bấm tạo lại.
- Lưu ý schema: field mới phải khai báo đầy đủ trong Mongoose schema (dự án từng gặp bug Mongoose strip field lạ).

## 4. Giai đoạn 1 — Frontend: Dashboard mới

Bố cục từ trên xuống:

1. **Hàng stat card** — giữ số liệu hiện có (tài liệu, điểm TB, điểm cao nhất, streak), lưới `minmax(min(100%, Npx), 1fr)` chống tràn mobile.
2. **Biểu đồ tiến độ toàn diện** — từ `GET /progress`; mỗi nguồn một màu, chip bật/tắt nguồn, chọn range 30d/90d/all. Tái sử dụng thư viện chart Dashboard đang dùng, không thêm dependency. Mobile: chart co ngang, tooltip chạm được.
3. **Khu gợi ý cải thiện** — 2 tầng:
   - Tầng miễn phí luôn hiển thị: điểm yếu lặp lại + nút điều hướng thẳng tới tính năng tương ứng.
   - Nút "Phân tích sâu bằng AI (1 credit)" — hiện giá rõ trước khi bấm; kết quả lưu lại kèm thời điểm tạo; disabled khi thiếu credit (kèm link Pricing).
4. **Lịch sử luyện tập** — từ `GET /history`; chip lọc theo loại; mỗi dòng: icon loại, tiêu đề, điểm, thời gian; bấm mở lại báo cáo gốc; nút "Xem thêm" phân trang.

**Chuẩn UX bắt buộc ngay tại trang này (trở thành pattern cho Giai đoạn 2):**

- Skeleton theo từng khối khi tải (không spinner toàn trang).
- Empty state có hành động: user mới → khối "Bắt đầu từ đây" 3 bước (Upload → Phân tích → Q&A) thay cho chart trống.
- Error state theo khối: một API lỗi không sập cả trang, có nút thử lại.
- Mobile-first 375px; dùng helper `fluid()/fz/sp/usePhone` sẵn có (`lib/responsive`); focus ring dùng CSS `outline`.

## 5. Giai đoạn 2 — Polish UX toàn trang

**Bước 0 — Component dùng chung** (trích từ Dashboard Giai đoạn 1): `Skeleton`, `EmptyState` (icon + mô tả + CTA), `ErrorState` (nguyên nhân + thử lại).

**Checklist áp từng trang**, thứ tự: Upload → AI Analysis → Q&A → Mock Defense → English → Session/Create → Profile → Pricing:

| Mảng | Yêu cầu |
| --- | --- |
| Mobile 375px | Không tràn ngang; chữ đủ lớn; touch target ≥ 44px; bảng rộng cuộn trong khung riêng (`overflow-x`) |
| States | Tải → skeleton; rỗng → EmptyState có CTA; lỗi → ErrorState cụ thể; bước AI lâu → hiện tiến trình theo phase, chống double-submit |
| Bước tiếp theo | Sau Phân tích → CTA "Luyện Q&A với tài liệu này"; sau Q&A → "Thử Mock Defense"; sau Defense report → "Xem tiến bộ trên Dashboard" |
| Tốc độ | Phản hồi tức thì khi bấm (disabled/optimistic); animation không giật trên trang scroll nặng |

**Onboarding:** cập nhật `OnboardingTour` + `WelcomeModal` hiện có để giới thiệu Dashboard mới và luồng 3 bước đầu — không xây hệ thống onboarding mới.

## 6. Kiểm chứng

- Mỗi thay đổi frontend: `tsc --noEmit` + `vite build` pass; screenshot chrome-devtools ở 375px và desktop.
- Backend 4 endpoint mới: gọi API thật với (a) user có dữ liệu đủ 4 nguồn, (b) user trống, (c) deep-insight trừ đúng 1 credit và refund khi AI fail.
- Backward compatibility: user cũ không có dữ liệu mới → Dashboard vẫn render, không crash.
- Quy trình GitNexus theo CLAUDE.md: `gitnexus_impact` trước khi sửa symbol, `gitnexus_detect_changes` trước khi commit.

## 7. Rủi ro & Giảm thiểu

| Rủi ro | Giảm thiểu |
| --- | --- |
| Chuẩn hóa thang điểm sai giữa các nguồn (0–100 vs 0–10) | Chuẩn hóa tại backend, một chỗ duy nhất; test với dữ liệu thật cả 2 collection |
| Deep insight AI trả JSON không ổn định | Prompt chặt + normalize + fallback; refund credit khi fail (pattern sẵn có) |
| Field mới bị Mongoose strip | Khai báo đầy đủ subschema; test round-trip DB → API → FE |
| Polish lan man thành refactor | Checklist cố định từng trang; mỗi trang một lượt sửa nhỏ, diff tối thiểu |
| Query gộp 2 collection chậm khi dữ liệu lớn | Cả 2 đã index theo `userId`; limit theo range; phân trang history |

## 8. Ngoài phạm vi

- Trang "Tiến trình" riêng (đã chọn nâng cấp Dashboard).
- So sánh 2 lần luyện cạnh nhau (user không chọn).
- Mở rộng 3 loại thuyết trình (`expansion_plan.md`) — đợt khác.
- Live practice webcam/mic real-time — đợt khác.
- Thay đổi hệ thống credit/pricing ngoài việc dùng pattern sẵn có.
