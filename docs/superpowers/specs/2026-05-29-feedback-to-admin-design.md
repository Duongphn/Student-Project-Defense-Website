# Thiết kế: Chức năng gửi feedback cho admin

**Ngày**: 2026-05-29
**Trạng thái**: Đã duyệt thiết kế, chờ viết kế hoạch triển khai

## Mục tiêu

Cho phép **user đã đăng nhập** gửi phản hồi (góp ý / báo lỗi / khác) tới admin. Phản hồi được **lưu vào DB** và admin quản lý qua một **tab mới trong admin panel** (xem danh sách, đánh dấu đã xử lý).

## Quyết định thiết kế (đã chốt)

| Câu hỏi | Lựa chọn |
|---------|----------|
| Người gửi | Chỉ user đã đăng nhập (tự gắn userId, không cần nhập email) |
| Admin nhận qua | Lưu DB + xem trong Admin panel (KHÔNG gửi email) |
| Trường form | Loại (dropdown) + Nội dung |
| Vị trí mở form | Nút nổi "Góp ý" (floating button) góc dưới-phải |

## Phạm vi KHÔNG làm (YAGNI)

- Không gửi email thông báo cho admin.
- Không có rating sao, không tiêu đề.
- Không cho admin reply.
- Không xoá feedback.
- Không realtime notification.

## Kiến trúc

Tuân theo pattern hiện có: `route → middleware → controller (asyncHandler/next(err)) → service → mongoose model`. Frontend gọi qua `services/api.ts`, admin UI dạng tab trong `AdminLayout`.

### 1. Backend

#### Model mới — `backend/src/models/Feedback.ts`
Theo pattern `Activity.ts`.

```
userId:    ObjectId (ref 'User', required, index)
userName:  string (snapshot tên user lúc gửi)
userEmail: string (snapshot email user lúc gửi)
type:      'suggestion' | 'bug' | 'other'  (required)
content:   string (required, trim, maxlength 2000)
status:    'new' | 'resolved'  (default 'new', index)
timestamps: true  (createdAt, updatedAt)
```

Lý do denormalize `userName`/`userEmail`: admin xem danh sách nhanh, giữ đúng giá trị tại thời điểm gửi kể cả khi user đổi thông tin.

#### Validator — `backend/src/validators/feedback.validator.ts`
Zod schema `createFeedbackSchema`:
- `type`: enum `['suggestion', 'bug', 'other']`, bắt buộc.
- `content`: string, trim, min 1, max 2000.

#### Service — `backend/src/services/feedback.service.ts`
- `create(userId, userName, userEmail, { type, content })` → `Feedback.create(...)`.
- `list({ page, limit, status, type, sort })` → dùng `utils/pagination.ts`, filter theo `status`/`type`, sort theo `createdAt` (mới nhất trước), trả `{ items, total, page, ... }` theo format pagination hiện có.
- `setStatus(id, status)` → cập nhật `status`, trả doc đã cập nhật (null nếu không tìm thấy).

#### Routes user-facing — `backend/src/routes/feedback.routes.ts` (mount `/api/feedback` trong `app.ts`)
- `POST /api/feedback`
  - middleware: `authMiddleware`, rate limit (`{ windowMs: 15*60*1000, max: 5 }` — giống `resetLimiter`), `validate(createFeedbackSchema)`.
  - controller lấy `req.user` (id/name/email) + `req.body` → gọi service → `201 { success: true, data }`.

#### Routes admin-facing — thêm vào `backend/src/routes/admin.routes.ts` (đã có `requireAdmin` + `adminLimiter`)
- `GET /api/admin/feedback` — query: `page`, `limit`, `status` (`all|new|resolved`), `type` (`all|suggestion|bug|other`), `sort`. Trả danh sách phân trang.
- `PATCH /api/admin/feedback/:id` — body `{ status: 'new' | 'resolved' }`. Validate status; 404 nếu không tồn tại.

Controller admin: thêm `getFeedback` + `updateFeedbackStatus` vào `admin.controller.ts`, gọi `FeedbackService`.

### 2. Frontend

#### `frontend/src/services/api.ts`
- Thêm object `feedbackAPI`:
  - `submit(type, content)` → `POST /feedback`.
- Mở rộng `adminAPI`:
  - `getFeedback({ page, limit, status, type, sort })` → `GET /admin/feedback?...`.
  - `updateFeedbackStatus(id, status)` → `PATCH /admin/feedback/:id`.

#### `frontend/src/app/components/FeedbackButton.tsx` (mới)
- Nút nổi góc dưới-phải (giống vị trí `BackToTop`), icon + nhãn "Góp ý".
- Bấm mở `Dialog` (dùng `ui/dialog.tsx`): dropdown Loại (`ui/select.tsx` hoặc radio), `ui/textarea.tsx` Nội dung, nút Gửi (`ui/button.tsx`).
- Submit → `feedbackAPI.submit` → toast thành công/lỗi qua `sonner` → đóng dialog, reset form.
- Chỉ render khi `isLoggedIn === true` và **không** ở trang `admin`.
- Gắn trong `AppContent` (`App.tsx`) cạnh `<BackToTop />`.

#### `frontend/src/app/components/AdminFeedbackPage.tsx` (mới)
- Bảng danh sách feedback: cột người gửi (name/email), loại (badge), nội dung, thời gian, trạng thái (badge), hành động.
- Filter theo trạng thái/loại; phân trang.
- Nút "Đánh dấu đã xử lý" → `adminAPI.updateFeedbackStatus(id, 'resolved')` → cập nhật UI.
- Theo style dark hiện có của admin (tham khảo `AdminUsersPage.tsx`).

#### `frontend/src/app/components/AdminLayout.tsx`
- Thêm tab `{ id: 'feedback', label: 'Phản hồi' }` vào `TABS`, mở rộng type `AdminTab`.
- Render `<AdminFeedbackPage />` khi `activeTab === 'feedback'`.

### 3. Luồng dữ liệu

```
[User] FeedbackButton → feedbackAPI.submit(type, content)
  → POST /api/feedback
  → authMiddleware (gắn req.user) → rateLimit → validate(createFeedbackSchema)
  → feedback.controller → FeedbackService.create → Feedback.create → 201

[Admin] AdminFeedbackPage → adminAPI.getFeedback(...)
  → GET /api/admin/feedback → requireAdmin → admin.controller.getFeedback
  → FeedbackService.list → danh sách phân trang
  → PATCH /api/admin/feedback/:id (đổi status) → cập nhật badge
```

## Xử lý lỗi

| Tình huống | Kết quả |
|------------|---------|
| Nội dung rỗng / > 2000 ký tự | 400 (Zod) → toast message |
| Chưa đăng nhập | 401 (authMiddleware) |
| Vượt rate limit | 429 |
| `status` không hợp lệ (PATCH admin) | 400 |
| Feedback id không tồn tại (PATCH admin) | 404 |

Frontend hiển thị `data.message` từ response lỗi qua toast.

## Kiểm thử (tự động kiểm thử)

1. Gửi feedback với từng loại (suggestion / bug / other) → nhận 201, toast thành công.
2. Gửi nội dung rỗng → bị chặn (400).
3. Đăng nhập admin → mở tab "Phản hồi" → thấy feedback vừa gửi với đúng tên/email/loại.
4. Bấm "Đánh dấu đã xử lý" → badge chuyển sang "resolved".
5. Filter theo trạng thái/loại hoạt động đúng.
6. Nút "Góp ý" không hiện khi chưa đăng nhập và khi ở trang admin.

## File bị ảnh hưởng

**Mới:**
- `backend/src/models/Feedback.ts`
- `backend/src/validators/feedback.validator.ts`
- `backend/src/services/feedback.service.ts`
- `backend/src/controllers/feedback.controller.ts`
- `backend/src/routes/feedback.routes.ts`
- `frontend/src/app/components/FeedbackButton.tsx`
- `frontend/src/app/components/AdminFeedbackPage.tsx`

**Sửa:**
- `backend/src/app.ts` (mount `/api/feedback`)
- `backend/src/routes/admin.routes.ts` (2 route feedback)
- `backend/src/controllers/admin.controller.ts` (2 handler)
- `frontend/src/services/api.ts` (`feedbackAPI`, mở rộng `adminAPI`)
- `frontend/src/app/App.tsx` (gắn `FeedbackButton`)
- `frontend/src/app/components/AdminLayout.tsx` (tab mới)
