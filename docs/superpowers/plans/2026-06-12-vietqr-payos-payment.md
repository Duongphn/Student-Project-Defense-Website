# VietQR/PayOS Payment Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** User mua gói credit trên PricingPage, quét VietQR chuyển khoản, hệ thống tự xác nhận qua webhook PayOS và cộng credits vào tài khoản.

**Architecture:** Backend Express+Mongoose thêm model `PaymentOrder` + trường `User.credits`, service bọc SDK PayOS (mock được), controller checkout/poll/sync/webhook với cộng credits idempotent qua `findOneAndUpdate` + `$inc`. Frontend nối CTA của PricingPage vào `PaymentModal` hiển thị QR và poll trạng thái. Spec: `docs/superpowers/specs/2026-06-12-vietqr-payos-payment-design.md`.

**Tech Stack:** Express 5, Mongoose 9, Zod 4, `@payos/node` v1, React + `react-qr-code`, tests kiểu ts-node + `assert` (convention sẵn có), MongoDB local cho integration test.

**Lưu ý chung:**
- Tuân theo CLAUDE.md: chạy `gitnexus_impact` trước khi sửa symbol đã có (User model, app.ts, PricingPage, Header, api.ts) và `gitnexus_detect_changes` trước mỗi commit.
- Backend tests chạy bằng `ts-node` từ thư mục `backend/` (cần MongoDB local đang chạy ở 27017 cho test payment.service).
- Mọi lệnh backend chạy trong `backend/`, frontend trong `frontend/`.

---

### Task 1: Config gói credit phía server (`packages.config.ts`)

**Files:**
- Create: `backend/src/config/packages.config.ts`
- Test: `backend/tests/packages.config.test.ts`
- Modify: `backend/package.json` (thêm script `test:packages`)

- [ ] **Step 1: Viết test fail trước**

Tạo `backend/tests/packages.config.test.ts`:

```ts
import assert from 'assert';
import { CREDIT_PACKAGES, getPackage } from '../src/config/packages.config';

// Giá/credits phải khớp PricingPage.tsx (nguồn sự thật phía server)
assert.equal(CREDIT_PACKAGES['fast'].amount, 39000);
assert.equal(CREDIT_PACKAGES['fast'].credits, 15);
assert.equal(CREDIT_PACKAGES['standard'].amount, 59000);
assert.equal(CREDIT_PACKAGES['standard'].credits, 30);
assert.equal(CREDIT_PACKAGES['student-pro'].amount, 149000);
assert.equal(CREDIT_PACKAGES['student-pro'].credits, 120);
assert.equal(CREDIT_PACKAGES['group'].amount, 299000);
assert.equal(CREDIT_PACKAGES['group'].credits, 350);

// getPackage trả về gói kèm id, null cho id lạ
const pkg = getPackage('fast');
assert.ok(pkg);
assert.equal(pkg!.id, 'fast');
assert.equal(pkg!.amount, 39000);
assert.equal(getPackage('starter'), null); // gói free không mua được
assert.equal(getPackage('hacker'), null);

// PayOS giới hạn description 25 ký tự
for (const id of Object.keys(CREDIT_PACKAGES)) {
  assert.ok(`NAP CREDIT ${id}`.length <= 25, `description cho ${id} quá 25 ký tự`);
}

console.log('packages.config tests passed');
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run (trong `backend/`): `npx ts-node tests/packages.config.test.ts`
Expected: FAIL — `Cannot find module '../src/config/packages.config'`

- [ ] **Step 3: Implement config**

Tạo `backend/src/config/packages.config.ts`:

```ts
// Nguồn sự thật duy nhất về giá/credits phía server.
// Client chỉ gửi packageId — KHÔNG BAO GIỜ tin amount từ client.
// Phải khớp với tiers trong frontend/src/app/components/PricingPage.tsx.

export type CreditPackageId = 'fast' | 'standard' | 'student-pro' | 'group';

export interface CreditPackage {
  name: string;
  amount: number; // VND
  credits: number;
}

export const CREDIT_PACKAGES: Record<CreditPackageId, CreditPackage> = {
  fast: { name: 'Cấp Tốc', amount: 39000, credits: 15 },
  standard: { name: 'Tiêu Chuẩn', amount: 59000, credits: 30 },
  'student-pro': { name: 'Student Pro', amount: 149000, credits: 120 },
  group: { name: 'Nhóm', amount: 299000, credits: 350 },
};

export function getPackage(id: string): (CreditPackage & { id: CreditPackageId }) | null {
  if (!(id in CREDIT_PACKAGES)) return null;
  const pkgId = id as CreditPackageId;
  return { id: pkgId, ...CREDIT_PACKAGES[pkgId] };
}
```

- [ ] **Step 4: Chạy test, xác nhận pass**

Run: `npx ts-node tests/packages.config.test.ts`
Expected: `packages.config tests passed`

- [ ] **Step 5: Thêm npm script và commit**

Trong `backend/package.json`, thêm vào `scripts` (cạnh các script `test:*` khác):

```json
"test:packages": "ts-node tests/packages.config.test.ts",
```

```bash
git add backend/src/config/packages.config.ts backend/tests/packages.config.test.ts backend/package.json
git commit -m "feat(payment): add server-side credit package config"
```

---

### Task 2: Model `PaymentOrder` + trường `User.credits`

**Files:**
- Create: `backend/src/models/PaymentOrder.ts`
- Modify: `backend/src/models/User.ts` (thêm `credits` vào interface ~dòng 25 và schema ~dòng 64)

> ⚠️ Trước khi sửa `User.ts`: chạy `gitnexus_impact({target: "User", direction: "upstream"})` và báo blast radius. Việc THÊM trường optional-with-default là an toàn với mọi caller hiện có (không đổi trường cũ), nhưng vẫn phải chạy theo quy định CLAUDE.md.

- [ ] **Step 1: Tạo model PaymentOrder**

Tạo `backend/src/models/PaymentOrder.ts`:

```ts
import mongoose, { Schema, Document as MongoDocument, Types } from 'mongoose';
import { CreditPackageId } from '../config/packages.config';

export type PaymentOrderStatus = 'pending' | 'paid' | 'cancelled' | 'expired';

// Đơn pending quá thời gian này coi như hết hạn (lazy expiry khi poll/sync).
export const ORDER_PENDING_TTL_MS = 15 * 60 * 1000;

export interface IPaymentOrder extends MongoDocument {
  userId: Types.ObjectId;
  orderCode: number; // PayOS yêu cầu number, unique
  packageId: CreditPackageId;
  amount: number; // VND — snapshot từ config lúc tạo đơn
  credits: number; // snapshot từ config lúc tạo đơn
  status: PaymentOrderStatus;
  paidAt?: Date;
  payosTransactionId?: string; // `reference` từ webhook, để đối soát
  createdAt: Date;
  updatedAt: Date;
}

const paymentOrderSchema = new Schema<IPaymentOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderCode: { type: Number, required: true, unique: true },
    packageId: {
      type: String,
      enum: ['fast', 'standard', 'student-pro', 'group'],
      required: true,
    },
    amount: { type: Number, required: true },
    credits: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'paid', 'cancelled', 'expired'],
      default: 'pending',
      index: true,
    },
    paidAt: { type: Date },
    payosTransactionId: { type: String },
  },
  { timestamps: true }
);

export const PaymentOrder = mongoose.model<IPaymentOrder>('PaymentOrder', paymentOrderSchema);
```

- [ ] **Step 2: Thêm `credits` vào User**

Trong `backend/src/models/User.ts`, thêm vào interface `IUser` (sau dòng `streak: number;`):

```ts
  credits: number;
```

Thêm vào `userSchema` (sau dòng `streak: { type: Number, default: 0 },`):

```ts
    // Gói "Trải nghiệm" miễn phí: user mới có 10 credits.
    // User cũ thiếu trường này sẽ nhận default khi hydrate; $inc trên field
    // chưa tồn tại trong DB cũng hoạt động đúng (Mongo coi như 0).
    credits: { type: Number, default: 10 },
```

- [ ] **Step 3: Kiểm tra TypeScript compile**

Run (trong `backend/`): `npx tsc --noEmit`
Expected: không có lỗi.

- [ ] **Step 4: Commit**

```bash
git add backend/src/models/PaymentOrder.ts backend/src/models/User.ts
git commit -m "feat(payment): add PaymentOrder model and User.credits field"
```

---

### Task 3: Service logic cộng credits idempotent (`payment.service.ts`)

**Files:**
- Create: `backend/src/services/payment.service.ts`
- Test: `backend/tests/payment.service.test.ts`
- Modify: `backend/package.json` (script `test:payment`)

> File này CHỈ chứa logic DB thuần (không import `config/env`, không import PayOS) để test được bằng ts-node + MongoDB local mà không cần PayOS key.

- [ ] **Step 1: Viết integration test fail trước**

Tạo `backend/tests/payment.service.test.ts` (cần MongoDB local đang chạy ở 127.0.0.1:27017):

```ts
import assert from 'assert';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { PaymentOrder, ORDER_PENDING_TTL_MS } from '../src/models/PaymentOrder';
import {
  createPendingOrder,
  settlePaidOrder,
  expireStaleOrder,
} from '../src/services/payment.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_payment_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  const user = await User.create({
    name: 'Test Payer',
    email: 'payer@test.local',
    password: 'password123',
  });
  assert.equal(user.credits, 10, 'user mới phải có 10 credits (gói Trải nghiệm)');

  // ── createPendingOrder ──
  const order = await createPendingOrder(String(user._id), 'fast');
  assert.equal(order.status, 'pending');
  assert.equal(order.amount, 39000);
  assert.equal(order.credits, 15);
  assert.ok(Number.isSafeInteger(order.orderCode));

  // packageId lạ → throw
  await assert.rejects(() => createPendingOrder(String(user._id), 'starter'));

  // ── settlePaidOrder: happy path ──
  const r1 = await settlePaidOrder(order.orderCode, { amount: 39000, reference: 'FT123' });
  assert.equal(r1, 'awarded');
  const u1 = await User.findById(user._id);
  assert.equal(u1!.credits, 25, '10 ban đầu + 15 từ gói fast');
  const o1 = await PaymentOrder.findOne({ orderCode: order.orderCode });
  assert.equal(o1!.status, 'paid');
  assert.equal(o1!.payosTransactionId, 'FT123');
  assert.ok(o1!.paidAt);

  // ── idempotent: webhook lặp lại không cộng đôi ──
  const r2 = await settlePaidOrder(order.orderCode, { amount: 39000, reference: 'FT123' });
  assert.equal(r2, 'already-settled');
  const u2 = await User.findById(user._id);
  assert.equal(u2!.credits, 25, 'không được cộng đôi');

  // ── amount lệch → không cộng, đơn giữ pending để đối soát ──
  const order2 = await createPendingOrder(String(user._id), 'standard');
  const r3 = await settlePaidOrder(order2.orderCode, { amount: 1000, reference: 'FT999' });
  assert.equal(r3, 'amount-mismatch');
  const u3 = await User.findById(user._id);
  assert.equal(u3!.credits, 25);
  const o2 = await PaymentOrder.findOne({ orderCode: order2.orderCode });
  assert.equal(o2!.status, 'pending');

  // ── orderCode không tồn tại ──
  const r4 = await settlePaidOrder(424242, { amount: 39000, reference: 'FTX' });
  assert.equal(r4, 'not-found');

  // ── expireStaleOrder: đơn pending quá TTL → expired ──
  const order3 = await createPendingOrder(String(user._id), 'fast');
  await PaymentOrder.updateOne(
    { orderCode: order3.orderCode },
    { $set: { createdAt: new Date(Date.now() - ORDER_PENDING_TTL_MS - 1000) } },
    { timestamps: false }
  );
  const stale = await PaymentOrder.findOne({ orderCode: order3.orderCode });
  const expired = await expireStaleOrder(stale!);
  assert.equal(expired.status, 'expired');

  // đơn pending còn hạn → giữ nguyên
  const order4 = await createPendingOrder(String(user._id), 'fast');
  const fresh = await PaymentOrder.findOne({ orderCode: order4.orderCode });
  const still = await expireStaleOrder(fresh!);
  assert.equal(still.status, 'pending');

  // đơn đã paid thì expireStaleOrder không đụng tới
  const paidOrder = await PaymentOrder.findOne({ orderCode: order.orderCode });
  const untouched = await expireStaleOrder(paidOrder!);
  assert.equal(untouched.status, 'paid');

  await mongoose.disconnect();
  console.log('payment.service tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

- [ ] **Step 2: Chạy test, xác nhận fail**

Run: `npx ts-node tests/payment.service.test.ts`
Expected: FAIL — `Cannot find module '../src/services/payment.service'`

- [ ] **Step 3: Implement service**

Tạo `backend/src/services/payment.service.ts`:

```ts
import crypto from 'crypto';
import { User } from '../models/User';
import { PaymentOrder, IPaymentOrder, ORDER_PENDING_TTL_MS } from '../models/PaymentOrder';
import { getPackage } from '../config/packages.config';
import { ApiError } from '../utils/ApiError';

export type SettleResult = 'awarded' | 'already-settled' | 'not-found' | 'amount-mismatch';

// orderCode PayOS: number, phải là safe integer và unique.
// epoch-seconds (10 chữ số) * 1000 + random 3 chữ số = 13 chữ số, an toàn.
function generateOrderCode(): number {
  return Math.floor(Date.now() / 1000) * 1000 + crypto.randomInt(1000);
}

export async function createPendingOrder(userId: string, packageId: string): Promise<IPaymentOrder> {
  const pkg = getPackage(packageId);
  if (!pkg) throw ApiError.badRequest('Gói không hợp lệ');

  // Retry vài lần nếu trùng orderCode (duplicate key) — xác suất cực thấp.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await PaymentOrder.create({
        userId,
        orderCode: generateOrderCode(),
        packageId: pkg.id,
        amount: pkg.amount,
        credits: pkg.credits,
        status: 'pending',
      });
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // không phải duplicate key → ném tiếp
    }
  }
  throw ApiError.internal('Không tạo được mã đơn hàng');
}

/**
 * Chuyển đơn pending → paid và cộng credits. IDEMPOTENT:
 * findOneAndUpdate với điều kiện status:'pending' đảm bảo chỉ một caller
 * (webhook hoặc sync) "thắng" và cộng credits đúng một lần.
 */
export async function settlePaidOrder(
  orderCode: number,
  payment: { amount: number; reference?: string }
): Promise<SettleResult> {
  const order = await PaymentOrder.findOne({ orderCode });
  if (!order) return 'not-found';
  if (order.status === 'paid') return 'already-settled';

  // Số tiền webhook phải khớp đơn — lệch thì giữ pending để đối soát tay.
  if (payment.amount !== order.amount) return 'amount-mismatch';

  const updated = await PaymentOrder.findOneAndUpdate(
    { orderCode, status: 'pending' },
    {
      $set: {
        status: 'paid',
        paidAt: new Date(),
        ...(payment.reference ? { payosTransactionId: payment.reference } : {}),
      },
    },
    { new: true }
  );
  // Thua race với webhook/sync song song → bên kia đã cộng rồi.
  if (!updated) return 'already-settled';

  await User.updateOne({ _id: updated.userId }, { $inc: { credits: updated.credits } });
  return 'awarded';
}

/** Lazy expiry: đơn pending quá TTL bị đánh dấu expired khi được đọc (poll/sync). */
export async function expireStaleOrder(order: IPaymentOrder): Promise<IPaymentOrder> {
  if (order.status !== 'pending') return order;
  if (Date.now() - order.createdAt.getTime() <= ORDER_PENDING_TTL_MS) return order;
  const updated = await PaymentOrder.findOneAndUpdate(
    { _id: order._id, status: 'pending' }, // không ghi đè nếu vừa được settle
    { $set: { status: 'expired' } },
    { new: true }
  );
  return updated ?? (await PaymentOrder.findById(order._id))!;
}
```

- [ ] **Step 4: Chạy test, xác nhận pass**

Run: `npx ts-node tests/payment.service.test.ts`
Expected: `payment.service tests passed`
(Nếu lỗi connect: MongoDB local chưa chạy — khởi động MongoDB ở 27017 trước.)

- [ ] **Step 5: Thêm script và commit**

Trong `backend/package.json` thêm:

```json
"test:payment": "ts-node tests/payment.service.test.ts",
```

```bash
git add backend/src/services/payment.service.ts backend/tests/payment.service.test.ts backend/package.json
git commit -m "feat(payment): idempotent order settlement service with tests"
```

---

### Task 4: PayOS SDK wrapper + env keys

**Files:**
- Create: `backend/src/services/payos.service.ts`
- Modify: `backend/src/config/env.ts` (thêm 3 key, sau dòng `SENTRY_DSN`)
- Modify: `backend/package.json` (dependency `@payos/node`)

- [ ] **Step 1: Cài SDK**

Run (trong `backend/`): `npm install @payos/node@^1`
Expected: thêm vào dependencies, không lỗi.

- [ ] **Step 2: Thêm env keys**

Trong `backend/src/config/env.ts`, thêm vào `envSchema` (sau `SENTRY_DSN: z.string().optional(),`):

```ts
  // PayOS (thanh toán VietQR) — optional: thiếu key thì API thanh toán trả 503.
  PAYOS_CLIENT_ID: z.string().optional(),
  PAYOS_API_KEY: z.string().optional(),
  PAYOS_CHECKSUM_KEY: z.string().optional(),
```

- [ ] **Step 3: Viết payos.service**

Tạo `backend/src/services/payos.service.ts`:

```ts
import PayOS from '@payos/node';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

// Bọc SDK PayOS sau một interface mỏng để:
// 1. Controller không phụ thuộc trực tiếp SDK (mock được khi test).
// 2. Khởi tạo lazy — server vẫn chạy bình thường khi chưa có PayOS key.

let client: PayOS | null = null;

export function isPayosConfigured(): boolean {
  return !!(env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY && env.PAYOS_CHECKSUM_KEY);
}

function getClient(): PayOS {
  if (!isPayosConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình. Liên hệ quản trị viên.');
  }
  if (!client) {
    client = new PayOS(env.PAYOS_CLIENT_ID!, env.PAYOS_API_KEY!, env.PAYOS_CHECKSUM_KEY!);
  }
  return client;
}

export interface PayosCheckout {
  checkoutUrl: string;
  qrCode: string; // chuỗi EMV VietQR — frontend render thành ảnh QR
}

export async function createPaymentLink(params: {
  orderCode: number;
  amount: number;
  description: string; // PayOS giới hạn 25 ký tự
  expiredAt: number; // unix seconds
}): Promise<PayosCheckout> {
  const res = await getClient().createPaymentLink({
    orderCode: params.orderCode,
    amount: params.amount,
    description: params.description,
    returnUrl: `${env.FRONTEND_URL}/?payment=success&orderCode=${params.orderCode}`,
    cancelUrl: `${env.FRONTEND_URL}/?payment=cancelled&orderCode=${params.orderCode}`,
    expiredAt: params.expiredAt,
  });
  return { checkoutUrl: res.checkoutUrl, qrCode: res.qrCode };
}

/** Verify chữ ký webhook bằng Checksum Key. Throw nếu chữ ký sai. */
export function verifyWebhook(body: unknown): { orderCode: number; amount: number; reference?: string } {
  const data = getClient().verifyPaymentWebhookData(body as any);
  return { orderCode: data.orderCode, amount: data.amount, reference: data.reference };
}

/** Đối soát chủ động trạng thái đơn với PayOS (fallback khi webhook không tới). */
export async function getPaymentStatus(
  orderCode: number
): Promise<{ status: 'PAID' | 'PENDING' | 'CANCELLED' | 'EXPIRED' | string; amount: number }> {
  const info = await getClient().getPaymentLinkInformation(orderCode);
  return { status: info.status, amount: info.amount };
}
```

- [ ] **Step 4: Compile check**

Run: `npx tsc --noEmit`
Expected: không lỗi. (Nếu SDK v1 có type khác tên — ví dụ `verifyPaymentWebhookData` nhận `WebhookType` — sửa cast cho khớp type definitions trong `node_modules/@payos/node`, GIỮ nguyên interface export của service.)

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/payos.service.ts backend/src/config/env.ts backend/package.json backend/package-lock.json
git commit -m "feat(payment): PayOS SDK wrapper and env keys"
```

---

### Task 5: Validator + Controller + Routes + mount vào app

**Files:**
- Create: `backend/src/validators/payment.validator.ts`
- Create: `backend/src/controllers/payment.controller.ts`
- Create: `backend/src/routes/payment.routes.ts`
- Modify: `backend/src/app.ts` (import ~dòng 29, mount ~dòng 90)
- Test: `backend/tests/payment.validator.test.ts`
- Modify: `backend/package.json` (script `test:payment-validator`)

> ⚠️ Trước khi sửa `app.ts`: chạy `gitnexus_impact({target: "app", direction: "upstream"})` (hoặc trên symbol route tương ứng) và báo kết quả theo CLAUDE.md.

- [ ] **Step 1: Test validator fail trước**

Tạo `backend/tests/payment.validator.test.ts`:

```ts
import assert from 'assert';
import { checkoutSchema } from '../src/validators/payment.validator';

assert.equal(checkoutSchema.safeParse({ packageId: 'fast' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'standard' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'student-pro' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'group' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'starter' }).success, false);
assert.equal(checkoutSchema.safeParse({ packageId: '' }).success, false);
assert.equal(checkoutSchema.safeParse({}).success, false);
assert.equal(checkoutSchema.safeParse({ packageId: 'fast', amount: 1 }).success, true); // field thừa bị strip bởi zod object mặc định

console.log('payment.validator tests passed');
```

Run: `npx ts-node tests/payment.validator.test.ts` → Expected: FAIL (module không tồn tại).

- [ ] **Step 2: Implement validator**

Tạo `backend/src/validators/payment.validator.ts`:

```ts
import { z } from 'zod';

export const checkoutSchema = z.object({
  packageId: z.enum(['fast', 'standard', 'student-pro', 'group']),
});
```

Run: `npx ts-node tests/payment.validator.test.ts` → Expected: `payment.validator tests passed`

- [ ] **Step 3: Implement controller**

Tạo `backend/src/controllers/payment.controller.ts`:

```ts
import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';
import { PaymentOrder, ORDER_PENDING_TTL_MS } from '../models/PaymentOrder';
import { User } from '../models/User';
import { createPendingOrder, settlePaidOrder, expireStaleOrder } from '../services/payment.service';
import * as payosService from '../services/payos.service';

function orderResponse(order: {
  orderCode: number; packageId: string; amount: number; credits: number;
  status: string; paidAt?: Date; createdAt: Date;
}) {
  return {
    orderCode: order.orderCode,
    packageId: order.packageId,
    amount: order.amount,
    credits: order.credits,
    status: order.status,
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt,
    expiredAt: new Date(order.createdAt.getTime() + ORDER_PENDING_TTL_MS),
  };
}

// POST /api/payments/checkout — tạo đơn + link/QR PayOS
export const checkout = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!payosService.isPayosConfigured()) {
    throw new ApiError(503, 'Thanh toán chưa được cấu hình. Liên hệ quản trị viên.');
  }
  const { packageId } = req.body;
  const order = await createPendingOrder(String(req.user!._id), packageId);

  let link;
  try {
    link = await payosService.createPaymentLink({
      orderCode: order.orderCode,
      amount: order.amount,
      description: `NAP CREDIT ${order.packageId}`,
      expiredAt: Math.floor((order.createdAt.getTime() + ORDER_PENDING_TTL_MS) / 1000),
    });
  } catch (err) {
    // PayOS lỗi → huỷ đơn vừa tạo để không rác pending
    await PaymentOrder.updateOne({ _id: order._id, status: 'pending' }, { $set: { status: 'cancelled' } });
    logger.error({ err, orderCode: order.orderCode }, 'PayOS createPaymentLink failed');
    throw new ApiError(502, 'Không kết nối được cổng thanh toán, vui lòng thử lại');
  }

  res.status(201).json({
    success: true,
    data: { ...orderResponse(order), checkoutUrl: link.checkoutUrl, qrCode: link.qrCode },
  });
});

// GET /api/payments/orders/:orderCode — poll trạng thái (chỉ chủ đơn)
export const getOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
  const orderCode = Number(req.params.orderCode);
  if (!Number.isSafeInteger(orderCode)) throw ApiError.badRequest('Mã đơn không hợp lệ');

  let order = await PaymentOrder.findOne({ orderCode, userId: req.user!._id });
  if (!order) throw ApiError.notFound('Không tìm thấy đơn hàng');
  order = await expireStaleOrder(order);

  res.json({ success: true, data: orderResponse(order) });
});

// POST /api/payments/orders/:orderCode/sync — đối soát chủ động với PayOS
// (fallback khi webhook không tới, ví dụ dev local không có URL public)
export const syncOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
  const orderCode = Number(req.params.orderCode);
  if (!Number.isSafeInteger(orderCode)) throw ApiError.badRequest('Mã đơn không hợp lệ');

  let order = await PaymentOrder.findOne({ orderCode, userId: req.user!._id });
  if (!order) throw ApiError.notFound('Không tìm thấy đơn hàng');

  if (order.status === 'pending') {
    const info = await payosService.getPaymentStatus(orderCode);
    if (info.status === 'PAID') {
      // Cùng code path cộng credits với webhook → idempotent.
      await settlePaidOrder(orderCode, { amount: info.amount });
    } else if (info.status === 'CANCELLED' || info.status === 'EXPIRED') {
      await PaymentOrder.updateOne(
        { orderCode, status: 'pending' },
        { $set: { status: info.status === 'CANCELLED' ? 'cancelled' : 'expired' } }
      );
    }
    order = (await PaymentOrder.findOne({ orderCode }))!;
    order = await expireStaleOrder(order);
  }

  res.json({ success: true, data: orderResponse(order) });
});

// GET /api/payments/orders — lịch sử giao dịch của user
export const listOrders = asyncHandler(async (req: AuthRequest, res: Response) => {
  const limit = Math.min(parseInt(String(req.query.limit)) || 20, 50);
  const orders = await PaymentOrder.find({ userId: req.user!._id })
    .sort({ createdAt: -1 })
    .limit(limit);
  res.json({ success: true, data: orders.map(orderResponse) });
});

// POST /api/payments/webhook — PayOS gọi khi có thanh toán.
// Public route. LUÔN trả 200 cho payload hợp lệ (kể cả đơn không tồn tại)
// để PayOS không retry vô hạn; chỉ 400 khi chữ ký sai.
export const webhook = asyncHandler(async (req: Request, res: Response) => {
  if (!payosService.isPayosConfigured()) {
    throw ApiError.badRequest('Thanh toán chưa được cấu hình');
  }

  let data: { orderCode: number; amount: number; reference?: string };
  try {
    data = payosService.verifyWebhook(req.body);
  } catch {
    logger.warn({ body: req.body }, 'PayOS webhook signature verification failed');
    throw ApiError.badRequest('Chữ ký không hợp lệ');
  }

  const result = await settlePaidOrder(data.orderCode, {
    amount: data.amount,
    reference: data.reference,
  });

  if (result === 'awarded') {
    logger.info({ orderCode: data.orderCode }, 'Payment settled via webhook');
  } else if (result === 'amount-mismatch') {
    logger.error({ orderCode: data.orderCode, webhookAmount: data.amount }, 'Webhook amount mismatch — cần đối soát tay');
  } else if (result === 'not-found') {
    // PayOS gửi webhook test (orderCode 123) khi xác nhận URL — trả 200 bình thường.
    logger.warn({ orderCode: data.orderCode }, 'Webhook cho orderCode không tồn tại');
  }

  res.json({ success: true });
});
```

(Nếu `utils/asyncHandler` export khác — kiểm tra cách `feedback.controller.ts` import và dùng đúng như vậy.)

- [ ] **Step 4: Routes + mount**

Tạo `backend/src/routes/payment.routes.ts`:

```ts
import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { checkoutSchema } from '../validators/payment.validator';

const router = Router();

const checkoutLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
const syncLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.post('/checkout', authMiddleware, checkoutLimiter, validate(checkoutSchema), paymentController.checkout);
router.get('/orders', authMiddleware, paymentController.listOrders);
router.get('/orders/:orderCode', authMiddleware, paymentController.getOrder);
router.post('/orders/:orderCode/sync', authMiddleware, syncLimiter, paymentController.syncOrder);
// Webhook: public, không auth — bảo vệ bằng verify chữ ký checksum.
router.post('/webhook', paymentController.webhook);

export default router;
```

(Kiểm tra signature của `validate` và `rateLimit` trong `feedback.routes.ts` — dùng y hệt convention đó.)

Trong `backend/src/app.ts`:
- Thêm import (sau `import subjectsRoutes ...` dòng 29): `import paymentRoutes from './routes/payment.routes';`
- Mount (sau `app.use('/api/subjects', subjectsRoutes);` dòng 90): `app.use('/api/payments', paymentRoutes);`

- [ ] **Step 5: Compile + thêm script + commit**

Run: `npx tsc --noEmit` → Expected: không lỗi.

Trong `backend/package.json` thêm:

```json
"test:payment-validator": "ts-node tests/payment.validator.test.ts",
```

```bash
git add backend/src/validators/payment.validator.ts backend/src/controllers/payment.controller.ts backend/src/routes/payment.routes.ts backend/src/app.ts backend/tests/payment.validator.test.ts backend/package.json
git commit -m "feat(payment): checkout/poll/sync/webhook endpoints"
```

---

### Task 6: Smoke test backend chạy thật

**Files:** không tạo file mới — verify bằng tay.

- [ ] **Step 1: Khởi động backend**

Run (trong `backend/`): `npm run dev`
Expected: `ThesisCore backend started` không crash (PayOS key chưa có vẫn phải chạy được).

- [ ] **Step 2: Verify checkout trả 503 khi thiếu key**

Run (PowerShell, cần access token — đăng nhập bằng tài khoản test trong memory `test-accounts.md`):

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/login -ContentType 'application/json' -Body '{"email":"<test email>","password":"<test password>"}'
$token = $login.data.accessToken
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/payments/checkout -ContentType 'application/json' -Headers @{Authorization="Bearer $token"} -Body '{"packageId":"fast"}'
```

Expected: lỗi HTTP 503 với message "Thanh toán chưa được cấu hình...".

- [ ] **Step 3: Verify webhook từ chối không chữ ký**

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/payments/webhook -ContentType 'application/json' -Body '{"data":{"orderCode":1,"amount":1000},"signature":"fake"}'
```

Expected: HTTP 400.

- [ ] **Step 4: Chạy lại toàn bộ test payment**

```
npx ts-node tests/packages.config.test.ts
npx ts-node tests/payment.validator.test.ts
npx ts-node tests/payment.service.test.ts
```

Expected: cả 3 in `... tests passed`. Không commit gì ở task này (chỉ verify).

---

### Task 7: Frontend — `paymentAPI` trong services/api.ts

**Files:**
- Modify: `frontend/src/services/api.ts` (thêm section mới sau `feedbackAPI`, ~dòng 186)

- [ ] **Step 1: Thêm paymentAPI**

Thêm vào `frontend/src/services/api.ts` (sau block `feedbackAPI`):

```ts
// ── Payment API ──────────────────────────────────────────────────────────────
export type PaymentOrderStatus = 'pending' | 'paid' | 'cancelled' | 'expired';

export interface PaymentOrderInfo {
  orderCode: number;
  packageId: string;
  amount: number;
  credits: number;
  status: PaymentOrderStatus;
  paidAt: string | null;
  createdAt: string;
  expiredAt: string;
}

export interface CheckoutResult extends PaymentOrderInfo {
  checkoutUrl: string;
  qrCode: string; // chuỗi EMV VietQR — render bằng <QRCode value={...}/>
}

export const paymentAPI = {
  checkout: (packageId: string): Promise<CheckoutResult> =>
    fetchAPI('/payments/checkout', { method: 'POST', body: JSON.stringify({ packageId }) }),
  getOrder: (orderCode: number): Promise<PaymentOrderInfo> =>
    fetchAPI(`/payments/orders/${orderCode}`),
  syncOrder: (orderCode: number): Promise<PaymentOrderInfo> =>
    fetchAPI(`/payments/orders/${orderCode}/sync`, { method: 'POST' }),
  listOrders: (): Promise<PaymentOrderInfo[]> => fetchAPI('/payments/orders'),
};
```

- [ ] **Step 2: Compile check + commit**

Run (trong `frontend/`): `npx tsc --noEmit` (hoặc `npm run build` nếu project không có script type-check riêng — xem `frontend/package.json`).
Expected: không lỗi mới.

```bash
git add frontend/src/services/api.ts
git commit -m "feat(payment): add paymentAPI client"
```

---

### Task 8: Frontend — PaymentModal

**Files:**
- Create: `frontend/src/app/components/PaymentModal.tsx`
- Modify: `frontend/package.json` (dependency `react-qr-code`)

- [ ] **Step 1: Cài react-qr-code**

Run (trong `frontend/`): `npm install react-qr-code`

- [ ] **Step 2: Tạo PaymentModal**

Tạo `frontend/src/app/components/PaymentModal.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'react-qr-code';
import { X, ExternalLink, RefreshCw, CheckCircle2, Clock, AlertTriangle, Zap } from 'lucide-react';
import { paymentAPI, type CheckoutResult, type PaymentOrderStatus } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';

const vnd = (n: number) => n.toLocaleString('vi-VN');
const POLL_INTERVAL_MS = 3000;

interface PaymentModalProps {
  packageId: string;
  packageName: string;
  onClose: () => void;
}

type ModalState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'qr'; order: CheckoutResult; status: PaymentOrderStatus; syncing: boolean }
  | { phase: 'paid'; credits: number };

export function PaymentModal({ packageId, packageName, onClose }: PaymentModalProps) {
  const [state, setState] = useState<ModalState>({ phase: 'loading' });
  const [secondsLeft, setSecondsLeft] = useState(0);
  const orderRef = useRef<CheckoutResult | null>(null);
  const { refreshUser } = useAuth();

  // Tạo đơn khi mở modal
  useEffect(() => {
    let cancelled = false;
    paymentAPI
      .checkout(packageId)
      .then((order) => {
        if (cancelled) return;
        orderRef.current = order;
        setState({ phase: 'qr', order, status: 'pending', syncing: false });
      })
      .catch((err: any) => {
        if (!cancelled) setState({ phase: 'error', message: err?.message || 'Không tạo được đơn hàng' });
      });
    return () => { cancelled = true; };
  }, [packageId]);

  // Poll trạng thái + đếm ngược
  useEffect(() => {
    if (state.phase !== 'qr' || state.status !== 'pending') return;
    const order = state.order;

    const tick = setInterval(() => {
      const left = Math.max(0, Math.floor((new Date(order.expiredAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(left);
    }, 1000);

    const poll = setInterval(async () => {
      try {
        const info = await paymentAPI.getOrder(order.orderCode);
        if (info.status === 'paid') {
          await refreshUser(); // cập nhật credits trên Header
          setState({ phase: 'paid', credits: order.credits });
        } else if (info.status !== 'pending') {
          setState((s) => (s.phase === 'qr' ? { ...s, status: info.status } : s));
        }
      } catch { /* poll lỗi tạm thời — thử lại lần sau */ }
    }, POLL_INTERVAL_MS);

    return () => { clearInterval(tick); clearInterval(poll); };
  }, [state.phase, state.phase === 'qr' ? state.status : '', state.phase === 'qr' ? state.order.orderCode : 0]);

  // Nút "Tôi đã chuyển khoản" — đối soát chủ động (fallback khi webhook chưa tới)
  const handleSync = async () => {
    if (state.phase !== 'qr') return;
    setState({ ...state, syncing: true });
    try {
      const info = await paymentAPI.syncOrder(state.order.orderCode);
      if (info.status === 'paid') {
        await refreshUser();
        setState({ phase: 'paid', credits: state.order.credits });
      } else {
        setState({ ...state, status: info.status, syncing: false });
      }
    } catch {
      setState({ ...state, syncing: false });
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-4"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          initial={{ scale: 0.95, y: 12 }} animate={{ scale: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button onClick={onClose} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600" aria-label="Đóng">
            <X size={18} />
          </button>

          {state.phase === 'loading' && (
            <div className="py-16 text-center text-sm text-gray-500">Đang tạo đơn hàng…</div>
          )}

          {state.phase === 'error' && (
            <div className="py-10 text-center">
              <AlertTriangle className="mx-auto mb-3 text-amber-500" size={32} />
              <p className="text-sm text-gray-600">{state.message}</p>
            </div>
          )}

          {state.phase === 'qr' && state.status === 'pending' && (
            <div className="text-center">
              <h3 className="m-0 mb-1 text-[18px] font-extrabold text-gray-900">Thanh toán gói {packageName}</h3>
              <p className="m-0 mb-4 text-[13px] text-gray-500">
                Quét mã VietQR bằng app ngân hàng — <b>{vnd(state.order.amount)}đ</b>
              </p>
              <div className="mx-auto mb-4 w-fit rounded-xl border border-gray-200 bg-white p-3">
                <QRCode value={state.order.qrCode} size={200} />
              </div>
              <p className="mb-4 flex items-center justify-center gap-1.5 text-[12px] text-gray-400">
                <Clock size={12} /> Đơn hết hạn sau {mm}:{ss}
              </p>
              <div className="flex flex-col gap-2">
                <a
                  href={state.order.checkoutUrl} target="_blank" rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-3 text-[13.5px] font-bold text-white"
                >
                  Mở trang thanh toán PayOS <ExternalLink size={14} />
                </a>
                <button
                  onClick={handleSync} disabled={state.syncing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-[13.5px] font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                >
                  <RefreshCw size={14} className={state.syncing ? 'animate-spin' : ''} />
                  Tôi đã chuyển khoản
                </button>
              </div>
            </div>
          )}

          {state.phase === 'qr' && (state.status === 'expired' || state.status === 'cancelled') && (
            <div className="py-10 text-center">
              <AlertTriangle className="mx-auto mb-3 text-amber-500" size={32} />
              <p className="mb-4 text-sm text-gray-600">
                Đơn hàng đã {state.status === 'expired' ? 'hết hạn' : 'bị huỷ'}. Vui lòng tạo đơn mới.
              </p>
              <button onClick={onClose} className="rounded-xl bg-gray-900 px-5 py-2.5 text-[13px] font-bold text-white">
                Đóng
              </button>
            </div>
          )}

          {state.phase === 'paid' && (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto mb-3 text-emerald-500" size={40} />
              <h3 className="m-0 mb-1 text-[18px] font-extrabold text-gray-900">Thanh toán thành công!</h3>
              <p className="mb-5 inline-flex items-center gap-1.5 text-sm text-gray-600">
                <Zap size={14} className="text-amber-500" /> +{state.credits} credits đã vào tài khoản
              </p>
              <div>
                <button onClick={onClose} className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-[13px] font-bold text-white">
                  Bắt đầu luyện tập
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
```

(Kiểm tra `useAuth` export trong `frontend/src/contexts/AuthContext.tsx` — nếu hook tên khác, dùng đúng tên đó. `refreshUser` đã tồn tại trong context, dòng 95.)

- [ ] **Step 3: Compile check + commit**

Run (trong `frontend/`): `npm run build`
Expected: build pass.

```bash
git add frontend/src/app/components/PaymentModal.tsx frontend/package.json frontend/package-lock.json
git commit -m "feat(payment): PaymentModal with VietQR display and status polling"
```

---

### Task 9: Frontend — nối CTA PricingPage + hiển thị credits trên Header

**Files:**
- Modify: `frontend/src/app/components/PricingPage.tsx` (component `PricingPage` ~dòng 301, `TierCard` CTA button ~dòng 756-767)
- Modify: `frontend/src/app/components/Header.tsx` (khu vực `isLoggedIn` ~dòng 111)

> ⚠️ Chạy `gitnexus_impact({target: "PricingPage", direction: "upstream"})` và tương tự cho `Header` trước khi sửa, báo kết quả.

- [ ] **Step 1: Nối CTA mua gói**

Trong `PricingPage.tsx`:

1. Import PaymentModal (đầu file): `import { PaymentModal } from './PaymentModal';`
2. Trong component `PricingPage` (dòng ~301), thêm state:

```tsx
const [buyTier, setBuyTier] = useState<Tier | null>(null);
```

3. Tạo handler trong `PricingPage`:

```tsx
const handleBuy = (tier: Tier) => {
  if (tier.starterOnly) return;
  if (!isLoggedIn) { onNavigate('login'); return; }
  setBuyTier(tier);
};
```

4. Truyền `onBuy={handleBuy}` xuống mọi chỗ render `<TierCard ... />` (tìm tất cả usage của `TierCard` trong file), và thêm prop vào signature `TierCard`:

```tsx
function TierCard({ tier, onBuy }: { tier: Tier; onBuy: (t: Tier) => void }) {
```

(Giữ nguyên các prop khác nếu `TierCard` đang nhận thêm gì — xem signature thật tại dòng ~600.)

5. Nút CTA (dòng ~757) thêm onClick:

```tsx
<button
  disabled={isStarter}
  onClick={() => onBuy(tier)}
  ...giữ nguyên className...
>
```

6. Render modal ở cuối JSX của `PricingPage` (trước thẻ đóng cuối cùng):

```tsx
{buyTier && (
  <PaymentModal
    packageId={buyTier.id}
    packageName={buyTier.name}
    onClose={() => setBuyTier(null)}
  />
)}
```

- [ ] **Step 2: Hiển thị credits trên Header**

Trong `Header.tsx`, khu vực hiển thị khi `isLoggedIn` (quanh dòng 111 — đặt cạnh avatar/menu user, theo đúng markup hiện có), thêm chip credits:

```tsx
{userProfile && (
  <button
    onClick={() => onNavigate('pricing')}
    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-[12px] font-bold text-amber-700 transition hover:bg-amber-100"
    title="Số credits hiện có — bấm để nạp thêm"
  >
    <Zap size={12} />
    {userProfile.credits}
  </button>
)}
```

Import `Zap` từ `lucide-react` nếu chưa có. Kiểm tra `PageType` có giá trị `'pricing'` không (xem `App.tsx` dòng 16) — nếu trang giá có tên khác (vd `'pricing-page'`), dùng đúng tên đó.

- [ ] **Step 3: Build + commit**

Run (trong `frontend/`): `npm run build` → Expected: pass.

```bash
git add frontend/src/app/components/PricingPage.tsx frontend/src/app/components/Header.tsx
git commit -m "feat(payment): wire pricing CTAs to PaymentModal, show credits in header"
```

---

### Task 10: Verify end-to-end UI (chưa cần PayOS thật)

**Files:** không tạo file — verify bằng browser.

- [ ] **Step 1: Chạy app**

Backend: `npm run dev` (trong `backend/`). Frontend: `npm run dev` (trong `frontend/`). Mở `http://localhost:5173`.

- [ ] **Step 2: Verify flow chưa cấu hình PayOS**

1. Đăng nhập tài khoản test (memory `test-accounts.md`).
2. Header hiển thị chip credits (user cũ sẽ thấy `10` từ default).
3. Vào trang Pricing → bấm "Mua gói Cấp Tốc" → modal mở → hiện lỗi "Thanh toán chưa được cấu hình..." (vì chưa có PayOS key). Đây là hành vi đúng theo spec.
4. Chưa đăng nhập → bấm mua → chuyển sang trang login.

- [ ] **Step 3: (Khi user có PayOS key) Verify thanh toán thật**

1. Điền vào `backend/.env`:

```
PAYOS_CLIENT_ID=...
PAYOS_API_KEY=...
PAYOS_CHECKSUM_KEY=...
```

2. Restart backend. Bấm mua gói → QR hiện ra, quét bằng app ngân hàng, chuyển khoản đúng số tiền.
3. Webhook local: chạy `ngrok http 5000`, vào dashboard PayOS → Webhook URL → `https://<id>.ngrok-free.app/api/payments/webhook`. Hoặc không dùng ngrok: sau khi chuyển khoản bấm "Tôi đã chuyển khoản" (sync).
4. Modal chuyển sang "Thanh toán thành công", chip credits trên Header tăng đúng số credits của gói.

---

### Task 11: Tài liệu hướng dẫn PayOS

**Files:**
- Create: `docs/payos-setup.md`

- [ ] **Step 1: Viết hướng dẫn**

Tạo `docs/payos-setup.md`:

```markdown
# Hướng dẫn cấu hình PayOS (thanh toán VietQR)

## 1. Đăng ký tài khoản

1. Truy cập <https://payos.vn> → Đăng ký (cần CCCD để KYC).
2. Liên kết tài khoản ngân hàng nhận tiền (tài khoản cá nhân dùng được).
3. Vào **Kênh thanh toán** → tạo kênh mới → lấy 3 thông số:
   - `Client ID`
   - `API Key`
   - `Checksum Key`

## 2. Cấu hình backend

Thêm vào `backend/.env`:

```env
PAYOS_CLIENT_ID=<client id>
PAYOS_API_KEY=<api key>
PAYOS_CHECKSUM_KEY=<checksum key>
```

Restart backend. Thiếu key → API checkout trả 503 "Thanh toán chưa được cấu hình"
(server vẫn chạy bình thường, các tính năng khác không ảnh hưởng).

## 3. Webhook (tự động xác nhận thanh toán)

PayOS gọi `POST /api/payments/webhook` khi có tiền vào. URL phải public (HTTPS).

- **Production:** cấu hình trong dashboard PayOS:
  `https://<domain backend>/api/payments/webhook`
- **Dev local:** dùng ngrok:
  1. `ngrok http 5000`
  2. Dán `https://<id>.ngrok-free.app/api/payments/webhook` vào dashboard PayOS.
  3. PayOS sẽ gửi webhook test (orderCode 123) để xác nhận URL — backend trả 200.
- **Không có ngrok:** sau khi chuyển khoản, bấm nút **"Tôi đã chuyển khoản"**
  trong modal — frontend gọi endpoint sync chủ động đối soát với PayOS.

## 4. Đối soát

- Lịch sử đơn của user: `GET /api/payments/orders` (đã đăng nhập).
- Webhook lệch số tiền sẽ KHÔNG cộng credits và ghi log `error` — kiểm tra log
  + dashboard PayOS để đối soát tay.
```

- [ ] **Step 2: Commit**

```bash
git add docs/payos-setup.md
git commit -m "docs(payment): PayOS setup guide"
```

---

## Self-Review (đã chạy)

- **Spec coverage:** Model PaymentOrder (T2), User.credits (T2), packages config (T1), checkout/poll/sync/history/webhook (T5), idempotency + amount check + lazy expiry (T3), 503 thiếu key (T4/T5), PayOS lỗi → huỷ đơn + 502 (T5), frontend API (T7), modal QR + đếm ngược + sync + poll (T8), nối CTA + login redirect (T9), credits Header (T9), hướng dẫn đăng ký + ngrok (T11), test webhook scenarios (T3 — qua settlePaidOrder, signature do SDK đảm nhiệm và được smoke test ở T6).
- **Type consistency:** `settlePaidOrder/createPendingOrder/expireStaleOrder` dùng nhất quán T3→T5; `CheckoutResult/PaymentOrderInfo` nhất quán T7→T8; `getPackage` T1→T3.
- **Out of scope (đúng spec):** trừ credits khi dùng AI, expiry credits, chia sẻ nhóm, trang admin đối soát.
