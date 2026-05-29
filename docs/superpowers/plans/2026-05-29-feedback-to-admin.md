# Feedback to Admin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép user đã đăng nhập gửi feedback (loại + nội dung) tới admin; lưu vào MongoDB và admin quản lý qua một tab mới trong admin panel.

**Architecture:** Theo pattern hiện có của dự án — backend `route → middleware → controller (asyncHandler/next(err)) → service → mongoose model`, validate bằng Zod, phân trang kiểu admin (`{ items, total, page, limit }`). Frontend React gọi API qua `services/api.ts`; nút nổi mở `Dialog`; admin UI là một tab trong `AdminLayout`.

**Tech Stack:** Express 5, Mongoose 9, Zod 4, nodemailer (không dùng cho feature này), React + Vite, shadcn/ui (dialog/select/textarea/button), sonner toast. Test: script ts-node độc lập dùng `node:assert` (giống `backend/tests/mediaAnalysis.normalizer.test.ts`) — dự án KHÔNG có jest/vitest.

**Spec:** `docs/superpowers/specs/2026-05-29-feedback-to-admin-design.md`

---

## File Structure

**Tạo mới (backend):**
- `backend/src/models/Feedback.ts` — Mongoose model + interface.
- `backend/src/validators/feedback.validator.ts` — Zod `createFeedbackSchema` + `updateFeedbackStatusSchema`.
- `backend/src/services/feedback.service.ts` — `FeedbackService` (create / list / setStatus).
- `backend/src/controllers/feedback.controller.ts` — handler `create` cho user.
- `backend/src/routes/feedback.routes.ts` — `POST /api/feedback`.
- `backend/tests/feedback.validator.test.ts` — unit test cho validator (logic thuần, không DB).

**Sửa (backend):**
- `backend/src/app.ts` — mount `/api/feedback`.
- `backend/src/routes/admin.routes.ts` — thêm 2 route feedback.
- `backend/src/controllers/admin.controller.ts` — thêm `getFeedback` + `updateFeedbackStatus`.
- `backend/package.json` — thêm script `test:feedback`.

**Tạo mới (frontend):**
- `frontend/src/app/components/FeedbackButton.tsx` — nút nổi + dialog.
- `frontend/src/app/components/AdminFeedbackPage.tsx` — bảng quản lý feedback.

**Sửa (frontend):**
- `frontend/src/services/api.ts` — `feedbackAPI` + mở rộng `adminAPI`.
- `frontend/src/app/App.tsx` — gắn `<FeedbackButton />`.
- `frontend/src/app/components/AdminLayout.tsx` — tab "Phản hồi".

---

## Task 1: Feedback model

**Files:**
- Create: `backend/src/models/Feedback.ts`

- [ ] **Step 1: Tạo model**

Tạo `backend/src/models/Feedback.ts` (theo đúng pattern `backend/src/models/Activity.ts`):

```typescript
import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export type FeedbackType = 'suggestion' | 'bug' | 'other';
export type FeedbackStatus = 'new' | 'resolved';

export interface IFeedback extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  userName: string;
  userEmail: string;
  type: FeedbackType;
  content: string;
  status: FeedbackStatus;
  createdAt: Date;
  updatedAt: Date;
}

const feedbackSchema = new Schema<IFeedback>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: '' },
    userEmail: { type: String, default: '' },
    type: { type: String, enum: ['suggestion', 'bug', 'other'], required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['new', 'resolved'], default: 'new', index: true },
  },
  { timestamps: true }
);

export const Feedback = mongoose.model<IFeedback>('Feedback', feedbackSchema);
```

- [ ] **Step 2: Kiểm tra biên dịch**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS (không lỗi mới liên quan tới Feedback.ts).

- [ ] **Step 3: Commit**

```bash
git add backend/src/models/Feedback.ts
git commit -m "feat(feedback): add Feedback mongoose model"
```

---

## Task 2: Validator (TDD)

**Files:**
- Create: `backend/src/validators/feedback.validator.ts`
- Test: `backend/tests/feedback.validator.test.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: Viết test thất bại trước**

Tạo `backend/tests/feedback.validator.test.ts` (theo pattern `backend/tests/mediaAnalysis.normalizer.test.ts`):

```typescript
import assert from 'assert';
import { createFeedbackSchema, updateFeedbackStatusSchema } from '../src/validators/feedback.validator';

// createFeedbackSchema: hợp lệ
const ok = createFeedbackSchema.safeParse({ type: 'bug', content: '  Có lỗi ở trang upload  ' });
assert.equal(ok.success, true);
assert.equal(ok.success && ok.data.content, 'Có lỗi ở trang upload'); // trim
assert.equal(ok.success && ok.data.type, 'bug');

// createFeedbackSchema: loại không hợp lệ
assert.equal(createFeedbackSchema.safeParse({ type: 'spam', content: 'x' }).success, false);

// createFeedbackSchema: nội dung rỗng (sau trim)
assert.equal(createFeedbackSchema.safeParse({ type: 'other', content: '   ' }).success, false);

// createFeedbackSchema: thiếu content
assert.equal(createFeedbackSchema.safeParse({ type: 'suggestion' }).success, false);

// createFeedbackSchema: content quá dài
assert.equal(createFeedbackSchema.safeParse({ type: 'other', content: 'a'.repeat(2001) }).success, false);

// updateFeedbackStatusSchema
assert.equal(updateFeedbackStatusSchema.safeParse({ status: 'resolved' }).success, true);
assert.equal(updateFeedbackStatusSchema.safeParse({ status: 'new' }).success, true);
assert.equal(updateFeedbackStatusSchema.safeParse({ status: 'done' }).success, false);

console.log('feedback.validator tests passed');
```

- [ ] **Step 2: Thêm npm script và chạy test để xác nhận FAIL**

Trong `backend/package.json`, thêm vào `"scripts"` (sau dòng `test:media`):

```json
"test:feedback": "ts-node tests/feedback.validator.test.ts",
```

Run: `cd backend && npm run test:feedback`
Expected: FAIL — không tìm thấy module `../src/validators/feedback.validator` (chưa tạo).

- [ ] **Step 3: Viết validator tối thiểu để test pass**

Tạo `backend/src/validators/feedback.validator.ts` (theo pattern `backend/src/validators/auth.validator.ts`):

```typescript
import { z } from 'zod';

export const createFeedbackSchema = z.object({
  type: z.enum(['suggestion', 'bug', 'other'], { message: 'Loại phản hồi không hợp lệ' }),
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung không được để trống')
    .max(2000, 'Nội dung tối đa 2000 ký tự'),
});

export const updateFeedbackStatusSchema = z.object({
  status: z.enum(['new', 'resolved'], { message: 'Trạng thái không hợp lệ' }),
});
```

- [ ] **Step 4: Chạy test để xác nhận PASS**

Run: `cd backend && npm run test:feedback`
Expected: PASS — in ra `feedback.validator tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/validators/feedback.validator.ts backend/tests/feedback.validator.test.ts backend/package.json
git commit -m "feat(feedback): add Zod validators with unit tests"
```

---

## Task 3: Feedback service

**Files:**
- Create: `backend/src/services/feedback.service.ts`

- [ ] **Step 1: Tạo service**

Tạo `backend/src/services/feedback.service.ts`. Phân trang mô phỏng `AdminService.getUsers` (trả `{ items, total, page, limit }`):

```typescript
import { Feedback, FeedbackType, FeedbackStatus } from '../models/Feedback';

interface ListOpts {
  page: number;
  limit: number;
  status?: 'all' | FeedbackStatus;
  type?: 'all' | FeedbackType;
  sort?: 'newest' | 'oldest';
}

export class FeedbackService {
  static async create(input: {
    userId: string;
    userName: string;
    userEmail: string;
    type: FeedbackType;
    content: string;
  }) {
    return Feedback.create({
      userId: input.userId,
      userName: input.userName,
      userEmail: input.userEmail,
      type: input.type,
      content: input.content,
    });
  }

  static async list(opts: ListOpts) {
    const { page = 1, limit = 10, status = 'all', type = 'all', sort = 'newest' } = opts;
    const filter: Record<string, unknown> = {};
    if (status !== 'all') filter.status = status;
    if (type !== 'all') filter.type = type;

    const sortOrder = sort === 'oldest' ? 1 : -1;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Feedback.find(filter)
        .sort({ createdAt: sortOrder })
        .skip(skip)
        .limit(limit)
        .select('userName userEmail type content status createdAt'),
      Feedback.countDocuments(filter),
    ]);

    return { items, total, page, limit };
  }

  static async setStatus(id: string, status: FeedbackStatus) {
    return Feedback.findByIdAndUpdate(id, { status }, { new: true }).select(
      'userName userEmail type content status createdAt'
    );
  }
}
```

- [ ] **Step 2: Kiểm tra biên dịch**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add backend/src/services/feedback.service.ts
git commit -m "feat(feedback): add FeedbackService (create/list/setStatus)"
```

---

## Task 4: User-facing controller + route

**Files:**
- Create: `backend/src/controllers/feedback.controller.ts`
- Create: `backend/src/routes/feedback.routes.ts`
- Modify: `backend/src/app.ts`

- [ ] **Step 1: Tạo controller**

Tạo `backend/src/controllers/feedback.controller.ts` (pattern `asyncHandler` như `auth.controller.ts`):

```typescript
import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { FeedbackService } from '../services/feedback.service';

export const createFeedback = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { type, content } = req.body;
  const feedback = await FeedbackService.create({
    userId: String(req.user._id),
    userName: req.user.name || '',
    userEmail: req.user.email || '',
    type,
    content,
  });
  res.status(201).json({
    success: true,
    data: { _id: feedback._id, type: feedback.type, status: feedback.status, createdAt: feedback.createdAt },
  });
});
```

- [ ] **Step 2: Tạo route**

Tạo `backend/src/routes/feedback.routes.ts` (pattern `auth.routes.ts`):

```typescript
import { Router } from 'express';
import * as feedbackController from '../controllers/feedback.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { createFeedbackSchema } from '../validators/feedback.validator';

const router = Router();

// 5 feedback / 15 phút / IP — giống resetLimiter, đủ cho người dùng thật, chặn spam.
const feedbackLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 });

router.post('/', authMiddleware, feedbackLimiter, validate(createFeedbackSchema), feedbackController.createFeedback);

export default router;
```

- [ ] **Step 3: Mount route trong app.ts**

Trong `backend/src/app.ts`:

Thêm vào nhóm "Route imports" (sau dòng `import adminRoutes from './routes/admin.routes';`):

```typescript
import feedbackRoutes from './routes/feedback.routes';
```

Thêm vào nhóm "API Routes" (sau dòng `app.use('/api/admin', adminRoutes);`):

```typescript
app.use('/api/feedback', feedbackRoutes);
```

- [ ] **Step 4: Kiểm tra biên dịch**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/controllers/feedback.controller.ts backend/src/routes/feedback.routes.ts backend/src/app.ts
git commit -m "feat(feedback): add user-facing POST /api/feedback endpoint"
```

---

## Task 5: Admin endpoints (controller + routes)

**Files:**
- Modify: `backend/src/controllers/admin.controller.ts`
- Modify: `backend/src/routes/admin.routes.ts`

- [ ] **Step 1: Thêm handler vào admin.controller.ts**

Trong `backend/src/controllers/admin.controller.ts`:

Thêm import ở đầu file (sau dòng `import { AdminService } from '../services/admin.service';`):

```typescript
import { FeedbackService } from '../services/feedback.service';
import { updateFeedbackStatusSchema } from '../validators/feedback.validator';
```

Thêm 2 handler vào cuối file (trước/ngang hàng với `getSystemHealth`, dùng cùng pattern try/catch):

```typescript
export const getFeedback = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const rawStatus = req.query.status as string;
    const rawType = req.query.type as string;
    const status = ['new', 'resolved'].includes(rawStatus) ? (rawStatus as 'new' | 'resolved') : 'all';
    const type = ['suggestion', 'bug', 'other'].includes(rawType)
      ? (rawType as 'suggestion' | 'bug' | 'other')
      : 'all';
    const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';
    const data = await FeedbackService.list({ page, limit, status, type, sort });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const updateFeedbackStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = updateFeedbackStatusSchema.safeParse(req.body);
    if (!parsed.success) return next(ApiError.badRequest('Trạng thái không hợp lệ'));
    const data = await FeedbackService.setStatus(String(req.params.id), parsed.data.status);
    if (!data) return next(ApiError.notFound('Phản hồi không tồn tại'));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};
```

> Lưu ý: `AuthRequest`, `Response`, `NextFunction`, `ApiError` đã được import sẵn ở đầu `admin.controller.ts` — không thêm lại.

- [ ] **Step 2: Thêm route vào admin.routes.ts**

Trong `backend/src/routes/admin.routes.ts`, thêm sau dòng `router.get('/system', adminController.getSystemHealth);`:

```typescript
router.get('/feedback', adminController.getFeedback);
router.patch('/feedback/:id', adminController.updateFeedbackStatus);
```

- [ ] **Step 3: Kiểm tra biên dịch**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/admin.controller.ts backend/src/routes/admin.routes.ts
git commit -m "feat(feedback): add admin list + status-update endpoints"
```

---

## Task 6: Frontend API client

**Files:**
- Modify: `frontend/src/services/api.ts`

- [ ] **Step 1: Thêm feedbackAPI**

Trong `frontend/src/services/api.ts`, thêm sau block `userAPI` (trước `documentAPI`):

```typescript
// ── Feedback API ─────────────────────────────────────────────────────────────
export const feedbackAPI = {
  submit: (type: 'suggestion' | 'bug' | 'other', content: string) =>
    fetchAPI('/feedback', { method: 'POST', body: JSON.stringify({ type, content }) }),
};
```

- [ ] **Step 2: Mở rộng adminAPI**

Trong `frontend/src/services/api.ts`, thêm vào trong object `adminAPI` (sau `getSystemHealth: ...`):

```typescript
  getFeedback: (params: {
    page?: number; limit?: number;
    status?: 'all' | 'new' | 'resolved'; type?: 'all' | 'suggestion' | 'bug' | 'other';
    sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.type && params.type !== 'all') q.set('type', params.type);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/feedback?${q}`);
  },
  updateFeedbackStatus: (id: string, status: 'new' | 'resolved') =>
    fetchAPI(`/admin/feedback/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
```

- [ ] **Step 3: Kiểm tra biên dịch**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/services/api.ts
git commit -m "feat(feedback): add frontend API client (feedbackAPI + admin methods)"
```

---

## Task 7: FeedbackButton component

**Files:**
- Create: `frontend/src/app/components/FeedbackButton.tsx`

- [ ] **Step 1: Tạo component**

Tạo `frontend/src/app/components/FeedbackButton.tsx`. Dùng các component sẵn có trong `frontend/src/app/components/ui/`:

```tsx
import { useState } from 'react';
import { MessageSquarePlus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { feedbackAPI } from '@/services/api';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/app/components/ui/dialog';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/app/components/ui/select';
import { Textarea } from '@/app/components/ui/textarea';
import { Button } from '@/app/components/ui/button';
import { Label } from '@/app/components/ui/label';

type FeedbackType = 'suggestion' | 'bug' | 'other';

const TYPE_LABELS: { value: FeedbackType; label: string }[] = [
  { value: 'suggestion', label: 'Góp ý' },
  { value: 'bug', label: 'Báo lỗi' },
  { value: 'other', label: 'Khác' },
];

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>('suggestion');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reset = () => { setType('suggestion'); setContent(''); };

  const handleSubmit = async () => {
    if (!content.trim()) {
      toast.error('Vui lòng nhập nội dung phản hồi');
      return;
    }
    setSubmitting(true);
    try {
      await feedbackAPI.submit(type, content.trim());
      toast.success('Cảm ơn bạn! Phản hồi đã được gửi tới quản trị viên.');
      setOpen(false);
      reset();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể gửi phản hồi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-6 z-40 flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-sm font-medium text-white shadow-lg transition-colors hover:bg-blue-700"
        aria-label="Gửi góp ý"
      >
        <MessageSquarePlus className="h-4 w-4" />
        Góp ý
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gửi phản hồi</DialogTitle>
            <DialogDescription>
              Góp ý hoặc báo lỗi sẽ được gửi tới quản trị viên. Chúng tôi rất trân trọng phản hồi của bạn.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="feedback-type">Loại phản hồi</Label>
              <Select value={type} onValueChange={(v) => setType(v as FeedbackType)}>
                <SelectTrigger id="feedback-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPE_LABELS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="feedback-content">Nội dung</Label>
              <Textarea
                id="feedback-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Mô tả góp ý hoặc lỗi bạn gặp..."
                rows={5}
                maxLength={2000}
              />
              <p className="text-right text-xs text-gray-400">{content.length}/2000</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              Huỷ
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Gửi phản hồi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
```

> Nếu tên export của các component ui khác (vd `dialog.tsx` không export `DialogDescription`), mở file tương ứng trong `frontend/src/app/components/ui/` để dùng đúng tên export.

- [ ] **Step 2: Kiểm tra biên dịch**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/FeedbackButton.tsx
git commit -m "feat(feedback): add floating FeedbackButton with dialog"
```

---

## Task 8: Gắn FeedbackButton vào App

**Files:**
- Modify: `frontend/src/app/App.tsx`

- [ ] **Step 1: Import component**

Trong `frontend/src/app/App.tsx`, thêm sau dòng `import { BackToTop } from '@/app/components/BackToTop';`:

```typescript
import { FeedbackButton } from '@/app/components/FeedbackButton';
```

- [ ] **Step 2: Render có điều kiện**

Trong `frontend/src/app/App.tsx`, ngay sau `<BackToTop />` (trong `AppContent` return), thêm:

```tsx
{isLoggedIn && visiblePage !== 'admin' && <FeedbackButton />}
```

> `isLoggedIn` và `visiblePage` đã có sẵn trong scope của `AppContent`.

- [ ] **Step 3: Kiểm tra biên dịch**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/App.tsx
git commit -m "feat(feedback): mount FeedbackButton for logged-in non-admin pages"
```

---

## Task 9: AdminFeedbackPage component

**Files:**
- Create: `frontend/src/app/components/AdminFeedbackPage.tsx`

- [ ] **Step 1: Tạo component**

Tạo `frontend/src/app/components/AdminFeedbackPage.tsx`. Theo style dark inline của admin (tham khảo `AdminUsersPage.tsx` để dùng cùng màu `#1e293b`/`#334155`/`#6366f1`):

```tsx
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { adminAPI } from '@/services/api';

type FeedbackType = 'suggestion' | 'bug' | 'other';
type FeedbackStatus = 'new' | 'resolved';

interface FeedbackItem {
  _id: string;
  userName: string;
  userEmail: string;
  type: FeedbackType;
  content: string;
  status: FeedbackStatus;
  createdAt: string;
}

const TYPE_LABEL: Record<FeedbackType, string> = {
  suggestion: 'Góp ý', bug: 'Báo lỗi', other: 'Khác',
};

const STATUS_OPTIONS: { value: 'all' | FeedbackStatus; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'new', label: 'Mới' },
  { value: 'resolved', label: 'Đã xử lý' },
];

const TYPE_OPTIONS: { value: 'all' | FeedbackType; label: string }[] = [
  { value: 'all', label: 'Mọi loại' },
  { value: 'suggestion', label: 'Góp ý' },
  { value: 'bug', label: 'Báo lỗi' },
  { value: 'other', label: 'Khác' },
];

export function AdminFeedbackPage() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | FeedbackType>('all');
  const [loading, setLoading] = useState(false);
  const limit = 10;

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminAPI.getFeedback({ page, limit, status: statusFilter, type: typeFilter });
      setItems(data.items);
      setTotal(data.total);
    } catch (err: any) {
      toast.error(err?.message || 'Không tải được danh sách phản hồi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [page, statusFilter, typeFilter]);

  const markResolved = async (id: string) => {
    try {
      await adminAPI.updateFeedbackStatus(id, 'resolved');
      setItems((prev) => prev.map((f) => (f._id === id ? { ...f, status: 'resolved' } : f)));
      toast.success('Đã đánh dấu xử lý');
    } catch (err: any) {
      toast.error(err?.message || 'Cập nhật thất bại');
    }
  };

  const selectStyle = { background: '#0f172a', color: '#e2e8f0', border: '1px solid #334155' };
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <h2 className="text-lg font-semibold">Phản hồi người dùng</h2>
        <span className="text-xs" style={{ color: '#64748b' }}>{total} phản hồi</span>
        <div className="ml-auto flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => { setPage(1); setStatusFilter(e.target.value as 'all' | FeedbackStatus); }}
            className="text-xs rounded px-2 py-1" style={selectStyle}
          >
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => { setPage(1); setTypeFilter(e.target.value as 'all' | FeedbackType); }}
            className="text-xs rounded px-2 py-1" style={selectStyle}
          >
            {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded-lg overflow-hidden" style={{ border: '1px solid #334155' }}>
        <table className="w-full text-sm">
          <thead style={{ background: '#1e293b' }}>
            <tr style={{ color: '#94a3b8' }}>
              <th className="text-left px-4 py-2 font-medium">Người gửi</th>
              <th className="text-left px-4 py-2 font-medium">Loại</th>
              <th className="text-left px-4 py-2 font-medium">Nội dung</th>
              <th className="text-left px-4 py-2 font-medium">Thời gian</th>
              <th className="text-left px-4 py-2 font-medium">Trạng thái</th>
              <th className="text-right px-4 py-2 font-medium">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} className="px-4 py-6 text-center" style={{ color: '#64748b' }}>Đang tải...</td></tr>
            )}
            {!loading && items.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center" style={{ color: '#64748b' }}>Chưa có phản hồi nào</td></tr>
            )}
            {!loading && items.map((f) => (
              <tr key={f._id} style={{ borderTop: '1px solid #334155' }}>
                <td className="px-4 py-2">
                  <div>{f.userName || '—'}</div>
                  <div className="text-xs" style={{ color: '#64748b' }}>{f.userEmail}</div>
                </td>
                <td className="px-4 py-2">
                  <span className="text-xs px-2 py-0.5 rounded" style={{ background: '#1e1b4b', color: '#a5b4fc' }}>
                    {TYPE_LABEL[f.type]}
                  </span>
                </td>
                <td className="px-4 py-2 max-w-md whitespace-pre-wrap break-words">{f.content}</td>
                <td className="px-4 py-2 text-xs" style={{ color: '#94a3b8' }}>
                  {new Date(f.createdAt).toLocaleString('vi-VN')}
                </td>
                <td className="px-4 py-2">
                  <span
                    className="text-xs px-2 py-0.5 rounded"
                    style={f.status === 'resolved'
                      ? { background: '#064e3b', color: '#6ee7b7' }
                      : { background: '#422006', color: '#fbbf24' }}
                  >
                    {f.status === 'resolved' ? 'Đã xử lý' : 'Mới'}
                  </span>
                </td>
                <td className="px-4 py-2 text-right">
                  {f.status === 'new' && (
                    <button
                      onClick={() => markResolved(f._id)}
                      className="text-xs px-2 py-1 rounded"
                      style={{ background: '#334155', color: '#e2e8f0' }}
                    >
                      Đánh dấu đã xử lý
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 mt-3 text-xs">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-2 py-1 rounded disabled:opacity-40" style={{ background: '#1e293b', color: '#e2e8f0' }}
          >Trước</button>
          <span style={{ color: '#64748b' }}>Trang {page}/{totalPages}</span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-2 py-1 rounded disabled:opacity-40" style={{ background: '#1e293b', color: '#e2e8f0' }}
          >Sau</button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Kiểm tra biên dịch**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/AdminFeedbackPage.tsx
git commit -m "feat(feedback): add AdminFeedbackPage with filters and pagination"
```

---

## Task 10: Thêm tab "Phản hồi" vào AdminLayout

**Files:**
- Modify: `frontend/src/app/components/AdminLayout.tsx`

- [ ] **Step 1: Import + thêm tab**

Trong `frontend/src/app/components/AdminLayout.tsx`:

Thêm import sau dòng `import { AdminSystemPage } from './AdminSystemPage';`:

```typescript
import { AdminFeedbackPage } from './AdminFeedbackPage';
```

Đổi type `AdminTab` để thêm `'feedback'`:

```typescript
type AdminTab = 'overview' | 'users' | 'documents' | 'system' | 'feedback';
```

Thêm vào mảng `TABS` (sau `{ id: 'system', label: 'Hệ thống' }`):

```typescript
  { id: 'feedback', label: 'Phản hồi' },
```

- [ ] **Step 2: Render trang khi tab active**

Trong `frontend/src/app/components/AdminLayout.tsx`, thêm sau dòng `{activeTab === 'system' && <AdminSystemPage />}`:

```tsx
        {activeTab === 'feedback' && <AdminFeedbackPage />}
```

- [ ] **Step 3: Kiểm tra biên dịch**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/components/AdminLayout.tsx
git commit -m "feat(feedback): add Phản hồi tab to admin panel"
```

---

## Task 11: Kiểm thử end-to-end thủ công + cập nhật GitNexus index

**Files:** (không sửa code; chỉ xác minh)

- [ ] **Step 1: Chạy backend + frontend**

Run (2 terminal): `cd backend && npm run dev` và `cd frontend && npm run dev`
Expected: cả hai khởi động không lỗi; `GET /api/health` trả 200.

- [ ] **Step 2: Xác minh luồng user**

- Đăng nhập tài khoản thường → thấy nút "Góp ý" góc dưới-phải (phía trên nút cuộn lên đầu trang, không đè lên nhau).
- Mở dialog, chọn "Báo lỗi", nhập nội dung, Gửi → toast thành công.
- Gửi với nội dung rỗng → bị chặn (toast lỗi, không gọi API thành công).

- [ ] **Step 3: Xác minh luồng admin**

- Đăng nhập admin → KHÔNG thấy nút "Góp ý" ở trang admin.
- Mở tab "Phản hồi" → thấy feedback vừa gửi với đúng tên/email/loại/thời gian.
- Bấm "Đánh dấu đã xử lý" → badge chuyển "Đã xử lý"; nút biến mất.
- Filter theo trạng thái/loại → danh sách lọc đúng.

- [ ] **Step 4: Chạy lại unit test validator**

Run: `cd backend && npm run test:feedback`
Expected: PASS — `feedback.validator tests passed`.

- [ ] **Step 5: Cập nhật GitNexus index**

Run: `npx gitnexus analyze` (thêm `--embeddings` nếu `.gitnexus/meta.json` có `stats.embeddings > 0`).
Expected: index cập nhật xong.

---

## Self-Review Notes

- **Spec coverage:** model (T1), validator (T2), service list/create/setStatus (T3), POST user endpoint (T4), admin GET+PATCH (T5), frontend API (T6), floating button + dialog (T7), mount có điều kiện loggedin/non-admin (T8), admin page + filter + phân trang (T9), tab admin (T10), kiểm thử (T11). Tất cả mục trong spec đều có task tương ứng.
- **Tests:** unit test tự động cho validator (logic thuần) đúng pattern dự án (`node:assert` + ts-node); service/endpoint xác minh qua kiểm thử thủ công vì dự án không có hạ tầng test DB.
- **Type consistency:** `FeedbackType`/`FeedbackStatus` định nghĩa ở model (T1), dùng nhất quán ở service (T3), validator enum khớp (T2), frontend khai báo lại đúng literal union (T6/T7/T9). Service trả `{ items, total, page, limit }` — frontend đọc `data.items`/`data.total` khớp (T9). `feedbackAPI.submit(type, content)` khớp chữ ký dùng ở T7.
- **Placeholder scan:** không còn TBD/TODO; mọi step có code/lệnh cụ thể.
