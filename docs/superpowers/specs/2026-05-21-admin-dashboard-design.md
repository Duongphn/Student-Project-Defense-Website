# Admin Dashboard — Design Spec

**Date:** 2026-05-21
**Project:** ThesisCore — Student Project Defense Website
**Branch:** fix_bug_and_deloy_first

---

## 1. Overview

Xây dựng trang Admin Dashboard cho phép người quản trị ThesisCore thống kê người dùng, theo dõi tài liệu, và giám sát hệ thống — tất cả trong một giao diện web tích hợp vào frontend hiện có.

**Quyết định kiến trúc:** Tích hợp vào React app hiện tại (Hướng A), không tách thành app riêng.

---

## 2. Yêu cầu

### 2.1 Phạm vi tính năng

| # | Tính năng | Mô tả |
|---|-----------|-------|
| A | Quản lý người dùng | Xem danh sách, tìm kiếm, xem chi tiết, khoá/mở khoá tài khoản |
| B | Thống kê tài liệu | Số lượng upload, phân tích AI đã chạy, loại file phổ biến, dung lượng |
| D | Monitoring hệ thống | Server health, resource usage, log lỗi, API response time |

**Ngoài phạm vi:** Quản lý Q&A/lịch sử phiên học, xoá user vĩnh viễn, phân quyền admin nhiều cấp.

### 2.2 Phân quyền

- Nhiều admin, cùng cấp quyền — không có Super Admin hay phân cấp.
- Admin được set bằng field `isAdmin: true` trực tiếp trong MongoDB (không có UI đăng ký admin).
- `isAdmin` được đưa vào JWT payload khi login, backend middleware đọc từ token.

### 2.3 Bộ lọc thời gian

Trang Overview và Tài liệu hỗ trợ filter: **Hôm nay / Tuần này / Tháng này / Tất cả**.

---

## 3. Kiến trúc

### 3.1 Backend

**User model** — thêm field:
```ts
isAdmin: { type: Boolean, default: false }
```

**Middleware** — tạo `requireAdmin.middleware.ts`:
```ts
// Kiểm tra JWT hợp lệ + isAdmin === true
// Trả 403 nếu không phải admin
```

**Routes** — nhóm `/api/admin/` bảo vệ bởi `requireAdmin`:

| Method | Path | Mô tả |
|--------|------|-------|
| GET | `/api/admin/stats` | Tổng quan số liệu (users, docs, analyses) + time filter |
| GET | `/api/admin/users` | Danh sách users, phân trang, search, filter trạng thái |
| GET | `/api/admin/users/:id` | Chi tiết một user (profile + stats cá nhân) |
| PATCH | `/api/admin/users/:id/lock` | Khoá hoặc mở khoá tài khoản (`{ locked: true/false }`) |
| GET | `/api/admin/documents` | Thống kê tài liệu với aggregation (loại file, AI success rate) |
| GET | `/api/admin/system` | Health check + resource usage + error log gần nhất |

**Controller** — tạo `admin.controller.ts` chứa handler cho tất cả routes trên.

**Service** — tạo `admin.service.ts` chứa MongoDB aggregation pipelines.

### 3.2 Frontend

**Route guard** — tạo `AdminGuard` component:
- Đọc `isAdmin` từ auth context / JWT decoded.
- Redirect về `/` nếu không phải admin.
- Bao bọc route `/admin`.

**Trang chính** — `AdminLayout.tsx` bao bọc tất cả sub-pages, với top navigation:

```
/admin           → Overview
/admin/users     → Quản lý người dùng
/admin/documents → Thống kê tài liệu
/admin/system    → Hệ thống
```

**Components mới:**
- `AdminLayout.tsx` — top nav + time filter + wrapper chung
- `AdminOverviewPage.tsx`
- `AdminUsersPage.tsx` — bảng users + panel chi tiết
- `AdminDocumentsPage.tsx`
- `AdminSystemPage.tsx`
- `AdminUserDetailPanel.tsx` — slide-in panel khi click "Chi tiết"

---

## 4. Data shapes

### Stats response (`GET /api/admin/stats`)
```ts
{
  period: 'today' | 'week' | 'month' | 'all',
  users: {
    total: number,
    newInPeriod: number,
    locked: number
  },
  documents: {
    total: number,
    uploadedInPeriod: number,
    byType: { pdf: number, ppt: number, video: number }
  },
  analyses: {
    total: number,
    success: number,
    failed: number,
    pending: number
  },
  uptime: number  // percentage, 30-day rolling
}
```

### Users list response (`GET /api/admin/users`)
```ts
{
  users: Array<{
    _id: string,
    name: string,
    email: string,
    university: string,
    isLocked: boolean,
    documentCount: number,
    createdAt: string
  }>,
  total: number,
  page: number,
  limit: number
}
```

### User detail response (`GET /api/admin/users/:id`)
```ts
{
  // tất cả fields từ users list +
  englishLevel: string,
  analysisCount: number,
  qaSessionCount: number,
  lastActiveAt: string
}
```

### System response (`GET /api/admin/system`)
```ts
{
  server: { status: 'ok' | 'degraded', uptimeDays: number },
  database: { status: 'ok' | 'error', latencyMs: number },
  aiService: { status: 'ok' | 'error', avgResponseMs: number },
  storage: { usedGB: number, limitGB: number },
  resources: { cpuPercent: number, ramUsedGB: number, ramTotalGB: number },
  recentErrors: Array<{
    statusCode: number,
    message: string,
    endpoint: string,
    count: number,
    lastOccurredAt: string
  }>,
  apiResponseTimes: Array<{ hour: string, avgMs: number }>  // 24 entries — cần Express request logging middleware để có dữ liệu này (morgan hoặc custom)
}
```

---

## 5. UI / UX

### Layout chung
- **Top navigation** — giống style student app, không có sidebar.
- **Dark theme** — `#0f172a` background, `#1e293b` cards, `#6366f1` accent (Indigo).
- **Time filter** — pill button group (Hôm nay / Tuần / Tháng / Tất cả) ở góc phải top nav, chỉ hiển thị ở Overview và Tài liệu.

### Overview
- 4 stat cards với colored left-border: tổng users, tài liệu, AI analyses, uptime.
- Chart tăng trưởng user (bar chart, Recharts đã có sẵn).
- Bảng loại file dạng progress bar.
- Bảng 5 user mới nhất.
- List 3-5 lỗi gần nhất.

### Người dùng
- Search input + filter tab (Tất cả / Hoạt động / Bị khoá) + sort dropdown.
- Bảng phân trang (10 rows/page): tên, email, trường, số file, trạng thái, nút Chi tiết / Khoá.
- Slide-in panel bên phải khi click "Chi tiết": avatar, thông tin, stats cá nhân.
- Nút Khoá → confirm dialog → PATCH API → cập nhật UI optimistically.

### Tài liệu
- 4 stat cards: tổng tài liệu, phân tích AI, dung lượng, tỷ lệ phân tích.
- Chart upload theo ngày (7 ngày gần nhất).
- Phân bổ loại file dạng horizontal progress bars.
- Breakdown AI result: thành công / thất bại / chưa phân tích.
- Bảng 10 tài liệu upload gần nhất với trạng thái AI.

### Hệ thống
- 4 health indicator cards với dot màu (xanh/vàng/đỏ): Server, Database, AI Service, Storage.
- Resource usage bars: CPU, RAM, Storage, API calls.
- Error log list có severity color-coding.
- Bar chart thời gian phản hồi API 24h, spike màu đỏ.

---

## 6. Bảo mật

- Route `/admin/*` bảo vệ cả frontend (AdminGuard) lẫn backend (requireAdmin middleware).
- Backend không tin vào `isAdmin` từ request body — chỉ đọc từ JWT đã ký.
- Lock/unlock action cần xác nhận (confirm dialog) trước khi gọi API.
- Admin không thể tự khoá tài khoản của chính mình.

---

## 7. Các file cần tạo / sửa

### Backend
| File | Action |
|------|--------|
| `backend/src/models/User.ts` | Thêm field `isAdmin` |
| `backend/src/models/User.ts` | Thêm field `isLocked` (nếu chưa có) |
| `backend/src/middleware/requireAdmin.middleware.ts` | Tạo mới |
| `backend/src/controllers/admin.controller.ts` | Tạo mới |
| `backend/src/services/admin.service.ts` | Tạo mới |
| `backend/src/routes/admin.routes.ts` | Tạo mới |
| `backend/src/app.ts` | Mount `/api/admin` routes |
| `backend/src/services/auth.service.ts` | Thêm `isAdmin` vào JWT payload |

### Frontend
| File | Action |
|------|--------|
| `frontend/src/app/App.tsx` | Thêm route `/admin` với AdminGuard |
| `frontend/src/app/components/AdminLayout.tsx` | Tạo mới |
| `frontend/src/app/components/AdminOverviewPage.tsx` | Tạo mới |
| `frontend/src/app/components/AdminUsersPage.tsx` | Tạo mới |
| `frontend/src/app/components/AdminUserDetailPanel.tsx` | Tạo mới |
| `frontend/src/app/components/AdminDocumentsPage.tsx` | Tạo mới |
| `frontend/src/app/components/AdminSystemPage.tsx` | Tạo mới |

---

## 8. Không nằm trong spec này

- Xoá user vĩnh viễn.
- Phân quyền admin nhiều cấp (Super Admin).
- Quản lý Q&A / lịch sử phiên học.
- Real-time updates (WebSocket) — dùng polling hoặc manual refresh.
- Export CSV/Excel.
- Email notification cho admin khi có lỗi.
