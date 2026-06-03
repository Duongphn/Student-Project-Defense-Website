# Thiết kế: Thông báo (toast) phản hồi cho mọi hành động

**Ngày:** 2026-06-03
**Trạng thái:** Đã duyệt thiết kế, chờ viết kế hoạch triển khai

## Mục tiêu

Mỗi khi người dùng thực hiện một hành động (tải file, tạo dự án, sinh câu hỏi, xóa
tài liệu, đổi mật khẩu, khóa user…), ứng dụng phải hiển thị một thông báo (toast)
rõ ràng cho biết hành động **thành công** hay **thất bại**. Hiện tại phản hồi đang
không nhất quán: vài chỗ dùng `alert()`, vài chỗ hiện lỗi inline, nhiều chỗ nuốt
lỗi im lặng (`catch { /* ignore */ }`) và không hề báo thành công.

## Hiện trạng

- Hệ thống toast **đã có sẵn**: thư viện `sonner@2.0.3`, component
  `frontend/src/app/components/ui/sonner.tsx`, và `<Toaster position="top-right"
  richColors closeButton />` đã được gắn trong `frontend/src/app/App.tsx:193`.
  Không cần thay đổi hạ tầng.
- Mẫu sử dụng đã tồn tại ở 4 file (`ProfilePage`, `FeedbackButton`,
  `AdminFeedbackPage`, `ForgotPasswordPage`):
  `toast.success('...')` và `toast.error(err?.message || 'fallback')`.
- Tầng API (`frontend/src/services/api.ts`) ném `Error` có gắn `.message`
  (từ `data.message` của server) và `.status`. Nhờ vậy việc lấy thông điệp lỗi
  rất đơn giản.
- Hai chỗ còn dùng `alert('Tải lên thất bại. Vui lòng thử lại.')`:
  `UploadPage.tsx:122` và `CreateProjectPage.tsx:240`.

## Quyết định thiết kế (đã chốt với người dùng)

1. Hiển thị toast cho **cả thành công lẫn thất bại**.
2. Phạm vi: **toàn bộ ứng dụng**.
3. **Thay** tất cả `alert()` và các `catch` im lặng (của hành động chủ động) bằng toast.
4. **Form auth** (đăng nhập / đăng ký / quên mật khẩu): **giữ lỗi inline cạnh ô nhập**,
   chỉ **thêm toast khi thành công**.
5. **Lỗi tải dữ liệu nền / trang** (load danh sách, kết quả…): **giữ nguyên** trạng thái
   trống / inline, **không** toast. Toast chỉ dành cho hành động người dùng chủ động.

## Kiến trúc

### 1. Module helper `notify` (mới)

File mới: `frontend/src/app/lib/notify.ts`

```ts
import { toast } from 'sonner';

export const notify = {
  success: (msg: string) => toast.success(msg),
  error: (err: unknown, fallback: string) =>
    toast.error((err as { message?: string } | null)?.message || fallback),
  info: (msg: string) => toast.info(msg),
};
```

Lý do tập trung hóa: chuẩn hóa cách trích thông điệp lỗi (`err.message` → fallback
tiếng Việt) và có một nơi duy nhất để chỉnh về sau (vd: ánh xạ theo `err.status`).

> Ghi chú: nếu `frontend/src/app/lib/` chưa tồn tại thì tạo mới. Nếu dự án đã có thư
> mục tiện ích khác (vd `app/utils`) thì đặt cho đồng nhất với quy ước hiện hành.

### 2. Quy tắc áp dụng (chính sách)

| Loại thao tác | Hành vi |
|---|---|
| Hành động người dùng **thành công** | `notify.success('<đã làm gì>')` — vd "Tải lên thành công", "Đã tạo dự án", "Đã xóa tài liệu", "Đã sinh bộ từ vựng" |
| Hành động người dùng **thất bại** | `notify.error(err, '<fallback tiếng Việt>')` |
| Tải dữ liệu nền / polling / load trang | **Giữ nguyên** — im lặng hoặc inline/empty như hiện tại |
| Form auth | Giữ lỗi inline cạnh ô nhập; **thêm** `notify.success` khi thành công |
| `alert(...)` hiện có | Thay bằng `notify.error(err, fallback)` |

**Phân biệt "hành động chủ động" vs "nền":** hành động chủ động bắt nguồn từ một
tương tác trực tiếp (click nút, submit form, xác nhận xóa). Tải nền là dữ liệu nạp
khi vào trang/đổi tab, hoặc polling trạng thái. Chỉ hành động chủ động mới toast.

## Phạm vi chi tiết theo file

Mỗi mục dưới đây là một handler hành động chủ động cần thêm toast. Các handler
load/polling đi kèm **giữ nguyên**.

- **UploadPage.tsx**
  - `handleUpload`: thay `alert` (dòng 122) → `notify.error`; thêm `notify.success('Tải lên thành công')`.
  - `handleAnalyze`: success "Phân tích hoàn tất" / error khi `finalStatus === 'error'` hoặc catch.
  - `handleDelete` (catch dòng 193): thêm error toast + success "Đã xóa tài liệu".
  - Polling `pollDocumentStatus` (catch `/* retry */`): **giữ im lặng**.
- **CreateProjectPage.tsx**
  - `handleUpload`: thay `alert` (dòng 240) → `notify.error` + success.
  - `analyze` (catch dòng 271): error toast (đã có inline `errors[id]` — giữ inline, thêm toast) + success.
  - `delete` (catch `/* ignore */` dòng 283): error toast + success "Đã xóa".
  - `updateProfile` presentationMode (catch `/* non-blocking */` dòng 34, 56): **giữ im lặng** (nền).
- **QASimulatorPage.tsx**
  - `handleStart` / generate (dòng 272): success "Đã tạo bộ câu hỏi" / error.
  - `handleSubmit` (dòng 356, submitAnswer 365): error khi nộp lỗi (success tùy — nộp đáp án đã có phản hồi UI, ưu tiên chỉ báo lỗi).
  - `handleRestart` (generate dòng 404): error / success.
  - mở session (`getSession`): coi là load → **không** toast lỗi (dùng empty/inline).
  - `getSessions().catch(() => [])` (dòng 229): **giữ im lặng** (load nền).
- **EnglishLearningPage.tsx**
  - `handleGenerate` (generateDocumentSet dòng 342): success "Đã sinh nội dung tiếng Anh" / error (đã có `setGenError`/inline — giữ inline, thêm toast lỗi).
  - `learnWord` (dòng 320): hành động đánh dấu đã học — error toast nếu lỗi (success có thể bỏ qua vì UI tự cập nhật).
  - `getDocumentSet`, `getVocabulary`, `getProgress`, `getSpecializations`, `documentAPI.list`: **load → không toast**.
- **AIAnalysisPage.tsx**
  - `handleRefresh` (dòng 286): hành động chủ động → success "Đã làm mới phân tích" / error.
  - `getOverall` (catch `/* shown as empty */`) và `getLatest` (load): **không toast**.
- **ProfilePage.tsx**
  - `changePassword`: **đã có** toast — giữ.
  - Cập nhật profile khác (catch `/* ignore */` dòng 186): nếu là hành động lưu chủ động → thêm success/error; nếu là sync nền → giữ im lặng (xác định khi triển khai).
- **AdminUsersPage.tsx** / **AdminUserDetailPanel.tsx**
  - `handleLockConfirm` (lockUser dòng 41): success "Đã khóa/mở khóa người dùng" / error.
  - `getUsers`, `getUserById` (load): **không toast**.
- **AdminDocumentsPage.tsx**
  - Hành động xóa/thao tác (nếu có): success/error. `getDocumentStats` (load): không toast.
- **AdminFeedbackPage.tsx**
  - `updateFeedbackStatus`: **đã có** toast — giữ. `loadFeedback` (catch dòng 50): hiện đang toast lỗi → **đổi thành im lặng/inline** cho đúng quy tắc load (cần xem lại khi triển khai).
- **SessionDetailPage.tsx**
  - `onAddFile` (upload + analyze dòng 81): success "Đã thêm tài liệu" / error.
  - `onReplaceFile` (dòng 99): success "Đã thay thế tài liệu" / error.
  - `analyze` thủ công (dòng 69): success / error.
  - `documentAPI.get` / `sessionAPI.get` polling/load (catch `/* retry */` dòng 31): **giữ im lặng**.
- **LoginPage.tsx / RegisterPage.tsx / ForgotPasswordPage.tsx**
  - Giữ `setError`/`setErrors` inline như hiện tại.
  - Thêm `notify.success` khi thành công: "Đăng nhập thành công", "Đăng ký thành công", "Đặt lại mật khẩu thành công" (đặt sau khi xác nhận luồng điều hướng không che mất toast).

## Luồng dữ liệu

1. Người dùng kích hoạt hành động → handler chạy `try { await xAPI.do() }`.
2. Thành công → `notify.success('...')`.
3. Lỗi → tầng API ném `Error` có `.message` → `catch (err) { notify.error(err, 'fallback') }`.
4. Toast hiển thị ở góc trên-phải, màu theo `richColors` (xanh = success, đỏ = error),
   có nút đóng, tự ẩn theo mặc định của sonner.

## Xử lý lỗi

- Luôn truyền fallback tiếng Việt cụ thể cho từng hành động (không để chuỗi rỗng).
- Không double-toast: nếu một handler đã hiện inline error cho form auth thì **không**
  thêm error toast (chỉ thêm success toast); với các trang khác có inline (vd
  `errors[id]` ở CreateProjectPage) thì cho phép cả inline + toast theo quy tắc trên.
- Polling không toast mỗi lần retry; chỉ toast một lần ở kết quả cuối nếu đó là hành
  động chủ động (vd `handleAnalyze` báo lỗi khi `finalStatus === 'error'`).

## Kiểm thử

Frontend chưa có bộ test tự động → **kiểm thử thủ công** từng hành động:
1. Đường thành công: thực hiện hành động → thấy toast xanh đúng nội dung.
2. Đường thất bại: gây lỗi (vd tắt mạng/đăng nhập sai/file lỗi) → thấy toast đỏ đúng nội dung.
3. Kiểm tra các đường load/polling **không** sinh toast (không spam).
4. Form auth: lỗi vẫn hiện inline; thành công có thêm toast.

## Ngoài phạm vi (YAGNI)

- Không xây hàng đợi/queue toast tùy biến — dùng mặc định của sonner.
- Không đổi vị trí/giao diện Toaster.
- Không thêm i18n đa ngôn ngữ — giữ tiếng Việt như phần còn lại của app.
- Không bọc lại try/catch bằng wrapper `runAction()` — chỉ thêm 2 dòng toast vào
  handler sẵn có để giảm rủi ro.
