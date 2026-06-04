# Audit Batch Fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix six audit findings — secrets hygiene, vocabulary authorization, admin-on-admin lock, dead avatar feature, oversized JS bundle, and a hard-coded refresh-cookie TTL.

**Architecture:** All work lands on branch `fix/audit-batch` (already created off `master`, spec cherry-picked). Backend is Express + Mongoose + TypeScript; frontend is React + Vite. Each task is one focused commit, ordered by risk. Pure logic is extracted into testable helpers and covered by `ts-node` smoke tests matching the existing test culture (`backend/tests/*.test.ts`); query-filter and UI changes are verified by `tsc`/`vite build` plus manual smoke.

**Tech Stack:** TypeScript, Express, Mongoose, multer, React, Vite, ts-node (test runner), GitNexus (impact analysis per `CLAUDE.md`).

---

## Conventions for every task

- **Spec reference:** `docs/superpowers/specs/2026-06-04-audit-fixes-design.md`.
- **GitNexus rule (from `CLAUDE.md`):** before editing any backend function/method, run `gitnexus_impact({target: "<symbol>", direction: "upstream"})` and report the blast radius; do not proceed past HIGH/CRITICAL without flagging to the user. Steps below call this out where it applies.
- **Scoped commits:** the working tree has unrelated modified files (`AGENTS.md`, `CLAUDE.md`, `frontend/dist/index.html`). Always `git add` the *exact* paths listed in the task — never `git add -A` / `git add .`.
- **Backend dir:** `backend/`. **Frontend dir:** `frontend/`. Run `npm` commands from the respective directory.

---

## File Structure

**Backend — created:**
- `backend/.env.example` — documented placeholder env vars (Task 1).
- `backend/src/utils/duration.ts` — pure `parseDurationToMs` helper (Task 6).
- `backend/tests/duration.test.ts` — smoke test for the parser (Task 6).
- `backend/tests/vocabAuth.test.ts` — smoke test for the ownership-filter helper (Task 2).

**Backend — modified:**
- `backend/src/controllers/english.controller.ts` — ownership filter on update/delete (Task 2).
- `backend/src/services/admin.service.ts` — exclude admins from lock + lookup (Task 3).
- `backend/src/app.ts` — serve `/uploads` statically (Task 4).
- `backend/src/controllers/auth.controller.ts` — cookie maxAge from config (Task 6).
- `backend/package.json` — add `test:duration`, `test:vocab-auth` scripts (Tasks 2, 6).

**Frontend — modified:**
- `frontend/src/services/api.ts` — `userAPI.uploadAvatar` (Task 4).
- `frontend/src/app/components/ProfilePage.tsx` — wire camera button (Task 4).
- `frontend/src/app/pages/ManualPageRenderer.tsx` — lazy-load heavy pages (Task 5).

---

## Task 1: Secrets hygiene — verify + document (Spec Fix 1)

No app code changes. Verification + a committed `.env.example`. Actual secret rotation is a manual operator step (checklist in the spec).

**Files:**
- Create: `backend/.env.example`

- [ ] **Step 1: Verify `.env` is untracked and absent from history**

Run from repo root:
```bash
git ls-files backend/.env
git log --all --oneline -- backend/.env
```
Expected: both commands print nothing. If either prints output, STOP and tell the user the secrets are in git history — rotation (spec checklist) becomes mandatory before any push.

- [ ] **Step 2: Confirm the gitignore rule covers it**

Run from repo root:
```bash
git check-ignore backend/.env
```
Expected: prints `backend/.env` (confirming it is ignored).

- [ ] **Step 3: Create `backend/.env.example` with placeholders only**

```
# Server
PORT=5000
NODE_ENV=development
LOG_LEVEL=info
FRONTEND_URL=http://localhost:5173

# Database
MONGODB_URI=mongodb://127.0.0.1:27017/thesiscore

# Auth — generate each with:
#   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
# JWT_SECRET and JWT_REFRESH_SECRET MUST be different, each >= 32 chars.
JWT_SECRET=replace-with-64-hex-chars-min-32
JWT_REFRESH_SECRET=replace-with-a-DIFFERENT-64-hex-chars-min-32
JWT_EXPIRES_IN=1d
JWT_REFRESH_EXPIRES_IN=7d

# Uploads
UPLOAD_DIR=uploads
MAX_FILE_SIZE=524288000
MAX_VIDEO_ANALYSIS_FILE_SIZE=209715200
MAX_VIDEO_DURATION_SECONDS=600

# Media analysis (Gemini)
MEDIA_ANALYSIS_TIMEOUT_MS=180000
MEDIA_ANALYSIS_MODEL=gemini-2.5-flash
GEMINI_API_KEY=your-gemini-api-key

# Google OAuth (optional)
GOOGLE_CLIENT_ID=

# Email / SMTP (optional)
SMTP_USER=
SMTP_PASS=
MAIL_FROM=

# Monitoring (optional)
SENTRY_DSN=
```

- [ ] **Step 4: Verify the example loads against the schema (no real secrets needed to read it)**

Confirm every key in `backend/src/config/env.ts` `envSchema` is present in the example. Visual diff the key list — required keys: `PORT, MONGODB_URI, JWT_SECRET, JWT_REFRESH_SECRET, JWT_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN, UPLOAD_DIR, MAX_FILE_SIZE, MAX_VIDEO_ANALYSIS_FILE_SIZE, MAX_VIDEO_DURATION_SECONDS, MEDIA_ANALYSIS_TIMEOUT_MS, MEDIA_ANALYSIS_MODEL, FRONTEND_URL, GEMINI_API_KEY, GOOGLE_CLIENT_ID, SMTP_USER, SMTP_PASS, MAIL_FROM, SENTRY_DSN, NODE_ENV, LOG_LEVEL`.

- [ ] **Step 5: Commit**

```bash
git add backend/.env.example
git commit -m "fix(security): document required env vars in .env.example

Refs spec Fix 1. Secret rotation is a manual operator step (see spec checklist)."
```

---

## Task 2: Vocabulary ownership authorization (Spec Fix 2)

Extract a pure ownership-filter helper, TDD it, then use it in `updateVocabulary` / `deleteVocabulary`.

**Files:**
- Create: `backend/tests/vocabAuth.test.ts`
- Modify: `backend/src/controllers/english.controller.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: GitNexus impact on the two symbols**

Run:
```
gitnexus_impact({target: "updateVocabulary", direction: "upstream"})
gitnexus_impact({target: "deleteVocabulary", direction: "upstream"})
```
Report blast radius to the user. Expected: routes in `english.routes.ts` are the direct callers. Flag if HIGH/CRITICAL.

- [ ] **Step 2: Write the failing smoke test**

Create `backend/tests/vocabAuth.test.ts`:
```ts
import { buildVocabMutationFilter } from '../src/controllers/english.controller';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok -', msg);
}

function main() {
  console.log('buildVocabMutationFilter:');

  const ownerId = '64b000000000000000000001';
  const itemId = '64b0000000000000000000ff';

  const nonAdmin = buildVocabMutationFilter(itemId, { _id: ownerId, isAdmin: false } as any);
  assert(nonAdmin._id === itemId, 'non-admin filter targets the item id');
  assert(nonAdmin.createdBy === ownerId, 'non-admin filter scopes to createdBy');

  const admin = buildVocabMutationFilter(itemId, { _id: ownerId, isAdmin: true } as any);
  assert(admin._id === itemId, 'admin filter targets the item id');
  assert(!('createdBy' in admin), 'admin filter has no createdBy scope (can edit any)');

  console.log('\nALL VOCAB-AUTH TESTS PASSED');
}

main();
```

- [ ] **Step 3: Run the test, verify it fails**

Run from `backend/`:
```bash
npx ts-node tests/vocabAuth.test.ts
```
Expected: FAIL — `buildVocabMutationFilter` is not exported / not a function.

- [ ] **Step 4: Add the helper and use it in the controller**

In `backend/src/controllers/english.controller.ts`, add the exported helper near the top (after the existing small helpers, e.g. after `isDocKey`):
```ts
/**
 * Ownership filter for vocabulary mutations. Non-admins may only mutate items
 * they created; admins may mutate any. Seeded vocab has no createdBy, so it can
 * never match a non-admin filter and stays immutable via this route.
 */
export const buildVocabMutationFilter = (
  id: string,
  user: { _id: any; isAdmin?: boolean }
): Record<string, any> => {
  return user.isAdmin ? { _id: id } : { _id: id, createdBy: user._id };
};
```

Replace `updateVocabulary` body:
```ts
export const updateVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter = buildVocabMutationFilter(req.params.id, req.user);
  const item = await VocabularyItem.findOneAndUpdate(filter, req.body, {
    new: true,
    runValidators: true,
  });
  if (!item) {
    return res.status(404).json({ success: false, message: 'Vocabulary item not found' });
  }

  res.json({ success: true, data: item });
});
```

Replace `deleteVocabulary` body:
```ts
export const deleteVocabulary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter = buildVocabMutationFilter(req.params.id, req.user);
  const item = await VocabularyItem.findOneAndDelete(filter);
  if (!item) {
    return res.status(404).json({ success: false, message: 'Vocabulary item not found' });
  }

  res.json({ success: true, message: 'Vocabulary item deleted' });
});
```

- [ ] **Step 5: Run the test, verify it passes**

Run from `backend/`:
```bash
npx ts-node tests/vocabAuth.test.ts
```
Expected: `ALL VOCAB-AUTH TESTS PASSED`.

- [ ] **Step 6: Add a test script and verify the build**

In `backend/package.json` `scripts`, add:
```json
"test:vocab-auth": "ts-node tests/vocabAuth.test.ts",
```
Run from `backend/`:
```bash
npm run build
```
Expected: tsc exits 0, no errors.

- [ ] **Step 7: GitNexus detect changes**

Run `gitnexus_detect_changes()`. Expected: only `updateVocabulary`, `deleteVocabulary`, and the new `buildVocabMutationFilter` appear. Flag anything unexpected.

- [ ] **Step 8: Commit**

```bash
git add backend/src/controllers/english.controller.ts backend/tests/vocabAuth.test.ts backend/package.json
git commit -m "fix(english): enforce vocabulary ownership on update/delete

Non-admins can only mutate items they created; admins may mutate any.
Returns 404 (not 403) to avoid leaking item existence. Refs spec Fix 2."
```

---

## Task 3: Exclude admins from lock + lookup (Spec Fix 3)

Query-filter changes in the service. Verified by `tsc` + manual smoke (no DB test harness exists; do not build one — YAGNI).

**Files:**
- Modify: `backend/src/services/admin.service.ts`

- [ ] **Step 1: GitNexus impact**

Run:
```
gitnexus_impact({target: "setUserLock", direction: "upstream"})
gitnexus_impact({target: "getUserById", direction: "upstream"})
```
Report blast radius. Expected (per audit): LOW; `setUserLock`'s only caller is `admin.controller.lockUser`. Flag if HIGH/CRITICAL.

- [ ] **Step 2: Update `setUserLock` to skip admins**

In `backend/src/services/admin.service.ts`, replace the `setUserLock` method body. Keep the existing self-lock guard; add an `isAdmin` exclusion to the update filter so admins can never be locked:
```ts
  static async setUserLock(userId: string, locked: boolean, requestingAdminId: string) {
    if (userId === requestingAdminId) {
      throw new Error('Admin không thể tự khoá tài khoản của mình');
    }
    // Exclude admins: locking another admin is not allowed. No match → null.
    const user = await User.findOneAndUpdate(
      { _id: userId, isAdmin: { $ne: true } },
      { isLocked: locked },
      { new: true }
    ).select('_id name email isLocked');
    if (!user) return null;
    return user;
  }
```

Note: `admin.controller.lockUser` already maps a `null` return to `ApiError.notFound` (`admin.controller.ts:48`), so an admin target now correctly yields "not found" — no controller change needed. Verify this line still reads that way before relying on it.

- [ ] **Step 3: Update `getUserById` to exclude admins**

In the same file, change the first element of the `Promise.all` in `getUserById` from:
```ts
      User.findById(userId).select('-password -refreshTokens'),
```
to:
```ts
      User.findOne({ _id: userId, isAdmin: { $ne: true } }).select('-password -refreshTokens'),
```
The existing `if (!user) return null;` already handles the no-match case (controller maps null → not found).

- [ ] **Step 4: Verify the build**

Run from `backend/`:
```bash
npm run build
```
Expected: tsc exits 0.

- [ ] **Step 5: Manual smoke (document the steps in the commit/PR, run if a DB + admin account is available)**

With the app running and two admin accounts A and B:
- `PATCH /api/admin/users/<B's id>/lock` with `{ "locked": true }` as admin A → expect `404` (admin B cannot be locked).
- `GET /api/admin/users/<B's id>` as admin A → expect `404`.
- Locking a normal (non-admin) user still returns `200` with the updated user.

- [ ] **Step 6: GitNexus detect changes**

Run `gitnexus_detect_changes()`. Expected: only `setUserLock` and `getUserById` changed.

- [ ] **Step 7: Commit**

```bash
git add backend/src/services/admin.service.ts
git commit -m "fix(admin): exclude admins from lock and user lookup

setUserLock and getUserById now filter isAdmin != true, matching getUsers.
Prevents an admin from locking or inspecting another admin. Refs spec Fix 3."
```

---

## Task 4: Complete the avatar feature (Spec Fix 4)

Serve `/uploads` statically, add the frontend API method, and wire the camera button. `fetchAPI` already strips `Content-Type` for `FormData` (`api.ts:47`), so multipart works through it unchanged.

**Files:**
- Modify: `backend/src/app.ts`
- Modify: `frontend/src/services/api.ts`
- Modify: `frontend/src/app/components/ProfilePage.tsx`

- [ ] **Step 1: GitNexus impact on the upload controller (context check)**

Run `gitnexus_impact({target: "uploadAvatar", direction: "upstream"})`. Report. Expected: route `PUT /users/me/avatar` only. (No edit to `uploadAvatar` itself — it already writes `/uploads/<file>` and cleans up the old avatar.)

- [ ] **Step 2: Serve the uploads directory statically (backend)**

In `backend/src/app.ts`, add the static mount. `getUploadDir()` resolves the same directory multer writes to. Add the import near the other route/util imports and the mount right after the body-parser middleware (after `app.use(express.urlencoded(...))`, before the health check):
```ts
import { getUploadDir } from './utils/uploadPaths';
```
```ts
// Serve uploaded files (avatars). helmet's crossOriginResourcePolicy is already
// 'cross-origin', so the FE on a different origin can load these via <img>.
app.use('/uploads', express.static(getUploadDir()));
```

- [ ] **Step 3: Verify backend build**

Run from `backend/`:
```bash
npm run build
```
Expected: tsc exits 0.

- [ ] **Step 4: Add `uploadAvatar` to `userAPI` (frontend)**

In `frontend/src/services/api.ts`, extend the `userAPI` object:
```ts
export const userAPI = {
  getProfile: () => fetchAPI('/users/me'),
  updateProfile: (body: Record<string, any>) => fetchAPI('/users/me', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    fetchAPI('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    // fetchAPI deletes Content-Type for FormData so the browser sets the boundary.
    return fetchAPI('/users/me/avatar', { method: 'PUT', body: form });
  },
};
```

- [ ] **Step 5: Export the API origin for building image URLs (frontend)**

The stored avatar is a relative `/uploads/...` path; the `<img>` needs the backend origin (API base without the trailing `/api`). In `frontend/src/services/api.ts`, just below the `API_BASE` definition (line 1), add and export a media base:
```ts
// Backend origin for static assets (avatars): API_BASE without the trailing /api.
export const MEDIA_BASE = API_BASE.replace(/\/api\/?$/, '');
```

- [ ] **Step 6: Wire the camera button in ProfilePage (frontend)**

In `frontend/src/app/components/ProfilePage.tsx`:

(a) Ensure these are imported at the top of the file — add any that are missing:
```ts
import { useRef } from 'react';
import { userAPI, MEDIA_BASE } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
```

(b) Inside the component body (near the other hooks), add a file-input ref, the auth context, and an upload handler:
```ts
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, refreshUser } = useAuth();

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    try {
      await userAPI.uploadAvatar(file);
      await refreshUser();
      toast.success('Cập nhật ảnh đại diện thành công');
    } catch (err: any) {
      toast.error(err?.message || 'Tải ảnh thất bại');
    }
  };
```
Note: if `user` is already destructured from `useAuth()` elsewhere in this component, do NOT redeclare it — only add `refreshUser` to the existing destructure and keep the single `useRef`.

(c) Replace the avatar block (the `motion.div` with `{initials}` and the camera `<button>`, currently around lines 229-238) so the avatar shows the uploaded image when present, and the button opens the file picker:
```tsx
                  <motion.div
                    className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-3xl font-bold shadow-xl shadow-blue-200 overflow-hidden"
                    whileHover={{ scale: 1.05 }}
                  >
                    {user?.avatar
                      ? <img src={`${MEDIA_BASE}${user.avatar}`} alt="Avatar" className="w-full h-full object-cover" />
                      : initials}
                  </motion.div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-8 h-8 bg-white rounded-full border-2 border-gray-100 flex items-center justify-center shadow-sm hover:shadow-md transition-shadow"
                  >
                    <Camera size={14} className="text-gray-600" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleAvatarSelect}
                  />
```

- [ ] **Step 7: Verify frontend build**

Run from `frontend/`:
```bash
npm run build
```
Expected: build succeeds (bundle-size warning still present — that's Task 5).

- [ ] **Step 8: Manual smoke (run if app + login available)**

Log in → Profile → click the camera → pick a JPG/PNG/WebP → image appears immediately and persists after reload. Picking a non-image is rejected by the server with the Vietnamese error toast.

- [ ] **Step 9: Commit**

```bash
git add backend/src/app.ts frontend/src/services/api.ts frontend/src/app/components/ProfilePage.tsx
git commit -m "feat(profile): complete avatar upload

Serve /uploads statically, add userAPI.uploadAvatar (multipart), and wire the
ProfilePage camera button to upload + refresh the avatar. Refs spec Fix 4."
```

---

## Task 5: Lazy-load heavy route pages (Spec Fix 5)

Convert heavy pages in `ManualPageRenderer.tsx` to `React.lazy` + `Suspense`. Keep first-paint pages eager.

**Files:**
- Modify: `frontend/src/app/pages/ManualPageRenderer.tsx`

- [ ] **Step 1: Record the baseline bundle size**

Run from `frontend/`:
```bash
npm run build
```
Note the largest chunk size from the output (audit reported ~1,255 kB). Record it for the before/after comparison.

- [ ] **Step 2: Convert heavy imports to lazy and wrap in Suspense**

In `frontend/src/app/pages/ManualPageRenderer.tsx`:

(a) Update the React import (line 1 currently imports only types). Add:
```ts
import { lazy, Suspense } from 'react';
```

(b) Keep eager (first-paint / lightweight) — leave these static imports as-is:
`HomePage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`.

(c) Replace the static imports for the heavy pages with lazy imports. These components are **named exports**, so map them to a default in the lazy factory. Remove the corresponding old `import { X } from '...'` lines and add:
```ts
const Dashboard = lazy(() => import('@/app/components/Dashboard').then(m => ({ default: m.Dashboard })));
const CreateProjectPage = lazy(() => import('@/app/components/CreateProjectPage').then(m => ({ default: m.CreateProjectPage })));
const SessionDetailPage = lazy(() => import('@/app/components/SessionDetailPage').then(m => ({ default: m.SessionDetailPage })));
const UploadPage = lazy(() => import('@/app/components/UploadPage').then(m => ({ default: m.UploadPage })));
const AIAnalysisPage = lazy(() => import('@/app/components/AIAnalysisPage').then(m => ({ default: m.AIAnalysisPage })));
const QASimulatorPage = lazy(() => import('@/app/components/QASimulatorPage').then(m => ({ default: m.QASimulatorPage })));
const EnglishLearningPage = lazy(() => import('@/app/components/EnglishLearningPage').then(m => ({ default: m.EnglishLearningPage })));
const ProfilePage = lazy(() => import('@/app/components/ProfilePage').then(m => ({ default: m.ProfilePage })));
const PricingPage = lazy(() => import('@/app/components/PricingPage').then(m => ({ default: m.PricingPage })));
const AdminLayout = lazy(() => import('@/app/components/AdminLayout').then(m => ({ default: m.AdminLayout })));
```

(d) Wrap the returned `switch` output in `<Suspense>`. Change the function so the body computes the element and returns it wrapped. Replace the early `return` statements with a single wrapped return: extract the existing `switch` into a local `renderPage()` and wrap it:
```tsx
  const renderPage = () => {
    if (page === 'login' && requestedPage !== 'login') {
      return <LoginPage onNavigate={onNavigate} onLoginSuccess={onLoginSuccess} />;
    }
    switch (page) {
      // ... unchanged cases ...
    }
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="relative w-10 h-10">
            <div className="absolute inset-0 border-3 border-blue-100 rounded-full" />
            <div className="absolute inset-0 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      {renderPage()}
    </Suspense>
  );
```
Keep all existing `case` bodies inside `renderPage` exactly as they are.

- [ ] **Step 3: Verify build and compare bundle size**

Run from `frontend/`:
```bash
npm run build
```
Expected: build succeeds; the main chunk is materially smaller than the Step 1 baseline (heavy pages now in separate chunks), ideally under Vite's 500 kB warning. Record before/after numbers.

- [ ] **Step 4: Manual smoke (run if app available)**

Navigate to admin / analysis / qa / english — each renders, the Suspense spinner may flash on first load, no console errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/pages/ManualPageRenderer.tsx
git commit -m "perf(frontend): lazy-load heavy route pages

Split admin/analysis/qa/english and other heavy pages into async chunks via
React.lazy + Suspense; keep home/auth pages eager. Refs spec Fix 5."
```

---

## Task 6: Refresh cookie TTL from config (Spec Fix 6)

TDD a pure duration parser, then use it for the cookie `maxAge`.

**Files:**
- Create: `backend/src/utils/duration.ts`
- Create: `backend/tests/duration.test.ts`
- Modify: `backend/src/controllers/auth.controller.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: Write the failing smoke test**

Create `backend/tests/duration.test.ts`:
```ts
import { parseDurationToMs } from '../src/utils/duration';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok -', msg);
}

function main() {
  console.log('parseDurationToMs:');
  assert(parseDurationToMs('7d') === 7 * 24 * 60 * 60 * 1000, '7d → 7 days in ms');
  assert(parseDurationToMs('24h') === 24 * 60 * 60 * 1000, '24h → 24 hours in ms');
  assert(parseDurationToMs('30m') === 30 * 60 * 1000, '30m → 30 minutes in ms');
  assert(parseDurationToMs('3600s') === 3600 * 1000, '3600s → seconds in ms');
  assert(parseDurationToMs('900') === 900 * 1000, 'bare number → seconds');
  assert(parseDurationToMs('garbage', 1234) === 1234, 'invalid → fallback');
  assert(parseDurationToMs('', 5000) === 5000, 'empty → fallback');

  console.log('\nALL DURATION TESTS PASSED');
}

main();
```

- [ ] **Step 2: Run the test, verify it fails**

Run from `backend/`:
```bash
npx ts-node tests/duration.test.ts
```
Expected: FAIL — cannot find module `../src/utils/duration`.

- [ ] **Step 3: Implement the parser**

Create `backend/src/utils/duration.ts`:
```ts
/**
 * Parse a duration string like "7d", "24h", "30m", "3600s", or a bare number
 * (interpreted as seconds) into milliseconds. Returns `fallbackMs` for any
 * unparseable input. Mirrors the units accepted by jsonwebtoken's expiresIn.
 */
export function parseDurationToMs(value: string, fallbackMs = 7 * 24 * 60 * 60 * 1000): number {
  if (typeof value !== 'string') return fallbackMs;
  const trimmed = value.trim();
  const match = /^(\d+)\s*(ms|s|m|h|d)?$/i.exec(trimmed);
  if (!match) return fallbackMs;

  const amount = parseInt(match[1], 10);
  if (!Number.isFinite(amount)) return fallbackMs;

  const unit = (match[2] || 's').toLowerCase(); // bare number → seconds
  const unitMs: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * unitMs[unit];
}
```

- [ ] **Step 4: Run the test, verify it passes**

Run from `backend/`:
```bash
npx ts-node tests/duration.test.ts
```
Expected: `ALL DURATION TESTS PASSED`.

- [ ] **Step 5: GitNexus impact on the cookie setter**

Run `gitnexus_impact({target: "setRefreshCookie", direction: "upstream"})`. Report. Expected: callers are `register`, `login`, `googleLogin`, `refreshToken` in `auth.controller.ts`. Flag if HIGH/CRITICAL.

- [ ] **Step 6: Use the parsed TTL in `setRefreshCookie`**

In `backend/src/controllers/auth.controller.ts`:

(a) Add the import near the existing `import { env } from '../config/env';`:
```ts
import { parseDurationToMs } from '../utils/duration';
```

(b) Add a module-level constant below the imports (after `const REFRESH_COOKIE = 'refreshToken';`):
```ts
// Cookie lifetime tracks the refresh-token TTL so they never diverge.
const REFRESH_COOKIE_MAX_AGE_MS = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN);
```

(c) In `setRefreshCookie`, replace the hard-coded `maxAge` line:
```ts
    maxAge: 7 * 24 * 60 * 60 * 1000,        // 7 days — matches JWT_REFRESH_EXPIRES_IN default
```
with:
```ts
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,       // tracks JWT_REFRESH_EXPIRES_IN
```

- [ ] **Step 7: Add the test script and verify the build**

In `backend/package.json` `scripts`, add:
```json
"test:duration": "ts-node tests/duration.test.ts",
```
Run from `backend/`:
```bash
npm run build
```
Expected: tsc exits 0.

- [ ] **Step 8: GitNexus detect changes**

Run `gitnexus_detect_changes()`. Expected: `setRefreshCookie` and the new `parseDurationToMs` only.

- [ ] **Step 9: Commit**

```bash
git add backend/src/utils/duration.ts backend/tests/duration.test.ts backend/src/controllers/auth.controller.ts backend/package.json
git commit -m "fix(auth): derive refresh cookie maxAge from JWT_REFRESH_EXPIRES_IN

Add parseDurationToMs util (TDD) and use it for the cookie lifetime so the
cookie and refresh-token TTL stay in sync. Refs spec Fix 6."
```

---

## Task 7: Full regression + wrap-up

- [ ] **Step 1: Backend — build + all smoke tests**

Run from `backend/`:
```bash
npm run build
npm run test:feedback
npm run test:subjects
npm run test:qa-validator
npm run test:media
npm run test:pdf
npm run test:vocab-auth
npm run test:duration
npx ts-node tests/utils.smoke.test.ts
```
Expected: build clean; every test prints its `ALL ... PASSED` / `ok` lines and exits 0.

- [ ] **Step 2: Frontend — build**

Run from `frontend/`:
```bash
npm run build
```
Expected: succeeds; confirm the main-chunk size dropped vs the Task 5 baseline.

- [ ] **Step 3: Refresh the GitNexus index**

After all commits, run from repo root:
```bash
npx gitnexus analyze
```
(Per `CLAUDE.md`; a PostToolUse hook may already trigger this on commit. If the index previously had embeddings, use `npx gitnexus analyze --embeddings` — check `.gitnexus/meta.json` `stats.embeddings`.)

- [ ] **Step 4: Hand off for integration**

Use the `superpowers:finishing-a-development-branch` skill to choose merge / PR / cleanup for `fix/audit-batch`. In the PR description, include the secret-rotation checklist from the spec (Fix 1) as an operator action item, and the before/after bundle sizes (Fix 5).

---

## Self-Review notes (author)

- **Spec coverage:** Fix 1 → Task 1; Fix 2 → Task 2; Fix 3 → Task 3; Fix 4 → Task 4; Fix 5 → Task 5; Fix 6 → Task 6; testing/verification → per-task steps + Task 7. All six covered.
- **Type consistency:** `buildVocabMutationFilter(id, user)` and `parseDurationToMs(value, fallbackMs)` are referenced with the same signatures in their tests and call sites. `MEDIA_BASE` and `userAPI.uploadAvatar` are defined in Task 4 before use.
- **Test-harness reality:** no DB integration harness exists; ownership (Task 2) is tested via the extracted pure filter helper, and the admin-lock change (Task 3) is verified by build + documented manual smoke rather than a fabricated DB test (YAGNI).
