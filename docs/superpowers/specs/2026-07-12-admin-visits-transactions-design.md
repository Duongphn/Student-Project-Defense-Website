# Admin Visitor Analytics + Transactions — Design

**Date:** 2026-07-12
**Status:** Approved for implementation
**Author:** Phan (with Claude)

## Goal

Give admins two new capabilities in the admin panel:

1. **Visitor analytics** — how many people visit the website (total visits + unique visitors), including anonymous (not-logged-in) traffic. No visit tracking exists today, so this is built from scratch.
2. **Transactions view** — which accounts made which transactions. `PaymentOrder` already records every real (PayOS) top-up; this exposes that data to admins. Scope is **PayOS payments only** — admin credit grants and per-AI-call credit spend are excluded.

## Scope Decisions (locked)

- Visits count = **total visits (one per browser tab-session) + unique visitors** (distinct anonymous id), anonymous traffic included.
- Transactions = **`PaymentOrder` only** (real money). `CreditGrant` and credit-spend ledger are out of scope.
- UI = **new "Giao dịch" tab** for the transaction list + a **visits card/chart added to the existing Overview tab**.

## Non-Goals (YAGNI)

- No third-party analytics (Google Analytics / Plausible) — CSP `default-src 'none'` forbids external scripts and it's overkill.
- No `CreditGrant` admin-grant history in the transactions view.
- No per-AI-call credit-spend ledger.
- No geo/IP-location breakdown, no bot filtering beyond rate-limiting.

---

## Part A — Visitor Tracking

### A1. Data model — `backend/src/models/Visit.ts`

One document = one visit (one browser tab-session).

| field | type | notes |
|---|---|---|
| `visitorId` | `string`, required, **indexed** | Anonymous UUID persisted in browser `localStorage`. Enables counting *unique* visitors across sessions. |
| `userId` | `ObjectId` ref `User`, optional | Set only if the visitor is authenticated at beacon time. |
| `path` | `string` | First path of the session (e.g. `/`, `/pricing`). Max length capped. |
| `referrer` | `string`, optional | `document.referrer`, capped length. |
| `userAgent` | `string`, optional | From request header, capped length. |
| `createdAt` | `Date`, **indexed** | `timestamps: true`. Used for period filtering + daily trend. |

Indexes: single-field on `visitorId` and on `createdAt`. (Compound `createdAt + visitorId` optional; start simple.)

**Definitions:**
- **Lượt truy cập (visits)** = count of `Visit` documents in the period.
- **Khách unique (unique visitors)** = count of distinct `visitorId` values in the period.

### A2. Public beacon endpoint — `POST /api/visits`

New files: `visit.service.ts`, `visit.controller.ts`, `visit.routes.ts`; registered in `app.ts` as `app.use('/api/visits', visitRoutes)` (public, **before/independent of** admin auth).

- **No authentication.** The beacon is credential-less (`sendBeacon` cannot attach the auth header). To distinguish logged-in vs anonymous traffic, the client includes its own `userId` in the payload when a user is present in `AuthContext`.
- **Request body:** `{ visitorId: string, path?: string, referrer?: string, userId?: string }`.
- **Validation:** `visitorId` must match a UUID-ish shape (e.g. `^[A-Za-z0-9_-]{8,64}$`); reject otherwise with 400. `userId`, if present, must be a valid `ObjectId` shape (else dropped, not rejected — treated as anonymous). `path`/`referrer` trimmed and length-capped (e.g. 512 chars) before storing. **Note:** client-supplied `userId` is spoofable (same trust level as `visitorId`); acceptable for analytics, not for anything security-sensitive.
- **Rate limit:** dedicated IP-based `rateLimit` middleware (reuse `middleware/rateLimit.middleware.ts`) — generous but bounded (e.g. 30/min/IP) so a single client cannot inflate the numbers.
- **Response:** `204 No Content` (or `{ success: true }`). Fire-and-forget from the client's perspective.
- `visit.service.recordVisit({ visitorId, userId?, path, referrer, userAgent })` inserts one document. Failures are logged, never surfaced to the user.

### A3. Frontend beacon

- On first mount of the app (in `App`, or a small `useVisitBeacon` hook):
  1. Read `tc_visitor_id` from `localStorage`; if absent, generate a UUID (`crypto.randomUUID()`) and persist it.
  2. Guard with a `sessionStorage` flag `tc_visit_sent` so the beacon fires **once per tab-session**, not on every SPA route change or re-render.
  3. Send `POST /api/visits` via `navigator.sendBeacon` when available, else `fetch(..., { keepalive: true })`. Payload: `{ visitorId, path: location.pathname, referrer: document.referrer, userId: authUser?._id }`.
- New helper in `frontend/src/services/api.ts`: `trackVisit(payload)` (does not go through the authed `fetchAPI` wrapper — it's a public, credential-less call and must never throw into the UI).

### A4. Admin visits endpoint — `GET /api/admin/visits?period=`

Added to existing `admin.service` / `admin.controller` / `admin.routes` (behind `requireAdmin` + admin rate-limiter, same as other admin routes). `period ∈ {today, week, month, all}` parsed by the existing `parsePeriod`.

Returns:
```jsonc
{
  "period": "month",
  "totalVisits": 1234,
  "uniqueVisitors": 512,
  "loggedInVisits": 300,
  "anonymousVisits": 934,
  "trend": [ { "date": "2026-07-06", "visits": 40, "unique": 25 }, ... ] // last 7 days
}
```

- `totalVisits`: `countDocuments({ createdAt: dateFilter })`.
- `uniqueVisitors`: aggregation `$group` by `visitorId` then count (or `distinct`).
- `loggedInVisits` / `anonymousVisits`: count where `userId` exists / is null.
- `trend`: last-7-days daily aggregation mirroring `getDocumentStats`'s `uploadTrend` pattern (`$dateToString` grouping, zero-filled per day). Unique-per-day via `$addToSet` on `visitorId` then `$size`.

---

## Part B — Transactions

### B1. Admin transactions endpoint — `GET /api/admin/transactions`

Added to existing `admin.service` / `admin.controller` / `admin.routes`.

**Query params:** `page` (default 1), `limit` (default 10, max 50), `status` (`all | pending | paid | cancelled | expired`), `sort` (`newest | oldest`).

**`AdminService.getTransactions(opts)`** — aggregate over `PaymentOrder`:
- `$match` on status when not `all`.
- `$sort` by `createdAt` (asc/desc per `sort`), `$skip`/`$limit` for pagination.
- `$lookup` to `users` → project `name`, `email` (mirror `getUsers`' `$lookup` pattern).
- Project per row: `_id`, `orderCode`, `userName`, `userEmail`, `packageId`, `packageName` (mapped from `CREDIT_PACKAGES`), `amount`, `credits`, `status`, `payosTransactionId`, `createdAt`, `paidAt`.
- Return `{ transactions, total, page, limit, summary }`.

**Summary** (computed over the *filtered-by-nothing* full set, or over the status filter — see note): `{ totalRevenue: Σ amount where status='paid', paidCount, pendingCount }`. Revenue is always the sum of **paid** orders regardless of the current status filter, so the KPI is stable while the user filters the table.

**Package name mapping:** join `packageId` → `CREDIT_PACKAGES[packageId].name` in JS after the aggregation (config is the source of truth; do not denormalize).

### B2. Controller + route

- `admin.controller.getTransactions`: parse/clamp `page`, `limit`, validate `status` against the allowed set (fallback `all`), `sort` (`oldest` else `newest`) — mirroring `getUsers` / `getFeedback`.
- `admin.routes`: `router.get('/transactions', adminController.getTransactions);` and `router.get('/visits', adminController.getVisits);`

---

## Frontend Changes

### Overview tab (`AdminOverviewPage.tsx`)
- Add one `StatCard` — "LƯỢT TRUY CẬP" with `totalVisits`, sub = `{uniqueVisitors} khách unique`.
- Add a small visits trend chart (reuse `recharts` `BarChart`/`ResponsiveContainer` already imported) fed by `trend`.
- Fetch `adminAPI.getVisits(period)` alongside the existing `Promise.all`. Respects the Overview period filter.

### New Transactions tab
- `AdminLayout.tsx`: add `{ id: 'transactions', label: 'Giao dịch' }` to `TABS`, add `AdminTab` union member, render `<AdminTransactionsPage />`.
- New `AdminTransactionsPage.tsx`:
  - Summary cards: Tổng doanh thu (VND), Đã thanh toán, Đang chờ.
  - Status filter chips (`all/paid/pending/cancelled/expired`) + pagination controls (mirror `AdminUsersPage` patterns).
  - Table columns: Tài khoản (name + email), Gói, Số tiền (VND, formatted), Credits, Trạng thái (colored badge), Mã đơn, Thời gian.
  - Same dark glass styling as existing admin pages.

### `api.ts`
- `trackVisit(payload)` — public beacon helper.
- `adminAPI.getVisits(period)` → `GET /admin/visits?period=`.
- `adminAPI.getTransactions(params)` → builds query string like `getUsers`/`getFeedback`.

---

## Error Handling

- Beacon endpoint never blocks or errors the user experience; invalid payloads → 400 (client ignores), server errors logged only.
- Admin endpoints use the existing `asyncHandler`/`next(err)` + `errorHandler` chain; invalid query params fall back to safe defaults rather than erroring.
- Frontend `trackVisit` swallows all failures (analytics must never break the app).

## Testing / Verification

Frontend has no unit-test runner (per project convention) — verify with `tsc --noEmit` + `vite build`, then drive the real admin UI:
1. Load the public site (logged out) → confirm a `Visit` row is created; reload same tab → **no** new row (session guard); new tab → new row, same `visitorId`.
2. Admin Overview → visits card + trend render with real numbers; period filter changes them.
3. Make/inspect a `PaymentOrder` (or use existing data) → Giao dịch tab lists it with correct account, amount, status; status filter + pagination work; revenue summary matches Σ paid.
4. Backend: `tsc` build clean; new routes reachable; beacon rate-limit returns 429 past the threshold.

Run `gitnexus_impact` before editing shared symbols (`AdminService.getStats`/`getDocumentStats` region, `AdminLayout` TABS, `app.ts` route registration) and `gitnexus_detect_changes()` before committing, per repo CLAUDE.md.

## New/Changed Files Summary

**New (backend):** `models/Visit.ts`, `services/visit.service.ts`, `controllers/visit.controller.ts`, `routes/visit.routes.ts`
**Changed (backend):** `app.ts` (register visit routes), `services/admin.service.ts` (+`getVisits`, +`getTransactions`), `controllers/admin.controller.ts` (+2 handlers), `routes/admin.routes.ts` (+2 routes)
**New (frontend):** `app/components/AdminTransactionsPage.tsx`, optional `useVisitBeacon` hook
**Changed (frontend):** `app/components/AdminLayout.tsx` (+tab), `app/components/AdminOverviewPage.tsx` (+visits card/chart), `services/api.ts` (+`trackVisit`, +`adminAPI.getVisits`, +`adminAPI.getTransactions`), app entry (fire beacon on mount)
