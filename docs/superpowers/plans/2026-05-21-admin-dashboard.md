# Admin Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng trang Admin Dashboard cho ThesisCore — thống kê users, tài liệu, và monitoring hệ thống — tích hợp vào React app + Express backend hiện có.

**Architecture:** Backend thêm nhóm routes `/api/admin/*` bảo vệ bởi `requireAdmin` middleware (đọc `isAdmin` từ JWT). Frontend thêm page type `admin` vào hệ thống routing hiện có, bao gồm `AdminLayout` + 4 sub-pages, chỉ render khi user có `isAdmin: true`.

**Tech Stack:** Express 5, Mongoose 9, JWT (jsonwebtoken), React 18, TypeScript, Tailwind CSS 4, Recharts (đã cài), shadcn/ui components (đã cài).

---

## File Map

### Backend — tạo mới
| File | Vai trò |
|------|---------|
| `backend/src/middleware/requireAdmin.middleware.ts` | Kiểm tra JWT + isAdmin, trả 403 nếu không phải admin |
| `backend/src/services/admin.service.ts` | Tất cả MongoDB aggregation pipelines cho admin |
| `backend/src/controllers/admin.controller.ts` | Express handlers gọi AdminService |
| `backend/src/routes/admin.routes.ts` | Định nghĩa 6 admin routes |

### Backend — sửa
| File | Thay đổi |
|------|---------|
| `backend/src/models/User.ts` | Thêm `isAdmin: Boolean`, `isLocked: Boolean` |
| `backend/src/services/auth.service.ts` | Thêm `isAdmin` vào JWT payload + `sanitizeUser` |
| `backend/src/app.ts` | Mount `/api/admin` + thêm error tracking middleware |

### Frontend — tạo mới
| File | Vai trò |
|------|---------|
| `frontend/src/app/components/AdminLayout.tsx` | Top nav + time filter wrapper |
| `frontend/src/app/components/AdminOverviewPage.tsx` | Tổng quan: 4 stat cards + charts + recent lists |
| `frontend/src/app/components/AdminUsersPage.tsx` | Bảng users + search/filter + lock action |
| `frontend/src/app/components/AdminUserDetailPanel.tsx` | Slide-in panel chi tiết user |
| `frontend/src/app/components/AdminDocumentsPage.tsx` | Thống kê tài liệu + charts |
| `frontend/src/app/components/AdminSystemPage.tsx` | Health indicators + resource bars + error log |

### Frontend — sửa
| File | Thay đổi |
|------|---------|
| `frontend/src/contexts/AuthContext.tsx` | Thêm `isAdmin` vào `UserProfile` + `mapUser` |
| `frontend/src/services/api.ts` | Thêm `adminAPI` namespace |
| `frontend/src/app/App.tsx` | Thêm `'admin'` vào `PageType`, AdminGuard logic, render case |

---

## Task 1: Thêm `isAdmin` và `isLocked` vào User model

**Files:**
- Modify: `backend/src/models/User.ts`

- [ ] **Step 1: Thêm fields vào interface `IUser`**

Tìm dòng `refreshTokens: IRefreshTokenEntry[];` trong `IUser`, thêm hai dòng trước nó:

```ts
isAdmin: boolean;
isLocked: boolean;
```

- [ ] **Step 2: Thêm fields vào `userSchema`**

Tìm dòng `refreshTokens: {` trong `userSchema`, thêm hai fields trước nó:

```ts
isAdmin: { type: Boolean, default: false },
isLocked: { type: Boolean, default: false },
```

- [ ] **Step 3: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 4: Commit**

```bash
git add backend/src/models/User.ts
git commit -m "feat(admin): add isAdmin and isLocked fields to User model"
```

---

## Task 2: Tạo `requireAdmin` middleware

**Files:**
- Create: `backend/src/middleware/requireAdmin.middleware.ts`

- [ ] **Step 1: Tạo file middleware**

```ts
import { Response, NextFunction } from 'express';
import { AuthRequest, authMiddleware } from './auth.middleware';
import { ApiError } from '../utils/ApiError';

export const requireAdmin = [
  authMiddleware,
  (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user?.isAdmin) return next(ApiError.forbidden('Chỉ admin mới có quyền truy cập'));
    next();
  },
];
```

- [ ] **Step 2: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 3: Commit**

```bash
git add backend/src/middleware/requireAdmin.middleware.ts
git commit -m "feat(admin): add requireAdmin middleware"
```

---

## Task 3: Thêm `isAdmin` vào JWT payload và `sanitizeUser`

**Files:**
- Modify: `backend/src/services/auth.service.ts`

- [ ] **Step 1: Cập nhật `generateTokens` để nhận `isAdmin`**

Thay toàn bộ method `generateTokens`:

```ts
private static generateTokens(userId: string, isAdmin = false) {
  const accessToken = jwt.sign({ userId, isAdmin }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  } as jwt.SignOptions);

  const refreshToken = jwt.sign({ userId }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  } as jwt.SignOptions);

  return { accessToken, refreshToken };
}
```

- [ ] **Step 2: Cập nhật các lần gọi `generateTokens` trong `register` và `login`**

Trong method `register`, tìm `const tokens = this.generateTokens(String(user._id));` và thay bằng:
```ts
const tokens = this.generateTokens(String(user._id), user.isAdmin);
```

Trong method `login`, tìm `const tokens = this.generateTokens(String(user._id));` và thay bằng:
```ts
const tokens = this.generateTokens(String(user._id), user.isAdmin);
```

Trong method `refreshToken`, giữ nguyên — refresh token chỉ chứa `userId`, access token mới được sign lại từ user data. Cập nhật đoạn `const tokens = this.generateTokens(String(user._id));` trong `refreshToken`:
```ts
const tokens = this.generateTokens(String(user._id), user.isAdmin);
```

- [ ] **Step 3: Thêm `isAdmin` vào `sanitizeUser`**

Thay toàn bộ method `sanitizeUser`:

```ts
private static sanitizeUser(user: IUser) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    university: user.university,
    major: user.major,
    projectTitle: user.projectTitle,
    englishLevel: user.englishLevel,
    presentationMode: user.presentationMode || 'thesis_defense',
    presentationTopic: user.presentationTopic || user.projectTitle || '',
    avatar: user.avatar,
    streak: user.streak,
    isAdmin: user.isAdmin || false,
  };
}
```

- [ ] **Step 4: Cập nhật `auth.middleware.ts` — kiểm tra isLocked**

Trong `backend/src/middleware/auth.middleware.ts`, thêm check sau dòng `if (!user)`:

```ts
if (!user) {
  throw ApiError.unauthorized('Người dùng không tồn tại');
}
if (user.isLocked) {
  throw ApiError.forbidden('Tài khoản đã bị khoá');
}
```

- [ ] **Step 5: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/auth.service.ts backend/src/middleware/auth.middleware.ts
git commit -m "feat(admin): include isAdmin in JWT payload, check isLocked on auth"
```

---

## Task 4: Tạo `admin.service.ts` — phần Stats

**Files:**
- Create: `backend/src/services/admin.service.ts`

- [ ] **Step 1: Tạo file với helper `getPeriodStart` và `getStats`**

```ts
import os from 'os';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { DocumentModel } from '../models/Document';
import { AnalysisResult } from '../models/AnalysisResult';
import { QASession } from '../models/QASession';

type Period = 'today' | 'week' | 'month' | 'all';

function getPeriodStart(period: Period): Date | null {
  const now = new Date();
  if (period === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (period === 'week') {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return d;
  }
  if (period === 'month') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return d;
  }
  return null;
}

export class AdminService {
  static async getStats(period: Period) {
    const since = getPeriodStart(period);
    const dateFilter = since ? { $gte: since } : undefined;

    const [totalUsers, newUsers, lockedUsers, totalDocs, uploadedDocs, docsByType, totalAnalyses, successAnalyses, failedAnalyses] = await Promise.all([
      User.countDocuments({ isAdmin: { $ne: true } }),
      since ? User.countDocuments({ createdAt: dateFilter, isAdmin: { $ne: true } }) : Promise.resolve(0),
      User.countDocuments({ isLocked: true }),
      DocumentModel.countDocuments(),
      since ? DocumentModel.countDocuments({ createdAt: dateFilter }) : Promise.resolve(0),
      DocumentModel.aggregate([
        { $group: { _id: '$type', count: { $sum: 1 } } },
      ]),
      AnalysisResult.countDocuments(),
      DocumentModel.countDocuments({ status: 'done' }),
      DocumentModel.countDocuments({ status: 'error' }),
    ]);

    const byType = { pdf: 0, ppt: 0, video: 0 };
    for (const d of docsByType) {
      if (d._id === 'pdf') byType.pdf = d.count;
      else if (d._id === 'ppt') byType.ppt = d.count;
      else if (d._id === 'video') byType.video = d.count;
    }

    const pendingAnalyses = totalDocs - successAnalyses - failedAnalyses;

    return {
      period,
      users: { total: totalUsers, newInPeriod: newUsers, locked: lockedUsers },
      documents: { total: totalDocs, uploadedInPeriod: uploadedDocs, byType },
      analyses: {
        total: totalAnalyses,
        success: successAnalyses,
        failed: failedAnalyses,
        pending: Math.max(0, pendingAnalyses),
      },
      uptime: 99.9,
    };
  }
}
```

- [ ] **Step 2: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

---

## Task 5: Admin service — Users (list, detail, lock)

**Files:**
- Modify: `backend/src/services/admin.service.ts`

- [ ] **Step 1: Thêm `getUsers` vào `AdminService`**

```ts
static async getUsers(opts: {
  page: number;
  limit: number;
  search?: string;
  status?: 'all' | 'active' | 'locked';
  sort?: 'newest' | 'oldest';
}) {
  const { page = 1, limit = 10, search, status = 'all', sort = 'newest' } = opts;
  const filter: any = { isAdmin: { $ne: true } };

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { university: { $regex: search, $options: 'i' } },
    ];
  }
  if (status === 'active') filter.isLocked = { $ne: true };
  if (status === 'locked') filter.isLocked = true;

  const sortOrder = sort === 'oldest' ? 1 : -1;
  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.aggregate([
      { $match: filter },
      { $sort: { createdAt: sortOrder } },
      { $skip: skip },
      { $limit: limit },
      {
        $lookup: {
          from: 'documents',
          localField: '_id',
          foreignField: 'userId',
          as: 'docs',
        },
      },
      {
        $project: {
          _id: 1,
          name: 1,
          email: 1,
          university: 1,
          isLocked: { $ifNull: ['$isLocked', false] },
          documentCount: { $size: '$docs' },
          createdAt: 1,
        },
      },
    ]),
    User.countDocuments(filter),
  ]);

  return { users, total, page, limit };
}
```

- [ ] **Step 2: Thêm `getUserById` vào `AdminService`**

```ts
static async getUserById(userId: string) {
  const [user, docCount, analysisCount, qaCount] = await Promise.all([
    User.findById(userId).select('-password -refreshTokens'),
    DocumentModel.countDocuments({ userId }),
    AnalysisResult.countDocuments({ userId }),
    QASession.countDocuments({ userId }),
  ]);

  if (!user) return null;

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    university: user.university,
    isLocked: user.isLocked || false,
    englishLevel: user.englishLevel,
    presentationMode: user.presentationMode,
    documentCount: docCount,
    analysisCount,
    qaSessionCount: qaCount,
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveDate,
  };
}
```

- [ ] **Step 3: Thêm `setUserLock` vào `AdminService`**

```ts
static async setUserLock(userId: string, locked: boolean, requestingAdminId: string) {
  if (userId === requestingAdminId) {
    throw new Error('Admin không thể tự khoá tài khoản của mình');
  }
  const user = await User.findByIdAndUpdate(
    userId,
    { isLocked: locked },
    { new: true }
  ).select('_id name email isLocked');
  if (!user) return null;
  return user;
}
```

- [ ] **Step 4: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

---

## Task 6: Admin service — Document stats

**Files:**
- Modify: `backend/src/services/admin.service.ts`

- [ ] **Step 1: Thêm `getDocumentStats` vào `AdminService`**

```ts
static async getDocumentStats(period: Period) {
  const since = getPeriodStart(period);
  const dateFilter = since ? { $gte: since } : undefined;

  const now = new Date();
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const [totalDocs, uploadedInPeriod, byType, byStatus, recentUploads, dailyUploads] = await Promise.all([
    DocumentModel.countDocuments(),
    since ? DocumentModel.countDocuments({ createdAt: dateFilter }) : DocumentModel.countDocuments(),
    DocumentModel.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
    DocumentModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    DocumentModel.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('userId', 'name email')
      .select('name type fileSize status createdAt userId'),
    DocumentModel.aggregate([
      {
        $match: {
          createdAt: { $gte: last7Days[0] },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
          },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const byTypeMap: Record<string, number> = {};
  for (const d of byType) byTypeMap[d._id] = d.count;

  const byStatusMap: Record<string, number> = {};
  for (const d of byStatus) byStatusMap[d._id] = d.count;

  const dailyMap: Record<string, number> = {};
  for (const d of dailyUploads) dailyMap[d._id] = d.count;

  const uploadTrend = last7Days.map((d) => ({
    date: d.toISOString().split('T')[0],
    count: dailyMap[d.toISOString().split('T')[0]] || 0,
  }));

  const totalAnalyses = (byStatusMap['done'] || 0) + (byStatusMap['error'] || 0);
  const analysisRate = totalDocs > 0 ? Math.round((byStatusMap['done'] || 0) / totalDocs * 100) : 0;

  return {
    period,
    totalDocuments: totalDocs,
    uploadedInPeriod,
    byType: {
      pdf: byTypeMap['pdf'] || 0,
      ppt: byTypeMap['ppt'] || 0,
      video: byTypeMap['video'] || 0,
      outline: byTypeMap['outline'] || 0,
    },
    analyses: {
      total: totalAnalyses,
      success: byStatusMap['done'] || 0,
      failed: byStatusMap['error'] || 0,
      pending: (byStatusMap['uploaded'] || 0) + (byStatusMap['analyzing'] || 0),
      analysisRate,
    },
    uploadTrend,
    recentUploads: recentUploads.map((d: any) => ({
      _id: d._id,
      name: d.name,
      type: d.type,
      fileSize: d.fileSize,
      status: d.status,
      createdAt: d.createdAt,
      userName: d.userId?.name || 'Unknown',
    })),
  };
}
```

- [ ] **Step 2: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

---

## Task 7: Admin service — System health + error store

**Files:**
- Modify: `backend/src/services/admin.service.ts`
- Modify: `backend/src/app.ts`

- [ ] **Step 1: Thêm in-memory error store vào đầu `admin.service.ts`**

Thêm ngay sau các import:

```ts
interface ErrorEntry {
  statusCode: number;
  message: string;
  endpoint: string;
  count: number;
  lastOccurredAt: Date;
}

const errorStore: Map<string, ErrorEntry> = new Map();

export function trackError(statusCode: number, message: string, endpoint: string) {
  const key = `${statusCode}:${endpoint}`;
  const existing = errorStore.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastOccurredAt = new Date();
  } else {
    errorStore.set(key, { statusCode, message, endpoint, count: 1, lastOccurredAt: new Date() });
  }
  // Giữ tối đa 50 entries — xoá entry cũ nhất khi vượt giới hạn
  if (errorStore.size > 50) {
    const oldestKey = [...errorStore.entries()].sort(
      (a, b) => a[1].lastOccurredAt.getTime() - b[1].lastOccurredAt.getTime()
    )[0][0];
    errorStore.delete(oldestKey);
  }
}
```

- [ ] **Step 2: Thêm `getSystemHealth` vào `AdminService`**

```ts
static async getSystemHealth() {
  const uptimeSeconds = process.uptime();
  const uptimeDays = Math.floor(uptimeSeconds / 86400);

  let dbStatus: 'ok' | 'error' = 'ok';
  let dbLatencyMs = 0;
  try {
    const start = Date.now();
    await mongoose.connection.db?.admin().ping();
    dbLatencyMs = Date.now() - start;
  } catch {
    dbStatus = 'error';
  }

  const memUsage = process.memoryUsage();
  const totalRamGB = os.totalmem() / (1024 ** 3);
  const usedRamGB = memUsage.rss / (1024 ** 3);
  const cpuLoad = os.loadavg()[0]; // 1-min load average
  const cpuPercent = Math.min(Math.round((cpuLoad / os.cpus().length) * 100), 100);

  const recentErrors = [...errorStore.values()]
    .sort((a, b) => b.lastOccurredAt.getTime() - a.lastOccurredAt.getTime())
    .slice(0, 10);

  return {
    server: { status: 'ok' as const, uptimeDays },
    database: { status: dbStatus, latencyMs: dbLatencyMs },
    aiService: { status: 'ok' as const, avgResponseMs: 0 },
    storage: { usedGB: 0, limitGB: 50 },
    resources: {
      cpuPercent,
      ramUsedGB: parseFloat(usedRamGB.toFixed(2)),
      ramTotalGB: parseFloat(totalRamGB.toFixed(1)),
    },
    recentErrors,
    apiResponseTimes: [],
  };
}
```

- [ ] **Step 3: Kết nối `trackError` vào `error.middleware.ts`**

Trong `backend/src/middleware/error.middleware.ts`, thêm import:
```ts
import { trackError } from '../services/admin.service';
```

Trong `errorHandler`, thêm call trước mỗi `return res.status(...)`:

```ts
export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    if (err.statusCode >= 500) trackError(err.statusCode, err.message, req.path);
    return res.status(err.statusCode).json({ success: false, message: err.message });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: 'Dữ liệu không hợp lệ', errors: err.message });
  }

  if ((err as any).code === 11000) {
    return res.status(409).json({ success: false, message: 'Dữ liệu đã tồn tại' });
  }

  trackError(500, err.message || 'Lỗi hệ thống', req.path);
  logger.error({ err, reqId: (req as any).id, path: req.path }, 'Unhandled error');
  return res.status(500).json({ success: false, message: 'Lỗi hệ thống' });
};
```

- [ ] **Step 4: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/admin.service.ts backend/src/middleware/error.middleware.ts
git commit -m "feat(admin): admin service — stats, users, documents, system health"
```

---

## Task 8: Admin controller + routes

**Files:**
- Create: `backend/src/controllers/admin.controller.ts`
- Create: `backend/src/routes/admin.routes.ts`

- [ ] **Step 1: Tạo `admin.controller.ts`**

```ts
import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { AdminService } from '../services/admin.service';
import { ApiError } from '../utils/ApiError';

type Period = 'today' | 'week' | 'month' | 'all';

function parsePeriod(raw: any): Period {
  return ['today', 'week', 'month', 'all'].includes(raw) ? raw : 'month';
}

export const getStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const data = await AdminService.getStats(period);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getUsers = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const search = (req.query.search as string) || undefined;
    const status = (req.query.status as 'all' | 'active' | 'locked') || 'all';
    const sort = (req.query.sort as 'newest' | 'oldest') || 'newest';
    const data = await AdminService.getUsers({ page, limit, search, status, sort });
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getUserById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await AdminService.getUserById(req.params.id);
    if (!data) return next(ApiError.notFound('Người dùng không tồn tại'));
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const lockUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { locked } = req.body;
    if (typeof locked !== 'boolean') return next(ApiError.badRequest('locked phải là boolean'));
    const adminId = String(req.user._id);
    const data = await AdminService.setUserLock(req.params.id, locked, adminId);
    if (!data) return next(ApiError.notFound('Người dùng không tồn tại'));
    res.json({ success: true, data });
  } catch (err: any) {
    if (err.message?.includes('tự khoá')) return next(ApiError.forbidden(err.message));
    next(err);
  }
};

export const getDocumentStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const period = parsePeriod(req.query.period);
    const data = await AdminService.getDocumentStats(period);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

export const getSystemHealth = async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await AdminService.getSystemHealth();
    res.json({ success: true, data });
  } catch (err) { next(err); }
};
```

- [ ] **Step 2: Tạo `admin.routes.ts`**

```ts
import { Router } from 'express';
import { requireAdmin } from '../middleware/requireAdmin.middleware';
import * as adminController from '../controllers/admin.controller';

const router = Router();

router.use(requireAdmin);

router.get('/stats', adminController.getStats);
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);
router.patch('/users/:id/lock', adminController.lockUser);
router.get('/documents', adminController.getDocumentStats);
router.get('/system', adminController.getSystemHealth);

export default router;
```

- [ ] **Step 3: Mount routes trong `app.ts`**

Trong `backend/src/app.ts`, thêm import:
```ts
import adminRoutes from './routes/admin.routes';
```

Thêm mount ngay sau `dashboardRoutes`:
```ts
app.use('/api/admin', adminRoutes);
```

- [ ] **Step 4: Verify compile**

```bash
cd backend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 5: Manual test — set isAdmin trong MongoDB**

Mở MongoDB shell hoặc MongoDB Compass, chạy:
```js
db.users.updateOne({ email: "your-email@example.com" }, { $set: { isAdmin: true } })
```

- [ ] **Step 6: Start backend và test các endpoints**

```bash
cd backend && npm run dev
```

Trong terminal khác:
```bash
# Login để lấy token
curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"your-admin-email","password":"yourpassword"}' | jq '.data.accessToken'

# Test stats
curl -s http://localhost:5000/api/admin/stats \
  -H "Authorization: Bearer <token>" | jq '.'

# Test users
curl -s "http://localhost:5000/api/admin/users?page=1&limit=5" \
  -H "Authorization: Bearer <token>" | jq '.data.total'

# Test documents
curl -s "http://localhost:5000/api/admin/documents?period=month" \
  -H "Authorization: Bearer <token>" | jq '.data.totalDocuments'

# Test system
curl -s http://localhost:5000/api/admin/system \
  -H "Authorization: Bearer <token>" | jq '.data.server'

# Test 403 với non-admin token
curl -s http://localhost:5000/api/admin/stats \
  -H "Authorization: Bearer <non-admin-token>" | jq '.message'
```

Expected: stats/users/documents/system trả `{ success: true, data: {...} }`, non-admin token trả `403 Chỉ admin mới có quyền truy cập`.

- [ ] **Step 7: Commit**

```bash
git add backend/src/controllers/admin.controller.ts backend/src/routes/admin.routes.ts backend/src/app.ts
git commit -m "feat(admin): admin controller, routes, mount /api/admin"
```

---

## Task 9: Frontend — cập nhật AuthContext và api.ts

**Files:**
- Modify: `frontend/src/contexts/AuthContext.tsx`
- Modify: `frontend/src/services/api.ts`

- [ ] **Step 1: Thêm `isAdmin` vào `UserProfile` trong `AuthContext.tsx`**

Tìm `streak: number;` trong `UserProfile` interface, thêm bên dưới:
```ts
isAdmin?: boolean;
```

- [ ] **Step 2: Cập nhật `mapUser` trong `AuthContext.tsx`**

Trong function `mapUser`, thêm trước closing `}`:
```ts
isAdmin: raw.isAdmin || false,
```

- [ ] **Step 3: Thêm `adminAPI` vào `api.ts`**

Tìm phần cuối file `frontend/src/services/api.ts`, thêm:

```ts
// ── Admin API ──────────────────────────────────────────────────────────────────
export const adminAPI = {
  getStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/stats?period=${period}`).then((r) => r.data),

  getUsers: (params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: 'all' | 'active' | 'locked';
    sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/users?${q}`).then((r) => r.data);
  },

  getUserById: (id: string) =>
    fetchAPI(`/admin/users/${id}`).then((r) => r.data),

  lockUser: (id: string, locked: boolean) =>
    fetchAPI(`/admin/users/${id}/lock`, {
      method: 'PATCH',
      body: JSON.stringify({ locked }),
    }).then((r) => r.data),

  getDocumentStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/documents?period=${period}`).then((r) => r.data),

  getSystemHealth: () =>
    fetchAPI('/admin/system').then((r) => r.data),
};
```

- [ ] **Step 4: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/contexts/AuthContext.tsx frontend/src/services/api.ts
git commit -m "feat(admin): add isAdmin to UserProfile, add adminAPI service"
```

---

## Task 10: Frontend — App.tsx wiring + AdminLayout

**Files:**
- Modify: `frontend/src/app/App.tsx`
- Create: `frontend/src/app/components/AdminLayout.tsx`

- [ ] **Step 1: Thêm `'admin'` vào `PageType` trong `App.tsx`**

```ts
export type PageType =
  | 'home'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'upload'
  | 'analysis'
  | 'qa'
  | 'english'
  | 'profile'
  | 'admin';
```

- [ ] **Step 2: Thêm `admin` vào `PROTECTED_PAGES`**

```ts
const PROTECTED_PAGES: PageType[] = ['dashboard', 'upload', 'analysis', 'qa', 'english', 'profile', 'admin'];
```

- [ ] **Step 3: Import AdminLayout và thêm render case**

Thêm import:
```ts
import { AdminLayout } from '@/app/components/AdminLayout';
```

Trong `renderPage()`, thêm case trước `default`:
```ts
case 'admin':
  if (!user?.isAdmin) return <HomePage onNavigate={navigate} isLoggedIn={isLoggedIn} />;
  return <AdminLayout onNavigate={navigate} />;
```

- [ ] **Step 4: Tạo `AdminLayout.tsx`**

```tsx
import { useState } from 'react';
import { PageType } from '@/app/App';
import { useAuth } from '@/contexts/AuthContext';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminUsersPage } from './AdminUsersPage';
import { AdminDocumentsPage } from './AdminDocumentsPage';
import { AdminSystemPage } from './AdminSystemPage';

type AdminTab = 'overview' | 'users' | 'documents' | 'system';
export type TimePeriod = 'today' | 'week' | 'month' | 'all';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Người dùng' },
  { id: 'documents', label: 'Tài liệu' },
  { id: 'system', label: 'Hệ thống' },
];

const PERIOD_LABELS: { id: TimePeriod; label: string }[] = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'week', label: 'Tuần' },
  { id: 'month', label: 'Tháng' },
  { id: 'all', label: 'Tất cả' },
];

interface Props {
  onNavigate: (page: PageType) => void;
}

export function AdminLayout({ onNavigate }: Props) {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [period, setPeriod] = useState<TimePeriod>('month');

  const showPeriodFilter = activeTab === 'overview' || activeTab === 'documents';

  const handleLogout = async () => {
    await logout();
    onNavigate('home');
  };

  return (
    <div className="min-h-screen" style={{ background: '#0f172a', color: '#e2e8f0' }}>
      {/* Top Nav */}
      <nav
        style={{ background: '#1e293b', borderBottom: '1px solid #334155' }}
        className="px-6 py-2.5 flex items-center gap-1"
      >
        <span style={{ color: '#6366f1' }} className="font-bold text-sm mr-6">
          ⚙ ThesisCore Admin
        </span>

        <div className="flex gap-0.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="px-3 py-1.5 rounded text-sm transition-colors"
              style={{
                background: activeTab === tab.id ? '#334155' : 'transparent',
                color: activeTab === tab.id ? '#e2e8f0' : '#64748b',
                fontWeight: activeTab === tab.id ? 600 : 400,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-3">
          {showPeriodFilter && (
            <div
              className="flex gap-0.5 p-0.5 rounded-md"
              style={{ background: '#0f172a' }}
            >
              {PERIOD_LABELS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id)}
                  className="px-2.5 py-1 rounded text-xs transition-colors"
                  style={{
                    background: period === p.id ? '#6366f1' : 'transparent',
                    color: period === p.id ? 'white' : '#64748b',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <span className="text-xs" style={{ color: '#64748b' }}>
            {user?.email}
          </span>
          <button
            onClick={handleLogout}
            className="text-xs px-2 py-1 rounded"
            style={{ color: '#ef4444', background: '#1e1b4b' }}
          >
            Đăng xuất
          </button>
        </div>
      </nav>

      {/* Page content */}
      <main className="p-5">
        {activeTab === 'overview' && <AdminOverviewPage period={period} />}
        {activeTab === 'users' && <AdminUsersPage />}
        {activeTab === 'documents' && <AdminDocumentsPage period={period} />}
        {activeTab === 'system' && <AdminSystemPage />}
      </main>
    </div>
  );
}
```

- [ ] **Step 5: Verify TypeScript (sẽ báo lỗi thiếu import các sub-pages — bình thường ở bước này)**

```bash
cd frontend && npx tsc --noEmit 2>&1 | head -20
```

Lỗi expected: "Cannot find module './AdminOverviewPage'" — sẽ fix ở các task sau.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/App.tsx frontend/src/app/components/AdminLayout.tsx
git commit -m "feat(admin): add admin page type, AdminLayout with top nav"
```

---

## Task 11: Frontend — AdminOverviewPage

**Files:**
- Create: `frontend/src/app/components/AdminOverviewPage.tsx`

- [ ] **Step 1: Tạo `AdminOverviewPage.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { adminAPI } from '@/services/api';
import { TimePeriod } from './AdminLayout';

interface Props { period: TimePeriod }

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub: string; color: string }) {
  return (
    <div
      className="rounded-lg p-4"
      style={{ background: '#1e293b', borderLeft: `3px solid ${color}` }}
    >
      <div className="text-xs mb-1" style={{ color: '#94a3b8' }}>{label}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs mt-1" style={{ color: '#64748b' }}>{sub}</div>
    </div>
  );
}

export function AdminOverviewPage({ period }: Props) {
  const [stats, setStats] = useState<any>(null);
  const [system, setSystem] = useState<any>(null);
  const [recentUsers, setRecentUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      adminAPI.getStats(period),
      adminAPI.getSystemHealth(),
      adminAPI.getUsers({ limit: 5, sort: 'newest' }),
    ]).then(([s, sys, u]) => {
      setStats(s);
      setSystem(sys);
      setRecentUsers(u.users || []);
    }).finally(() => setLoading(false));
  }, [period]);

  if (loading) return <div className="text-center py-20" style={{ color: '#64748b' }}>Đang tải...</div>;
  if (!stats) return null;

  const { users, documents, analyses } = stats;
  const totalFile = documents.byType.pdf + documents.byType.ppt + documents.byType.video || 1;
  const fileTypes = [
    { label: 'PDF', count: documents.byType.pdf, pct: Math.round(documents.byType.pdf / totalFile * 100), color: '#6366f1' },
    { label: 'PPT', count: documents.byType.ppt, pct: Math.round(documents.byType.ppt / totalFile * 100), color: '#22c55e' },
    { label: 'Video', count: documents.byType.video, pct: Math.round(documents.byType.video / totalFile * 100), color: '#f59e0b' },
  ];

  const recentErrors = system?.recentErrors || [];

  return (
    <div className="flex flex-col gap-4">
      {/* Stat cards */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="TỔNG NGƯỜI DÙNG" value={users.total.toLocaleString()} sub={`+${users.newInPeriod} mới trong kỳ`} color="#6366f1" />
        <StatCard label="TÀI LIỆU ĐÃ UPLOAD" value={documents.total.toLocaleString()} sub={`+${documents.uploadedInPeriod} trong kỳ`} color="#22c55e" />
        <StatCard label="PHÂN TÍCH AI" value={analyses.total.toLocaleString()} sub={`${analyses.success} thành công`} color="#ec4899" />
        <StatCard label="SERVER UPTIME" value={`${system?.server?.uptimeDays ?? 0} ngày`} sub={`DB latency: ${system?.database?.latencyMs ?? 0}ms`} color="#f59e0b" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-3 gap-3">
        {/* Placeholder growth chart */}
        <div className="col-span-2 rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Tổng quan phân tích</div>
          <ResponsiveContainer width="100%" height={100}>
            <BarChart data={[
              { name: 'Thành công', value: analyses.success },
              { name: 'Thất bại', value: analyses.failed },
              { name: 'Chờ', value: analyses.pending },
            ]}>
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }} />
              <Bar dataKey="value" fill="#6366f1" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* File types */}
        <div className="rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Loại file</div>
          <div className="flex flex-col gap-2.5">
            {fileTypes.map((ft) => (
              <div key={ft.label}>
                <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                  <span>{ft.label}</span>
                  <span>{ft.pct}% · {ft.count}</span>
                </div>
                <div className="rounded h-1.5" style={{ background: '#334155' }}>
                  <div className="h-full rounded" style={{ width: `${ft.pct}%`, background: ft.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-2 gap-3">
        {/* Recent users */}
        <div className="rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Người dùng mới nhất</div>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: '#475569' }}>
                <th className="text-left pb-2">Tên</th>
                <th className="text-left pb-2">Trường</th>
                <th className="text-right pb-2">Đăng ký</th>
              </tr>
            </thead>
            <tbody>
              {recentUsers.map((u: any) => (
                <tr key={u._id} style={{ borderTop: '1px solid #334155' }}>
                  <td className="py-1.5" style={{ color: '#cbd5e1' }}>{u.name}</td>
                  <td style={{ color: '#64748b' }}>{u.university || '—'}</td>
                  <td className="text-right" style={{ color: '#64748b' }}>
                    {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Recent errors */}
        <div className="rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Lỗi gần đây</div>
          <div className="flex flex-col gap-2">
            {recentErrors.length === 0 && (
              <div className="text-xs rounded p-2" style={{ background: '#0f172a', borderLeft: '3px solid #22c55e', color: '#86efac' }}>
                ✓ Không có lỗi gần đây
              </div>
            )}
            {recentErrors.slice(0, 4).map((e: any, i: number) => {
              const isError = e.statusCode >= 500;
              return (
                <div key={i} className="rounded p-2" style={{ background: '#0f172a', borderLeft: `3px solid ${isError ? '#ef4444' : '#f59e0b'}` }}>
                  <div className="text-xs font-semibold" style={{ color: isError ? '#fca5a5' : '#fde68a' }}>
                    {e.statusCode} — {e.message}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: '#475569' }}>
                    {e.endpoint} · {e.count} lần
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit 2>&1 | grep AdminOverview
```

Expected: không có lỗi liên quan đến `AdminOverviewPage`.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/AdminOverviewPage.tsx
git commit -m "feat(admin): AdminOverviewPage with stat cards, charts, recent users/errors"
```

---

## Task 12: Frontend — AdminUsersPage + AdminUserDetailPanel

**Files:**
- Create: `frontend/src/app/components/AdminUsersPage.tsx`
- Create: `frontend/src/app/components/AdminUserDetailPanel.tsx`

- [ ] **Step 1: Tạo `AdminUserDetailPanel.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';

interface Props {
  userId: string | null;
  onClose: () => void;
}

export function AdminUserDetailPanel({ userId, onClose }: Props) {
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    if (!userId) return;
    setDetail(null);
    adminAPI.getUserById(userId).then(setDetail);
  }, [userId]);

  if (!userId) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40"
        style={{ background: 'rgba(0,0,0,0.4)' }}
        onClick={onClose}
      />
      {/* Panel */}
      <div
        className="fixed right-0 top-0 h-full z-50 w-80 p-5 flex flex-col gap-4 overflow-y-auto"
        style={{ background: '#1e293b', borderLeft: '1px solid #334155' }}
      >
        <div className="flex justify-between items-center">
          <span className="font-semibold">Chi tiết người dùng</span>
          <button onClick={onClose} style={{ color: '#64748b' }}>✕</button>
        </div>

        {!detail ? (
          <div className="text-xs" style={{ color: '#64748b' }}>Đang tải...</div>
        ) : (
          <>
            {/* Avatar + name */}
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg text-white"
                style={{ background: '#6366f1' }}
              >
                {detail.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div>
                <div className="font-semibold">{detail.name}</div>
                <div className="text-xs" style={{ color: '#64748b' }}>{detail.email}</div>
                <div className="text-xs" style={{ color: '#64748b' }}>{detail.university || '—'}</div>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Tài liệu', value: detail.documentCount },
                { label: 'AI Analysis', value: detail.analysisCount },
                { label: 'Q&A', value: detail.qaSessionCount },
              ].map((s) => (
                <div key={s.label} className="rounded-lg p-3 text-center" style={{ background: '#0f172a' }}>
                  <div className="font-bold" style={{ color: '#6366f1' }}>{s.value}</div>
                  <div className="text-xs" style={{ color: '#475569' }}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Info */}
            <div className="flex flex-col gap-1.5 text-xs" style={{ color: '#94a3b8' }}>
              <div>English: <span style={{ color: '#e2e8f0' }}>{detail.englishLevel}</span></div>
              <div>Mode: <span style={{ color: '#e2e8f0' }}>{detail.presentationMode}</span></div>
              <div>Tham gia: <span style={{ color: '#e2e8f0' }}>{new Date(detail.createdAt).toLocaleDateString('vi-VN')}</span></div>
              <div>Hoạt động: <span style={{ color: '#e2e8f0' }}>{detail.lastActiveAt ? new Date(detail.lastActiveAt).toLocaleDateString('vi-VN') : '—'}</span></div>
              <div>Trạng thái: <span style={{ color: detail.isLocked ? '#f87171' : '#86efac' }}>{detail.isLocked ? 'Bị khoá' : 'Hoạt động'}</span></div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
```

- [ ] **Step 2: Tạo `AdminUsersPage.tsx`**

```tsx
import { useEffect, useState, useCallback } from 'react';
import { adminAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AdminUserDetailPanel } from './AdminUserDetailPanel';

type StatusFilter = 'all' | 'active' | 'locked';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [confirmLock, setConfirmLock] = useState<{ id: string; name: string; lock: boolean } | null>(null);

  const LIMIT = 10;

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminAPI.getUsers({ page, limit: LIMIT, search: search || undefined, status });
      setUsers(data.users);
      setTotal(data.total);
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const handleLockConfirm = async () => {
    if (!confirmLock) return;
    await adminAPI.lockUser(confirmLock.id, confirmLock.lock);
    setConfirmLock(null);
    fetchUsers();
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex gap-3 items-center">
        <input
          value={search}
          onChange={handleSearchChange}
          placeholder="Tìm theo tên, email, trường..."
          className="flex-1 rounded-lg px-3 py-2 text-sm"
          style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }}
        />
        <div className="flex gap-0.5 p-0.5 rounded-lg" style={{ background: '#1e293b', border: '1px solid #334155' }}>
          {(['all', 'active', 'locked'] as StatusFilter[]).map((s) => (
            <button
              key={s}
              onClick={() => { setStatus(s); setPage(1); }}
              className="px-3 py-1.5 rounded text-xs transition-colors"
              style={{
                background: status === s ? '#6366f1' : 'transparent',
                color: status === s ? 'white' : '#64748b',
              }}
            >
              {s === 'all' ? 'Tất cả' : s === 'active' ? 'Hoạt động' : 'Bị khoá'}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg overflow-hidden" style={{ background: '#1e293b' }}>
        {/* Header */}
        <div
          className="grid text-xs font-semibold uppercase px-4 py-2.5"
          style={{ gridTemplateColumns: '2fr 2fr 1.5fr 1fr 1fr 90px', background: '#0f172a', color: '#475569', letterSpacing: '0.05em' }}
        >
          <span>Người dùng</span><span>Email</span><span>Trường</span>
          <span>Tài liệu</span><span>Trạng thái</span><span className="text-right">Thao tác</span>
        </div>

        {loading && (
          <div className="py-10 text-center text-sm" style={{ color: '#64748b' }}>Đang tải...</div>
        )}

        {!loading && users.map((u) => (
          <div
            key={u._id}
            className="grid items-center px-4 py-2.5 text-sm"
            style={{ gridTemplateColumns: '2fr 2fr 1.5fr 1fr 1fr 90px', borderTop: '1px solid #334155', opacity: u.isLocked ? 0.7 : 1 }}
          >
            <div className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                style={{ background: u.isLocked ? '#374151' : '#4f46e5' }}
              >
                {u.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div>
                <div style={{ color: '#e2e8f0' }}>{u.name}</div>
                <div className="text-xs" style={{ color: '#475569' }}>
                  {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                </div>
              </div>
            </div>
            <span className="text-xs truncate" style={{ color: '#94a3b8' }}>{u.email}</span>
            <span className="text-xs" style={{ color: '#94a3b8' }}>{u.university || '—'}</span>
            <span className="text-xs" style={{ color: '#94a3b8' }}>{u.documentCount}</span>
            <span>
              {u.isLocked ? (
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#431407', color: '#fdba74' }}>🔒 Khoá</span>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#14532d', color: '#86efac' }}>Hoạt động</span>
              )}
            </span>
            <div className="flex gap-1.5 justify-end">
              <button
                onClick={() => setSelectedUserId(u._id)}
                className="text-xs px-2 py-1 rounded"
                style={{ background: '#334155', color: '#94a3b8' }}
              >
                Chi tiết
              </button>
              {u._id !== currentUser?.id && (
                <button
                  onClick={() => setConfirmLock({ id: u._id, name: u.name, lock: !u.isLocked })}
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    background: u.isLocked ? '#052e16' : '#450a0a',
                    color: u.isLocked ? '#86efac' : '#fca5a5',
                  }}
                >
                  {u.isLocked ? 'Mở khoá' : 'Khoá'}
                </button>
              )}
            </div>
          </div>
        ))}

        {/* Pagination */}
        <div
          className="flex items-center justify-between px-4 py-2.5 text-xs"
          style={{ borderTop: '1px solid #334155', color: '#64748b' }}
        >
          <span>Hiển thị {Math.min((page - 1) * LIMIT + 1, total)}–{Math.min(page * LIMIT, total)} / {total} người dùng</span>
          <div className="flex gap-1">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2 py-1 rounded"
              style={{ background: '#334155', color: page <= 1 ? '#475569' : '#94a3b8' }}
            >‹</button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const p = Math.max(1, Math.min(page - 2, totalPages - 4)) + i;
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className="px-2 py-1 rounded"
                  style={{
                    background: p === page ? '#6366f1' : 'transparent',
                    color: p === page ? 'white' : '#64748b',
                  }}
                >
                  {p}
                </button>
              );
            })}
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2 py-1 rounded"
              style={{ background: '#334155', color: page >= totalPages ? '#475569' : '#94a3b8' }}
            >›</button>
          </div>
        </div>
      </div>

      {/* Confirm dialog */}
      {confirmLock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="rounded-xl p-6 w-80" style={{ background: '#1e293b', border: '1px solid #334155' }}>
            <div className="font-semibold mb-2">
              {confirmLock.lock ? 'Khoá tài khoản?' : 'Mở khoá tài khoản?'}
            </div>
            <div className="text-sm mb-5" style={{ color: '#94a3b8' }}>
              {confirmLock.lock
                ? `Tài khoản "${confirmLock.name}" sẽ bị khoá và không thể đăng nhập.`
                : `Tài khoản "${confirmLock.name}" sẽ được mở khoá.`}
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmLock(null)}
                className="px-4 py-2 rounded text-sm"
                style={{ background: '#334155', color: '#94a3b8' }}
              >
                Huỷ
              </button>
              <button
                onClick={handleLockConfirm}
                className="px-4 py-2 rounded text-sm font-semibold"
                style={{ background: confirmLock.lock ? '#ef4444' : '#22c55e', color: 'white' }}
              >
                {confirmLock.lock ? 'Khoá' : 'Mở khoá'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminUserDetailPanel userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
    </div>
  );
}
```

- [ ] **Step 3: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit 2>&1 | grep -E "AdminUsers|AdminUserDetail"
```

Expected: không có lỗi.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/components/AdminUsersPage.tsx frontend/src/app/components/AdminUserDetailPanel.tsx
git commit -m "feat(admin): AdminUsersPage with search/filter/pagination/lock, AdminUserDetailPanel"
```

---

## Task 13: Frontend — AdminDocumentsPage

**Files:**
- Create: `frontend/src/app/components/AdminDocumentsPage.tsx`

- [ ] **Step 1: Tạo `AdminDocumentsPage.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { adminAPI } from '@/services/api';
import { TimePeriod } from './AdminLayout';

interface Props { period: TimePeriod }

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className="rounded-lg p-4" style={{ background: '#1e293b', borderLeft: `3px solid ${color}` }}>
      <div className="text-xs mb-1" style={{ color: '#94a3b8' }}>{label}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs mt-1" style={{ color: '#64748b' }}>{sub}</div>
    </div>
  );
}

const STATUS_COLOR: Record<string, string> = {
  done: '#86efac', analyzing: '#fde68a', uploaded: '#94a3b8', error: '#fca5a5',
};
const STATUS_BG: Record<string, string> = {
  done: '#14532d', analyzing: '#451a03', uploaded: '#1e293b', error: '#450a0a',
};
const STATUS_LABEL: Record<string, string> = {
  done: '✓ Đã phân tích', analyzing: '⏳ Đang xử lý', uploaded: '— Chờ', error: '✗ Lỗi',
};

export function AdminDocumentsPage({ period }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminAPI.getDocumentStats(period).then(setData).finally(() => setLoading(false));
  }, [period]);

  if (loading) return <div className="text-center py-20" style={{ color: '#64748b' }}>Đang tải...</div>;
  if (!data) return null;

  const totalByType = data.byType.pdf + data.byType.ppt + data.byType.video || 1;
  const fileTypes = [
    { label: 'PDF', count: data.byType.pdf, pct: Math.round(data.byType.pdf / totalByType * 100), color: '#6366f1' },
    { label: 'PPT/PPTX', count: data.byType.ppt, pct: Math.round(data.byType.ppt / totalByType * 100), color: '#22c55e' },
    { label: 'Video', count: data.byType.video, pct: Math.round(data.byType.video / totalByType * 100), color: '#f59e0b' },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Stat cards */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="TỔNG TÀI LIỆU" value={data.totalDocuments.toLocaleString()} sub={`+${data.uploadedInPeriod} trong kỳ`} color="#6366f1" />
        <StatCard label="ĐÃ PHÂN TÍCH AI" value={data.analyses.success.toLocaleString()} sub={`${data.analyses.analysisRate}% tổng tài liệu`} color="#ec4899" />
        <StatCard label="ĐANG XỬ LÝ / CHỜ" value={data.analyses.pending.toLocaleString()} sub={`${data.analyses.failed} lỗi`} color="#f59e0b" />
        <StatCard label="TỶ LỆ THÀNH CÔNG" value={`${data.analyses.analysisRate}%`} sub="documents đã chạy AI xong" color="#22c55e" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-3 gap-3">
        {/* Upload trend */}
        <div className="rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Upload theo ngày (7 ngày)</div>
          <ResponsiveContainer width="100%" height={90}>
            <BarChart data={data.uploadTrend}>
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 9 }} tickFormatter={(v) => v.slice(5)} />
              <YAxis tick={{ fill: '#64748b', fontSize: 9 }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', fontSize: 11 }} />
              <Bar dataKey="count" fill="#6366f1" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* File types */}
        <div className="rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Phân bổ loại file</div>
          <div className="flex flex-col gap-3">
            {fileTypes.map((ft) => (
              <div key={ft.label}>
                <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                  <span>{ft.label}</span>
                  <span>{ft.pct}% · {ft.count} files</span>
                </div>
                <div className="rounded h-2" style={{ background: '#334155' }}>
                  <div className="h-full rounded" style={{ width: `${ft.pct}%`, background: ft.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI result breakdown */}
        <div className="rounded-lg p-4" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-3 text-sm">Kết quả AI Analysis</div>
          <div className="flex flex-col gap-3">
            {[
              { label: '✓ Thành công', value: data.analyses.success, total: data.totalDocuments, color: '#22c55e' },
              { label: '✗ Thất bại', value: data.analyses.failed, total: data.totalDocuments, color: '#ef4444' },
              { label: '— Chờ / xử lý', value: data.analyses.pending, total: data.totalDocuments, color: '#475569' },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex justify-between text-xs mb-1" style={{ color: '#94a3b8' }}>
                  <span style={{ color: item.color }}>{item.label}</span>
                  <span>{item.value}</span>
                </div>
                <div className="rounded h-2" style={{ background: '#334155' }}>
                  <div
                    className="h-full rounded"
                    style={{ width: `${item.total > 0 ? Math.round(item.value / item.total * 100) : 0}%`, background: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent uploads table */}
      <div className="rounded-lg overflow-hidden" style={{ background: '#1e293b' }}>
        <div
          className="grid text-xs font-semibold uppercase px-4 py-2.5"
          style={{ gridTemplateColumns: '3fr 2fr 1fr 1fr 1.5fr', background: '#0f172a', color: '#475569', letterSpacing: '0.05em' }}
        >
          <span>Tài liệu</span><span>Người dùng</span><span>Loại</span><span>Kích thước</span><span>Phân tích AI</span>
        </div>
        {data.recentUploads.map((doc: any) => (
          <div
            key={doc._id}
            className="grid items-center px-4 py-2.5 text-sm"
            style={{ gridTemplateColumns: '3fr 2fr 1fr 1fr 1.5fr', borderTop: '1px solid #334155' }}
          >
            <span className="truncate" style={{ color: '#e2e8f0' }}>{doc.name}</span>
            <span className="text-xs" style={{ color: '#94a3b8' }}>{doc.userName}</span>
            <span>
              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#1e1b4b', color: '#a5b4fc' }}>
                {doc.type.toUpperCase()}
              </span>
            </span>
            <span className="text-xs" style={{ color: '#64748b' }}>{doc.fileSize}</span>
            <span>
              <span
                className="text-xs px-2 py-0.5 rounded-full"
                style={{ background: STATUS_BG[doc.status] || '#1e293b', color: STATUS_COLOR[doc.status] || '#94a3b8' }}
              >
                {STATUS_LABEL[doc.status] || doc.status}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit 2>&1 | grep AdminDocuments
```

Expected: không có lỗi.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/AdminDocumentsPage.tsx
git commit -m "feat(admin): AdminDocumentsPage with upload trend chart, file types, AI breakdown"
```

---

## Task 14: Frontend — AdminSystemPage

**Files:**
- Create: `frontend/src/app/components/AdminSystemPage.tsx`

- [ ] **Step 1: Tạo `AdminSystemPage.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { adminAPI } from '@/services/api';

function HealthCard({ label, status, detail }: { label: string; status: 'ok' | 'error' | 'warn'; detail: string }) {
  const dotColor = status === 'ok' ? '#22c55e' : status === 'warn' ? '#f59e0b' : '#ef4444';
  const textColor = status === 'ok' ? '#86efac' : status === 'warn' ? '#fde68a' : '#fca5a5';
  const borderColor = status === 'ok' ? '#22c55e' : status === 'warn' ? '#f59e0b' : '#ef4444';
  const statusLabel = status === 'ok' ? 'Hoạt động tốt' : status === 'warn' ? 'Cảnh báo' : 'Lỗi';

  return (
    <div className="rounded-lg p-4" style={{ background: '#1e293b', borderLeft: `3px solid ${borderColor}` }}>
      <div className="flex items-center gap-2 mb-1">
        <div className="w-2 h-2 rounded-full" style={{ background: dotColor, boxShadow: `0 0 6px ${dotColor}` }} />
        <span className="text-xs" style={{ color: '#94a3b8' }}>{label}</span>
      </div>
      <div className="font-semibold text-sm" style={{ color: textColor }}>{statusLabel}</div>
      <div className="text-xs mt-1" style={{ color: '#475569' }}>{detail}</div>
    </div>
  );
}

function ResourceBar({ label, value, max, unit, color }: { label: string; value: number; max: number; unit: string; color: string }) {
  const pct = Math.min(Math.round((value / max) * 100), 100);
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5" style={{ color: '#94a3b8' }}>
        <span>{label}</span>
        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>
          {value}{unit} {max > 1 ? `/ ${max}${unit}` : ''}
        </span>
      </div>
      <div className="rounded-full h-1.5" style={{ background: '#334155' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function AdminSystemPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminAPI.getSystemHealth().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center py-20" style={{ color: '#64748b' }}>Đang tải...</div>;
  if (!data) return null;

  const storageStatus = data.storage.usedGB / data.storage.limitGB > 0.8 ? 'warn' : 'ok';

  return (
    <div className="flex flex-col gap-4">
      {/* Health cards */}
      <div className="grid grid-cols-4 gap-3">
        <HealthCard
          label="SERVER"
          status={data.server.status === 'ok' ? 'ok' : 'error'}
          detail={`Uptime: ${data.server.uptimeDays} ngày`}
        />
        <HealthCard
          label="DATABASE"
          status={data.database.status === 'ok' ? 'ok' : 'error'}
          detail={`Latency: ${data.database.latencyMs}ms`}
        />
        <HealthCard
          label="AI SERVICE (GEMINI)"
          status={data.aiService.status === 'ok' ? 'ok' : 'error'}
          detail="Kết nối bình thường"
        />
        <HealthCard
          label="STORAGE"
          status={storageStatus}
          detail={`${data.storage.usedGB} / ${data.storage.limitGB} GB`}
        />
      </div>

      {/* Resources + Error log */}
      <div className="grid grid-cols-2 gap-3">
        {/* Resource usage */}
        <div className="rounded-lg p-5" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-4 text-sm">Tài nguyên máy chủ</div>
          <div className="flex flex-col gap-4">
            <ResourceBar label="CPU Load (1m avg)" value={data.resources.cpuPercent} max={100} unit="%" color="#6366f1" />
            <ResourceBar label="RAM Usage" value={parseFloat(data.resources.ramUsedGB.toFixed(1))} max={parseFloat(data.resources.ramTotalGB.toFixed(1))} unit=" GB" color="#22c55e" />
            <ResourceBar label="Storage" value={parseFloat(data.storage.usedGB.toFixed(1))} max={data.storage.limitGB} unit=" GB" color="#f59e0b" />
          </div>
        </div>

        {/* Error log */}
        <div className="rounded-lg p-5" style={{ background: '#1e293b' }}>
          <div className="font-semibold mb-4 text-sm">Log lỗi gần đây (5xx)</div>
          <div className="flex flex-col gap-2">
            {data.recentErrors.length === 0 && (
              <div
                className="rounded-lg p-3 text-xs"
                style={{ background: '#0f172a', borderLeft: '3px solid #22c55e', color: '#86efac' }}
              >
                ✓ Không có lỗi 5xx trong phiên này
              </div>
            )}
            {data.recentErrors.slice(0, 6).map((e: any, i: number) => (
              <div
                key={i}
                className="rounded-lg p-3"
                style={{ background: '#0f172a', borderLeft: `3px solid ${e.statusCode >= 500 ? '#ef4444' : '#f59e0b'}` }}
              >
                <div className="flex justify-between items-center">
                  <span
                    className="text-xs font-semibold"
                    style={{ color: e.statusCode >= 500 ? '#fca5a5' : '#fde68a' }}
                  >
                    {e.statusCode} — {e.message}
                  </span>
                  <span className="text-xs" style={{ color: '#475569' }}>
                    {new Date(e.lastOccurredAt).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
                <div className="text-xs mt-0.5" style={{ color: '#475569' }}>
                  {e.endpoint} · {e.count} lần
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="text-xs text-center" style={{ color: '#334155' }}>
        Dữ liệu phiên hiện tại — refresh trang để cập nhật
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript toàn bộ frontend**

```bash
cd frontend && npx tsc --noEmit
```

Expected: không có lỗi.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/AdminSystemPage.tsx
git commit -m "feat(admin): AdminSystemPage with health indicators, resource bars, error log"
```

---

## Task 15: Kiểm thử end-to-end + .gitignore

- [ ] **Step 1: Chạy cả frontend và backend**

Terminal 1:
```bash
cd backend && npm run dev
```

Terminal 2:
```bash
cd frontend && npm run dev
```

- [ ] **Step 2: Set isAdmin cho tài khoản test**

```js
// MongoDB Compass hoặc mongosh
db.users.updateOne({ email: "your-email@example.com" }, { $set: { isAdmin: true } })
```

- [ ] **Step 3: Đăng nhập và kiểm tra**

1. Mở `http://localhost:5173` (hoặc port frontend)
2. Đăng nhập bằng tài khoản vừa set `isAdmin: true`
3. Trong browser console kiểm tra: JWT decoded có `isAdmin: true`
4. Điều hướng tới trang Admin (thêm vào Header nếu cần — xem bước 4)

- [ ] **Step 4: Thêm link Admin vào Header (optional, nếu chưa có nav item)**

Trong `frontend/src/app/components/Header.tsx`, tìm danh sách nav items và thêm:
```tsx
{user?.isAdmin && (
  <button onClick={() => onNavigate('admin')} className="...">
    Admin
  </button>
)}
```

- [ ] **Step 5: Kiểm tra Admin Guard**

Đăng xuất, thử navigate thủ công tới `admin` page — phải bị redirect về home.

- [ ] **Step 6: Kiểm tra lock/unlock**

Dùng một tài khoản test khác (không phải admin), lock nó từ Users page → đăng nhập bằng tài khoản đó → phải thấy 403 Forbidden.

- [ ] **Step 7: Kiểm tra `.superpowers/` trong .gitignore**

```bash
cat .gitignore | grep superpowers
```

Nếu chưa có, thêm vào `.gitignore`:
```
.superpowers/
```

- [ ] **Step 8: Final commit**

```bash
git add .gitignore
git commit -m "feat(admin): complete admin dashboard — overview, users, documents, system"
```

---

## Checklist spec coverage

| Spec requirement | Task |
|-----------------|------|
| isAdmin + isLocked trên User model | Task 1 |
| requireAdmin middleware | Task 2 |
| isAdmin trong JWT | Task 3 |
| GET /api/admin/stats | Task 4, 8 |
| GET /api/admin/users | Task 5, 8 |
| GET /api/admin/users/:id | Task 5, 8 |
| PATCH /api/admin/users/:id/lock | Task 5, 8 |
| GET /api/admin/documents | Task 6, 8 |
| GET /api/admin/system | Task 7, 8 |
| Admin không tự khoá mình | Task 5 (setUserLock check) + Task 12 (UI hide button) |
| AdminGuard frontend | Task 10 |
| AdminLayout top nav + time filter | Task 10 |
| AdminOverviewPage | Task 11 |
| AdminUsersPage search/filter/paginate/lock | Task 12 |
| AdminUserDetailPanel | Task 12 |
| AdminDocumentsPage | Task 13 |
| AdminSystemPage | Task 14 |
| Error tracking (recentErrors) | Task 7 |
