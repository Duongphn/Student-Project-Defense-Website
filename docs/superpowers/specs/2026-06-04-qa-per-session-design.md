# Spec: Tách Q&A theo buổi (defense session)

**Ngày:** 2026-06-04
**Trạng thái:** Đã chốt thiết kế, chờ lập kế hoạch triển khai

## Mục tiêu

Phần tạo Q&A phải được tách theo từng **buổi** (`PracticeSession`). Khi gen câu hỏi,
người dùng chỉ được chọn tài liệu **của buổi đang mở**, và trang Q&A chỉ hiển thị
lịch sử / phiên Q&A **của buổi đó**.

Hiện tại trang Q&A nạp **tất cả** tài liệu và **tất cả** lịch sử Q&A của user, trộn
lẫn mọi buổi — cần giới hạn lại theo buổi.

## Nguyên tắc cốt lõi

Trang Q&A **luôn gắn với một buổi**. Nguồn ngữ cảnh là `localStorage.currentSessionId`
(đã được set khi mở một buổi từ Dashboard / SessionDetailPage). Bỏ hoàn toàn chế độ
"tất cả tài liệu" ở trang Q&A.

Quyết định đã chốt:
- **Khi không có buổi:** bắt buộc chọn buổi trước → hiển thị empty state, không fallback toàn cục.
- **Lịch sử Q&A:** hiển thị ngay tại trang Q&A, lọc theo buổi (giữ vị trí hiện tại, chỉ thêm bộ lọc).

## Trạng thái hiện tại (đã khảo sát)

- `PracticeSession` = "buổi luyện tập". `Document` và `QASession` **đã có sẵn** trường
  `sessionId` (index). Data model không cần đổi.
- Vào trang Q&A (`QASimulatorPage`, route `qa`) chủ yếu từ nút "Luyện phản biện" trong
  `SessionDetailPage`, lúc đó `localStorage.currentSessionId` đã được set, và
  `qaPreselectDocumentId` được set tới tài liệu đầu tiên đã phân tích.
- Header **không** có mục menu "Q&A" trực tiếp; các điểm vào khác (`AIAnalysisPage`,
  `EnglishLearningPage`) đều xuất phát sau khi đã mở một buổi nên `currentSessionId` tồn tại.
- Vấn đề: `QASimulatorPage` dùng `documentAPI.list()` (tất cả tài liệu) và
  `qaAPI.getSessions()` (tất cả phiên) — không lọc theo buổi.

## Thiết kế

### 1. Backend

**`backend/src/controllers/qa.controller.ts → getSessions`**
- Nhận query param `sessionId` (tùy chọn).
- Khi có `sessionId`: thêm vào filter → `QASession.find({ userId, sessionId })`.
- Khi không có: giữ nguyên hành vi cũ (trả tất cả của user) để không phá vỡ chỗ gọi khác.

**`backend/src/controllers/qa.controller.ts → generateQuestions`**
- Nhận thêm `sessionId` trong body.
- Validate (lớp bảo vệ phía server): tài liệu được chọn phải thuộc đúng buổi đó —
  `String(doc.sessionId) === String(sessionId)`. Nếu lệch hoặc tài liệu không có
  `sessionId` khớp → `ApiError.badRequest`. Tránh client gửi documentId của buổi khác.
- Vẫn lưu `sessionId` vào `QASession` như hiện tại (logic `doc.sessionId` sẵn có).

**Không đổi:** `qa.routes.ts`, model `QASession`/`Document` (đã có `sessionId`),
cơ chế chấm điểm, rubric.

### 2. Frontend — `frontend/src/services/api.ts`

- `qaAPI.getSessions(sessionId?: string)` → gắn query `?sessionId=...` khi có giá trị.
- `qaAPI.generate(...)` → thêm `sessionId` vào body request.

### 3. Frontend — `frontend/src/app/components/QASimulatorPage.tsx`

- Đọc `currentSessionId` từ `localStorage` (giống cách `SessionDetailPage` làm).
- **Không có buổi (`currentSessionId` rỗng):** hiển thị empty state "Chưa chọn buổi
  luyện tập" + nút về Dashboard / tạo buổi. Không nạp tài liệu/lịch sử toàn cục.
- **Nạp tài liệu theo buổi:** thay `documentAPI.list()` bằng `sessionAPI.get(currentSessionId)`
  → dùng `session.files` (chỉ tài liệu của buổi đó) cho dropdown chọn tài liệu.
  Hiển thị tên buổi (`session.title`) ở header để có ngữ cảnh.
- **Nạp lịch sử theo buổi:** `qaAPI.getSessions(currentSessionId)` → "Phiên chưa hoàn thành"
  và "Lịch sử Q&A" chỉ của buổi này.
- Giữ logic `qaPreselectDocumentId` (preselect tài liệu khi vào từ "Luyện phản biện").
- `generate` / `restart` (và `resume` nếu cần) truyền kèm `currentSessionId`.
- **Buổi không có tài liệu:** empty state "Chưa có tài liệu trong buổi" dẫn tới thêm tài liệu.

### Ánh xạ dữ liệu

`session.files` từ `sessionAPI.get()` có shape khác `documentAPI.list()`:
trường định danh là `documentId` (không phải `_id`), có `name`, `type`, `status`,
`present`, `score`. Cần map sang shape `SourceDocument` mà dropdown đang dùng
(`_id`, `name`, `type`, `status`). Đây là điểm cần lưu ý khi triển khai.

## Phạm vi KHÔNG đụng tới

- Cơ chế chấm điểm, rubric, giao diện chat transcript, speech-to-text.
- `SessionDetailPage` — giữ nguyên nút "Luyện phản biện" (đã set `currentSessionId`
  và `qaPreselectDocumentId`).
- Các route backend, schema model.

## Tiêu chí thành công

1. Mở buổi A → trang Q&A chỉ liệt kê tài liệu của buổi A trong dropdown.
2. Lịch sử / phiên dở dang trên trang Q&A chỉ là của buổi A.
3. Gen câu hỏi với documentId thuộc buổi khác → backend trả lỗi 400.
4. Vào trang Q&A khi chưa chọn buổi → thấy empty state, không thấy dữ liệu buổi khác.
5. Buổi chưa có tài liệu → empty state hướng dẫn thêm tài liệu.
