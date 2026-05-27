# Security Optimization — ThesisCore

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden the ThesisCore web app against the most critical security vulnerabilities before production deployment.

**Architecture:** 6 independent tasks ordered by risk/effort ratio. Tasks 1–4 are self-contained one-file changes. Task 5 (httpOnly cookie auth migration) is the most impactful and touches 5 files — it must be deployed atomically. Task 6 (CSP) depends on Task 5 being stable.

**Tech Stack:** Node.js + Express + TypeScript (backend), React + Vite + TypeScript (frontend), MongoDB, JWT, helmet, zod, bcryptjs, express-rate-limit.

---

## Context

The codebase has a solid security foundation (JWT rotation, bcrypt-12, magic-byte file validation, Zod input validation, Helmet HSTS). However, several high-impact vulnerabilities remain:

| # | Issue | Risk |
|---|-------|------|
| 1 | JWT refresh token stored in `localStorage` | XSS steals token → full account takeover |
| 2 | No Content Security Policy | XSS possible; no browser-level mitigation |
| 3 | Mongoose validation errors leak `err.message` | Schema field/model names disclosed |
| 4 | Admin routes have no rate limiting | Brute-force / scraping of admin data |
| 5 | Password minimum is 6 characters | Easily brute-forced |
| 6 | CORS missing `credentials: true` | httpOnly cookies blocked by browser CORS |

---

## File Map

| File | Change |
|------|--------|
| `backend/src/validators/auth.validator.ts` | Password regex + min 8 |
| `backend/src/routes/admin.routes.ts` | Add rate limiter |
| `backend/src/middleware/error.middleware.ts` | Sanitize Mongoose error body |
| `backend/src/config/cors.ts` | Add `credentials: true` |
| `backend/package.json` | Add `cookie-parser` |
| `backend/src/app.ts` | Register `cookieParser`, tighten helmet CSP |
| `backend/src/controllers/auth.controller.ts` | Set/clear httpOnly cookie |
| `backend/src/routes/auth.routes.ts` | Remove body validation on `/refresh` |
| `frontend/src/services/api.ts` | In-memory accessToken, `credentials:'include'` |
| `frontend/src/contexts/AuthContext.tsx` | Silent refresh on mount |
| `frontend/index.html` | CSP meta tag |

---

## Task 1: Password Strength Requirements

**Files:** Modify `backend/src/validators/auth.validator.ts`

- [ ] **Step 1: Update password schema**

In `backend/src/validators/auth.validator.ts`, replace line 6:

```typescript
// Before:
password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),

// After:
password: z
  .string()
  .min(8, 'Mật khẩu tối thiểu 8 ký tự')
  .regex(/[A-Z]/, 'Mật khẩu phải có ít nhất 1 chữ hoa')
  .regex(/[a-z]/, 'Mật khẩu phải có ít nhất 1 chữ thường')
  .regex(/[0-9]/, 'Mật khẩu phải có ít nhất 1 chữ số'),
```

- [ ] **Step 2: Verify validation works**

```bash
cd "C:\Student Project Defense Website\backend"
npm run dev
```

Send a POST to `http://localhost:5000/api/auth/register` with `password: "weak"`.
Expected: `400 { "success": false, "message": "..." }` with password constraint errors.

Send with `password: "StrongPass@123"`.
Expected: `201` (if email unique).

- [ ] **Step 3: Commit**

```bash
cd "C:\Student Project Defense Website"
git add backend/src/validators/auth.validator.ts
git commit -m "security: strengthen password requirements to min 8 chars + complexity"
```

---

## Task 2: Admin Route Rate Limiting

**Files:** Modify `backend/src/routes/admin.routes.ts`

- [ ] **Step 1: Add rate limiter**

Replace `backend/src/routes/admin.routes.ts` with:

```typescript
import { Router } from 'express';
import { requireAdmin } from '../middleware/requireAdmin.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import * as adminController from '../controllers/admin.controller';

const router = Router();

// requireAdmin first: unauthenticated requests fail fast and don't consume
// rate-limit slots — keeps the counter meaningful for actual admins.
router.use(requireAdmin);

// 60 requests/minute is generous for a human admin; tight enough to block scrapers.
const adminLimiter = rateLimit({ windowMs: 60 * 1000, max: 60 });
router.use(adminLimiter);

router.get('/stats', adminController.getStats);
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);
router.patch('/users/:id/lock', adminController.lockUser);
router.get('/documents', adminController.getDocumentStats);
router.get('/system', adminController.getSystemHealth);

export default router;
```

- [ ] **Step 2: Verify rate limiting**

Start the backend. Send 61 rapid `GET http://localhost:5000/api/admin/stats` requests with a valid admin JWT.
Expected: Request 61 returns `429 Too Many Requests`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/routes/admin.routes.ts
git commit -m "security: add rate limiting to admin routes (60 req/min)"
```

---

## Task 3: Sanitize Mongoose Validation Errors

**Files:** Modify `backend/src/middleware/error.middleware.ts`

- [ ] **Step 1: Replace Mongoose error handler**

In `backend/src/middleware/error.middleware.ts`, replace lines 16–21:

```typescript
// Before:
if (err.name === 'ValidationError') {
  return res.status(400).json({
    success: false,
    message: 'Dữ liệu không hợp lệ',
    errors: err.message,         // leaks schema field names + model name
  });
}

// After:
if (err.name === 'ValidationError') {
  // Extract per-field messages without leaking model names or schema paths.
  const mongooseErr = err as any;
  const fieldErrors: Record<string, string> = {};
  if (mongooseErr.errors && typeof mongooseErr.errors === 'object') {
    for (const [field, detail] of Object.entries(mongooseErr.errors)) {
      const d = detail as any;
      fieldErrors[field] = d?.message ?? 'Giá trị không hợp lệ';
    }
  }
  return res.status(400).json({
    success: false,
    message: 'Dữ liệu không hợp lệ',
    errors: fieldErrors,
  });
}
```

- [ ] **Step 2: Verify no schema leakage**

Trigger a Mongoose ValidationError by bypassing Zod (e.g., temporarily comment out the `validate` middleware on a route and POST missing required fields).
Expected response body: `{ "errors": { "fieldName": "human message" } }` — no `"User validation failed: email: ..."` strings.

- [ ] **Step 3: Commit**

```bash
git add backend/src/middleware/error.middleware.ts
git commit -m "security: sanitize Mongoose validation errors to prevent schema leakage"
```

---

## Task 4: CORS — Allow Credentials

**Files:** Modify `backend/src/config/cors.ts`

*Required before Task 5. Without this, browsers refuse to send httpOnly cookies cross-origin.*

- [ ] **Step 1: Add credentials flag**

Replace `backend/src/config/cors.ts` with:

```typescript
import cors from 'cors';
import { env } from './env';

export const corsOptions: cors.CorsOptions = {
  origin: env.FRONTEND_URL,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,    // required for httpOnly cookie + credentials:'include' fetch
};
```

- [ ] **Step 2: Verify CORS header**

Start backend. Open browser DevTools Network tab, send a request from the frontend.
Expected: Response has `Access-Control-Allow-Credentials: true` header.

- [ ] **Step 3: Commit**

```bash
git add backend/src/config/cors.ts
git commit -m "security: enable credentials in CORS for httpOnly cookie support"
```

---

## Task 5: HttpOnly Cookie Auth Migration (HIGH IMPACT)

**Problem:** Both JWT tokens live in `localStorage`, accessible to any JavaScript on the page. An XSS attack can exfiltrate them.

**Solution:**
- `accessToken` → stored in memory only (lost on page refresh; re-acquired silently via cookie)
- `refreshToken` → httpOnly cookie (never accessible to JS; browser sends it automatically)

**Deploy atomically:** Changes to backend and frontend must go out together. Backend sets the cookie; the old frontend reads `localStorage.refreshToken` (empty after migration) and breaks. Update both in one deploy.

### 5a. Install cookie-parser

- [ ] **Step 1: Install package**

```bash
cd "C:\Student Project Defense Website\backend"
npm install cookie-parser
npm install --save-dev @types/cookie-parser
```

- [ ] **Step 2: Verify install**

```bash
cat package.json | grep cookie-parser
```
Expected: `"cookie-parser": "^x.x.x"` in dependencies.

### 5b. Register cookie-parser in `app.ts`

- [ ] **Step 1: Add import and middleware**

In `backend/src/app.ts`, add after the existing imports:

```typescript
import cookieParser from 'cookie-parser';
```

And add `app.use(cookieParser());` immediately after `app.use(cors(corsOptions));`:

```typescript
// Before:
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// After:
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
```

### 5c. Update auth controller to set/clear cookie

- [ ] **Step 1: Replace `backend/src/controllers/auth.controller.ts`**

```typescript
import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/auth.middleware';
import { env } from '../config/env';

const REFRESH_COOKIE = 'refreshToken';

function setRefreshCookie(res: Response, token: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,                          // not accessible to JS
    secure: isProd,                          // HTTPS only in production
    sameSite: isProd ? 'strict' : 'lax',    // lax in dev (localhost needs it)
    maxAge: 7 * 24 * 60 * 60 * 1000,        // 7 days — matches JWT_REFRESH_EXPIRES_IN
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { httpOnly: true, sameSite: 'strict' });
}

function getDevice(req: Request): string {
  const ua = req.headers['user-agent'];
  if (typeof ua === 'string' && ua.trim()) return ua.substring(0, 200);
  return 'unknown';
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await AuthService.register(req.body, getDevice(req));
  setRefreshCookie(res, result.refreshToken);
  // Don't send refreshToken in body — it's in the httpOnly cookie now
  res.status(201).json({
    success: true,
    data: { user: result.user, accessToken: result.accessToken },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const result = await AuthService.login(email, password, getDevice(req));
  setRefreshCookie(res, result.refreshToken);
  res.json({
    success: true,
    data: { user: result.user, accessToken: result.accessToken },
  });
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  // Read refreshToken from httpOnly cookie instead of request body
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    return res.status(401).json({ success: false, message: 'Refresh token không tồn tại' });
  }
  const tokens = await AuthService.refreshToken(token, getDevice(req));
  setRefreshCookie(res, tokens.refreshToken);  // rotate the cookie too
  res.json({ success: true, data: { accessToken: tokens.accessToken } });
});

export const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  await AuthService.logout(req.user._id, token);
  clearRefreshCookie(res);
  res.json({ success: true, message: 'Đăng xuất thành công' });
});
```

### 5d. Update auth routes — remove body schema on `/refresh`

- [ ] **Step 1: Remove `refreshTokenSchema` from refresh route**

In `backend/src/routes/auth.routes.ts`, change line 14:

```typescript
// Before:
router.post('/refresh', validate(refreshTokenSchema), authController.refreshToken);

// After:
router.post('/refresh', authController.refreshToken);
```

Also remove the `refreshTokenSchema` import from line 6 if it's no longer used:
```typescript
// Before:
import { registerSchema, loginSchema, refreshTokenSchema } from '../validators/auth.validator';

// After:
import { registerSchema, loginSchema } from '../validators/auth.validator';
```

### 5e. Frontend — in-memory accessToken + `credentials: 'include'`

- [ ] **Step 1: Replace `frontend/src/services/api.ts`**

```typescript
const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

// ── In-memory token store ──────────────────────────────────────────────────────
// accessToken lives ONLY in module memory — never localStorage.
// It's intentionally lost on page reload; AuthContext calls attemptSilentRefresh()
// on mount to restore the session via the httpOnly refreshToken cookie.
let _accessToken: string | null = null;

export function getAccessToken(): string | null { return _accessToken; }
export function setAccessToken(token: string): void { _accessToken = token; }
export function clearAccessToken(): void { _accessToken = null; }

// ── Refresh mutex ──────────────────────────────────────────────────────────────
// Prevents multiple parallel calls from each triggering /auth/refresh.
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',           // sends the httpOnly refreshToken cookie
    headers: { 'Content-Type': 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        clearAccessToken();
        throw new Error('Session expired');
      }
      const json = await res.json();
      setAccessToken(json.data.accessToken);
      return json.data.accessToken as string;
    })
    .finally(() => { refreshPromise = null; });

  return refreshPromise;
}

// ── Fetch wrapper with auto-auth ───────────────────────────────────────────────
async function fetchAPI(path: string, options: RequestInit = {}): Promise<any> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.body instanceof FormData) delete headers['Content-Type'];

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });

  // Auto-refresh on 401 — the httpOnly cookie carries the refresh token
  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      headers['Authorization'] = `Bearer ${newToken}`;
      res = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });
    } catch {
      // refresh failed — fall through to throw below
    }
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'API Error');
  return data.data;
}

// ── Auth API ───────────────────────────────────────────────────────────────────
export const authAPI = {
  async login(email: string, password: string) {
    const data = await fetchAPI('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setAccessToken(data.accessToken);
    return data.user;
  },

  async register(body: {
    name: string; email: string; password: string;
    university?: string; major?: string; projectTitle?: string;
    presentationMode?: string; presentationTopic?: string; englishLevel?: string;
  }) {
    const data = await fetchAPI('/auth/register', { method: 'POST', body: JSON.stringify(body) });
    setAccessToken(data.accessToken);
    return data.user;
  },

  async logout() {
    try {
      await fetchAPI('/auth/logout', { method: 'POST' });
    } catch { /* ignore — clear local state regardless */ }
    clearAccessToken();
  },

  /** Call on app startup to silently restore a session from the httpOnly cookie. */
  async attemptSilentRefresh(): Promise<string | null> {
    try {
      return await refreshAccessToken();
    } catch {
      return null;
    }
  },
};

// ── User API ───────────────────────────────────────────────────────────────────
export const userAPI = {
  getProfile: () => fetchAPI('/users/me'),
  updateProfile: (body: Record<string, any>) => fetchAPI('/users/me', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    fetchAPI('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
};

// ── Document API ───────────────────────────────────────────────────────────────
export const documentAPI = {
  list: () => fetchAPI('/documents'),
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return fetchAPI('/documents/upload', { method: 'POST', body: form });
  },
  get: (id: string) => fetchAPI(`/documents/${id}`),
  delete: (id: string) => fetchAPI(`/documents/${id}`, { method: 'DELETE' }),
  analyze: (id: string) => fetchAPI(`/documents/${id}/analyze`, { method: 'POST' }),
  getAnalysis: (id: string) => fetchAPI(`/documents/${id}/analysis`),
};

// ── Analysis API ───────────────────────────────────────────────────────────────
export const analysisAPI = {
  getLatest: (documentId?: string) => fetchAPI(`/analysis/latest${documentId ? `?documentId=${encodeURIComponent(documentId)}` : ''}`),
  getById: (id: string) => fetchAPI(`/analysis/${id}`),
};

// ── Q&A API ────────────────────────────────────────────────────────────────────
export const qaAPI = {
  generate: (count: number, difficulty: string, documentId?: string) =>
    fetchAPI('/qa/generate', { method: 'POST', body: JSON.stringify({ count, difficulty, documentId }) }),
  submitAnswer: (sessionId: string, questionIndex: number, answer: string) =>
    fetchAPI(`/qa/sessions/${sessionId}/submit`, { method: 'POST', body: JSON.stringify({ questionIndex, answer }) }),
  getSessions: () => fetchAPI('/qa/sessions'),
  getSession: (id: string) => fetchAPI(`/qa/sessions/${id}`),
};

// ── English API ────────────────────────────────────────────────────────────────
export const englishAPI = {
  getSpecializations: () => fetchAPI('/english/specializations'),
  getVocabulary: (level?: string, category?: string, specialization?: string) => {
    const params = new URLSearchParams();
    if (level) params.set('level', level);
    if (category) params.set('category', category);
    if (specialization) params.set('specialization', specialization);
    const qs = params.toString();
    return fetchAPI(`/english/vocabulary${qs ? '?' + qs : ''}`);
  },
  getPhrases: (specialization?: string) => {
    const params = new URLSearchParams();
    if (specialization) params.set('specialization', specialization);
    const qs = params.toString();
    return fetchAPI(`/english/phrases${qs ? '?' + qs : ''}`);
  },
  getProgress: (specialization?: string) => {
    const params = new URLSearchParams();
    if (specialization) params.set('specialization', specialization);
    const qs = params.toString();
    return fetchAPI(`/english/progress${qs ? '?' + qs : ''}`);
  },
  learnWord: (word: string, specialization?: string, learned = true) =>
    fetchAPI('/english/progress', { method: 'POST', body: JSON.stringify({ word, specialization, learned }) }),
  createVocabulary: (body: Record<string, any>) =>
    fetchAPI('/english/vocabulary', { method: 'POST', body: JSON.stringify(body) }),
  updateVocabulary: (id: string, body: Record<string, any>) =>
    fetchAPI(`/english/vocabulary/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteVocabulary: (id: string) => fetchAPI(`/english/vocabulary/${id}`, { method: 'DELETE' }),
};

// ── Dashboard API ──────────────────────────────────────────────────────────────
export const dashboardAPI = {
  getStats: () => fetchAPI('/dashboard/stats'),
  getScoreHistory: () => fetchAPI('/dashboard/score-history'),
  getSkills: () => fetchAPI('/dashboard/skills'),
  getActivities: () => fetchAPI('/dashboard/activities'),
};

// ── Admin API ──────────────────────────────────────────────────────────────────
export const adminAPI = {
  getStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/stats?period=${period}`),
  getUsers: (params: {
    page?: number; limit?: number; search?: string;
    status?: 'all' | 'active' | 'locked'; sort?: 'newest' | 'oldest';
  } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    return fetchAPI(`/admin/users?${q}`);
  },
  getUserById: (id: string) => fetchAPI(`/admin/users/${id}`),
  lockUser: (id: string, locked: boolean) =>
    fetchAPI(`/admin/users/${id}/lock`, { method: 'PATCH', body: JSON.stringify({ locked }) }),
  getDocumentStats: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    fetchAPI(`/admin/documents?period=${period}`),
  getSystemHealth: () => fetchAPI('/admin/system'),
};
```

### 5f. Update `AuthContext.tsx` — silent refresh on mount

- [ ] **Step 1: Update import and session restore logic**

In `frontend/src/contexts/AuthContext.tsx`, change the import line (line 2) and the `restore` function:

```typescript
// Before:
import { authAPI, userAPI, getAccessToken, clearTokens } from '@/services/api';

// After:
import { authAPI, userAPI, clearAccessToken } from '@/services/api';
```

Replace the `useEffect` restore block (lines 42–54):

```typescript
// Before:
const restore = async () => {
  if (!getAccessToken()) { setIsLoading(false); return; }
  try {
    const profile = await userAPI.getProfile();
    setUser(mapUser(profile));
  } catch {
    clearTokens();
  }
  setIsLoading(false);
};

// After:
const restore = async () => {
  // Silent refresh: the httpOnly cookie carries the refreshToken.
  // If the cookie is absent/expired, attemptSilentRefresh() returns null
  // and the user stays logged out.
  const token = await authAPI.attemptSilentRefresh();
  if (!token) { setIsLoading(false); return; }
  try {
    const profile = await userAPI.getProfile();
    setUser(mapUser(profile));
  } catch {
    clearAccessToken();
  }
  setIsLoading(false);
};
```

### 5g. End-to-end verification

- [ ] **Step 1: Start both servers**

```bash
# Terminal 1
cd "C:\Student Project Defense Website\backend" && npm run dev

# Terminal 2
cd "C:\Student Project Defense Website\frontend" && npm run dev
```

- [ ] **Step 2: Verify cookie behavior**

1. Open browser at `http://localhost:5173`, open DevTools → Application → Cookies → `http://localhost:5000`
2. Log in → verify `refreshToken` cookie appears with `HttpOnly: true` flag
3. Open DevTools → Application → Local Storage → verify **no** `accessToken` or `refreshToken` keys
4. Run `document.cookie` in Console → verify `refreshToken` is NOT listed
5. Hard-reload the page (`Ctrl+Shift+R`) → verify you remain logged in (silent refresh fired)
6. Check Network tab → `/auth/refresh` called on page load
7. Click logout → verify cookie removed from DevTools

- [ ] **Step 3: Commit**

```bash
cd "C:\Student Project Defense Website"
git add backend/package.json backend/package-lock.json
git add backend/src/app.ts backend/src/config/cors.ts
git add backend/src/controllers/auth.controller.ts backend/src/routes/auth.routes.ts
git add frontend/src/services/api.ts frontend/src/contexts/AuthContext.tsx
git commit -m "security: migrate JWT refresh token from localStorage to httpOnly cookie"
```

---

## Task 6: Content Security Policy

**Files:** Modify `backend/src/app.ts`, `frontend/index.html`

### 6a. Tighten Helmet on the API backend

- [ ] **Step 1: Enable minimal CSP for the API**

In `backend/src/app.ts`, replace the helmet config:

```typescript
// Before:
app.use(
  helmet({
    contentSecurityPolicy: false,  // API JSON-only, no HTML to protect
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: false },
  })
);

// After:
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],       // API returns JSON, nothing to load
        frameAncestors: ["'none'"],   // prevents clickjacking on any error pages
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: false },
  })
);
```

### 6b. Add CSP meta tag to frontend

- [ ] **Step 1: Add to `frontend/index.html`**

Inside `<head>`, after the `<meta name="viewport" ...>` tag on line 6, add:

```html
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self';
  script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com 'unsafe-inline';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: https:;
  connect-src 'self' http://localhost:5000 https://www.google-analytics.com https://region1.google-analytics.com;
  font-src 'self' data:;
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self';
">
```

> **Note:** `'unsafe-inline'` on `script-src` is required only because Google Analytics injects inline scripts. If GA is removed later, drop that directive. For production deployment, update `connect-src` to replace `http://localhost:5000` with the real API URL.

- [ ] **Step 2: Verify no CSP violations**

Load the app in Chrome. Open DevTools → Console. Navigate through all features (login, upload, analysis, Q&A, admin). There should be **zero** CSP violation errors (red `Refused to...` messages).

- [ ] **Step 3: Commit**

```bash
git add backend/src/app.ts frontend/index.html
git commit -m "security: enable Content Security Policy on API and frontend"
```

---

## Verification Checklist

After all tasks are complete:

| Check | How | Expected |
|-------|-----|----------|
| No `refreshToken` in localStorage | DevTools → Application → Local Storage | Key absent |
| refreshToken cookie is httpOnly | DevTools → Application → Cookies | `HttpOnly` flag ✓ |
| `document.cookie` does not include refreshToken | Browser Console | Not listed |
| Page refresh restores session | Hard-reload while logged in | Stays logged in |
| Weak password rejected | POST `/api/auth/register` with `password: "abc123"` | 400 error |
| Admin rate limit enforced | 61 rapid admin requests | 61st returns 429 |
| CSP violations | DevTools Console during normal use | Zero red CSP errors |
| Mongoose error sanitized | Trigger validation error | No schema paths in response |

---

## Execution Order

```
Task 1 (password) → independent
Task 2 (admin rate limit) → independent
Task 3 (mongoose error) → independent
Task 4 (CORS credentials) → must be done BEFORE Task 5
Task 5 (httpOnly cookies) → 5a→5b→5c→5d→5e→5f in order, deploy backend+frontend together
Task 6 (CSP) → after Task 5 is stable
```
