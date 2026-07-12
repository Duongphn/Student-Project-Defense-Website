# Admin Visitor Analytics + Transactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give admins a visitor-analytics card/chart (total visits + unique visitors, anonymous traffic included) and a "Giao dịch" tab listing every PayOS transaction per account.

**Architecture:** A new public `POST /api/visits` beacon (fired once per browser tab-session from the SPA) writes lightweight `Visit` documents; admins read aggregated stats via `GET /api/admin/visits`. Transactions reuse the existing `PaymentOrder` collection through a new `GET /api/admin/transactions` aggregation. All admin reads extend the existing `AdminService` / `admin.controller` / `admin.routes` trio; the frontend extends `AdminLayout`, `AdminOverviewPage`, and `adminAPI`.

**Tech Stack:** Node + Express + Mongoose (TypeScript), Zod validators, hand-rolled `ts-node` test files (`assert`), React + Recharts frontend, `fetchAPI`/`adminAPI` client in `frontend/src/services/api.ts`.

## Global Constraints

- Backend tests are plain `.test.ts` files using node `assert`, auto-discovered by `backend/tests/run.ts`. DB-dependent tests must be added to the `DB_TESTS` set in `run.ts` and require MongoDB at `127.0.0.1:27017`. Run one file with `npx ts-node tests/<file>.test.ts` from `backend/`.
- Frontend has **no** unit-test runner. Verify frontend tasks with `npx tsc --noEmit` + `npm run build` from `frontend/`, then drive the real admin UI.
- Package pricing/names live ONLY in `backend/src/config/packages.config.ts` (`CREDIT_PACKAGES`). Never hard-code amounts or package names — map through the config.
- `visitorId` and client-supplied `userId` are spoofable; treat visit counts as analytics, not fraud-grade data. The beacon must never require auth and must never throw into the UI.
- Admin routes already sit behind `requireAdmin` + a 60/min rate-limiter (`backend/src/routes/admin.routes.ts`). New admin routes inherit both automatically.
- Follow the repo's GitNexus rules: run `gitnexus_impact` before editing shared symbols and `gitnexus_detect_changes()` before each commit.
- Commit messages end with the `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>` trailer.

---

### Task 1: `Visit` model + beacon input validator

**Files:**
- Create: `backend/src/models/Visit.ts`
- Create: `backend/src/validators/visit.validator.ts`
- Test: `backend/tests/visit.validator.test.ts`

**Interfaces:**
- Consumes: nothing (foundation task).
- Produces:
  - `Visit` Mongoose model with fields `{ visitorId: string; userId?: ObjectId; path?: string; referrer?: string; userAgent?: string; createdAt: Date }`.
  - `visitBeaconSchema` (Zod) validating `{ visitorId: string; path?: string; referrer?: string; userId?: string }`, plus `type VisitBeaconInput = z.infer<typeof visitBeaconSchema>`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/visit.validator.test.ts`:
```ts
import assert from 'assert';
import { visitBeaconSchema } from '../src/validators/visit.validator';

// valid: minimum 8-char visitorId
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'abcd1234' }).success, true);
// too short (<8)
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'short' }).success, false);
// illegal characters
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'has space!' }).success, false);
// too long (>64)
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'a'.repeat(65) }).success, false);
// full valid payload (UUID-shaped visitorId + optional fields)
assert.equal(
  visitBeaconSchema.safeParse({
    visitorId: '550e8400-e29b-41d4-a716-446655440000',
    path: '/pricing',
    referrer: 'https://google.com',
    userId: '507f1f77bcf86cd799439011',
  }).success,
  true
);
// path over the length cap
assert.equal(
  visitBeaconSchema.safeParse({ visitorId: 'abcd1234', path: 'x'.repeat(513) }).success,
  false
);

console.log('visit.validator tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/visit.validator.test.ts`
Expected: FAIL — `Cannot find module '../src/validators/visit.validator'`.

- [ ] **Step 3: Write the model**

Create `backend/src/models/Visit.ts` (mirrors `Activity.ts`):
```ts
import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

// Một document = một lượt truy cập (một tab-session của trình duyệt).
// visitorId ẩn danh (UUID lưu ở localStorage phía client) để đếm khách unique.
export interface IVisit extends MongoDocument {
  visitorId: string;
  userId?: mongoose.Types.ObjectId;
  path?: string;
  referrer?: string;
  userAgent?: string;
  createdAt: Date;
}

const visitSchema = new Schema<IVisit>(
  {
    visitorId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    path: { type: String, default: '' },
    referrer: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

visitSchema.index({ createdAt: 1 });

export const Visit = mongoose.model<IVisit>('Visit', visitSchema);
```

- [ ] **Step 4: Write the validator**

Create `backend/src/validators/visit.validator.ts`:
```ts
import { z } from 'zod';

// visitorId: chuỗi an toàn 8-64 ký tự (UUID hoặc token localStorage). path/referrer
// bị cắt độ dài để chống payload rác. userId chỉ là gợi ý từ client (spoofable) —
// controller sẽ xác thực lại bằng ObjectId.isValid trước khi lưu.
export const visitBeaconSchema = z.object({
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  path: z.string().trim().max(512).optional(),
  referrer: z.string().trim().max(512).optional(),
  userId: z.string().trim().max(64).optional(),
});

export type VisitBeaconInput = z.infer<typeof visitBeaconSchema>;
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/visit.validator.test.ts`
Expected: PASS — prints `visit.validator tests passed`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/models/Visit.ts backend/src/validators/visit.validator.ts backend/tests/visit.validator.test.ts
git commit -m "feat(visits): add Visit model + beacon input validator"
```

---

### Task 2: Visit service + public beacon endpoint

**Files:**
- Create: `backend/src/services/visit.service.ts`
- Create: `backend/src/controllers/visit.controller.ts`
- Create: `backend/src/routes/visit.routes.ts`
- Modify: `backend/src/app.ts` (import + register route, near line 30 and line 98)
- Modify: `backend/tests/run.ts` (add `visit.service.test.ts` to `DB_TESTS`, line 20)
- Test: `backend/tests/visit.service.test.ts` (DB)

**Interfaces:**
- Consumes: `Visit` model (Task 1), `visitBeaconSchema` (Task 1).
- Produces:
  - `recordVisit(input: { visitorId: string; userId?: string; path?: string; referrer?: string; userAgent?: string }): Promise<void>` — inserts one `Visit`; attaches `userId` only when it is a valid `ObjectId`.
  - Public route `POST /api/visits` returning `204` on success, `400` on invalid body.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/visit.service.test.ts`:
```ts
import assert from 'assert';
import mongoose from 'mongoose';
import { Visit } from '../src/models/Visit';
import { recordVisit } from '../src/services/visit.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_visit_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  await recordVisit({ visitorId: 'visitor-aaa', path: '/', userAgent: 'test-agent' });
  await recordVisit({ visitorId: 'visitor-aaa', path: '/pricing' }); // same visitor, 2nd visit
  await recordVisit({ visitorId: 'visitor-bbb', userId: '507f1f77bcf86cd799439011' });
  await recordVisit({ visitorId: 'visitor-ccc', userId: 'not-an-objectid' }); // invalid → anonymous

  const total = await Visit.countDocuments();
  assert.equal(total, 4, '4 visits inserted');

  const withUser = await Visit.countDocuments({ userId: { $ne: null } });
  assert.equal(withUser, 1, 'only the valid ObjectId attaches userId');

  const distinct = await Visit.distinct('visitorId');
  assert.equal(distinct.length, 3, '3 unique visitors');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('visit.service tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/visit.service.test.ts`
Expected: FAIL — `Cannot find module '../src/services/visit.service'`.

- [ ] **Step 3: Write the service**

Create `backend/src/services/visit.service.ts`:
```ts
import mongoose from 'mongoose';
import { Visit } from '../models/Visit';

interface RecordVisitInput {
  visitorId: string;
  userId?: string;
  path?: string;
  referrer?: string;
  userAgent?: string;
}

// Ghi một lượt truy cập. userId chỉ được gắn khi client gửi ObjectId hợp lệ —
// giá trị lạ bị bỏ qua (coi như khách ẩn danh) thay vì làm hỏng insert.
export async function recordVisit(input: RecordVisitInput): Promise<void> {
  const userId =
    input.userId && mongoose.Types.ObjectId.isValid(input.userId)
      ? new mongoose.Types.ObjectId(input.userId)
      : null;

  await Visit.create({
    visitorId: input.visitorId,
    userId,
    path: input.path ?? '',
    referrer: input.referrer ?? '',
    userAgent: input.userAgent ?? '',
  });
}
```

- [ ] **Step 4: Add the file to the DB test set**

Modify `backend/tests/run.ts` line 20:
```ts
const DB_TESTS = new Set(['credit.service.test.ts', 'payment.service.test.ts', 'visit.service.test.ts']);
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/visit.service.test.ts` (MongoDB must be running)
Expected: PASS — prints `visit.service tests passed`.

- [ ] **Step 6: Write the controller**

Create `backend/src/controllers/visit.controller.ts`:
```ts
import { Request, Response } from 'express';
import { visitBeaconSchema } from '../validators/visit.validator';
import { recordVisit } from '../services/visit.service';
import { logger } from '../config/logger';

// Beacon công khai, fire-and-forget: luôn trả 204 kể cả khi ghi thất bại để
// không bao giờ làm vỡ trải nghiệm người dùng. Payload sai → 400 (client bỏ qua).
export const trackVisit = async (req: Request, res: Response) => {
  const parsed = visitBeaconSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false });
    return;
  }
  try {
    await recordVisit({
      ...parsed.data,
      userAgent: (req.headers['user-agent'] || '').slice(0, 512),
    });
  } catch (err) {
    logger.warn({ err }, 'recordVisit failed');
  }
  res.status(204).end();
};
```

- [ ] **Step 7: Write the route**

Create `backend/src/routes/visit.routes.ts`:
```ts
import { Router } from 'express';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { trackVisit } from '../controllers/visit.controller';

const router = Router();

// Public beacon. IP rate-limit vừa đủ rộng cho tải thật nhưng chặn spam làm
// phồng số liệu (một client không thể tự bơm hàng nghìn lượt).
const visitLimiter = rateLimit({ windowMs: 60 * 1000, max: 30 });

router.post('/', visitLimiter, trackVisit);

export default router;
```

- [ ] **Step 8: Register the route in app.ts**

In `backend/src/app.ts`, add the import beside the other route imports (after line 30, `import paymentRoutes ...`):
```ts
import visitRoutes from './routes/visit.routes';
```
And register it beside the other `app.use` route lines (after line 98, `app.use('/api/payments', paymentRoutes);`):
```ts
app.use('/api/visits', visitRoutes);
```

- [ ] **Step 9: Verify the build compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 10: Commit**

```bash
git add backend/src/services/visit.service.ts backend/src/controllers/visit.controller.ts backend/src/routes/visit.routes.ts backend/src/app.ts backend/tests/run.ts backend/tests/visit.service.test.ts
git commit -m "feat(visits): record visits via public POST /api/visits beacon"
```

---

### Task 3: Admin visit-stats endpoint

**Files:**
- Modify: `backend/src/services/admin.service.ts` (add `getVisits`; import `Visit`)
- Modify: `backend/src/controllers/admin.controller.ts` (add `getVisits`)
- Modify: `backend/src/routes/admin.routes.ts` (add `GET /visits`)
- Modify: `frontend/src/services/api.ts` (add `adminAPI.getVisits`)
- Test: `backend/tests/adminVisits.test.ts` (DB)

**Interfaces:**
- Consumes: `Visit` model (Task 1), existing `getPeriodStart` + `Period` in `admin.service.ts`.
- Produces:
  - `AdminService.getVisits(period: Period): Promise<{ period; totalVisits; uniqueVisitors; loggedInVisits; anonymousVisits; trend: { date: string; visits: number; unique: number }[] }>`.
  - `adminAPI.getVisits(period)` → `GET /admin/visits?period=`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/adminVisits.test.ts`:
```ts
import assert from 'assert';
import mongoose from 'mongoose';
import { Visit } from '../src/models/Visit';
import { AdminService } from '../src/services/admin.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_adminvisits_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  await Visit.create([
    { visitorId: 'v1' },
    { visitorId: 'v1' },
    { visitorId: 'v2', userId: new mongoose.Types.ObjectId() },
  ]);

  const stats = await AdminService.getVisits('all');
  assert.equal(stats.totalVisits, 3, '3 total visits');
  assert.equal(stats.uniqueVisitors, 2, '2 unique visitors');
  assert.equal(stats.loggedInVisits, 1, '1 logged-in visit');
  assert.equal(stats.anonymousVisits, 2, '2 anonymous visits');
  assert.ok(Array.isArray(stats.trend) && stats.trend.length === 7, 'trend has 7 days');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('admin.getVisits tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: Add it to the DB test set**

Modify `backend/tests/run.ts` line 20 to include the new file:
```ts
const DB_TESTS = new Set(['credit.service.test.ts', 'payment.service.test.ts', 'visit.service.test.ts', 'adminVisits.test.ts']);
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/adminVisits.test.ts`
Expected: FAIL — `AdminService.getVisits is not a function`.

- [ ] **Step 4: Import the Visit model in admin.service.ts**

In `backend/src/services/admin.service.ts`, add beside the other model imports (after line 7, `import { CreditGrant } ...`):
```ts
import { Visit } from '../models/Visit';
```

- [ ] **Step 5: Add the `getVisits` method**

In `backend/src/services/admin.service.ts`, add this method inside the `AdminService` class (e.g. right after `getStats`). It mirrors the `last7Days` trend pattern already used in `getDocumentStats`:
```ts
  static async getVisits(period: Period) {
    const since = getPeriodStart(period);
    const match: any = since ? { createdAt: { $gte: since } } : {};

    const now = new Date();
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      d.setHours(0, 0, 0, 0);
      return d;
    });

    const [totalVisits, uniqueAgg, loggedInVisits, dailyAgg] = await Promise.all([
      Visit.countDocuments(match),
      Visit.aggregate([{ $match: match }, { $group: { _id: '$visitorId' } }, { $count: 'n' }]),
      Visit.countDocuments({ ...match, userId: { $ne: null } }),
      Visit.aggregate([
        { $match: { createdAt: { $gte: last7Days[0] } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            visits: { $sum: 1 },
            visitors: { $addToSet: '$visitorId' },
          },
        },
        { $project: { visits: 1, unique: { $size: '$visitors' } } },
      ]),
    ]);

    const uniqueVisitors = uniqueAgg[0]?.n ?? 0;

    const dailyMap: Record<string, { visits: number; unique: number }> = {};
    for (const d of dailyAgg) dailyMap[d._id] = { visits: d.visits, unique: d.unique };

    const trend = last7Days.map((d) => {
      const key = d.toISOString().split('T')[0];
      return { date: key, visits: dailyMap[key]?.visits ?? 0, unique: dailyMap[key]?.unique ?? 0 };
    });

    return {
      period,
      totalVisits,
      uniqueVisitors,
      loggedInVisits,
      anonymousVisits: totalVisits - loggedInVisits,
      trend,
    };
  }
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/adminVisits.test.ts` (MongoDB running)
Expected: PASS — prints `admin.getVisits tests passed`.

- [ ] **Step 7: Add the controller handler**

In `backend/src/controllers/admin.controller.ts`, add after `getStats` (which already uses `parsePeriod`):
```ts
export const getVisits = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const data = await AdminService.getVisits(period);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};
```

- [ ] **Step 8: Add the route**

In `backend/src/routes/admin.routes.ts`, add after the `/stats` line (line 16):
```ts
router.get('/visits', adminController.getVisits);
```

- [ ] **Step 9: Add the frontend API method**

In `frontend/src/services/api.ts`, inside the `adminAPI` object, add after `getStats` (line 589):
```ts
  getVisits: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/visits?period=${period}`),
```

- [ ] **Step 10: Verify builds compile**

Run: `cd backend && npx tsc --noEmit` — expect no errors.
Run: `cd frontend && npx tsc --noEmit` — expect no errors.

- [ ] **Step 11: Commit**

```bash
git add backend/src/services/admin.service.ts backend/src/controllers/admin.controller.ts backend/src/routes/admin.routes.ts frontend/src/services/api.ts backend/tests/run.ts backend/tests/adminVisits.test.ts
git commit -m "feat(admin): expose visitor stats via GET /api/admin/visits"
```

---

### Task 4: Admin transactions endpoint

**Files:**
- Modify: `backend/src/services/admin.service.ts` (add `getTransactions`; import `PaymentOrder` + package config)
- Modify: `backend/src/controllers/admin.controller.ts` (add `getTransactions`)
- Modify: `backend/src/routes/admin.routes.ts` (add `GET /transactions`)
- Modify: `frontend/src/services/api.ts` (add `adminAPI.getTransactions`)
- Test: `backend/tests/adminTransactions.test.ts` (DB)

**Interfaces:**
- Consumes: existing `PaymentOrder` model, `CREDIT_PACKAGES`/`CreditPackageId` from `config/packages.config`.
- Produces:
  - `AdminService.getTransactions(opts: { page: number; limit: number; status?: 'all'|'pending'|'paid'|'cancelled'|'expired'; sort?: 'newest'|'oldest' })` → `{ transactions: TxRow[]; total; page; limit; summary: { totalRevenue; paidCount; pendingCount } }` where `TxRow = { _id; orderCode; packageId; packageName; amount; credits; status; payosTransactionId?; paidAt?; createdAt; userName; userEmail }`.
  - `adminAPI.getTransactions(params)` → `GET /admin/transactions?...`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/adminTransactions.test.ts`:
```ts
import assert from 'assert';
import mongoose from 'mongoose';
import { PaymentOrder } from '../src/models/PaymentOrder';
import { User } from '../src/models/User';
import { AdminService } from '../src/services/admin.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_admintx_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  const user = await User.create({ name: 'Payer', email: 'payer@test.local', password: 'password123' });
  await PaymentOrder.create([
    { userId: user._id, orderCode: 1001, packageId: 'fast', amount: 39000, credits: 15, status: 'paid', creditsAwarded: true, paidAt: new Date() },
    { userId: user._id, orderCode: 1002, packageId: 'standard', amount: 59000, credits: 30, status: 'pending' },
    { userId: user._id, orderCode: 1003, packageId: 'group', amount: 299000, credits: 350, status: 'paid', creditsAwarded: true, paidAt: new Date() },
  ]);

  const all = await AdminService.getTransactions({ page: 1, limit: 10, status: 'all', sort: 'newest' });
  assert.equal(all.total, 3, '3 orders total');
  assert.equal(all.transactions.length, 3);
  assert.equal(all.transactions[0].userEmail, 'payer@test.local', 'user joined');
  assert.ok(all.transactions.some((t: any) => t.packageName === 'Cấp Tốc'), 'package name mapped from config');
  assert.equal(all.summary.totalRevenue, 39000 + 299000, 'revenue = sum of paid');
  assert.equal(all.summary.paidCount, 2);
  assert.equal(all.summary.pendingCount, 1);

  const paidOnly = await AdminService.getTransactions({ page: 1, limit: 10, status: 'paid', sort: 'newest' });
  assert.equal(paidOnly.total, 2, 'status filter narrows the list');
  assert.equal(paidOnly.summary.totalRevenue, 338000, 'revenue stays over ALL paid regardless of filter');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('admin.getTransactions tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: Add it to the DB test set**

Modify `backend/tests/run.ts` line 20 to include the new file:
```ts
const DB_TESTS = new Set(['credit.service.test.ts', 'payment.service.test.ts', 'visit.service.test.ts', 'adminVisits.test.ts', 'adminTransactions.test.ts']);
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/adminTransactions.test.ts`
Expected: FAIL — `AdminService.getTransactions is not a function`.

- [ ] **Step 4: Add imports to admin.service.ts**

In `backend/src/services/admin.service.ts`, add beside the other imports (after line 7):
```ts
import { PaymentOrder } from '../models/PaymentOrder';
import { CREDIT_PACKAGES, CreditPackageId } from '../config/packages.config';
```

- [ ] **Step 5: Add the `getTransactions` method**

In `backend/src/services/admin.service.ts`, add this method inside the `AdminService` class (mirrors the `$lookup` + pagination pattern in `getUsers`). Revenue/counts are computed over the full collection so the KPIs stay stable while the table is filtered:
```ts
  static async getTransactions(opts: {
    page: number;
    limit: number;
    status?: 'all' | 'pending' | 'paid' | 'cancelled' | 'expired';
    sort?: 'newest' | 'oldest';
  }) {
    const { page = 1, limit = 10, status = 'all', sort = 'newest' } = opts;
    const filter: any = {};
    if (status !== 'all') filter.status = status;

    const sortOrder = sort === 'oldest' ? 1 : -1;
    const skip = (page - 1) * limit;

    const [rows, total, summaryAgg] = await Promise.all([
      PaymentOrder.aggregate([
        { $match: filter },
        { $sort: { createdAt: sortOrder } },
        { $skip: skip },
        { $limit: limit },
        { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'user' } },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            orderCode: 1,
            packageId: 1,
            amount: 1,
            credits: 1,
            status: 1,
            payosTransactionId: 1,
            paidAt: 1,
            createdAt: 1,
            userName: { $ifNull: ['$user.name', 'Unknown'] },
            userEmail: { $ifNull: ['$user.email', '—'] },
          },
        },
      ]),
      PaymentOrder.countDocuments(filter),
      PaymentOrder.aggregate([
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] } },
            paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
            pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    // Tên gói là nguồn sự thật ở config — map sau khi aggregate, không denormalize.
    const transactions = rows.map((r: any) => ({
      ...r,
      packageName: CREDIT_PACKAGES[r.packageId as CreditPackageId]?.name ?? r.packageId,
    }));

    const s = summaryAgg[0] ?? {};
    return {
      transactions,
      total,
      page,
      limit,
      summary: {
        totalRevenue: s.totalRevenue ?? 0,
        paidCount: s.paidCount ?? 0,
        pendingCount: s.pendingCount ?? 0,
      },
    };
  }
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/adminTransactions.test.ts` (MongoDB running)
Expected: PASS — prints `admin.getTransactions tests passed`.

- [ ] **Step 7: Add the controller handler**

In `backend/src/controllers/admin.controller.ts`, add (mirrors `getUsers`/`getFeedback` param handling):
```ts
const TX_STATUSES = ['all', 'pending', 'paid', 'cancelled', 'expired'] as const;

export const getTransactions = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const rawStatus = req.query.status as string;
    const status = (TX_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as (typeof TX_STATUSES)[number])
      : 'all';
    const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';
    const data = await AdminService.getTransactions({ page, limit, status, sort });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};
```

- [ ] **Step 8: Add the route**

In `backend/src/routes/admin.routes.ts`, add after the `/documents` line (line 22):
```ts
router.get('/transactions', adminController.getTransactions);
```

- [ ] **Step 9: Add the frontend API method**

In `frontend/src/services/api.ts`, inside `adminAPI`, add after `getDocumentStats` (mirrors `getUsers`' query building):
```ts
  getTransactions: (params: {
    page?: number; limit?: number;
    status?: 'all' | 'pending' | 'paid' | 'cancelled' | 'expired';
    sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/transactions?${q}`);
  },
```

- [ ] **Step 10: Verify builds compile**

Run: `cd backend && npx tsc --noEmit` — expect no errors.
Run: `cd frontend && npx tsc --noEmit` — expect no errors.

- [ ] **Step 11: Commit**

```bash
git add backend/src/services/admin.service.ts backend/src/controllers/admin.controller.ts backend/src/routes/admin.routes.ts frontend/src/services/api.ts backend/tests/run.ts backend/tests/adminTransactions.test.ts
git commit -m "feat(admin): list PayOS transactions via GET /api/admin/transactions"
```

---

### Task 5: Frontend visit beacon on app mount

**Files:**
- Modify: `frontend/src/services/api.ts` (add `trackVisit` public helper)
- Modify: `frontend/src/app/App.tsx` (fire beacon once per tab-session)

**Interfaces:**
- Consumes: `API_BASE` (already defined at top of `api.ts`), `useAuth().user` (`UserProfile.id`).
- Produces: `trackVisit(payload: { path?: string; referrer?: string; userId?: string }): void` — public, fire-and-forget.

- [ ] **Step 1: Add the `trackVisit` helper**

In `frontend/src/services/api.ts`, add near the top after the `MEDIA_BASE` export (around line 5) — it must NOT go through the authed `fetchAPI` wrapper:
```ts
// ── Public visit beacon ─────────────────────────────────────────────────────────
// Fire-and-forget analytics ping. Never sends auth, never throws into the UI.
// visitorId is a stable anonymous id persisted in localStorage so unique-visitor
// counts survive across sessions.
export function trackVisit(payload: { path?: string; referrer?: string; userId?: string }): void {
  try {
    let visitorId = localStorage.getItem('tc_visitor_id');
    if (!visitorId) {
      const raw = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      visitorId = raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
      localStorage.setItem('tc_visitor_id', visitorId);
    }
    const body = JSON.stringify({ visitorId, ...payload });
    const url = `${API_BASE}/visits`;
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
    } else {
      void fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    /* analytics must never break the app */
  }
}
```

- [ ] **Step 2: Fire the beacon from App**

In `frontend/src/app/App.tsx`:
1. Add `trackVisit` to the imports (there is no existing `@/services/api` import in this file, so add one near the other `@/` imports, e.g. after line 5):
```ts
import { trackVisit } from '@/services/api';
```
2. Inside `AppContent`, add a ref beside the existing refs (near line 96):
```ts
  const visitSent = useRef(false);
```
3. Add this effect after the existing effects (e.g. after the scroll-restore effect around line 169). It fires exactly once per browser tab-session, after auth has resolved so a logged-in user's id is included:
```ts
  // Ghi nhận lượt truy cập một lần cho mỗi tab-session (không bơm theo mỗi lần
  // đổi route SPA). Chạy sau khi auth xong để đính kèm userId nếu đã đăng nhập.
  useEffect(() => {
    if (isLoading || visitSent.current) return;
    if (typeof window !== 'undefined' && sessionStorage.getItem('tc_visit_sent')) {
      visitSent.current = true;
      return;
    }
    visitSent.current = true;
    try { sessionStorage.setItem('tc_visit_sent', '1'); } catch { /* private mode */ }
    trackVisit({
      path: window.location.pathname,
      referrer: document.referrer || undefined,
      userId: user?.id,
    });
  }, [isLoading, user?.id]);
```

- [ ] **Step 3: Verify the build compiles**

Run: `cd frontend && npx tsc --noEmit` — expect no errors.
Run: `cd frontend && npm run build` — expect a successful build.

- [ ] **Step 4: Manually verify the beacon**

Start backend + frontend locally (per `running-app-locally` memory). In a fresh browser tab, load the public home page **logged out**, then check the DB:
```bash
cd backend && npx ts-node -e "import mongoose from 'mongoose'; import { env } from './src/config/env'; (async()=>{await mongoose.connect(env.MONGODB_URI); const { Visit } = await import('./src/models/Visit'); console.log('visits:', await Visit.countDocuments()); await mongoose.disconnect();})()"
```
Expected: count increased by 1. Reload the SAME tab → count unchanged (session guard). Open a NEW tab → count +1 with the same `tc_visitor_id` in localStorage.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/services/api.ts frontend/src/app/App.tsx
git commit -m "feat(visits): fire visit beacon once per tab-session on app mount"
```

---

### Task 6: Overview visits card + trend chart

**Files:**
- Modify: `frontend/src/app/components/AdminOverviewPage.tsx`

**Interfaces:**
- Consumes: `adminAPI.getVisits(period)` (Task 3) returning `{ totalVisits; uniqueVisitors; loggedInVisits; anonymousVisits; trend }`.
- Produces: nothing consumed downstream.

- [ ] **Step 1: Fetch visits alongside existing data**

In `frontend/src/app/components/AdminOverviewPage.tsx`:
1. Add a state near the others (after line 25):
```ts
  const [visits, setVisits] = useState<any>(null);
```
2. Extend the `Promise.all` in the effect (lines 30-38) to also fetch visits:
```ts
    Promise.all([
      adminAPI.getStats(period),
      adminAPI.getSystemHealth(),
      adminAPI.getUsers({ limit: 5, sort: 'newest' }),
      adminAPI.getVisits(period),
    ]).then(([s, sys, u, v]) => {
      setStats(s);
      setSystem(sys);
      setRecentUsers(u.users || []);
      setVisits(v);
    }).finally(() => setLoading(false));
```

- [ ] **Step 2: Add a visits StatCard**

In the same file, add a fifth `StatCard` inside the stat-cards `Reveal` grid (after the SERVER UPTIME card, line 61). Also change the grid from `grid-cols-4` to `grid-cols-5` on the `Reveal` (line 57) so all five fit:
```tsx
        <StatCard
          label="LƯỢT TRUY CẬP"
          value={(visits?.totalVisits ?? 0).toLocaleString()}
          sub={`${(visits?.uniqueVisitors ?? 0).toLocaleString()} khách unique`}
          color="#06b6d4"
        />
```

- [ ] **Step 3: Add a visits trend chart**

In the same file, add a new card in the "Charts row" grid (after the file-types card, before the closing `</div>` of the charts row at line 100). It reuses the already-imported Recharts `BarChart`/`ResponsiveContainer`:
```tsx
        {/* Visits trend */}
        <div className="col-span-3 tc-glass rounded-2xl p-4">
          <div className="font-semibold mb-3 text-sm">Lượt truy cập 7 ngày</div>
          <ResponsiveContainer width="100%" height={120}>
            <BarChart data={visits?.trend ?? []}>
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} tickFormatter={(d: string) => d.slice(5)} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }} />
              <Bar dataKey="visits" fill="#06b6d4" radius={[2, 2, 0, 0]} name="Lượt" />
              <Bar dataKey="unique" fill="#a855f7" radius={[2, 2, 0, 0]} name="Khách unique" />
            </BarChart>
          </ResponsiveContainer>
        </div>
```
Note: the existing charts row is `grid grid-cols-3`; the two existing cards (`col-span-2` + default) fill row one, and this `col-span-3` card wraps to a full-width row two.

- [ ] **Step 4: Verify the build compiles**

Run: `cd frontend && npx tsc --noEmit` — expect no errors.
Run: `cd frontend && npm run build` — expect a successful build.

- [ ] **Step 5: Manually verify**

Log in as admin (per `test-accounts` memory), open `/admin` → Overview. Confirm the "LƯỢT TRUY CẬP" card shows a number and the "Lượt truy cập 7 ngày" chart renders. Switch the period filter → values update.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/AdminOverviewPage.tsx
git commit -m "feat(admin): show visits card + 7-day trend on overview"
```

---

### Task 7: "Giao dịch" transactions tab

**Files:**
- Create: `frontend/src/app/components/AdminTransactionsPage.tsx`
- Modify: `frontend/src/app/components/AdminLayout.tsx` (register the tab)

**Interfaces:**
- Consumes: `adminAPI.getTransactions(params)` (Task 4).
- Produces: an `AdminTransactionsPage` component rendered by `AdminLayout`.

- [ ] **Step 1: Create the transactions page**

Create `frontend/src/app/components/AdminTransactionsPage.tsx`:
```tsx
import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';
import { Reveal } from '@/app/lib/motion';

type TxStatus = 'all' | 'paid' | 'pending' | 'cancelled' | 'expired';

const STATUS_FILTERS: { id: TxStatus; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'paid', label: 'Đã thanh toán' },
  { id: 'pending', label: 'Đang chờ' },
  { id: 'cancelled', label: 'Đã huỷ' },
  { id: 'expired', label: 'Hết hạn' },
];

const STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  paid: { bg: 'rgba(34,197,94,0.15)', color: '#86efac', label: 'Đã thanh toán' },
  pending: { bg: 'rgba(245,158,11,0.15)', color: '#fde68a', label: 'Đang chờ' },
  cancelled: { bg: 'rgba(239,68,68,0.15)', color: '#fca5a5', label: 'Đã huỷ' },
  expired: { bg: 'rgba(100,116,139,0.15)', color: '#94a3b8', label: 'Hết hạn' },
};

const fmtVnd = (n: number) => n.toLocaleString('vi-VN') + '₫';

function SummaryCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="tc-glow-card rounded-2xl p-4" style={{ ['--glow' as any]: color }}>
      <div className="text-xs mb-1 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{label}</div>
      <div className="text-2xl font-bold tabular-nums" style={{ color: '#f8fafc' }}>{value}</div>
    </div>
  );
}

export function AdminTransactionsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<TxStatus>('all');
  const [page, setPage] = useState(1);
  const limit = 10;

  useEffect(() => {
    setLoading(true);
    adminAPI.getTransactions({ page, limit, status, sort: 'newest' })
      .then(setData)
      .finally(() => setLoading(false));
  }, [page, status]);

  // Đổi bộ lọc → luôn về trang 1 để không kẹt ở trang vượt quá tổng số.
  const changeStatus = (s: TxStatus) => { setStatus(s); setPage(1); };

  const rows = data?.transactions ?? [];
  const total = data?.total ?? 0;
  const summary = data?.summary ?? { totalRevenue: 0, paidCount: 0, pendingCount: 0 };
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="flex flex-col gap-4">
      {/* Summary */}
      <Reveal preset="stagger" childSelector="> *" deps={[summary]} className="grid grid-cols-3 gap-3">
        <SummaryCard label="TỔNG DOANH THU" value={fmtVnd(summary.totalRevenue)} color="#22c55e" />
        <SummaryCard label="ĐƠN ĐÃ THANH TOÁN" value={String(summary.paidCount)} color="#6366f1" />
        <SummaryCard label="ĐƠN ĐANG CHỜ" value={String(summary.pendingCount)} color="#f59e0b" />
      </Reveal>

      {/* Status filter */}
      <div className="flex gap-0.5 p-0.5 rounded-lg w-fit" style={{ background: 'rgba(10,14,26,0.6)', border: '1px solid rgba(148,163,184,0.12)' }}>
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => changeStatus(f.id)}
            className="px-3 py-1 rounded-md text-xs transition-all"
            style={{
              background: status === f.id ? 'linear-gradient(135deg,#6366f1,#a855f7)' : 'transparent',
              color: status === f.id ? 'white' : '#64748b',
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="tc-glass rounded-2xl p-4">
        {loading ? (
          <div className="text-center py-16" style={{ color: '#64748b' }}>Đang tải...</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16" style={{ color: '#64748b' }}>Chưa có giao dịch nào</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: '#475569' }}>
                <th className="text-left pb-2">Tài khoản</th>
                <th className="text-left pb-2">Gói</th>
                <th className="text-right pb-2">Số tiền</th>
                <th className="text-right pb-2">Credits</th>
                <th className="text-center pb-2">Trạng thái</th>
                <th className="text-right pb-2">Mã đơn</th>
                <th className="text-right pb-2">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t: any) => {
                const st = STATUS_STYLE[t.status] ?? { bg: 'rgba(100,116,139,0.15)', color: '#94a3b8', label: t.status };
                return (
                  <tr key={t._id} style={{ borderTop: '1px solid #334155' }}>
                    <td className="py-2">
                      <div style={{ color: '#e2e8f0' }}>{t.userName}</div>
                      <div style={{ color: '#64748b' }}>{t.userEmail}</div>
                    </td>
                    <td style={{ color: '#cbd5e1' }}>{t.packageName}</td>
                    <td className="text-right tabular-nums" style={{ color: '#f8fafc' }}>{fmtVnd(t.amount)}</td>
                    <td className="text-right tabular-nums" style={{ color: '#94a3b8' }}>{t.credits}</td>
                    <td className="text-center">
                      <span className="px-2 py-0.5 rounded-full" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                    </td>
                    <td className="text-right tabular-nums" style={{ color: '#64748b' }}>{t.orderCode}</td>
                    <td className="text-right" style={{ color: '#64748b' }}>
                      {new Date(t.createdAt).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {!loading && rows.length > 0 && (
          <div className="flex items-center justify-between mt-4 text-xs" style={{ color: '#64748b' }}>
            <span>{total} giao dịch · trang {page}/{totalPages}</span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1 rounded-md disabled:opacity-40"
                style={{ background: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}
              >
                Trước
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1 rounded-md disabled:opacity-40"
                style={{ background: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Register the tab in AdminLayout**

In `frontend/src/app/components/AdminLayout.tsx`:
1. Add the import beside the other admin page imports (after line 8):
```ts
import { AdminTransactionsPage } from './AdminTransactionsPage';
```
2. Extend the `AdminTab` union (line 10):
```ts
type AdminTab = 'overview' | 'users' | 'documents' | 'transactions' | 'system' | 'feedback';
```
3. Add the tab to `TABS` (after the `documents` entry, line 16):
```ts
  { id: 'transactions', label: 'Giao dịch' },
```
4. Render it in the page-content section (after the `documents` render line, line 111):
```tsx
        {activeTab === 'transactions' && <AdminTransactionsPage />}
```

- [ ] **Step 3: Verify the build compiles**

Run: `cd frontend && npx tsc --noEmit` — expect no errors.
Run: `cd frontend && npm run build` — expect a successful build.

- [ ] **Step 4: Manually verify**

Log in as admin, open `/admin` → "Giao dịch" tab. Confirm: summary cards show revenue/paid/pending; the table lists orders with account name+email, package name, VND amount, colored status badge; status filter narrows the list and resets to page 1; pagination Prev/Sau work; revenue stays constant across filters. (Seed a `PaymentOrder` first if the DB has none — reuse the `adminTransactions.test.ts` insert.)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AdminTransactionsPage.tsx frontend/src/app/components/AdminLayout.tsx
git commit -m "feat(admin): add Giao dich transactions tab with filter + pagination"
```

---

### Task 8: Full verification + index refresh

**Files:** none (verification only).

- [ ] **Step 1: Run the backend unit + DB test suites**

Run: `cd backend && npm run test:unit` — expect all PASS (includes `visit.validator`).
Run (MongoDB up): `cd backend && npm run test:db` — expect all PASS (includes `visit.service`, `adminVisits`, `adminTransactions`).

- [ ] **Step 2: Full-flow smoke**

With backend + frontend running: load the public site logged out (beacon), log in as admin, verify Overview visits card/chart and the Giao dịch tab end-to-end (numbers match what's in the DB).

- [ ] **Step 3: Refresh the GitNexus index**

Run: `cd "C:/Student Project Defense Website" && npx gitnexus analyze --embeddings` (preserve embeddings per repo CLAUDE.md). If `.gitnexus/meta.json` shows `stats.embeddings: 0`, drop `--embeddings`.

- [ ] **Step 4: Final commit (if the index or any docs changed)**

```bash
git add -A
git commit -m "chore: refresh gitnexus index after visits + transactions feature"
```

---

## Self-Review

**Spec coverage:**
- Visit model → Task 1 ✅
- Public beacon endpoint (`POST /api/visits`, rate-limited, validation, 204) → Tasks 1-2 ✅
- Frontend beacon (localStorage visitorId, sessionStorage once-per-session, sendBeacon, userId from client) → Task 5 ✅
- Admin visit stats (`GET /api/admin/visits`: total/unique/loggedIn/anonymous/trend) → Task 3 ✅
- Admin transactions (`GET /api/admin/transactions`: paginated, status filter, user join, package-name map, revenue summary) → Task 4 ✅
- Overview visits card + chart → Task 6 ✅
- New "Giao dịch" tab (table + status filter + pagination + summary) → Task 7 ✅
- Out-of-scope items (CreditGrant, credit-spend ledger, 3rd-party analytics) correctly omitted ✅
- Testing/verification approach (backend `ts-node` tests, frontend tsc+build+manual) → each task + Task 8 ✅

**Type consistency:** `recordVisit` signature identical in Tasks 2/5 usage. `getVisits` return shape (`totalVisits/uniqueVisitors/loggedInVisits/anonymousVisits/trend`) matches Task 6 consumption. `getTransactions` return shape (`transactions/total/page/limit/summary{totalRevenue,paidCount,pendingCount}`) matches Task 7 consumption. Row fields (`userName/userEmail/packageName/amount/credits/status/orderCode/createdAt`) match the table. `UserProfile.id` (not `_id`) used in Task 5 beacon. `adminAPI.getVisits`/`getTransactions` signatures match their callers.

**Placeholder scan:** No TBD/TODO; every code step shows complete code; every test step shows the assertions and the exact run command with expected output.
