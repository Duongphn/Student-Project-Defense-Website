# Q&A Per-Session Scoping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Giới hạn việc tạo và hiển thị Q&A theo từng buổi (`PracticeSession`) — chỉ chọn được tài liệu của buổi đang mở và chỉ thấy lịch sử Q&A của buổi đó.

**Architecture:** Trang Q&A đọc `localStorage.currentSessionId` làm ngữ cảnh. Backend lọc `QASession` theo `sessionId` và validate tài liệu thuộc đúng buổi khi gen câu hỏi. Frontend nạp tài liệu qua `sessionAPI.get()` (chỉ tài liệu của buổi) thay vì `documentAPI.list()` (tất cả).

**Tech Stack:** Express + Mongoose + Zod (backend), React + Vite + TypeScript (frontend). Backend test = `ts-node tests/*.test.ts` với `assert`. Frontend không có test runner → verify bằng `tsc --noEmit` và chạy thử.

**Spec:** `docs/superpowers/specs/2026-06-04-qa-per-session-design.md`

---

## File Structure

- `backend/src/validators/qa.validator.ts` — thêm `sessionId` vào `generateQuestionsSchema`.
- `backend/tests/qa.validator.test.ts` — thêm assertion cho `sessionId`.
- `backend/src/controllers/qa.controller.ts` — `getSessions` lọc theo `sessionId`; `generateQuestions` validate tài liệu thuộc buổi.
- `frontend/src/services/api.ts` — `qaAPI.getSessions(sessionId?)` và `qaAPI.generate(..., sessionId?)`.
- `frontend/src/app/components/QASimulatorPage.tsx` — đọc `currentSessionId`, empty state khi thiếu buổi, nạp tài liệu + lịch sử theo buổi.

---

## Task 1: Backend — thêm `sessionId` vào schema gen câu hỏi

**Files:**
- Modify: `backend/src/validators/qa.validator.ts:8-14`
- Test: `backend/tests/qa.validator.test.ts`

- [ ] **Step 1: Thêm assertion test (viết test fail trước)**

Thêm vào cuối `backend/tests/qa.validator.test.ts`, NGAY TRƯỚC dòng `console.log('qa.validator tests passed');`:

```typescript
// sessionId hợp lệ khi là string, và optional.
const c = generateQuestionsSchema.safeParse({ documentId: 'abc', sessionId: 'sess123' });
assert.equal(c.success, true);
assert.equal(c.success && c.data.sessionId, 'sess123');

// Thiếu sessionId vẫn hợp lệ.
const d = generateQuestionsSchema.safeParse({ count: 5, difficulty: 'mixed' });
assert.equal(d.success, true);
assert.equal(d.success && d.data.sessionId, undefined);

// sessionId sai kiểu → fail.
assert.equal(generateQuestionsSchema.safeParse({ sessionId: 999 }).success, false);
```

- [ ] **Step 2: Chạy test để xác nhận FAIL**

Run: `cd backend && npm run test:qa-validator`
Expected: FAIL — `c.data.sessionId` là `undefined` (vì zod strip field chưa khai báo), assertion `'sess123'` không khớp.

- [ ] **Step 3: Thêm `sessionId` vào schema**

Trong `backend/src/validators/qa.validator.ts`, sửa `generateQuestionsSchema` thành:

```typescript
export const generateQuestionsSchema = z.object({
  documentId: z.string().optional(),
  sessionId: z.string().optional(),
  count: z.number().int().min(1).max(10).optional().default(5),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).optional().default('mixed'),
  majorId: z.string().optional(),
  subjectId: z.string().optional(),
});
```

- [ ] **Step 4: Chạy test để xác nhận PASS**

Run: `cd backend && npm run test:qa-validator`
Expected: PASS — in ra `qa.validator tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/validators/qa.validator.ts backend/tests/qa.validator.test.ts
git commit -m "feat(qa): accept sessionId in generateQuestions schema"
```

---

## Task 2: Backend — lọc `getSessions` theo buổi & validate `generateQuestions`

**Files:**
- Modify: `backend/src/controllers/qa.controller.ts:24-59` (`generateQuestions`)
- Modify: `backend/src/controllers/qa.controller.ts:113-124` (`getSessions`)

Không có hạ tầng unit test cho controller (cần DB) — verify bằng TypeScript build.

- [ ] **Step 1: Lọc `getSessions` theo `sessionId` query param**

Trong `backend/src/controllers/qa.controller.ts`, thay thân hàm `getSessions` (đoạn `const sessions = await QASession.find(...)`):

```typescript
export const getSessions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { limit, offset } = parsePagination(req);
  const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
  const filter: Record<string, unknown> = { userId: req.user._id };
  if (sessionId) filter.sessionId = sessionId;

  const sessions = await QASession.find(filter)
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .select('documentId averageScore totalQuestions answeredCount excellentCount createdAt subjectLabel')
    .populate('documentId', 'name type')
    .lean();

  res.json({ success: true, data: sessions });
});
```

- [ ] **Step 2: Validate tài liệu thuộc đúng buổi trong `generateQuestions`**

Trong `backend/src/controllers/qa.controller.ts`, sửa đầu hàm `generateQuestions`. Thay 2 dòng:

```typescript
  const { count = 5, difficulty = 'mixed', documentId, majorId, subjectId } = req.body;

  const doc = await findUserDocument(req.user._id, documentId);
  if (!doc) throw ApiError.badRequest('Vui long tai len tai lieu truoc khi luyen Q&A');
```

thành:

```typescript
  const { count = 5, difficulty = 'mixed', documentId, sessionId, majorId, subjectId } = req.body;

  const doc = await findUserDocument(req.user._id, documentId);
  if (!doc) throw ApiError.badRequest('Vui long tai len tai lieu truoc khi luyen Q&A');

  // Q&A được tách theo buổi: tài liệu phải thuộc đúng buổi được yêu cầu.
  if (sessionId && String(doc.sessionId || '') !== String(sessionId)) {
    throw ApiError.badRequest('Tai lieu khong thuoc buoi luyen tap nay');
  }
```

- [ ] **Step 3: Build backend để xác nhận type đúng**

Run: `cd backend && npm run build`
Expected: PASS — `tsc` không báo lỗi, sinh thư mục `dist/`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/qa.controller.ts
git commit -m "feat(qa): scope getSessions by sessionId, validate doc belongs to session"
```

---

## Task 3: Frontend — `api.ts` truyền `sessionId`

**Files:**
- Modify: `frontend/src/services/api.ts:174-185`

- [ ] **Step 1: Sửa `qaAPI.generate` và `qaAPI.getSessions`**

Trong `frontend/src/services/api.ts`, thay khối `export const qaAPI = { ... }` thành:

```typescript
export const qaAPI = {
  generate: (
    count: number,
    difficulty: string,
    documentId?: string,
    subject?: { majorId?: string; subjectId?: string },
    sessionId?: string,
  ) =>
    fetchAPI('/qa/generate', {
      method: 'POST',
      body: JSON.stringify({ count, difficulty, documentId, ...(subject || {}), ...(sessionId ? { sessionId } : {}) }),
    }),
  submitAnswer: (sessionId: string, questionIndex: number, answer: string) =>
    fetchAPI(`/qa/sessions/${sessionId}/submit`, { method: 'POST', body: JSON.stringify({ questionIndex, answer }) }),
  getSessions: (sessionId?: string) =>
    fetchAPI(`/qa/sessions${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`),
  getSession: (id: string) => fetchAPI(`/qa/sessions/${id}`),
  getDocumentScore: (documentId: string) => fetchAPI(`/qa/document/${encodeURIComponent(documentId)}/score`),
};
```

- [ ] **Step 2: Typecheck frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS — không lỗi type. (`qaAPI.generate`/`getSessions` thêm tham số optional nên các call site cũ vẫn hợp lệ.)

- [ ] **Step 3: Commit**

```bash
git add frontend/src/services/api.ts
git commit -m "feat(qa): pass sessionId through qaAPI.generate and getSessions"
```

---

## Task 4: Frontend — `QASimulatorPage` gắn ngữ cảnh buổi

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx`

Các thay đổi: (a) import `sessionAPI`; (b) đọc `currentSessionId`; (c) nạp tài liệu qua `sessionAPI.get` + lịch sử qua `qaAPI.getSessions(sessionId)`; (d) empty state khi thiếu buổi; (e) truyền `sessionId` khi gen/restart; (f) hiển thị tên buổi.

- [ ] **Step 1: Sửa import API**

Dòng 9 hiện tại:

```typescript
import { documentAPI, qaAPI } from '@/services/api';
```

Đổi thành:

```typescript
import { qaAPI, sessionAPI } from '@/services/api';
```

- [ ] **Step 2: Thêm state `sessionTitle` và đọc `currentSessionId`**

Ngay sau dòng `const { user } = useAuth();` (dòng 200), thêm:

```typescript
  const currentSessionId = typeof localStorage !== 'undefined' ? localStorage.getItem('currentSessionId') : null;
  const [sessionTitle, setSessionTitle] = useState('');
```

- [ ] **Step 3: Thay effect nạp dữ liệu (dòng 225-246) bằng bản nạp theo buổi**

Thay toàn bộ `useEffect(() => { const load = async () => { ... }; load(); }, []);` đầu tiên bằng:

```typescript
  // Q&A tách theo buổi: chỉ nạp tài liệu + lịch sử của buổi đang mở.
  useEffect(() => {
    const load = async () => {
      if (!currentSessionId) { setLoadingQuestions(false); return; }
      try {
        const [detail, sessions] = await Promise.all([
          sessionAPI.get(currentSessionId),
          qaAPI.getSessions(currentSessionId).catch(() => []),
        ]);
        setSessionTitle(detail.title || '');
        const docs: SourceDocument[] = (detail.files || []).map((f: any) => ({
          _id: f.documentId,
          name: f.name,
          type: f.type,
          status: f.status,
          createdAt: f.uploadedAt,
        }));
        setDocuments(docs);
        setRecentSessions(sessions);
        // Preselect tài liệu khi vào từ nút "Luyện phản biện".
        const preselectId = localStorage.getItem('qaPreselectDocumentId');
        if (preselectId) localStorage.removeItem('qaPreselectDocumentId');
        const preselect = preselectId && docs.find((doc) => doc._id === preselectId);
        const latestDone = preselect || docs.find((doc) => doc.status === 'done') || docs[0];
        setSelectedDocumentId(latestDone?._id || '');
      } catch {
        setSetupError('Không tải được tài liệu của buổi.');
      }
      setLoadingQuestions(false);
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
```

- [ ] **Step 4: Truyền `currentSessionId` vào `generateSession`**

Trong hàm `generateSession`, dòng:

```typescript
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
```

đổi thành:

```typescript
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject, currentSessionId || undefined);
```

- [ ] **Step 5: Truyền `currentSessionId` vào `handleRestart`**

Trong hàm `handleRestart`, dòng:

```typescript
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
```

đổi thành:

```typescript
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject, currentSessionId || undefined);
```

- [ ] **Step 6: Thêm early-return empty state khi thiếu buổi**

Ngay SAU khối `if (loadingQuestions) { ... }` (kết thúc ở dòng ~504, trước `// ── Read-only review`), thêm:

```typescript
  if (!currentSessionId) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Upload className="w-7 h-7" />}
          title="Chưa chọn buổi luyện tập"
          description="Q&A được tách theo từng buổi. Hãy mở một buổi từ bảng điều khiển rồi bấm 'Luyện phản biện'."
          actionLabel="Về bảng điều khiển"
          onAction={() => onNavigate('dashboard')}
          gradient="from-blue-500 to-purple-600"
        />
      </div>
    );
  }
```

- [ ] **Step 7: Hiển thị tên buổi ở màn hình setup**

Trong khối `if (!hasStarted)`, thay dòng tiêu đề phụ (dòng ~601):

```typescript
          <p className="text-gray-500">{copy.subtitle}</p>
```

thành:

```typescript
          <p className="text-gray-500">{copy.subtitle}</p>
          {sessionTitle && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600">
              Buổi: {sessionTitle}
            </p>
          )}
```

- [ ] **Step 8: Typecheck frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS — không lỗi type, không còn cảnh báo `documentAPI` unused (đã bỏ import).

- [ ] **Step 9: Verify thủ công**

Chạy app (xem memory "Running app locally"). Kiểm:
1. Mở buổi A từ Dashboard → "Luyện phản biện" → dropdown chỉ có tài liệu của buổi A; header hiện "Buổi: \<tên A>".
2. Phần "Lịch sử Q&A" / "Phiên chưa hoàn thành" chỉ của buổi A.
3. Xóa `currentSessionId` trong localStorage rồi mở route `qa` → thấy empty state "Chưa chọn buổi luyện tập".
4. Buổi chưa có tài liệu → thấy empty state "Chưa có tài liệu".

- [ ] **Step 10: Commit**

```bash
git add frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(qa): scope QASimulatorPage documents and history to current session"
```

---

## Self-Review

**Spec coverage:**
- "Chỉ chọn tài liệu của buổi" → Task 4 Step 3 (nạp qua `sessionAPI.get`).
- "Chỉ hiển thị Q&A của buổi" → Task 2 Step 1 + Task 3 + Task 4 Step 3 (`getSessions(sessionId)`).
- "Bắt buộc chọn buổi" → Task 4 Step 6 (empty state).
- "Validate backend" → Task 2 Step 2.
- "Buổi không có tài liệu → empty state" → đã có sẵn nhánh `documents.length === 0` trong file (giữ nguyên), xác minh ở Task 4 Step 9.

**Placeholder scan:** không có TBD/TODO; mọi step có code/command cụ thể.

**Type consistency:** `qaAPI.generate(count, difficulty, documentId?, subject?, sessionId?)` và `qaAPI.getSessions(sessionId?)` khai báo ở Task 3, dùng đúng chữ ký ở Task 4. `SourceDocument` shape (`_id/name/type/status/createdAt`) khớp giữa interface (dòng 48-54) và map ở Task 4 Step 3. `detail.files[].documentId/uploadedAt` khớp shape `buildFiles` trong `session.controller.ts`.
