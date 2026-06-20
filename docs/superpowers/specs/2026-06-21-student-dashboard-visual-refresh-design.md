# Student Dashboard — Visual Refresh — Design Spec

**Date:** 2026-06-21
**Project:** ThesisCore — Student Project Defense Website
**Branch:** master (triển khai trên feature branch riêng)
**Scope:** Frontend-only. Không thay đổi backend, không thay đổi API.

---

## 1. Overview

Làm mới giao diện **dashboard sinh viên** (`frontend/src/app/components/Dashboard.tsx` — trang sau khi đăng nhập) để **trực quan hơn và dễ nhìn ở cái nhìn đầu tiên**, trong cùng ngôn ngữ thiết kế xanh→tím (ThesisCore) hiện có.

**Vấn đề hiện tại:**
- Dashboard hầu như không có biểu đồ thật. "Lịch sử" trong `SkillCard` là giả — `hist = [now]`, chỉ render đúng 1 cột "Nay".
- Delta "so với buổi trước" luôn = 0 vì `prev = now`.
- `getStats()` trả về nhiều số (best score, documents, vocab, qaCount…) nhưng dashboard chỉ dùng mỗi `streak`.
- Bố cục thiên về chữ, thiếu điểm liếc-nhìn-nhanh (KPI) và thiếu cảm giác "bảng điều khiển".

**Quyết định hướng đi (đã chốt với user):**
- Bố cục **"Tổng quan trước"**: hero gọn → dải stat tiles → hàng 2 cột (biểu đồ tiến bộ + snapshot 2 kỹ năng) → danh sách buổi luyện.
- Mức độ thay đổi: **làm mới rõ rệt nhưng vẫn cùng ngôn ngữ thiết kế** (giữ tông xanh→tím, các primitive sẵn có).
- **Không cần gọi thêm API**: xu hướng theo thời gian được suy ra trực tiếp từ mảng `sessions` đã load.

---

## 2. Nguồn dữ liệu (không đổi backend)

### 2.1 `sessionAPI.list()` → `sessions: Session[]`
Mỗi phần tử (đã xác nhận trong `session.controller.ts`):
```
{ _id, type, title, createdAt, updatedAt,
  fileCount, present, rebuttal, hasQAPractice, overall, verdict }
```
- `present`, `rebuttal`, `overall`: thang 0–10. `present = 0` nghĩa chưa phân tích slide; `hasQAPractice = false` → `rebuttal = 0` (chưa luyện Q&A).
- Mảng trả về sort theo `updatedAt` desc. **Cho biểu đồ phải sort lại theo `createdAt` asc.**

### 2.2 `dashboardAPI.getStats()` → `stats`
```
{ documents, avgScore, bestScore, analysisBestScore, analysisAvgScore,
  qaBestScore, qaAvgScore, qaCount, qaGeneratedCount,
  vocabCount, totalVocab, streak }
```

### 2.3 Dữ liệu suy ra trong component (helpers thuần)
- `trend`: `sessions` lọc theo `createdAt` asc → `[{ idx, date, overall, present, rebuttal, hasQAPractice }]`. Dùng cho `ProgressChart`.
- `skillSeries(skillId)`: chuỗi điểm của 1 kỹ năng qua các buổi *có điểm kỹ năng đó* (present > 0, hoặc `hasQAPractice` với rebuttal) → cho sparkline + delta.
- `delta(skillId)`: điểm buổi mới nhất − buổi liền trước (trong `skillSeries`). Thay cho delta giả hiện tại.
- `now(skillId)`: điểm mới nhất (không phải trung bình) cho ScoreRing snapshot.

---

## 3. Bố cục (trên → dưới)

### 3.1 Hero (gọn lại)
- Giữ nền gradient (`--tc-gradient-hero`) + bo góc, nhưng **giảm padding/chiều cao**.
- Nội dung: lời chào "Xin chào, {firstName} 👋" + subline ("… {n} buổi luyện tập") + nút **"Buổi luyện mới"** (giữ `onNavigate('create')`).
- **Bỏ chip streak khỏi hero** (chuyển vào stat tile để tránh lặp).
- Giữ `data-tour="welcome-banner"` cho onboarding.

### 3.2 Dải stat tiles
- Grid `repeat(auto-fit, minmax(min(100%, 150px), 1fr))` → 5 ô desktop, tự xuống 2/1 ô trên mobile.
- 5 ô (icon trong chip màu mềm + số lớn đếm động + nhãn):

| Ô | Giá trị | Icon | Accent (mềm, trong ngôn ngữ thiết kế) |
|---|---------|------|----------------------------------------|
| Điểm cao nhất | `stats.bestScore` /10 | award/trophy | hổ phách/vàng |
| Buổi đã luyện | `sessions.length` | calendar/layers | xanh dương |
| Tài liệu | `stats.documents` | file | chàm/indigo |
| Từ vựng | `stats.vocabCount` /`totalVocab` | sparkles/book | teal/lục |
| Chuỗi ngày | `stats.streak` 🔥 | flame | cam |

- Component mới `StatTile` (trong `thesiscore/`). Dùng `TCCard` để đồng bộ. `useCountUp` cho số.

### 3.3 Hàng 2 cột — Insight row
Grid `minmax(min(100%, 520px), 1.4fr) / minmax(min(100%, 280px), 1fr)`; xuống dòng (stack) trên mobile.

**Trái (rộng) — "Tiến bộ theo buổi" (`ProgressChart`):**
- Biểu đồ **area** bằng **recharts** (đã là dependency qua `ui/chart.tsx`), `ResponsiveContainer`.
- Đường chính **Tổng hợp** (`overall`) tô gradient xanh→tím; 2 đường mảnh **Thuyết trình** (`present`, xanh) và **Phản biện** (`rebuttal`, tím). Legend nhỏ. Tooltip hiện ngày + 3 điểm.
- Trục Y 0–10; trục X theo thứ tự buổi (nhãn ngắn hoặc ngày).
- **Chân card**: thanh tiến độ gọn "Điểm tổng hợp {overallNow}/10 · mục tiêu 9.0" — **gộp strip "Tiến trình luyện tập chung" cũ vào đây** (bỏ strip riêng để giảm rối).
- Low-data: 1 buổi → 1 marker + caption "Luyện thêm để thấy đường xu hướng".

**Phải (hẹp) — "2 kỹ năng của bạn" (snapshot gọn):**
- Card chứa 2 dòng kỹ năng. Mỗi dòng: `ScoreRing` nhỏ (~56–64) + tên kỹ năng + điểm hiện tại /10 + **chip delta thật** (xanh nếu ≥0, đỏ nếu <0) + **sparkline thật** (`Sparkline`) của kỹ năng đó qua các buổi.
- Giữ accent từng kỹ năng (present xanh, rebuttal tím) từ `SKILLS`.
- `rebuttal` chưa có dữ liệu (`hasQAPractice` toàn false) → hiện "Chưa đánh giá · luyện Q&A", không vẽ delta/sparkline rỗng.

### 3.4 Danh sách buổi luyện ("Buổi luyện tập của bạn")
- Giữ header + link "Tạo buổi mới" + grid `repeat(auto-fit, minmax(min(100%, 300px), 1fr))`.
- Nâng cấp **card mỗi buổi** (giữ `data-tour="quick-actions"` ở header):
  - **Viền trái + pill verdict đổi màu theo band**: Xuất sắc=lục, Khá=xanh dương, TB=hổ phách, Cần cải thiện=đỏ (helper `verdictColor` mới trong `tokens.ts`).
  - **Thanh điểm 0–10** (màu theo band) để liếc-so-sánh nhanh giữa các card.
  - **Ngày tạo** dạng "x ngày trước" (từ `createdAt`).
  - Giữ tiêu đề + type chip + `fileCount` + 2 `SkillMini` + hint "Phản biện = 0 · luyện Q&A".
  - Hover lift (qua `TCCard hover`).

### 3.5 Trạng thái
- **0 buổi** (`sessions.length === 0`): giữ hành vi hiện tại — hero + `EmptyState`. Không render tiles/chart/list.
- **1 buổi**: render đầy đủ; chart hiện 1 điểm + caption; sparkline/delta xử lý an toàn (delta = 0, không crash).
- **loading**: giữ skeleton hiện có cho list; tiles/chart hiện skeleton nhẹ.

---

## 4. Components & files

| File | Thay đổi |
|------|----------|
| `frontend/src/app/components/Dashboard.tsx` | Viết lại bố cục theo §3; thêm helpers suy ra `trend`/`skillSeries`/`delta`. |
| `frontend/src/app/components/thesiscore/StatTile.tsx` (mới) | Ô KPI. |
| `frontend/src/app/components/thesiscore/ProgressChart.tsx` (mới) | Area chart recharts (overall + 2 kỹ năng) + chân thanh mục tiêu. |
| `frontend/src/app/components/thesiscore/Sparkline.tsx` (mới) | Sparkline nhỏ (SVG hoặc recharts) cho dòng kỹ năng & có thể tái dùng. |
| `frontend/src/app/components/thesiscore/skillCards.tsx` | Thêm component snapshot gọn (dòng ScoreRing + delta + sparkline). **Giữ nguyên** `SkillCard`/`SkillMini` cũ. |
| `frontend/src/app/components/thesiscore/tokens.ts` | Thêm `verdictColor(score)` (band → màu) + bảng accent cho tiles. Chỉ bổ sung, không sửa cái có sẵn. |
| Session card | Nâng cấp inline trong `Dashboard.tsx` (hoặc tách `SessionCard` nếu gọn hơn). |

- **Không** đổi `services/api.ts`, không đổi backend, không đổi `App.tsx` routing.

---

## 5. Ràng buộc kỹ thuật

- **Responsive**: dùng helpers sẵn có `fluid/fz/sp/usePhone` (`lib/responsive`) + grid `minmax(min(100%, Npx), 1fr)` để không tràn trên điện thoại (theo memory responsive-fluid-helpers).
- **Focus ring**: nếu thêm phần tử focus-được, dùng CSS `outline`, không dùng `box-shadow` (theo memory focus-ring-use-outline).
- **Motion**: giữ `Reveal` (stagger/fadeUp) cho từng section + `useCountUp` cho số. Chart animate mặc định của recharts. Tôn trọng `prefers-reduced-motion` qua lớp motion sẵn có.
- **recharts**: đã có (qua `ui/chart.tsx`). Chỉ import thành phần cần (`AreaChart`, `Area`, `Line`/`ComposedChart`, `XAxis`, `YAxis`, `Tooltip`, `ResponsiveContainer`).
- **GitNexus (theo CLAUDE.md)**: chạy `gitnexus_impact({target, direction:"upstream"})` trước khi sửa `Dashboard` và mỗi symbol thay đổi; báo blast radius; cảnh báo nếu HIGH/CRITICAL. Chạy `gitnexus_detect_changes()` trước khi commit.

---

## 6. Kiểm thử / nghiệm thu

- Chạy app local (memory running-app-locally), đăng nhập tài khoản test (memory test-accounts).
- Quan sát dashboard với dữ liệu thật:
  - Stat tiles hiện đúng số từ `getStats`.
  - Chart vẽ đúng xu hướng `overall`/`present`/`rebuttal` theo thứ tự thời gian; tooltip đúng.
  - Snapshot 2 kỹ năng: ring + delta thật + sparkline.
  - Card buổi luyện: pill verdict & thanh điểm đổi màu đúng band; ngày hiển thị đúng.
- Khổ điện thoại (~375px): tiles wrap, insight row stack, không tràn ngang (chụp ảnh xác nhận).
- Trạng thái 0 buổi (EmptyState) và 1 buổi (chart 1 điểm + caption) không lỗi.

**Tiêu chí hoàn thành:**
1. Bốn hướng user chọn đều thể hiện: biểu đồ thật, stat tiles, bố cục/phân cấp rõ hơn, card trực quan hơn.
2. Không gọi thêm API; không đổi backend.
3. Không tràn layout ở mobile; build frontend không lỗi TypeScript.
4. `gitnexus_detect_changes()` xác nhận chỉ chạm các file dự kiến.

---

## 7. Ngoài phạm vi

- Không đổi backend / API / schema.
- Không đổi trang admin dashboard.
- Không thêm bộ lọc thời gian, không thêm trang chi tiết phân tích mới.
- Không đổi onboarding/tour flow (chỉ giữ các `data-tour` anchor).
