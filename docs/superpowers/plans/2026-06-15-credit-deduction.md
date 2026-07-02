# Credit Deduction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trừ credit của user cho mỗi tác vụ AI thành công theo đúng bảng giá đã publish, chặn user không đủ credit bằng lỗi 402, và cập nhật số dư hiển thị ở frontend.

**Architecture:** Một file config giá (server-side source of truth) + một service thuần (`assertSufficient` pre-check, `charge` atomic post-success). 4 controller AI gọi `assertSufficient` trước khi gọi AI và `charge` sau khi AI thành công. Backend trả `creditsRemaining` trong response; một bridge nhỏ ở frontend cập nhật số dư trong AuthContext. Lỗi 402 mang message tiếng Việt tự hiển thị qua `notify.error` sẵn có.

**Tech Stack:** TypeScript, Express, Mongoose, ts-node test scripts (assert + MongoDB local 27017), React + sonner toasts.

---

## File Structure

**Backend — create:**
- `backend/src/config/credits.config.ts` — bảng giá credit per action (mirror PricingPage).
- `backend/src/services/credit.service.ts` — `assertSufficient` + `charge`.
- `backend/tests/credits.config.test.ts` — kiểm tra giá khớp.
- `backend/tests/credit.service.test.ts` — kiểm tra logic trừ (DB local).

**Backend — modify:**
- `backend/src/utils/ApiError.ts` — thêm factory `paymentRequired` (402).
- `backend/src/controllers/analysis.controller.ts` — assert (sync) + charge (trong job).
- `backend/src/controllers/qa.controller.ts` — assert + charge cho `generateQuestions`.
- `backend/src/controllers/defense.controller.ts` — assert + charge cho `startDefense`.
- `backend/src/controllers/english.controller.ts` — assert + charge cho `generateDocumentEnglishSet`.
- `backend/package.json` — thêm script chạy 2 test mới.

**Frontend — modify:**
- `frontend/src/services/api.ts` — bridge cập nhật `creditsRemaining` về AuthContext.
- `frontend/src/contexts/AuthContext.tsx` — đăng ký listener cập nhật `user.credits`.

---

## Task 1: Credit cost config

**Files:**
- Create: `backend/src/config/credits.config.ts`
- Test: `backend/tests/credits.config.test.ts`

- [ ] **Step 1: Write the failing test**

`backend/tests/credits.config.test.ts`:
```ts
import assert from 'assert';
import { CREDIT_COSTS } from '../src/config/credits.config';

// Giá phải khớp bảng usageRows trong frontend/src/app/components/PricingPage.tsx
assert.equal(CREDIT_COSTS.ANALYZE_DOCUMENT, 2);
assert.equal(CREDIT_COSTS.GENERATE_ENGLISH_SET, 1);
assert.equal(CREDIT_COSTS.GENERATE_QA, 3);
assert.equal(CREDIT_COSTS.START_DEFENSE, 5);

// Mọi cost là số nguyên dương
for (const [k, v] of Object.entries(CREDIT_COSTS)) {
  assert.ok(Number.isInteger(v) && v > 0, `cost cho ${k} phải là số nguyên dương`);
}

console.log('credits.config tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/credits.config.test.ts`
Expected: FAIL — `Cannot find module '../src/config/credits.config'`.

- [ ] **Step 3: Write minimal implementation**

`backend/src/config/credits.config.ts`:
```ts
// Nguồn sự thật phía server về chi phí credit của mỗi tác vụ AI.
// PHẢI khớp bảng `usageRows` trong frontend/src/app/components/PricingPage.tsx.
// submitAnswer (chấm Q&A text) và defense/:id/answer (chấm audio) = MIỄN PHÍ,
// đã gồm trong giá "bộ 5 câu" (GENERATE_QA) / "phiên 3 câu" (START_DEFENSE).

export const CREDIT_COSTS = {
  ANALYZE_DOCUMENT: 2, // POST /documents/:id/analyze — Phân tích Slide/Report
  GENERATE_ENGLISH_SET: 1, // POST /english/documents/:id/generate — Học từ vựng
  GENERATE_QA: 3, // POST /qa/generate — Tạo câu hỏi phản biện (bộ 5 câu)
  START_DEFENSE: 5, // POST /qa/defense/start — Mock Defense Voice (phiên 3 câu)
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/credits.config.test.ts`
Expected: PASS — `credits.config tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/config/credits.config.ts backend/tests/credits.config.test.ts
git commit -m "feat(credits): add server-side credit cost config"
```

---

## Task 2: ApiError 402 factory

**Files:**
- Modify: `backend/src/utils/ApiError.ts:17`

- [ ] **Step 1: Add the 402 factory**

In `backend/src/utils/ApiError.ts`, after the `conflict` factory (line 16) and before `internal` (line 17), add:
```ts
  static paymentRequired(msg = 'Không đủ credit') { return new ApiError(402, msg); }
```

Resulting block:
```ts
  static conflict(msg: string) { return new ApiError(409, msg); }
  static paymentRequired(msg = 'Không đủ credit') { return new ApiError(402, msg); }
  static internal(msg = 'Lỗi hệ thống') { return new ApiError(500, msg, false); }
```

- [ ] **Step 2: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors related to `ApiError.ts`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/utils/ApiError.ts
git commit -m "feat(credits): add ApiError.paymentRequired (402)"
```

---

## Task 3: Credit service (assertSufficient + charge)

**Files:**
- Create: `backend/src/services/credit.service.ts`
- Test: `backend/tests/credit.service.test.ts`

- [ ] **Step 1: Write the failing test**

`backend/tests/credit.service.test.ts` (mirror style của `tests/payment.service.test.ts` — MongoDB local):
```ts
import assert from 'assert';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { assertSufficient, charge } from '../src/services/credit.service';
import { ApiError } from '../src/utils/ApiError';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_credit_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  const user = await User.create({ name: 'U', email: 'u@test.local', password: 'password123' });
  assert.equal(user.credits, 10);
  const admin = await User.create({ name: 'A', email: 'a@test.local', password: 'password123', isAdmin: true, credits: 0 });

  // ── assertSufficient ──
  assertSufficient(user, 5); // đủ → không ném
  assert.throws(() => assertSufficient(user, 20), (e: any) => e instanceof ApiError && e.statusCode === 402);
  assertSufficient(admin, 999); // admin → không ném dù credits=0

  // ── charge happy path ──
  const r1 = await charge(user._id, 3, false);
  assert.equal(r1, 7, 'trừ 3 từ 10 còn 7');
  const u1 = await User.findById(user._id);
  assert.equal(u1!.credits, 7);

  // ── charge admin: không đổi số dư ──
  const ra = await charge(admin._id, 5, true);
  assert.equal(ra, 0, 'admin không bị trừ');
  const a1 = await User.findById(admin._id);
  assert.equal(a1!.credits, 0);

  // ── guard $gte: số dư < cost → không trừ, trả số dư cũ ──
  await User.updateOne({ _id: user._id }, { credits: 2 });
  const r2 = await charge(user._id, 5, false);
  assert.equal(r2, 2, 'không đủ tại thời điểm ghi → giữ nguyên');
  const u2 = await User.findById(user._id);
  assert.equal(u2!.credits, 2, 'không bị âm');

  // ── race: 2 charge đồng thời, số dư chỉ đủ một ──
  await User.updateOne({ _id: user._id }, { credits: 5 });
  const [c1, c2] = await Promise.all([charge(user._id, 5, false), charge(user._id, 5, false)]);
  const u3 = await User.findById(user._id);
  assert.equal(u3!.credits, 0, 'tổng trừ không vượt số dư (không âm)');
  assert.ok([c1, c2].includes(0), 'một request trừ thành công về 0');
  assert.ok([c1, c2].includes(5), 'request thua race trả số dư cũ 5');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('credit.service tests passed');
}

main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/credit.service.test.ts`
Expected: FAIL — `Cannot find module '../src/services/credit.service'`.
(Yêu cầu MongoDB local đang chạy ở `127.0.0.1:27017` — giống các test service hiện có.)

- [ ] **Step 3: Write minimal implementation**

`backend/src/services/credit.service.ts`:
```ts
import { Types } from 'mongoose';
import { User, IUser } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { logger } from '../config/logger';

/**
 * Pre-check gọi TRƯỚC khi gọi AI. Admin được miễn. Thiếu credit → ApiError 402.
 * Mục đích: chặn sớm, không tốn lượt gọi AI khi chắc chắn không đủ.
 */
export function assertSufficient(user: Pick<IUser, 'isAdmin' | 'credits'>, cost: number): void {
  if (user.isAdmin) return;
  const balance = user.credits ?? 0;
  if (balance < cost) {
    throw ApiError.paymentRequired(
      `Không đủ credit: cần ${cost}, bạn còn ${balance}. Vui lòng nạp thêm để tiếp tục.`
    );
  }
}

/**
 * Trừ credit SAU khi AI thành công. Trả về số dư mới (hoặc số dư hiện tại nếu
 * admin / thua race). Atomic + guard `$gte` chống số dư âm khi 2 request đua nhau.
 */
export async function charge(
  userId: string | Types.ObjectId,
  cost: number,
  isAdmin = false
): Promise<number> {
  if (isAdmin) {
    const u = await User.findById(userId).select('credits').lean();
    return u?.credits ?? 0;
  }
  const updated = await User.findOneAndUpdate(
    { _id: userId, credits: { $gte: cost } },
    { $inc: { credits: -cost } },
    { new: true }
  ).select('credits').lean();
  if (!updated) {
    // Đua thua: số dư đã tụt dưới cost giữa pre-check và charge. AI đã chạy xong
    // → không huỷ kết quả, không trừ, không ném lỗi. Khe hở hiếm và vô hại.
    const u = await User.findById(userId).select('credits').lean();
    logger.warn({ userId: String(userId), cost }, '[credit] charge skipped — insufficient at write time (race)');
    return u?.credits ?? 0;
  }
  return updated.credits;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/credit.service.test.ts`
Expected: PASS — `credit.service tests passed`.

- [ ] **Step 5: Add npm scripts**

In `backend/package.json` scripts, after `"test:payment-validator"` add:
```json
    "test:credits-config": "ts-node tests/credits.config.test.ts",
    "test:credit-service": "ts-node tests/credit.service.test.ts",
```

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/credit.service.ts backend/tests/credit.service.test.ts backend/package.json
git commit -m "feat(credits): add credit.service with atomic charge + pre-check"
```

---

## Task 4: Charge on document analysis (async job)

**Files:**
- Modify: `backend/src/controllers/analysis.controller.ts`

Lưu ý: `analyzeDocument` là fire-and-forget (trả 202 ngay, job chạy nền). Vì vậy:
- `assertSufficient` đặt **đồng bộ** trong handler (trả 402 ngay cho client) — TRƯỚC khi claim doc.
- `charge` đặt trong `processAnalysisJob` **sau khi** `AIService.generateAnalysis` thành công, KHÔNG charge ở nhánh `catch`. Response 202 không mang `creditsRemaining` (số dư cập nhật ở lần load profile kế tiếp).

- [ ] **Step 1: Import config + service**

Sau dòng `import { logger } from '../config/logger';` (line 13) thêm:
```ts
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';
```

- [ ] **Step 2: Add userId-based charge inside the job**

Trong `processAnalysisJob`, thêm tham số `isAdmin` và charge sau khi `doc.save()` thành công (sau line 60, trước `Activity.create`). Đổi chữ ký hàm:

Từ:
```ts
async function processAnalysisJob(
  docId: string,
  userId: string,
  presentationMode: string,
  subject?: { majorId?: string; subjectId?: string; subjectLabel?: string },
) {
```
Thành:
```ts
async function processAnalysisJob(
  docId: string,
  userId: string,
  presentationMode: string,
  isAdmin: boolean,
  subject?: { majorId?: string; subjectId?: string; subjectLabel?: string },
) {
```

Và ngay sau `await doc.save();` (line 60), thêm:
```ts
    // Chỉ trừ credit khi phân tích thành công (đã lưu doc).
    await creditService.charge(userId, CREDIT_COSTS.ANALYZE_DOCUMENT, isAdmin);
```

- [ ] **Step 3: Pre-check in handler + pass isAdmin to job**

Trong `analyzeDocument`, ngay đầu handler (trước khi claim doc, trước line 93 `const stuckCutoff`), thêm:
```ts
  // Chặn sớm nếu không đủ credit — tránh claim doc & tốn lượt AI.
  creditService.assertSufficient(req.user!, CREDIT_COSTS.ANALYZE_DOCUMENT);
```

Và cập nhật lời gọi job (line 120) để truyền `isAdmin`:

Từ:
```ts
  void processAnalysisJob(String(doc._id), String(req.user!._id), presentationMode, {
    majorId,
    subjectId,
    subjectLabel,
  });
```
Thành:
```ts
  void processAnalysisJob(String(doc._id), String(req.user!._id), presentationMode, !!req.user!.isAdmin, {
    majorId,
    subjectId,
    subjectLabel,
  });
```

- [ ] **Step 4: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `analysis.controller.ts`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/controllers/analysis.controller.ts
git commit -m "feat(credits): charge 2 credits on successful document analysis"
```

---

## Task 5: Charge on Q&A question generation

**Files:**
- Modify: `backend/src/controllers/qa.controller.ts`

- [ ] **Step 1: Import config + service**

Sau dòng `import { completedQAFilter } from '../utils/qaFilters';` (line 12) thêm:
```ts
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';
```

- [ ] **Step 2: Pre-check before AI, charge after success**

Trong `generateQuestions`: thêm pre-check ngay sau khi xác định `doc` hợp lệ (sau line 35, sau block kiểm tra `sessionId`):
```ts
  creditService.assertSufficient(req.user!, CREDIT_COSTS.GENERATE_QA);
```

Sau khi tạo `session` (sau line 64 `});`) và trước `res...`, thay block trả response (line 66):

Từ:
```ts
  res.status(201).json({ success: true, data: session });
```
Thành:
```ts
  const creditsRemaining = await creditService.charge(
    req.user!._id,
    CREDIT_COSTS.GENERATE_QA,
    !!req.user!.isAdmin
  );
  res.status(201).json({ success: true, data: { ...session.toObject(), creditsRemaining } });
```

- [ ] **Step 3: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `qa.controller.ts`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/qa.controller.ts
git commit -m "feat(credits): charge 3 credits on Q&A question generation"
```

---

## Task 6: Charge on Mock Defense start

**Files:**
- Modify: `backend/src/controllers/defense.controller.ts`

- [ ] **Step 1: Import config + service**

Sau dòng `import { defenseAnswerSchema } from '../validators/defense.validator';` (line 10) thêm:
```ts
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';
```

- [ ] **Step 2: Pre-check before AI, charge after success**

Trong `startDefense`: thêm pre-check sau khi xác định `doc` hợp lệ (sau line 25, sau block `sessionId`):
```ts
  creditService.assertSufficient(req.user!, CREDIT_COSTS.START_DEFENSE);
```

Thay block trả response (line 55):

Từ:
```ts
  res.status(201).json({ success: true, data: session });
```
Thành:
```ts
  const creditsRemaining = await creditService.charge(
    req.user!._id,
    CREDIT_COSTS.START_DEFENSE,
    !!req.user!.isAdmin
  );
  res.status(201).json({ success: true, data: { ...session.toObject(), creditsRemaining } });
```

- [ ] **Step 3: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `defense.controller.ts`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/defense.controller.ts
git commit -m "feat(credits): charge 5 credits on mock defense start"
```

---

## Task 7: Charge on English set generation

**Files:**
- Modify: `backend/src/controllers/english.controller.ts`

Lưu ý: chỉ charge khi **thực sự sinh mới** (qua AI). Các nhánh trả cache (line 283-285), 422 (video / thiếu text), và E11000 (line 320-323) KHÔNG charge.

- [ ] **Step 1: Import config + service**

Sau dòng `import { AIService } from '../services/ai.service';` (line 19) thêm:
```ts
import { CREDIT_COSTS } from '../config/credits.config';
import * as creditService from '../services/credit.service';
```

- [ ] **Step 2: Pre-check after cache miss, before AI**

Trong `generateDocumentEnglishSet`, sau block trả cache (sau line 285 `}`) và trước block kiểm tra `document.type === 'video'` (line 288), thêm:
```ts
  // Sắp gọi AI sinh mới → chặn sớm nếu không đủ credit.
  creditService.assertSufficient(req.user!, CREDIT_COSTS.GENERATE_ENGLISH_SET);
```

- [ ] **Step 3: Charge after successful generation**

Thay block trả response cuối (line 334):

Từ:
```ts
  res.json({ success: true, data: set });
```
Thành:
```ts
  const creditsRemaining = await creditService.charge(
    req.user!._id,
    CREDIT_COSTS.GENERATE_ENGLISH_SET,
    !!req.user!.isAdmin
  );
  res.json({ success: true, data: { ...set.toObject(), creditsRemaining } });
```

- [ ] **Step 4: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `english.controller.ts`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/controllers/english.controller.ts
git commit -m "feat(credits): charge 1 credit on English set generation"
```

---

## Task 8: Frontend — live balance update + 402 handling

**Files:**
- Modify: `frontend/src/services/api.ts`
- Modify: `frontend/src/contexts/AuthContext.tsx`

Cơ chế: một "bridge" module-level trong `api.ts`. Khi bất kỳ response nào có `data.creditsRemaining` là số, bridge gọi listener đã đăng ký để cập nhật `user.credits`. AuthContext đăng ký listener đó. Như vậy qa/defense/english cập nhật số dư tức thì mà không phải sửa từng call site. Lỗi 402 đã tự hiển thị qua `notify.error` sẵn có ở các call site (message tiếng Việt do backend trả).

Analyze (202) không kèm `creditsRemaining` (charge chạy nền) → số dư cập nhật ở lần load profile kế tiếp; chấp nhận được.

- [ ] **Step 1: Add the bridge in api.ts**

Ở đầu `frontend/src/services/api.ts` (sau các import, trước `fetchAPI`), thêm:
```ts
// Bridge cập nhật số dư credit: backend trả `creditsRemaining` trong `data` của
// các tác vụ AI có tính phí. AuthContext đăng ký listener để cập nhật user.credits.
let creditsListener: ((credits: number) => void) | null = null;
export function setCreditsListener(fn: ((credits: number) => void) | null) {
  creditsListener = fn;
}
```

Trong `fetchAPI`, ngay trước `return data.data;` (line 124), thêm:
```ts
  if (data?.data && typeof data.data.creditsRemaining === 'number') {
    creditsListener?.(data.data.creditsRemaining);
  }
```

- [ ] **Step 2: Register the listener in AuthContext**

Trong `frontend/src/contexts/AuthContext.tsx`, cập nhật import dòng 2:

Từ:
```ts
import { authAPI, userAPI, clearAccessToken } from '@/services/api';
```
Thành:
```ts
import { authAPI, userAPI, clearAccessToken, setCreditsListener } from '@/services/api';
```

Sau `useEffect` restore session (sau line 60, đóng `}, []);`), thêm effect đăng ký listener:
```ts
  // Cập nhật số dư credit khi tác vụ AI trả creditsRemaining.
  useEffect(() => {
    setCreditsListener((credits: number) => {
      setUser((prev) => (prev ? { ...prev, credits } : prev));
    });
    return () => setCreditsListener(null);
  }, []);
```

- [ ] **Step 3: Verify frontend builds**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors in `api.ts` / `AuthContext.tsx`.

- [ ] **Step 4: Manual sanity — 402 message path (no code change)**

Xác nhận các call site đã hiển thị message 402 qua `notify.error(e, fallback)`:
- `frontend/src/app/components/QASimulatorPage.tsx:308,437` (generate)
- `frontend/src/app/components/defense/DefenseSetup.tsx:96` (start)
- `frontend/src/app/components/EnglishLearningPage.tsx` (generateDocumentSet, quanh line 345)
Khi backend trả 402, `err.message` = "Không đủ credit: cần X, bạn còn Y..." sẽ hiện qua toast. Không cần sửa code; chỉ xác nhận đường đi.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/services/api.ts frontend/src/contexts/AuthContext.tsx
git commit -m "feat(credits): live-update credit balance + surface 402 in frontend"
```

---

## Task 9: Full verification + reindex

- [ ] **Step 1: Run new + related backend tests**

Run:
```bash
cd backend && npx ts-node tests/credits.config.test.ts && npx ts-node tests/credit.service.test.ts && npx ts-node tests/payment.service.test.ts
```
Expected: all three print `... tests passed` (yêu cầu MongoDB local).

- [ ] **Step 2: Typecheck cả hai phía**

Run: `cd backend && npx tsc --noEmit` rồi `cd ../frontend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Refresh GitNexus index**

Run: `npx gitnexus analyze` (thêm `--embeddings` nếu `.gitnexus/meta.json` `stats.embeddings` > 0).

---

## Self-Review Notes

**Spec coverage:**
- Bảng giá → endpoint: Task 1 (config) + Tasks 4–7 (4 endpoint). submit/defense-answer = miễn phí (không đụng tới). ✓
- "Chỉ trừ khi AI thành công": charge đặt sau AI/sau save, không ở nhánh catch (Tasks 4–7). ✓
- Admin miễn trừ: `assertSufficient` return sớm + `charge(..., isAdmin)` no-op (Task 3, truyền `!!req.user!.isAdmin` ở mọi call). ✓
- Lỗi 402: `ApiError.paymentRequired` (Task 2) + assertSufficient (Task 3) + hiển thị FE (Task 8). ✓
- Cập nhật số dư FE qua creditsRemaining: bridge (Task 8); analyze lag-tới-profile-load đã ghi chú. ✓
- Atomic chống race: guard `$gte` + test race (Task 3). ✓

**Type consistency:** `assertSufficient(user, cost)` và `charge(userId, cost, isAdmin)` dùng nhất quán ở mọi call site; `CREDIT_COSTS` keys (ANALYZE_DOCUMENT/GENERATE_ENGLISH_SET/GENERATE_QA/START_DEFENSE) khớp giữa config, controller và test. `setCreditsListener` định nghĩa ở api.ts, dùng ở AuthContext. ✓

**Known minor limitation (chấp nhận, YAGNI):** số dư sau `analyze` chỉ cập nhật ở lần load profile kế tiếp (job nền không trả creditsRemaining về 202).
