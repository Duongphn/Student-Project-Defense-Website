# Audit Fixes — Design Spec

**Date:** 2026-06-04
**Branch:** `feat/gsap-motion` (current) or a fresh `fix/audit-batch` off `master`
**Author:** Phan

## Summary

A code audit surfaced six issues spanning operational security, authorization,
a dead feature, and performance. This spec plans fixes for all six. They ship on
one branch, ordered by risk (security → correctness → polish), each as its own
commit so they can be reviewed and reverted independently.

Per the project's `CLAUDE.md` GitNexus rules: run `gitnexus_impact` before editing
any backend symbol, report HIGH/CRITICAL blast radius, and run
`gitnexus_detect_changes()` before committing.

## Scope boundary

**Issue #1 (secrets) cannot be fully resolved in-repo.** Rotating live Gemini /
SMTP / JWT secrets is a manual operational action in the Google Cloud console,
Gmail app-password settings, and the deploy environment. This spec delivers the
*enabling work* (verification + `.env.example` + checklist); the operator runs
the actual rotation.

---

## Fix 1 — Secrets hygiene (Critical)

**Problem:** `backend/.env` holds real Gemini API key, SMTP app password, and JWT
secrets. The file is gitignored (`.gitignore:14`) and not in the index, but if it
was ever sent/pushed/screenshotted/logged, the secrets are compromised.

**In-repo work:**
1. Verify the file is untracked and absent from history:
   - `git ls-files backend/.env` → must return nothing.
   - `git log --all --oneline -- backend/.env` → must return nothing.
   - Report results to the user. If it appears in history, escalate — rotation
     becomes mandatory, not advisory.
2. Create/refresh `backend/.env.example` with every required var from
   `backend/src/config/env.ts` using placeholder values only (no real secrets).
   Required vars: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`,
   `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `UPLOAD_DIR`, `MAX_FILE_SIZE`,
   `MAX_VIDEO_ANALYSIS_FILE_SIZE`, `MAX_VIDEO_DURATION_SECONDS`,
   `MEDIA_ANALYSIS_TIMEOUT_MS`, `MEDIA_ANALYSIS_MODEL`, `FRONTEND_URL`,
   `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`,
   `SENTRY_DSN`, `NODE_ENV`, `LOG_LEVEL`.

**Rotation checklist (operator runs manually):**
- [ ] Regenerate Gemini API key in Google AI Studio / Cloud console; revoke old.
- [ ] Regenerate the Gmail app password used for `SMTP_PASS`; revoke old.
- [ ] Generate new `JWT_SECRET` and `JWT_REFRESH_SECRET` (each distinct):
      `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- [ ] Update local `backend/.env` and the deploy environment with new values.
- [ ] Note: rotating JWT secrets invalidates all existing sessions (everyone is
      logged out). This is expected.

**Behavior change:** none in app code.

---

## Fix 2 — Vocabulary authorization (High)

**Problem:** `/english/vocabulary` PUT/DELETE use `authMiddleware` only, and the
controller calls `findByIdAndUpdate` / `findByIdAndDelete` by raw `_id`. Any
logged-in user can edit/delete any vocabulary item, including items created by
other users (`english.controller.ts:114-133`).

**Decision (user-approved): ownership-based.** Users can still add custom vocab;
they can only mutate items they created. Admins can mutate any. GET stays global.

**Changes — `backend/src/controllers/english.controller.ts`:**
- `updateVocabulary`: build a filter `{ _id: req.params.id }` and, unless
  `req.user.isAdmin`, add `createdBy: req.user._id`. Use
  `findOneAndUpdate(filter, ...)`. If no match → 404 (do not distinguish "not
  found" from "not yours", to avoid leaking existence).
- `deleteVocabulary`: same filter pattern with `findOneAndDelete`.
- `createVocabulary`: unchanged (still stamps `createdBy`).
- `getVocabulary`: unchanged (global list).

**Note:** Seeded vocabulary has no `createdBy`, so it can never match the
ownership filter and is immutable via this route — correct and intended.

**Pre-edit:** `gitnexus_impact({target: "updateVocabulary", direction: "upstream"})`
and same for `deleteVocabulary`; report blast radius.

---

## Fix 3 — Admin-on-admin lock (Medium)

**Problem:** `getUsers` excludes admins, but `getUserById` and `setUserLock` do
not. `setUserLock` only blocks self-lock. So an admin who knows another admin's id
can lock them (`admin.service.ts:153, 179`).

**Changes — `backend/src/services/admin.service.ts`:**
- `setUserLock`: in addition to the existing self-lock guard, prevent locking
  admins. Use a filter `findOneAndUpdate({ _id: userId, isAdmin: { $ne: true } },
  { isLocked: locked }, { new: true })`. If no match → return `null` (controller
  already maps null → not-found/appropriate response — verify in
  `admin.controller.lockUser`).
- `getUserById`: change `User.findById(userId)` to
  `User.findOne({ _id: userId, isAdmin: { $ne: true } })` so admin detail lookups
  can't target other admins, matching `getUsers`.

**Pre-edit:** `gitnexus_impact({target: "setUserLock", direction: "upstream"})`
(audit reported LOW, single caller `admin.controller.lockUser`) and
`getUserById`. Confirm controller handling of `null` before changing it.

---

## Fix 4 — Avatar feature (Medium) — complete it

**Problem:** Backend stores avatar to `/uploads/...` and a route exists
(`user.routes.ts:15`), but: `userAPI` has no upload method (`api.ts:119`), the
camera button has no handler (`ProfilePage.tsx:237`), and `/uploads` is never
served statically. The feature is effectively dead.

**Decision (user-approved): complete the feature.**

**Backend — `backend/src/app.ts`:**
- Mount static serving for the uploads directory:
  `app.use('/uploads', express.static(<resolved UPLOAD_DIR>))`, placed after
  security middleware. The existing helmet config already sets
  `crossOriginResourcePolicy: cross-origin`, so cross-origin `<img>` loads work.
- Resolve the directory the same way uploads are written (reuse
  `resolveUploadedFilePath` / `UPLOAD_DIR` logic) so served path matches stored
  path. Confirm `imageUpload` middleware enforces size + image mime limits.

**Frontend — `frontend/src/services/api.ts`:**
- Add `userAPI.uploadAvatar(file: File)` that sends `multipart/form-data` (field
  `avatar`) to `PUT /users/me/avatar`. Do **not** set `Content-Type` manually —
  let the browser set the multipart boundary. Confirm `fetchAPI` doesn't force a
  JSON content-type that would break multipart (adjust if needed, scoped to this
  call).

**Frontend — `frontend/src/app/components/ProfilePage.tsx`:**
- Wire the camera button to a hidden `<input type="file" accept="image/*">`.
- On select: call `userAPI.uploadAvatar`, then refresh the `AuthContext` user
  with the returned profile so the new avatar shows immediately.
- Render avatar from the API origin (stored value is a relative `/uploads/...`
  path; prefix with the API base URL).

**Behavior change:** users can upload and see a profile avatar.

---

## Fix 5 — Bundle size (Medium) — route-level code splitting

**Problem:** Main JS chunk is 1,255 kB minified (372 kB gzip). Vite warns.
`ManualPageRenderer.tsx` imports all pages eagerly.

**Changes — `frontend/src/app/pages/ManualPageRenderer.tsx`:**
- Convert heavy/less-frequent pages to `React.lazy`: admin (`AdminLayout`),
  `AIAnalysisPage`, `QASimulatorPage`, `EnglishLearningPage`,
  `CreateProjectPage`, `SessionDetailPage`, `UploadPage`. Keep light/first-paint
  pages eager: `HomePage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`.
- Wrap the rendered page in `<Suspense fallback={...}>` using a fallback
  consistent with the existing loading spinner in `App.tsx`.

**Success criterion:** main chunk drops materially below the prior 1,255 kB;
ideally under Vite's 500 kB warning threshold. Record before/after from
`npm run build` output.

---

## Fix 6 — Refresh cookie TTL (Low)

**Problem:** `setRefreshCookie` hard-codes `maxAge = 7 * 24 * 60 * 60 * 1000`
(`auth.controller.ts:15`), ignoring `JWT_REFRESH_EXPIRES_IN` (`env.ts:22`). If TTL
changes in prod, cookie and token expiry diverge.

**Changes:**
- Add a duration parser (`7d` / `24h` / `60m` / `3600s` → ms) — small util in
  `backend/src/config/env.ts` or `backend/src/utils/`. Export the parsed
  refresh-TTL-in-ms alongside `env`.
- In `auth.controller.ts` `setRefreshCookie`, use the parsed value for `maxAge`.
- Default remains 7 days (matches `JWT_REFRESH_EXPIRES_IN` default of `7d`).

**Pre-edit:** `gitnexus_impact({target: "setRefreshCookie", direction: "upstream"})`.

---

## Testing & verification

**Backend:**
- `npm run build` (tsc) must pass.
- Existing suites stay green: `test:feedback`, `test:subjects`,
  `test:qa-validator`, `test:media`, `test:pdf`, `tests/utils.smoke.test.ts`.
- New focused tests (if harness supports): vocabulary ownership (user A cannot
  delete user B's item → 404; admin can), admin-lock exclusion (locking an admin
  → no-op/null).
- Duration parser unit test for Fix 6.

**Frontend:**
- `npm run build` passes; capture chunk sizes before/after for Fix 5.

**Manual smoke:**
- Avatar upload round-trip (select → upload → image renders, persists on reload).
- Lazy-loaded pages (admin/analysis/qa/english) render with the Suspense
  fallback, no console errors.

**Pre-commit:** `gitnexus_detect_changes()` confirms changes match expected scope;
no unexpected symbols/flows touched.

## Commit plan (one branch, risk-ordered)

1. `fix(security): document env vars + secrets rotation checklist` (#1)
2. `fix(english): enforce vocabulary ownership on update/delete` (#2)
3. `fix(admin): exclude admins from lock and user lookup` (#3)
4. `feat(profile): complete avatar upload (serve uploads, FE wiring)` (#4)
5. `perf(frontend): lazy-load heavy route pages` (#5)
6. `fix(auth): derive refresh cookie maxAge from JWT_REFRESH_EXPIRES_IN` (#6)

Re-run `npx gitnexus analyze` after committing (PostToolUse hook handles this
automatically per CLAUDE.md).
