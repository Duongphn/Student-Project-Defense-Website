# A11y / Keyboard Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Làm toàn bộ phần người dùng (trừ Admin) của ThesisCore dùng được hoàn toàn bằng bàn phím và trình đọc màn hình, không thay đổi giao diện.

**Architecture:** Sửa tại chỗ theo 8 nhóm pattern a11y (C1–C8 trong spec). Một CSS utility focus dùng chung; thay 2 modal tự chế bằng Radix `ui/dialog` có sẵn; mỗi nhóm màn được xử lý rồi kiểm bằng đi bộ bàn phím.

**Tech Stack:** React 18 + TypeScript + Vite, Tailwind v4, Radix UI (`@/app/components/ui/*`), motion/react, lucide-react.

## Global Constraints

- **Không đổi thiết kế hình ảnh** — chỉ thêm thuộc tính a11y, đổi thẻ tương đương, giữ nguyên class hiển thị hiện có.
- **Văn bản tiếng Việt** cho mọi `aria-label`/nhãn nhìn thấy, đồng giọng với UI hiện tại.
- **Không chạm:** `src/app/components/Admin*.tsx`, `src/app/components/figma/`, `src/app/components/ui/*` (chỉ sửa nếu phát hiện lỗi cụ thể).
- **Build phải pass:** `npm run build` trong `frontend/`.
- **Dev server:** `npm run dev` (Vite, mặc định `http://localhost:5173`).
- **Không có test runner FE** — verify bằng đi bộ bàn phím thủ công + axe/Lighthouse qua chrome-devtools MCP.
- **Focus ring chuẩn dự án** (từ `ui/button`): `outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring`. Tái dùng qua class `.tc-focus` (Task 1).
- **Commit thường xuyên**, mỗi task ≥ 1 commit. Cuối message commit thêm:
  `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
- Làm việc trong worktree `worktree-a11y-keyboard-pass`.

---

## File Structure

| File | Trách nhiệm | Task |
|------|-------------|------|
| `frontend/src/styles/theme.css` | Thêm `.tc-focus` utility + `.tc-skip-link` | 1 |
| `frontend/src/app/App.tsx` | Skip-link, `id="main"` trên `<main>` | 1 |
| `frontend/src/app/components/WelcomeModal.tsx` | Chuyển sang Radix Dialog | 2 |
| `frontend/src/app/components/PaymentModal.tsx` | Chuyển sang Radix Dialog | 2 |
| `frontend/src/app/components/OnboardingTour.tsx` | Escape + focus theo bước + aria-live | 2 |
| `frontend/src/app/components/UploadPage.tsx` | C1–C5 | 3 |
| `frontend/src/app/components/AIAnalysisPage.tsx` | C1–C5 | 3 |
| `frontend/src/app/components/QASimulatorPage.tsx` | C1–C5 | 3 |
| `frontend/src/app/components/SessionDetailPage.tsx` | C1–C5 | 3 |
| `frontend/src/app/components/CreateProjectPage.tsx` | C1–C5 | 3 |
| `frontend/src/app/components/SubjectSelector.tsx` | C1–C5 | 3 |
| `frontend/src/app/components/defense/*` | C1–C5 | 3 |
| `frontend/src/app/components/Dashboard.tsx` | C1–C5 | 4 |
| `frontend/src/app/components/EnglishLearningPage.tsx` | C1–C5 | 4 |
| `frontend/src/app/components/ProfilePage.tsx` | C1–C5 | 4 |
| `frontend/src/app/components/HomePage.tsx` | C1–C5 | 5 |
| `frontend/src/app/components/LoginPage.tsx` | C1–C5, C8 | 5 |
| `frontend/src/app/components/RegisterPage.tsx` | C1–C5, C8 | 5 |
| `frontend/src/app/components/ForgotPasswordPage.tsx` | C1–C5, C8 | 5 |
| `frontend/src/app/components/PricingPage.tsx` | C1–C5 | 5 |
| `frontend/src/app/components/Header.tsx`, `BackToTop.tsx`, `FeedbackButton.tsx`, `EmptyState.tsx` | C1–C5 (rà soát) | 5 |

**Đã đạt sẵn (không cần sửa):** `Footer.tsx` đã dùng `<footer>` (landmark OK); `Header.tsx` đã có `<nav>`; `ui/button` đã có focus ring; `FeedbackButton` đã dùng Radix Dialog.

**Pattern tham chiếu Radix Dialog** (từ `FeedbackButton.tsx`):
```tsx
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/app/components/ui/dialog';

<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>...</DialogTitle>
      <DialogDescription>...</DialogDescription>
    </DialogHeader>
    {/* nội dung */}
    <DialogFooter>...</DialogFooter>
  </DialogContent>
</Dialog>
```
Radix `DialogContent` tự lo focus trap, đóng bằng `Escape`, trả focus về trigger, `role="dialog"`/`aria-modal`/`aria-labelledby`.

---

### Task 1: Shared focus utility + skip-link + landmark

**Files:**
- Modify: `frontend/src/styles/theme.css` (cuối file)
- Modify: `frontend/src/app/App.tsx:160-172` (khối `return` của `AppContent`)

**Interfaces:**
- Produces: class CSS `.tc-focus` (áp lên mọi phần tử tương tác tự chế ở các task sau); class `.tc-skip-link`; `<main id="main">`.

- [ ] **Step 1: Thêm utility vào `theme.css`**

Thêm vào cuối `frontend/src/styles/theme.css`:
```css
/* A11y: focus ring dùng chung cho phần tử tương tác tự chế (đồng bộ ui/button) */
.tc-focus {
  outline: none;
}
.tc-focus:focus-visible {
  border-color: var(--ring);
  box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 50%, transparent);
  border-radius: inherit;
}

/* A11y: skip-to-content link, chỉ hiện khi focus */
.tc-skip-link {
  position: fixed;
  top: 0.5rem;
  left: 0.5rem;
  z-index: 100;
  transform: translateY(-150%);
  transition: transform 0.15s ease;
  background: var(--background, #fff);
  color: var(--foreground, #111);
  padding: 0.5rem 0.875rem;
  border-radius: 0.5rem;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.15);
  font-weight: 600;
  font-size: 0.875rem;
}
.tc-skip-link:focus {
  transform: translateY(0);
}
```
> Nếu `--ring`/`--background`/`--foreground` chưa tồn tại trong theme, dùng giá trị fallback đã ghi trong `color-mix`/`var(...)`; nếu cần kiểm tra: `grep -n "\-\-ring" frontend/src/styles/theme.css`.

- [ ] **Step 2: Thêm skip-link + `id` cho `<main>` trong `App.tsx`**

Trong `frontend/src/app/App.tsx`, ngay sau `<div className="tc-mesh-bg tc-grain min-h-screen flex flex-col">` (dòng ~161), thêm dòng đầu tiên bên trong:
```tsx
<a href="#main" className="tc-skip-link">Bỏ qua tới nội dung</a>
```
Và đổi `<main className="flex-1">` (dòng ~172) thành:
```tsx
<main id="main" className="flex-1">
```

- [ ] **Step 3: Build để xác nhận không vỡ**

Run: `cd frontend && npm run build`
Expected: PASS (không lỗi TypeScript/Vite).

- [ ] **Step 4: Verify bằng bàn phím**

Run: `cd frontend && npm run dev`, mở `http://localhost:5173`, nhấn `Tab` một lần từ khi tải trang.
Expected: Link "Bỏ qua tới nội dung" hiện ra ở góc trên trái; nhấn `Enter` đưa focus xuống vùng nội dung chính.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/styles/theme.css frontend/src/app/App.tsx
git commit -m "feat(a11y): add focus utility, skip-link and main landmark

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 2: Modal → Radix Dialog + OnboardingTour keyboard

**Files:**
- Modify: `frontend/src/app/components/WelcomeModal.tsx`
- Modify: `frontend/src/app/components/PaymentModal.tsx`
- Modify: `frontend/src/app/components/OnboardingTour.tsx`

**Interfaces:**
- Consumes: pattern Radix Dialog từ `@/app/components/ui/dialog` (xem phần tham chiếu trên).
- Produces: 3 modal có focus trap + Escape + trả focus.

- [ ] **Step 1: Đọc 3 file để nắm cấu trúc state hiện tại**

Run: đọc `WelcomeModal.tsx`, `PaymentModal.tsx`, `OnboardingTour.tsx`. Ghi lại: biến điều khiển mở/đóng (vd `open`/`isOpen`/context), nút đóng, và nội dung tiêu đề.

- [ ] **Step 2: WelcomeModal — bọc bằng Dialog**

Thay lớp overlay/khung tự chế bằng:
```tsx
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/app/components/ui/dialog';

// open = trạng thái hiển thị hiện có; setOpen = hàm đóng hiện có
<Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
  <DialogContent className="<giữ class khung cũ nếu cần cho kích thước>">
    <DialogHeader>
      <DialogTitle>{/* tiêu đề welcome hiện có */}</DialogTitle>
      <DialogDescription>{/* mô tả phụ, hoặc bỏ nếu không có */}</DialogDescription>
    </DialogHeader>
    {/* toàn bộ nội dung welcome hiện có, bỏ phần overlay/backdrop và nút X tự chế (DialogContent đã có nút đóng) */}
  </DialogContent>
</Dialog>
```
Giữ mọi nội dung/animation bên trong; chỉ thay lớp khung + overlay + nút đóng thủ công. Nếu DialogContent đã render nút đóng (`X`) thì xóa nút `X` tự chế để tránh trùng.

- [ ] **Step 3: PaymentModal — bọc bằng Dialog (tương tự Step 2)**

Áp dụng đúng pattern ở Step 2 cho `PaymentModal.tsx`: tiêu đề là tiêu đề thanh toán hiện có; `DialogFooter` chứa các nút hành động (vd "Thanh toán"/"Hủy") nếu đang có. Giữ logic submit/QR hiện có nguyên vẹn — chỉ di chuyển vào trong `DialogContent`.

- [ ] **Step 4: OnboardingTour — bàn phím tối thiểu**

`OnboardingTour` là tour spotlight theo bước, không phải dialog chặn → KHÔNG dùng Radix Dialog. Thêm tối thiểu:
- Lắng nghe phím `Escape` để thoát tour:
```tsx
useEffect(() => {
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleSkip(); };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}, []);
```
(`handleSkip` = hàm kết thúc tour hiện có; nếu tên khác, dùng tên thật.)
- Thêm `aria-live="polite"` lên container hiển thị nội dung bước, để screen reader đọc khi đổi bước.
- Đảm bảo các nút "Tiếp"/"Bỏ qua" là `<button>`/`Button` thật (đã là thì giữ).

- [ ] **Step 5: Build**

Run: `cd frontend && npm run build`
Expected: PASS.

- [ ] **Step 6: Verify bàn phím từng modal**

Run: `npm run dev`. Cho hiện WelcomeModal (tài khoản mới hoặc reset cờ welcome), PaymentModal (mở từ Pricing), OnboardingTour.
Expected mỗi modal: focus tự vào trong khi mở; `Tab` xoay vòng trong modal không thoát ra nền; `Escape` đóng; focus trả về nút đã mở. OnboardingTour: `Escape` thoát tour.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/components/WelcomeModal.tsx frontend/src/app/components/PaymentModal.tsx frontend/src/app/components/OnboardingTour.tsx
git commit -m "feat(a11y): use Radix Dialog for modals, add keyboard control to tour

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 3: Luồng cốt lõi SV — C1–C5

**Files:**
- Modify: `UploadPage.tsx`, `AIAnalysisPage.tsx`, `QASimulatorPage.tsx`, `SessionDetailPage.tsx`, `CreateProjectPage.tsx`, `SubjectSelector.tsx`, `defense/*` (tất cả trong `frontend/src/app/components/`)

**Áp dụng nhất quán cho từng file (checklist C1–C5):**

- **C1 — clickable không phải nút:** tìm `<div>/<motion.div>/<span>` có `onClick`:
  `grep -nE "onClick" <file>` rồi xem thẻ. Nếu là `<div>` thuần click → đổi thành `<button type="button" className="... tc-focus">` (giữ class cũ, thêm `tc-focus`, thêm `text-left`/`w-full` nếu cần để không đổi layout). Nếu là `motion.div` cần animation → giữ thẻ, thêm `role="button" tabIndex={0}` + `onKeyDown`:
  ```tsx
  onKeyDown={(e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); }
  }}
  className="... tc-focus"
  ```
- **C2 — nút chỉ-icon:** mọi `<button>`/`Button` chỉ chứa icon → thêm `aria-label="<mô tả tiếng Việt>"`, đặt `aria-hidden` cho icon. Ví dụ thực tế trong `UploadPage.tsx:411-416`:
  ```tsx
  <button
    onClick={() => handleDelete(file.id)}
    aria-label={`Xóa tài liệu ${file.name}`}
    className="p-2 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-lg transition-colors tc-focus"
  >
    <X className="w-4 h-4" aria-hidden="true" />
  </button>
  ```
- **C3 — toolbar `opacity-0 group-hover`:** `grep -n "opacity-0 group-hover" <file>`. Đổi thành hiện cả khi focus và trên màn nhỏ. Ví dụ trong `UploadPage.tsx:385`:
  ```tsx
  // cũ: className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity"
  className="flex items-center gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity"
  ```
- **C4 — focus state:** mọi phần tử tương tác tự chế (kể cả thẻ upload `motion.div onClick={handleUploadClick}` ở `UploadPage.tsx:238-243`) thêm class `tc-focus` và (nếu chưa có) `role="button" tabIndex={0}` + `onKeyDown` như C1.
- **C5 — icon trang trí:** icon thuần trang trí thêm `aria-hidden="true"`; icon đứng một mình mang nghĩa trạng thái (vd `AlertCircle` "Lỗi", `CheckCircle` "Đã phân tích") — đã có text đi kèm nên chỉ cần `aria-hidden` trên icon.

- [ ] **Step 1: UploadPage.tsx** — áp C1–C5 theo checklist trên (các instance cụ thể đã trích dẫn: thẻ upload 238-243, drop zone, nút xóa 411-416, toolbar 385).
- [ ] **Step 2: AIAnalysisPage.tsx** — áp C1–C5. Đặc biệt rà tab/accordion/section điều hướng bằng click.
- [ ] **Step 3: QASimulatorPage.tsx** — áp C1–C5. Rà các lựa chọn đáp án/độ khó dạng card-click → button + `tc-focus`.
- [ ] **Step 4: SessionDetailPage.tsx** — áp C1–C5.
- [ ] **Step 5: CreateProjectPage.tsx** — áp C1–C5 (audit thấy ~2 clickable div).
- [ ] **Step 6: SubjectSelector.tsx + defense/*** — áp C1–C5.
- [ ] **Step 7: Build**

Run: `cd frontend && npm run build`
Expected: PASS.

- [ ] **Step 8: Verify bàn phím luồng cốt lõi**

Run: `npm run dev`, đăng nhập (tài khoản test), đi: Upload → chọn file/kéo thả → Phân tích → Analysis → Q&A → Session, **chỉ dùng bàn phím**.
Expected: mọi nút/thẻ tới được bằng `Tab`, kích hoạt bằng `Enter`/`Space`, focus luôn thấy được (ring), không phần tử nào bị bỏ qua.

- [ ] **Step 9: Commit**

```bash
git add frontend/src/app/components/UploadPage.tsx frontend/src/app/components/AIAnalysisPage.tsx frontend/src/app/components/QASimulatorPage.tsx frontend/src/app/components/SessionDetailPage.tsx frontend/src/app/components/CreateProjectPage.tsx frontend/src/app/components/SubjectSelector.tsx frontend/src/app/components/defense
git commit -m "feat(a11y): keyboard + ARIA pass on core student flow

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 4: Dashboard / English / Profile — C1–C5

**Files:**
- Modify: `Dashboard.tsx`, `EnglishLearningPage.tsx`, `ProfilePage.tsx`

- [ ] **Step 1: Dashboard.tsx** — áp checklist C1–C5 (Task 3). Rà 3 clickable element (audit) → button/`role`+`tabIndex`+`onKeyDown`+`tc-focus`.
- [ ] **Step 2: EnglishLearningPage.tsx** — áp C1–C5. Rà các thẻ từ vựng/level dạng card-click (audit ~9 onClick) → button + `tc-focus`; nút lật thẻ/phát âm chỉ-icon → `aria-label`.
- [ ] **Step 3: ProfilePage.tsx** — áp C1–C5. Form đổi mật khẩu: đảm bảo input có label gắn đúng (xem C8 Task 5 để biết pattern).
- [ ] **Step 4: Build** — `cd frontend && npm run build` → PASS.
- [ ] **Step 5: Verify bàn phím** — `npm run dev`: đi Dashboard → English (lật thẻ, đổi level) → Profile (sửa hồ sơ) chỉ bằng bàn phím. Expected như Task 3 Step 8.
- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/Dashboard.tsx frontend/src/app/components/EnglishLearningPage.tsx frontend/src/app/components/ProfilePage.tsx
git commit -m "feat(a11y): keyboard + ARIA pass on dashboard, english, profile

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 5: Auth / Home / Pricing + form labels (C1–C5, C8)

**Files:**
- Modify: `LoginPage.tsx`, `RegisterPage.tsx`, `ForgotPasswordPage.tsx`, `HomePage.tsx`, `PricingPage.tsx`, `Header.tsx`, `BackToTop.tsx`, `FeedbackButton.tsx`, `EmptyState.tsx`

**C8 — form labels (Login/Register/Forgot/Profile form):**
- Mỗi input phải có `<label htmlFor="x">` ↔ `<input id="x">`, hoặc input bọc trong `<label>`. Nếu đang dùng placeholder thay label → thêm `<label>` (có thể `sr-only` nếu thiết kế không muốn label nhìn thấy):
  ```tsx
  <label htmlFor="email" className="sr-only">Email</label>
  <input id="email" type="email" ... aria-invalid={!!error} aria-describedby={error ? 'email-err' : undefined} />
  {error && <p id="email-err" className="...">{error}</p>}
  ```
- Liên kết text lỗi qua `aria-describedby`, đặt `aria-invalid` khi có lỗi.

- [ ] **Step 1: LoginPage.tsx** — C8 (labels/aria-invalid/describedby) + C1–C5.
- [ ] **Step 2: RegisterPage.tsx** — C8 + C1–C5.
- [ ] **Step 3: ForgotPasswordPage.tsx** — C8 + C1–C5.
- [ ] **Step 4: HomePage.tsx** — C1–C5 (rà ~1 clickable div, CTA card-click → button/`role`).
- [ ] **Step 5: PricingPage.tsx** — C1–C5 (thẻ gói giá click → button + `tc-focus`; nút chỉ-icon → aria-label).
- [ ] **Step 6: Header.tsx / BackToTop.tsx / FeedbackButton.tsx / EmptyState.tsx** — rà C1–C5: nút menu/hamburger/scroll-top chỉ-icon → `aria-label`; thêm `tc-focus` cho phần tử tự chế.
- [ ] **Step 7: Build** — `cd frontend && npm run build` → PASS.
- [ ] **Step 8: Verify bàn phím** — `npm run dev`: Home → Login (báo lỗi sai mật khẩu, kiểm screen reader đọc lỗi) → Register → Pricing → mở PaymentModal. Chỉ bàn phím; focus thấy được; lỗi form được liên kết.
- [ ] **Step 9: Commit**

```bash
git add frontend/src/app/components/LoginPage.tsx frontend/src/app/components/RegisterPage.tsx frontend/src/app/components/ForgotPasswordPage.tsx frontend/src/app/components/HomePage.tsx frontend/src/app/components/PricingPage.tsx frontend/src/app/components/Header.tsx frontend/src/app/components/BackToTop.tsx frontend/src/app/components/FeedbackButton.tsx frontend/src/app/components/EmptyState.tsx
git commit -m "feat(a11y): keyboard + ARIA pass on auth, home, pricing, shell

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 6: Audit toàn cục axe/Lighthouse + chốt

**Files:** không sửa code trừ khi audit lòi lỗi nghiêm trọng.

- [ ] **Step 1: Chạy app**

Run: `cd frontend && npm run dev`. Đảm bảo backend chạy nếu cần đăng nhập (xem memory "Running app locally").

- [ ] **Step 2: Lighthouse a11y trên các trang chính**

Dùng chrome-devtools MCP `lighthouse_audit` (category: accessibility) hoặc skill `chrome-devtools-mcp:a11y-debugging` cho: `/` (Home), `/login`, `/dashboard`, `/upload`, `/qa`, `/english`, `/pricing`.
Expected: **0 lỗi nghiêm trọng**; điểm a11y tăng so với baseline (nếu chưa có baseline, ghi điểm hiện tại làm mốc).

- [ ] **Step 3: Sửa lỗi nghiêm trọng còn sót** (nếu có) theo đúng nhóm C1–C8, commit riêng từng nhóm màn.

- [ ] **Step 4: Build cuối** — `cd frontend && npm run build` → PASS.

- [ ] **Step 5: Commit (nếu có sửa) + tổng kết**

```bash
git add -A && git commit -m "fix(a11y): resolve remaining axe/Lighthouse findings

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```
Ghi lại điểm a11y trước/sau trong message tổng kết cho người dùng.

---

## Self-Review

**Spec coverage:**
- C1 (clickable→button) → Task 3–5 checklist C1. ✓
- C2 (aria-label icon button) → Task 3–5 checklist C2. ✓
- C3 (hover-only toolbar) → Task 3 checklist C3 (UploadPage instance). ✓
- C4 (focus state) → Task 1 (`.tc-focus`) + áp ở Task 3–5. ✓
- C5 (icon trang trí) → Task 3–5 checklist C5. ✓
- C6 (modal Radix) → Task 2. ✓
- C7 (skip-link/landmark) → Task 1; Footer/`<nav>` đã sẵn (ghi chú File Structure). ✓
- C8 (form labels) → Task 5 + Profile form ở Task 4 Step 3. ✓
- Kiểm chứng (keyboard walkthrough, axe, build) → mỗi task có Step verify + Task 6. ✓

**Placeholder scan:** Các chỗ `<...>`/`{/* ... */}` là chỉ dẫn "dùng giá trị thật từ file" cho code đọc-rồi-mới-sửa (sweep tại chỗ), kèm lệnh `grep` cụ thể để định vị — không phải TODO bỏ ngỏ. Mỗi pattern sửa đều có code mẫu thật (trích từ `UploadPage`/`FeedbackButton`).

**Type consistency:** `.tc-focus` (Task 1) dùng nhất quán Task 3–5; pattern `onKeyDown` Enter/Space giống nhau mọi nơi; pattern Dialog đồng nhất Task 2.
