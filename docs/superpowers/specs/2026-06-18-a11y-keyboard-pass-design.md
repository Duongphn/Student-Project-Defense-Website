# A11y / Keyboard Pass — Phần người dùng (ThesisCore)

**Ngày:** 2026-06-18
**Trạng thái:** Đã duyệt thiết kế, chờ review spec
**Nhánh:** `worktree-a11y-keyboard-pass`

## Bối cảnh

Yêu cầu: "Kiểm tra toàn bộ dự án và cải thiện trải nghiệm người dùng." Sau khi audit, app thực ra đã khá hoàn thiện về feedback (toast `notify` ở 11 component luồng chính), empty states, loading, drag&drop, error inline, và một phần code-splitting. Khoảng cách chất lượng UX rõ và nhất quán nhất là **khả năng truy cập bằng bàn phím / trình đọc màn hình (a11y)**.

Người dùng đã chọn: tập trung **usability + sửa luồng hỏng + hiệu năng/a11y**, phạm vi **toàn bộ phần người dùng trừ Admin**, và cách tiếp cận **A11y/keyboard pass toàn bộ** (giá trị cao, rủi ro thấp, áp dụng đều mọi màn). Quyết định bổ sung: **các modal tự chế phải thay bằng `ui/dialog` (Radix)** thay vì tự thêm ARIA.

## Mục tiêu

Làm toàn bộ phần người dùng **dùng được hoàn toàn bằng bàn phím và trình đọc màn hình**, **không thay đổi thiết kế hình ảnh**. Chuẩn: WCAG 2.1 AA ở mức thực dụng — keyboard operability, focus thấy được, nhãn đầy đủ, landmark đúng.

**Không mục tiêu:** redesign hình ảnh, sửa lỗi chức năng (credits-never-spent), tách các component phình to, đổi kiến trúc router.

## Phạm vi

**Trong scope** — `frontend/src/app/components/` và `frontend/src/app/App.tsx`:
- Luồng cốt lõi SV: `UploadPage`, `AIAnalysisPage`, `QASimulatorPage`, `SessionDetailPage`, `CreateProjectPage`, `SubjectSelector`, `defense/*`
- Hỗ trợ: `Dashboard`, `EnglishLearningPage`, `ProfilePage`
- Onboarding & Auth: `HomePage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `WelcomeModal`, `OnboardingTour`, `PricingPage`, `PaymentModal`
- Khung: `Header`, `Footer`, `App.tsx`, `BackToTop`, `FeedbackButton`, `EmptyState`

**Ngoài scope:** `Admin*.tsx`, `figma/`, `ui/` primitives (đã accessible — chỉ sửa nếu phát hiện lỗi cụ thể).

## Các nhóm sửa (categories)

Mỗi nhóm là một loại sửa đồng nhất, áp dụng xuyên suốt. Implementation sẽ sweep từng file để tìm tất cả instance — danh sách dưới đây là điểm khởi đầu đã xác nhận trong audit, không phải danh sách đầy đủ.

### C1 — Phần tử click không phải nút
Clickable `<div>` / `<motion.div>` (audit thấy ~9 chỗ ở 7 file: `UploadPage`, `CreateProjectPage`, `HomePage`, `WelcomeModal`, `PaymentModal`, `thesiscore/primitives`, `AdminUserDetailPanel`[ngoài scope]).
- **Ưu tiên:** chuyển sang `<button type="button">` hoặc `Button`.
- Nếu chuyển button phá layout/lồng nút: thêm `role="button"` + `tabIndex={0}` + `onKeyDown` xử lý `Enter` và `Space` (preventDefault cho Space).
- Khi đổi `div`→`button`: reset style mặc định của nút (`appearance-none`, `text-left` nếu cần), giữ nguyên class hiện có để không đổi hình ảnh.

### C2 — Nút chỉ-icon thiếu nhãn
Mọi `<button>`/`Button` chỉ chứa icon (không text) phải có `aria-label` tiếng Việt mô tả hành động (vd nút `X` xóa tài liệu → `aria-label="Xóa tài liệu"`). Icon bên trong đặt `aria-hidden`.

### C3 — Toolbar ẩn sau `group-hover`
Các toolbar `opacity-0 group-hover:opacity-100` (2 file) vô hình với người dùng bàn phím và cảm ứng.
- Hiện thêm khi `group-focus-within` (thêm `focus-within:opacity-100`).
- Trên màn cảm ứng/nhỏ: luôn hiện (bỏ `opacity-0` ở breakpoint nhỏ, vd chỉ áp dụng ẩn từ `md:` trở lên).

### C4 — Focus state thấy được
Mọi phần tử tương tác tự chế (thẻ upload, drop zone, card click, button đã reset) phải có `focus-visible` ring rõ. Dùng token/utility focus có sẵn để nhất quán với `ui/` primitives.

### C5 — Icon trang trí vs có nghĩa
- Icon thuần trang trí: `aria-hidden="true"`.
- Icon mang thông tin trạng thái (vd dấu lỗi, tick hoàn tất) đứng một mình: thêm nhãn văn bản đi kèm hoặc `aria-label`/`role="img"`.

### C6 — Modal: thay bằng Radix Dialog
`WelcomeModal`, `PaymentModal`, `OnboardingTour` hiện **không** dùng Radix (chỉ `FeedbackButton` dùng).
- Thay phần khung modal bằng `ui/dialog` (Radix) để có sẵn focus trap, đóng bằng `Escape`, trả focus về trigger, `role="dialog"` + `aria-modal` + `aria-labelledby`/`aria-describedby`.
- Giữ nguyên nội dung và hình ảnh bên trong; chỉ thay lớp khung/overlay.
- `OnboardingTour` là tour theo bước (không hẳn modal chặn) — nếu Radix Dialog không phù hợp mô hình spotlight, áp dụng tối thiểu: `Escape` để thoát, focus quản lý theo bước, `aria-live` thông báo bước hiện tại. Quyết định cụ thể trong lúc triển khai và ghi chú lại.

### C7 — Landmark & skip-link
- Thêm link "Bỏ qua tới nội dung" (`sr-only` focusable) ở đầu `App.tsx`, trỏ tới `<main id="main">`.
- Đảm bảo `<main>` có `id`; `Header` đã có `<nav>`; đổi container `Footer` thành `<footer>` nếu chưa phải.

### C8 — Form Auth
`LoginPage`, `RegisterPage`, `ForgotPasswordPage`: đảm bảo mỗi input có `<label htmlFor>` gắn đúng `id` (hoặc bọc trong `<label>`); thông báo lỗi liên kết qua `aria-describedby`; trạng thái lỗi gắn `aria-invalid`.

## Kiến trúc / cách làm

Không đơn vị mới — đây là sửa tại chỗ theo pattern. Quy trình triển khai theo nhóm màn để dễ review:
1. Khung dùng chung trước (`App.tsx` skip-link/landmark, `Header`, `Footer`) — C7.
2. Modal (C6) — vì ảnh hưởng nhiều trang và là thay đổi lớn nhất.
3. Luồng cốt lõi SV (C1–C5).
4. Dashboard / English / Profile (C1–C5).
5. Auth + Home + Pricing (C1–C5, C8).

Mỗi bước: sửa → đi bộ bàn phím màn đó → tiếp.

## Kiểm chứng (acceptance)

1. **Đi bộ bằng bàn phím** qua từng hành trình chính (Đăng nhập → Dashboard → Upload → Analysis → Q&A → Session; English; Profile; Pricing→Payment): mọi hành động làm được chỉ bằng `Tab`/`Shift+Tab`/`Enter`/`Space`/`Escape`; không kẹt focus; không phần tử tương tác nào không tới được; focus luôn thấy được.
2. **Modal**: mở → focus vào trong → `Tab` không thoát ra ngoài → `Escape` đóng → focus trả về nút đã mở.
3. **Lighthouse/axe a11y** (qua chrome-devtools MCP) chạy trên các trang chính: baseline trước, đo lại sau; mục tiêu **0 lỗi nghiêm trọng** và điểm a11y tăng rõ rệt.
4. **Build pass** (`npm run build`) và smoke test các luồng chính không vỡ về mặt hình ảnh/chức năng.

## Rủi ro & giảm thiểu

- **Đổi `div`→`button` kế thừa style mặc định** → reset (`appearance-none`), giữ class cũ, kiểm tra mắt từng chỗ.
- **Thay modal sang Radix có thể đổi animation/overlay** → đối chiếu hình ảnh trước/sau từng modal; tái dùng style overlay hiện có nếu cần.
- **`OnboardingTour` mô hình spotlight có thể không khớp Dialog** → có phương án tối thiểu (C6) đã nêu.

## Out of scope (ghi nhận, không làm trong đợt này)

- Lỗi credits-never-spent (đã có spec `2026-06-15-credit-deduction`, cần quyết định sản phẩm).
- Tách các component phình to (`QASimulatorPage` 1093 dòng, `AIAnalysisPage` 1027).
- Redesign hình ảnh / tiếp tục hướng "năng động & trẻ trung".
