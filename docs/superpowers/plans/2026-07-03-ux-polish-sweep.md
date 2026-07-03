# UX Polish Sweep Implementation Plan (Phase 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng trải nghiệm mọi trang hiện có lên chuẩn UX đã thiết lập ở Dashboard mới (skeleton/empty/error/mobile/CTA bước tiếp theo), gom fast-follow từ final review Giai đoạn 1, và cập nhật onboarding.

**Architecture:** Bước 1 gom fast-follow nhỏ trên Dashboard/backend. Bước 2 trích 2 component dùng chung (`ErrorState`, `Skeleton`) từ pattern Dashboard. Sau đó mỗi trang là MỘT task audit-rồi-sửa theo checklist cố định (trong Global Constraints) + các hạng mục bắt buộc riêng của trang; cuối cùng cập nhật OnboardingTour và verify sweep tổng.

**Tech Stack:** React + Vite (không test runner FE — verify bằng tsc/build/screenshot chrome-devtools), Express/Mongoose backend, motion/react, lucide-react.

**Spec:** `docs/superpowers/specs/2026-07-03-dashboard-progress-hub-ux-polish-design.md` mục 5 (+ fast-follow từ final review Giai đoạn 1, đã ghi trong `.superpowers/sdd/progress.md`).

## Global Constraints

- UI copy tiếng Việt; focus ring qua class `tc-focus` (outline, KHÔNG box-shadow); responsive dùng `fluid()/fz/sp/usePhone` từ `@/app/lib/responsive`; lưới chống tràn `repeat(auto-fit, minmax(min(100%, Npx), 1fr))`; không thêm dependency mới.
- **Surgical:** mỗi trang chỉ sửa các vi phạm checklist + hạng mục bắt buộc của task đó. KHÔNG refactor cấu trúc, KHÔNG đổi style code xung quanh, KHÔNG "tiện tay". Diff tối thiểu.
- Component dùng chung sau Task 2: `EmptyState` (đã có, `@/app/components/EmptyState`, props `{icon, title, description, actionLabel?, onAction?, secondaryLabel?, onSecondary?, gradient?, compact?}`), `ErrorState` và `Skeleton` (Task 2 tạo, signature ở Interfaces của Task 2).
- Verify mỗi task FE: `cd frontend; npx tsc --noEmit; npx vite build` pass (KHÔNG stage `frontend/dist/`), screenshot chrome-devtools desktop ~1280 + emulate 375px lưu vào `.superpowers/sdd/phase2-<page>-{desktop,mobile}.png`, console không lỗi mới. Login test: `phuc.test@thesiscore.vn` / `Test1234`; backend cần MongoDB 27017 + port 5173 phải trống (CORS chỉ cho 5173); nodemon KHÔNG hot-reload (kill ts-node cũ trước khi test backend mới).
- GitNexus: `gitnexus_impact` trước khi sửa symbol có sẵn (lưu ý: indexer không bắt được page component lazy + `const X = asyncHandler(...)` — khi tool không resolve được, xác nhận caller bằng grep và ghi vào report); `gitnexus_detect_changes({scope:"all", repo:"Student Project Defense Website"})` trước MỖI commit. Commit message kết thúc bằng 2 trailer: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` + `Claude-Session: https://claude.ai/code/session_01RT2jvosMwihqEfiCLF3LYD`.
- KHÔNG stage `AGENTS.md`/`CLAUDE.md`/`.superpowers/`/`frontend/dist/` (thay đổi tự động, không thuộc task).

### CHECKLIST TRANG (áp cho mọi task audit trang — mỗi mục là PASS/FAIL, FAIL thì sửa theo remedy)

| # | Kiểm tra | Cách kiểm | Remedy khi FAIL |
|---|---|---|---|
| C1 | Không tràn ngang ở 375px | Screenshot 375; `document.documentElement.scrollWidth <= 375` qua evaluate | Lưới → `minmax(min(100%, Npx), 1fr)`; phần tử width cố định → `maxWidth: '100%'`; bảng/khối rộng → bọc `<div style={{ overflowX: 'auto' }}>…</div>` |
| C2 | Touch target ≥ 44px cho nút chính trên mobile | Đo trong screenshot/snapshot | Thêm `minHeight: 44` hoặc padding tương đương (chỉ nút hành động, không áp cho link chữ nhỏ phụ) |
| C3 | Đang tải → skeleton theo khối, không spinner toàn trang, không nháy số 0/empty sai | Throttle network hoặc đọc code path loading | Thay bằng `<Skeleton height={N} />` (Task 2) theo khối |
| C4 | Rỗng → EmptyState có mô tả + CTA hành động | Đọc code path data rỗng | Dùng `EmptyState` sẵn có với `actionLabel`/`onAction` trỏ tới hành động khởi đầu hợp lý của trang |
| C5 | Lỗi fetch → thông báo rõ + nút thử lại, không nuốt lỗi thành empty | Đọc catch path của mọi fetch trong trang | Dùng `<ErrorState onRetry={reload} />` (Task 2); lỗi hành động (submit) → `toast.error` với message từ backend |
| C6 | Nút async chống double-submit + phản hồi tức thì | Đọc handler các nút gọi API | `disabled` khi in-flight + label/spinner đang xử lý (pattern nút "Phân tích sâu bằng AI" ở InsightsPanel) |
| C7 | Sau khi hoàn thành hành động chính có CTA bước-tiếp-theo | Đọc màn kết quả/summary | Thêm nút điều hướng theo mục "hạng mục bắt buộc" của task; nếu task không liệt kê thì KHÔNG bịa thêm |
| C8 | Console sạch (không error/warning mới do trang này) | list_console_messages sau khi thao tác | Sửa nguyên nhân, không suppress |

Quy tắc báo cáo audit: report của task PHẢI có bảng C1→C8 với PASS/FAIL-đã-sửa/FAIL-ngoài-scope(+lý do) cho từng mục. Không được ghi "OK" chung chung.

---

### Task 1: Fast-follow batch trên Dashboard + model

**Files:**
- Modify: `frontend/src/app/components/Dashboard.tsx`
- Modify: `backend/src/models/ProgressInsight.ts`

**Interfaces:**
- Consumes: Dashboard.tsx hiện có `loadProgress(r)`, `loadHistory(filter, offset, append)` (với `histLoading`/`histError`), state `range`, `histFilter`, `histItems`.
- Produces: không có interface mới cho task sau.

- [ ] **Step 1: Stale-response guard cho progress + history**

Trong `Dashboard.tsx`, thêm 2 ref đếm request (trên các loader):

```ts
  const progressReqId = useRef(0);
  const histReqId = useRef(0);
```
(`useRef` đã được import sẵn? — kiểm tra dòng import react đầu file; nếu chỉ có `useEffect, useState` thì thêm `useRef`.)

Sửa `loadProgress`:

```ts
  const loadProgress = (r: '30d' | '90d' | 'all') => {
    const reqId = ++progressReqId.current;
    setProgressError(false);
    dashboardAPI
      .getProgress(r)
      .then((data) => { if (reqId === progressReqId.current) setProgress(data); })
      .catch(() => { if (reqId === progressReqId.current) setProgressError(true); });
  };
```

Sửa `loadHistory` — guard mọi setState sau await bằng `reqId === histReqId.current` (tăng `++histReqId.current` ở đầu hàm cho CẢ append lẫn non-append; giữ nguyên logic histLoading/histError/append hiện có).

- [ ] **Step 2: Toast khi "Xem thêm" (append) fail + dedupe refId**

Trong `loadHistory`, nhánh catch khi `append === true`: thêm `toast.error('Không tải thêm được lịch sử. Thử lại sau.');` (toast đã import sẵn từ Task 8 cũ). Nhánh append thành công: dedupe

```ts
        setHistItems((prev) => {
          if (!append) return r.items;
          const seen = new Set(prev.map((p) => p.refId));
          return [...prev, ...r.items.filter((i) => !seen.has(i.refId))];
        });
```

- [ ] **Step 3: Bỏ index thừa trên ProgressInsight**

`backend/src/models/ProgressInsight.ts`: `userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true }` → bỏ `index: true` (unique đã tạo index; Mongoose warn duplicate index lúc boot).

- [ ] **Step 4: Verify**

```powershell
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit; npx vite build
cd "C:\Student Project Defense Website\backend"; npx tsc --noEmit; npm test -- --unit
```
Expected: tất cả pass (backend 29/29). Khởi động backend mới (kill ts-node cũ) → log boot KHÔNG còn warning "Duplicate schema index" cho ProgressInsight.

- [ ] **Step 5: detect_changes + commit**

```bash
git add frontend/src/app/components/Dashboard.tsx backend/src/models/ProgressInsight.ts
git commit -m "fix(dashboard): stale-response guard, append toast+dedupe, drop duplicate index"
```

---

### Task 2: Component dùng chung `ErrorState` + `Skeleton`

**Files:**
- Create: `frontend/src/app/components/ErrorState.tsx`
- Create: `frontend/src/app/components/Skeleton.tsx`
- Modify: `frontend/src/app/components/Dashboard.tsx` (thay `TCCardErrorBlock` nội bộ + các div pulse bằng 2 component mới)

**Interfaces:**
- Produces (mọi task trang dùng):
  - `ErrorState({ onRetry, message = 'Không tải được khối này.', minHeight = 260 }: { onRetry: () => void; message?: string; minHeight?: number })`
  - `Skeleton({ height, borderRadius = 16, style }: { height: number; borderRadius?: number; style?: React.CSSProperties })`

- [ ] **Step 1: Tạo `ErrorState.tsx`** (nội dung = `TCCardErrorBlock` hiện tại của Dashboard, tham số hóa message/minHeight)

```tsx
// Khối lỗi-có-thử-lại dùng chung cho mọi block dữ liệu (pattern từ Dashboard progress hub).
export function ErrorState({
  onRetry,
  message = 'Không tải được khối này.',
  minHeight = 260,
}: {
  onRetry: () => void;
  message?: string;
  minHeight?: number;
}) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight, borderRadius: 16, border: '1px solid var(--tc-border-soft)', background: '#fff', padding: 24, textAlign: 'center' }}>
      <div>
        <p style={{ margin: '0 0 12px', color: 'var(--tc-text-3)', fontSize: 14 }}>{message}</p>
        <button onClick={onRetry} className="tc-focus" style={{ padding: '9px 18px', borderRadius: 10, border: '1px solid var(--tc-border-soft)', background: '#fff', fontWeight: 700, fontSize: 13, color: '#1D4ED8', cursor: 'pointer', fontFamily: 'inherit' }}>
          Thử lại
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Tạo `Skeleton.tsx`**

```tsx
// Skeleton khối dùng chung — thay cho spinner toàn trang / nháy số 0 khi đang tải.
export function Skeleton({
  height,
  borderRadius = 16,
  style,
}: {
  height: number;
  borderRadius?: number;
  style?: React.CSSProperties;
}) {
  return <div className="animate-pulse" style={{ height, borderRadius, background: '#F3F4F6', ...style }} aria-hidden="true" />;
}
```

- [ ] **Step 3: Refactor Dashboard dùng 2 component mới**

Chạy `gitnexus_impact({target: "Dashboard", direction: "upstream"})` (kỳ vọng caller duy nhất ManualPageRenderer; tool có thể không resolve — grep xác nhận). Trong `Dashboard.tsx`: xóa hàm `TCCardErrorBlock` nội bộ, import `{ ErrorState } from '@/app/components/ErrorState'` + `{ Skeleton } from '@/app/components/Skeleton'`, thay mọi chỗ dùng `TCCardErrorBlock` → `ErrorState` (giữ nguyên props onRetry) và mọi div `className="animate-pulse"` inline → `<Skeleton height={92|340|...} />` với đúng height/borderRadius đang dùng (đọc từng chỗ, giữ nguyên số).

- [ ] **Step 4: Verify + commit**

```powershell
cd "C:\Student Project Defense Website\frontend"; npx tsc --noEmit; npx vite build
```
Chạy app, mở Dashboard: skeleton + error block hiển thị như trước (tắt backend để thấy ErrorState). detect_changes rồi:

```bash
git add frontend/src/app/components/ErrorState.tsx frontend/src/app/components/Skeleton.tsx frontend/src/app/components/Dashboard.tsx
git commit -m "refactor(ui): shared ErrorState + Skeleton components from Dashboard patterns"
```

---

### Task 3: Polish UploadPage

**Files:**
- Modify: `frontend/src/app/components/UploadPage.tsx` (~566 dòng)

**Interfaces:**
- Consumes: `ErrorState`, `Skeleton`, `EmptyState` (Task 2 / sẵn có); localStorage key `analysisDocumentId` (sẵn có).

- [ ] **Step 1: Screenshot hiện trạng** — login, vào `/upload` (có session chứa tài liệu), chụp desktop + 375px vào `.superpowers/sdd/phase2-upload-*.png`.
- [ ] **Step 2: Audit theo CHECKLIST TRANG (C1→C8)** — ghi bảng kết quả vào report. Trang này đã có phase-aware upload/analysis states (commit c1cefcc6) — audit chứ không làm lại.
- [ ] **Step 3: Sửa mọi mục FAIL theo remedy.** Hạng mục bắt buộc riêng: (a) C7 — sau khi một tài liệu phân tích XONG, nút/hàng dẫn sang Analysis phải set `localStorage.setItem('analysisDocumentId', <docId>)` trước `onNavigate('analysis')` để mở đúng tài liệu (kiểm tra dòng ~515 và ~556 — nếu đã set đúng thì PASS, ghi nhận); (b) C6 — nút "Phân tích" không double-submit (đã có theo spec cũ — xác nhận).
- [ ] **Step 4: Verify** — tsc + build; re-screenshot 2 cỡ; console sạch; kiểm tra thủ công upload→phân tích→sang Analysis đúng tài liệu.
- [ ] **Step 5: detect_changes + commit** — `git add frontend/src/app/components/UploadPage.tsx` + `git commit -m "polish(upload): checklist C1-C8 fixes"` (liệt kê mục đã sửa trong body).

---

### Task 4: Polish AIAnalysisPage

**Files:**
- Modify: `frontend/src/app/components/AIAnalysisPage.tsx` (~1030 dòng)

**Interfaces:**
- Consumes: `ErrorState`/`Skeleton`/`EmptyState`; localStorage key `qaPreselectDocumentId` (QASimulatorPage đã đọc key này ở mount — dòng ~257).

- [ ] **Step 1: Screenshot hiện trạng** (`/analysis` với tài liệu đã phân tích; đủ các tab) → `.superpowers/sdd/phase2-analysis-*.png`.
- [ ] **Step 2: Audit CHECKLIST C1→C8** — chú ý C1: các bảng metric/tab performance trên 375px; C5: catch path của fetch analysis.
- [ ] **Step 3: Sửa FAIL + hạng mục bắt buộc:** các nút "Luyện Q&A" (dòng ~419, ~433, ~1022) hiện chỉ `onNavigate('qa')` — đổi thành preselect đúng tài liệu đang xem:

```tsx
  const goPracticeQA = () => {
    if (documentId) localStorage.setItem('qaPreselectDocumentId', documentId);
    onNavigate('qa');
  };
```
(`documentId` = id tài liệu đang hiển thị — trang đọc `analysisDocumentId`/state sẵn có; tìm biến thực tế trong component và dùng đúng tên.) Thay cả 3 call site bằng `goPracticeQA`.
- [ ] **Step 4: Verify** — tsc + build; re-screenshot; thao tác thật: từ Analysis bấm "Luyện Q&A" → QASimulator mở với đúng tài liệu được chọn sẵn.
- [ ] **Step 5: detect_changes + commit** — `polish(analysis): checklist fixes + QA CTA preselects document`.

---

### Task 5: Polish QASimulatorPage

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx` (~1120 dòng)

**Interfaces:**
- Consumes: `ErrorState`/`Skeleton`/`EmptyState`; PageType `'defense'`.

- [ ] **Step 1: Screenshot hiện trạng** (màn setup + màn trong phiên + màn tổng kết nếu tạo được) → `.superpowers/sdd/phase2-qa-*.png`.
- [ ] **Step 2: Audit CHECKLIST C1→C8** — chú ý C6 nút submit answer, C5 catch của generate/submit, C1 khối câu hỏi dài trên 375px.
- [ ] **Step 3: Sửa FAIL + hạng mục bắt buộc:** màn tổng kết sau khi hoàn thành phiên (khu vực dòng ~888 có nút về Dashboard) thêm CTA thứ hai:

```tsx
  <Button variant="outline" onClick={() => onNavigate('defense')} className="flex items-center gap-2">
    Thử Mock Defense bằng giọng nói →
  </Button>
```
(khớp import/pattern `Button` sẵn dùng tại chỗ đó; đặt cạnh nút Dashboard hiện có.)
- [ ] **Step 4: Verify** — tsc + build; re-screenshot; hoàn thành 1 phiên Q&A ngắn (hoặc mở lại phiên đã xong từ Lịch sử) → thấy CTA mới, bấm → sang trang Defense.
- [ ] **Step 5: detect_changes + commit** — `polish(qa): checklist fixes + Mock Defense next-step CTA`.

---

### Task 6: Polish Mock Defense (Setup/Room/Report)

**Files:**
- Modify: `frontend/src/app/components/defense/DefenseSetup.tsx`, `DefenseRoom.tsx`, `DefenseReport.tsx` (chỉ file có FAIL)

**Interfaces:**
- Consumes: `ErrorState`/`Skeleton`; DefenseReport đã có nút `onNavigate('dashboard')` (dòng ~60, ~205).

- [ ] **Step 1: Screenshot hiện trạng** (setup + report của phiên cũ qua lịch sử; Room chỉ audit code — không cần chạy phiên nói thật) → `.superpowers/sdd/phase2-defense-*.png`.
- [ ] **Step 2: Audit CHECKLIST C1→C8 cho 3 màn** — chú ý C1/C2 trên 375px (Room là màn toàn trang), C5 catch path của report fetch.
- [ ] **Step 3: Sửa FAIL.** Hạng mục bắt buộc: C7 của DefenseReport — nút "Về Dashboard" đã có, đổi label thành "Xem tiến bộ trên Dashboard" ở nút cuối report (dòng ~205) để khớp thông điệp progress hub (chỉ label, không đổi hành vi).
- [ ] **Step 4: Verify** — tsc + build; re-screenshot; mở lại 1 report cũ từ lịch sử Dashboard (deep-link) xác nhận vẫn hoạt động.
- [ ] **Step 5: detect_changes + commit** — `polish(defense): checklist fixes across setup/room/report`.

---

### Task 7: Polish EnglishLearningPage

**Files:**
- Modify: `frontend/src/app/components/EnglishLearningPage.tsx` (~1031 dòng)

- [ ] **Step 1: Screenshot hiện trạng** (tab từ vựng + mẫu câu + khu speaking) → `.superpowers/sdd/phase2-english-*.png`.
- [ ] **Step 2: Audit CHECKLIST C1→C8** — chú ý C1: lưới thẻ từ vựng + 3 select đầu trang (`lg:min-w-[760px]` — kiểm tra 375px), C5 catch của generate từ tài liệu + speaking/start, C6 nút bắt đầu luyện nói (tốn 3 credit — phải disabled khi in-flight).
- [ ] **Step 3: Sửa mọi FAIL theo remedy.** Không có hạng mục bắt buộc riêng (CTA sau speaking đã qua DefenseReport ở Task 6).
- [ ] **Step 4: Verify** — tsc + build; re-screenshot; console sạch.
- [ ] **Step 5: detect_changes + commit** — `polish(english): checklist C1-C8 fixes`.

---

### Task 8: Polish CreateProjectPage + SessionDetailPage

**Files:**
- Modify: `frontend/src/app/components/CreateProjectPage.tsx` (~448 dòng), `frontend/src/app/components/SessionDetailPage.tsx` (~536 dòng)

- [ ] **Step 1: Screenshot hiện trạng** cả 2 trang → `.superpowers/sdd/phase2-create-*.png`, `phase2-session-*.png`.
- [ ] **Step 2: Audit CHECKLIST C1→C8 từng trang** — chú ý C4 SessionDetail khi session chưa có tài liệu (EmptyState phải có CTA sang Upload), C6 nút tạo session.
- [ ] **Step 3: Sửa FAIL.** Hạng mục bắt buộc: C7 CreateProjectPage — sau tạo session thành công điều hướng thẳng (hoặc CTA rõ) sang Upload của session vừa tạo (kiểm hành vi hiện tại trước; nếu đã điều hướng đúng → PASS, ghi nhận).
- [ ] **Step 4: Verify** — tsc + build; re-screenshot; tạo 1 session thử rồi xóa (qua UI) để không rác dữ liệu.
- [ ] **Step 5: detect_changes + commit** — `polish(session): checklist fixes for create + detail pages`.

---

### Task 9: Polish ProfilePage + PricingPage

**Files:**
- Modify: `frontend/src/app/components/ProfilePage.tsx` (~641 dòng), `frontend/src/app/components/PricingPage.tsx` (~868 dòng)

- [ ] **Step 1: Screenshot hiện trạng** → `.superpowers/sdd/phase2-profile-*.png`, `phase2-pricing-*.png`.
- [ ] **Step 2: Audit CHECKLIST C1→C8** — chú ý Profile C6 (đổi mật khẩu/avatar upload chống double-submit, lỗi rõ ràng), Pricing C1 (bảng usageRows + bảng gói trên 375px cuộn trong khung riêng nếu tràn), C8.
- [ ] **Step 3: Sửa FAIL.** Không hạng mục bắt buộc riêng.
- [ ] **Step 4: Verify** — tsc + build; re-screenshot cả 2 trang 2 cỡ.
- [ ] **Step 5: detect_changes + commit** — `polish(profile+pricing): checklist C1-C8 fixes`.

---

### Task 10: Cập nhật OnboardingTour cho Dashboard mới

**Files:**
- Modify: `frontend/src/app/components/OnboardingTour.tsx` (mảng `STEPS`, dòng 16-41)
- Modify: `frontend/src/app/components/Dashboard.tsx` (thêm 1 anchor `data-tour`)

**Interfaces:**
- Consumes: Dashboard JSX — Reveal grid chứa InsightsPanel + PracticeHistoryList (Task 8 Giai đoạn 1).

- [ ] **Step 1: Thêm anchor** — trên `Reveal` grid chứa InsightsPanel/PracticeHistoryList trong Dashboard.tsx, thêm `data-tour="insights-history"`.
- [ ] **Step 2: Cập nhật STEPS** — sửa 2 mô tả cũ + chèn 1 step mới sau step "progress-section":

```ts
  {
    target: '[data-tour="quick-actions"]',
    title: 'Quy trình luyện tập',
    description: 'Upload tài liệu → AI phân tích → Luyện Q&A → Mock Defense bằng giọng nói → Tiếng Anh. Bắt đầu bằng cách tải bài thuyết trình lên!',
    icon: Zap,
  },
  {
    target: '[data-tour="progress-section"]',
    title: 'Tiến bộ của bạn',
    description: 'Biểu đồ gộp điểm từ mọi hoạt động: Phân tích, Q&A, Defense, Speaking. Lọc theo nguồn hoặc khoảng thời gian để thấy xu hướng.',
    icon: TrendingUp,
  },
  {
    target: '[data-tour="insights-history"]',
    title: 'Gợi ý & lịch sử',
    description: 'AI chỉ ra điểm yếu lặp lại và gợi ý bước luyện tiếp theo. Bấm vào một mục lịch sử để mở lại đúng báo cáo cũ.',
    icon: Sparkles,
  },
```
(thêm `Sparkles` vào import lucide-react của file; giữ nguyên step đầu và step nav-bar. LƯU Ý: khối insights-history chỉ render khi user có session — kiểm tra hành vi tour khi target không tồn tại (user mới): đọc logic đo `rect` của TourOverlay; nếu target thiếu làm tour kẹt thì skip step đó khi `document.querySelector` trả null — mirror cách file xử lý hiện tại nếu đã có, còn không thì thêm filter STEPS theo `querySelector` trước khi chạy tour.)
- [ ] **Step 3: Verify** — tsc + build; xóa localStorage onboarding key của user test (tìm key trong `OnboardingContext.tsx`) rồi reload Dashboard → tour chạy đủ step mới, không kẹt; test cả user mới (0 session — step insights-history bị bỏ qua êm).
- [ ] **Step 4: detect_changes + commit** — `feat(onboarding): tour covers progress hub (unified chart, insights, history)`.

---

### Task 11: Verification sweep tổng + cập nhật index

**Files:** không sửa code (chỉ sửa nếu phát hiện lỗi hồi quy — mỗi lỗi 1 commit riêng, mô tả rõ).

- [ ] **Step 1:** `cd frontend; npx tsc --noEmit; npx vite build` + `cd backend; npx tsc --noEmit; npm test -- --unit` — tất cả pass (29/29).
- [ ] **Step 2:** Chạy app đầy đủ, đi trọn user journey chính: login → Dashboard → Upload → Analysis → "Luyện Q&A" (preselect đúng) → hoàn thành/mở lại phiên → CTA Mock Defense → mở report cũ → về Dashboard xem lịch sử. Console sạch toàn trình.
- [ ] **Step 3:** So screenshot before/after từng trang (đã lưu trong `.superpowers/sdd/phase2-*`), xác nhận không vỡ layout desktop.
- [ ] **Step 4:** `gitnexus_detect_changes({scope: "compare", base_ref: "main"})` nếu làm trên nhánh — xác nhận scope = các file trang + 2 component + OnboardingTour + ProgressInsight, không lạc file khác. Chạy `npx gitnexus analyze --embeddings`.
- [ ] **Step 5:** Ghi tổng kết audit (bảng C1-C8 × 8 trang, đã sửa gì) vào `.superpowers/sdd/phase2-summary.md`.

---

## Self-Review đã chạy (kết quả)

1. **Spec coverage (mục 5 spec):** Bước 0 component dùng chung → Task 2 (EmptyState đã tồn tại từ trước — dùng lại, không tạo mới); checklist 4 mảng (mobile/states/next-step/tốc độ) → bảng CHECKLIST C1-C8 áp cho Task 3-9 đúng thứ tự ưu tiên spec (Upload → Analysis → Q&A → Defense → English → Session/Create → Profile → Pricing); onboarding → Task 10; fast-follow final review G1 → Task 1. "Tốc độ" của spec ánh xạ vào C6 (phản hồi tức thì) + C8 (console/perf lỗi) — đo lường perf sâu (profiling) KHÔNG thuộc plan này, đúng tinh thần spec ("phản hồi tức thì khi bấm").
2. **Placeholder scan:** các task trang là audit-driven có chủ đích — mỗi bước có lệnh, tiêu chí PASS/FAIL và remedy code cụ thể trong bảng dùng chung; hạng mục bắt buộc riêng đều có code thật. Không còn TBD.
3. **Type consistency:** `ErrorState`/`Skeleton` signature khai ở Task 2 và được các task sau dùng đúng tên; localStorage keys (`analysisDocumentId`, `qaPreselectDocumentId`) là key có thật đã xác minh trong code.
4. **Điểm chờ quyết định sản phẩm (KHÔNG thuộc plan, cần user):** user chỉ luyện Speaking (0 practice session) hiện bị EmptyState che progress hub trên Dashboard — cần quyết riêng.
