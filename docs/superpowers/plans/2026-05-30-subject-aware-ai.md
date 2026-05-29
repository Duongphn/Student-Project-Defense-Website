# Subject-Aware Q&A & AI Analysis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép Q&A Simulator và AI Analysis tùy biến câu hỏi/tiêu chí theo ngành + môn học FPT (chọn thủ công mỗi lần), backward-compatible.

**Architecture:** Một file config taxonomy tĩnh (`subjects.config.ts`) là nguồn sự thật duy nhất cho cả prompt AI (backend) lẫn dropdown (frontend qua `GET /api/subjects`). `majorId/subjectId` truyền per-request qua body API; nếu thiếu/không hợp lệ → fallback hành vi generic hiện tại. Thiết kế sẵn để sau này chuyển nguồn sang DB (Hướng B) mà không đụng FE/prompt.

**Tech Stack:** Backend Express + TypeScript + Mongoose + Zod + `@google/genai`. Frontend React + TS + Vite + Radix/shadcn. Test backend: plain `ts-node` scripts dùng `assert` (không có jest/vitest). Frontend: verify thủ công (không có test runner).

**Spec nguồn:** `docs/superpowers/specs/2026-05-30-subject-aware-ai-design.md`

---

## ⚠️ Bắt buộc theo CLAUDE.md (GitNexus)

- Trước khi sửa `AIService.generateQuestions` (Task 4) và `AIService.generateAnalysis` (Task 5): chạy
  `gitnexus_impact({target: "generateQuestions", direction: "upstream"})` và
  `gitnexus_impact({target: "generateAnalysis", direction: "upstream"})`, báo blast radius cho user, cảnh báo nếu HIGH/CRITICAL.
- Trước khi commit mỗi task: `gitnexus_detect_changes()` xác nhận scope đúng.

---

## File Structure

**Backend (tạo mới)**
- `backend/src/config/subjects.config.ts` — types, taxonomy (CNTT + QTKD), helpers, `buildSubjectPromptBlock()`
- `backend/src/controllers/subjects.controller.ts` — handler `GET /api/subjects`
- `backend/src/routes/subjects.routes.ts` — route
- `backend/tests/subjects.config.test.ts` — unit test config + helpers
- `backend/tests/qa.validator.test.ts` — unit test validator mở rộng

**Backend (sửa)**
- `backend/src/validators/qa.validator.ts` — thêm `majorId/subjectId`
- `backend/src/services/ai.service.ts` — `generateQuestions`, `generateAnalysis` nhận `subjectContext`
- `backend/src/controllers/qa.controller.ts` — lấy context + lưu lịch sử
- `backend/src/controllers/analysis.controller.ts` — lấy context + lưu lịch sử
- `backend/src/models/QASession.ts` — thêm `majorId/subjectId/subjectLabel`
- `backend/src/models/AnalysisResult.ts` — thêm `majorId/subjectId/subjectLabel`
- `backend/src/app.ts` — đăng ký route subjects
- `backend/package.json` — thêm script test

**Frontend (sửa/mới)**
- `frontend/src/services/api.ts` — `subjectsAPI.getAll()`, cập nhật `qaAPI.generate`, `documentAPI.analyze`
- `frontend/src/app/components/SubjectSelector.tsx` *(mới)* — dropdown ngành → môn
- `frontend/src/app/components/QASimulatorPage.tsx` — gắn selector
- `frontend/src/app/components/UploadPage.tsx` — gắn selector cho analyze

---

## Task 1: Taxonomy config + helpers

**Files:**
- Create: `backend/src/config/subjects.config.ts`
- Create: `backend/tests/subjects.config.test.ts`
- Modify: `backend/package.json` (scripts)

- [ ] **Step 1: Write the failing test**

Create `backend/tests/subjects.config.test.ts`:

```ts
import assert from 'assert';
import {
  MAJORS,
  getSubjectContext,
  getSubjectLabel,
  getTaxonomy,
  buildSubjectPromptBlock,
} from '../src/config/subjects.config';

// Taxonomy phủ đúng 2 nhóm ngành đợt đầu.
assert.equal(MAJORS.length, 2);
assert.ok(MAJORS.find((m) => m.id === 'cntt'));
assert.ok(MAJORS.find((m) => m.id === 'qtkd'));

// getSubjectContext: id hợp lệ trả pack đầy đủ.
const ktpm = getSubjectContext('cntt', 'ktpm');
assert.ok(ktpm, 'ktpm context must exist');
assert.ok(ktpm!.examinerPersona.length > 0);
assert.ok(Array.isArray(ktpm!.focusKeywords) && ktpm!.focusKeywords.length >= 4);
assert.ok(ktpm!.rubricEmphasis.length > 0);

// id rác / thiếu → undefined (fallback generic).
assert.equal(getSubjectContext('cntt', 'khong-ton-tai'), undefined);
assert.equal(getSubjectContext('xxx', 'ktpm'), undefined);
assert.equal(getSubjectContext(undefined, undefined), undefined);
assert.equal(getSubjectContext('cntt', undefined), undefined);

// getSubjectLabel snapshot tên.
assert.equal(getSubjectLabel('cntt', 'ktpm'), 'Kỹ thuật phần mềm');
assert.equal(getSubjectLabel('cntt', 'xxx'), undefined);

// getTaxonomy: chỉ id/label, KHÔNG lộ context pack.
const tax = getTaxonomy();
assert.equal(tax.length, 2);
const cntt = tax.find((m) => m.id === 'cntt')!;
assert.ok(cntt.subjects.length >= 5);
assert.ok(cntt.subjects.every((s) => 'id' in s && 'label' in s));
assert.equal((cntt.subjects[0] as any).context, undefined, 'taxonomy must not leak context');

// buildSubjectPromptBlock: có context → chuỗi chứa persona + keywords; undefined → rỗng.
const block = buildSubjectPromptBlock(ktpm);
assert.ok(block.includes(ktpm!.examinerPersona));
assert.ok(ktpm!.focusKeywords.every((k) => block.includes(k)));
assert.equal(buildSubjectPromptBlock(undefined), '');

console.log('subjects.config tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/subjects.config.test.ts`
Expected: FAIL — `Cannot find module '../src/config/subjects.config'`.

- [ ] **Step 3: Write the config**

Create `backend/src/config/subjects.config.ts`:

```ts
// Taxonomy ngành/môn FPT + "context pack" để AI tùy biến Q&A/Analysis.
// Đây là NGUỒN SỰ THẬT cho cả prompt (BE) lẫn dropdown (FE qua GET /api/subjects).
// Khi nâng lên Hướng B (DB + admin): thay nguồn dữ liệu trong các helper bên dưới,
// KHÔNG cần đổi FE hay logic prompt.

export type SubjectContext = {
  examinerPersona: string;   // 1-2 câu: giám khảo môn này là ai, quan tâm gì
  focusKeywords: string[];   // 4-8 chủ đề AI nên đào sâu
  rubricEmphasis: string;    // 1-2 câu: tiêu chí nặng ký với môn này
  qaCategories?: string[];   // optional override; bỏ trống → dùng theo presentationMode
};

export type Subject = { id: string; label: string; context: SubjectContext };
export type Major = { id: string; label: string; subjects: Subject[] };

export const MAJORS: Major[] = [
  {
    id: 'cntt',
    label: 'Công nghệ thông tin',
    subjects: [
      {
        id: 'ktpm',
        label: 'Kỹ thuật phần mềm',
        context: {
          examinerPersona:
            'Giám khảo kỹ thuật, quan tâm kiến trúc, chất lượng code, kiểm thử và khả năng vận hành thực tế.',
          focusKeywords: [
            'kiến trúc hệ thống', 'design pattern', 'cơ sở dữ liệu', 'test/coverage',
            'bảo mật', 'hiệu năng', 'CI/CD', 'giới hạn & đánh đổi kỹ thuật',
          ],
          rubricEmphasis:
            'Ưu tiên tính đúng đắn kỹ thuật, khả năng mở rộng và bằng chứng kiểm thử hơn là hình thức trình bày.',
        },
      },
      {
        id: 'attt',
        label: 'An toàn thông tin',
        context: {
          examinerPersona:
            'Giám khảo bảo mật, quan tâm mô hình đe dọa, lỗ hổng, cơ chế phòng thủ và tuân thủ.',
          focusKeywords: [
            'mô hình đe dọa', 'lỗ hổng (OWASP)', 'mã hóa', 'xác thực & phân quyền',
            'kiểm thử xâm nhập', 'phản ứng sự cố', 'tuân thủ/quy định', 'rủi ro tồn dư',
          ],
          rubricEmphasis:
            'Ưu tiên độ chặt chẽ của phân tích rủi ro, tính đúng đắn của cơ chế phòng thủ và bằng chứng kiểm thử bảo mật.',
        },
      },
      {
        id: 'ai',
        label: 'Trí tuệ nhân tạo',
        context: {
          examinerPersona:
            'Giám khảo AI/ML, quan tâm dữ liệu, lựa chọn mô hình, đánh giá và đạo đức AI.',
          focusKeywords: [
            'chất lượng & tiền xử lý dữ liệu', 'lựa chọn mô hình', 'chỉ số đánh giá',
            'overfitting/regularization', 'baseline so sánh', 'khả năng tái lập',
            'thiên lệch & đạo đức', 'triển khai/inference',
          ],
          rubricEmphasis:
            'Ưu tiên tính chặt chẽ của thực nghiệm, chỉ số đánh giá phù hợp và khả năng tái lập kết quả.',
        },
      },
      {
        id: 'httt',
        label: 'Hệ thống thông tin',
        context: {
          examinerPersona:
            'Giám khảo hệ thống thông tin, quan tâm quy trình nghiệp vụ, tích hợp dữ liệu và giá trị cho tổ chức.',
          focusKeywords: [
            'quy trình nghiệp vụ', 'yêu cầu người dùng', 'mô hình dữ liệu', 'tích hợp hệ thống',
            'phân tích ROI/chi phí', 'quản trị dữ liệu', 'khả năng triển khai', 'quản lý thay đổi',
          ],
          rubricEmphasis:
            'Ưu tiên mức độ giải quyết bài toán nghiệp vụ, tính khả thi triển khai và giá trị thực tế cho tổ chức.',
        },
      },
      {
        id: 'design',
        label: 'Thiết kế mỹ thuật số',
        context: {
          examinerPersona:
            'Giám khảo thiết kế, quan tâm ý tưởng, trải nghiệm người dùng và chất lượng thẩm mỹ.',
          focusKeywords: [
            'concept & ý tưởng', 'nghiên cứu người dùng', 'UX/UI', 'hệ thống thị giác',
            'tính nhất quán', 'khả năng tiếp cận', 'quy trình thiết kế', 'phản hồi & lặp',
          ],
          rubricEmphasis:
            'Ưu tiên sự rõ ràng của concept, chất lượng trải nghiệm người dùng và lập luận thiết kế dựa trên nghiên cứu.',
        },
      },
    ],
  },
  {
    id: 'qtkd',
    label: 'Quản trị kinh doanh',
    subjects: [
      {
        id: 'digital-marketing',
        label: 'Digital Marketing',
        context: {
          examinerPersona:
            'Giám khảo marketing, quan tâm insight khách hàng, chỉ số chiến dịch và ROI.',
          focusKeywords: [
            'phân khúc khách hàng', 'kênh truyền thông', 'KPI/ROI', 'ngân sách',
            'định vị thương hiệu', 'đối thủ', 'dữ liệu thị trường',
          ],
          rubricEmphasis:
            'Ưu tiên tính khả thi thương mại, số liệu đo lường và hiểu biết thị trường.',
        },
      },
      {
        id: 'kdqt',
        label: 'Kinh doanh quốc tế',
        context: {
          examinerPersona:
            'Giám khảo kinh doanh quốc tế, quan tâm thị trường nước ngoài, rủi ro và chiến lược thâm nhập.',
          focusKeywords: [
            'phân tích thị trường quốc tế', 'chiến lược thâm nhập', 'rủi ro tỷ giá & chính trị',
            'chuỗi cung ứng toàn cầu', 'rào cản thương mại', 'khác biệt văn hóa', 'đối thủ quốc tế',
          ],
          rubricEmphasis:
            'Ưu tiên độ vững của phân tích thị trường quốc tế, đánh giá rủi ro và tính khả thi chiến lược.',
        },
      },
      {
        id: 'tai-chinh',
        label: 'Tài chính',
        context: {
          examinerPersona:
            'Giám khảo tài chính, quan tâm mô hình tài chính, dòng tiền và đánh giá rủi ro đầu tư.',
          focusKeywords: [
            'báo cáo tài chính', 'dòng tiền', 'định giá (NPV/IRR)', 'cấu trúc vốn',
            'phân tích rủi ro', 'giả định mô hình', 'độ nhạy', 'chỉ số sinh lời',
          ],
          rubricEmphasis:
            'Ưu tiên độ chính xác của mô hình tài chính, tính hợp lý của giả định và phân tích rủi ro.',
        },
      },
      {
        id: 'logistics',
        label: 'Logistics',
        context: {
          examinerPersona:
            'Giám khảo logistics, quan tâm tối ưu chuỗi cung ứng, chi phí và hiệu quả vận hành.',
          focusKeywords: [
            'chuỗi cung ứng', 'tối ưu tồn kho', 'chi phí vận chuyển', 'quản lý kho',
            'dự báo nhu cầu', 'KPI vận hành', 'rủi ro gián đoạn', 'tuyến đường/phân phối',
          ],
          rubricEmphasis:
            'Ưu tiên tính tối ưu của giải pháp vận hành, phân tích chi phí và bằng chứng định lượng.',
        },
      },
      {
        id: 'quan-tri-khach-san',
        label: 'Quản trị khách sạn',
        context: {
          examinerPersona:
            'Giám khảo quản trị khách sạn, quan tâm trải nghiệm khách hàng, chất lượng dịch vụ và vận hành.',
          focusKeywords: [
            'trải nghiệm khách hàng', 'chất lượng dịch vụ', 'quy trình vận hành', 'quản lý doanh thu',
            'quản trị nhân sự dịch vụ', 'tiêu chuẩn ngành', 'phản hồi khách', 'chi phí vận hành',
          ],
          rubricEmphasis:
            'Ưu tiên mức độ cải thiện trải nghiệm khách hàng, tính khả thi vận hành và hiệu quả dịch vụ.',
        },
      },
    ],
  },
];

// ── Helpers (lớp trừu tượng — đổi nguồn ở đây khi lên Hướng B) ──────────────────

export function getSubjectContext(majorId?: string, subjectId?: string): SubjectContext | undefined {
  if (!majorId || !subjectId) return undefined;
  const major = MAJORS.find((m) => m.id === majorId);
  return major?.subjects.find((s) => s.id === subjectId)?.context;
}

export function getSubjectLabel(majorId?: string, subjectId?: string): string | undefined {
  if (!majorId || !subjectId) return undefined;
  const major = MAJORS.find((m) => m.id === majorId);
  return major?.subjects.find((s) => s.id === subjectId)?.label;
}

// Taxonomy cho dropdown FE: chỉ id/label, KHÔNG lộ context pack.
export function getTaxonomy(): { id: string; label: string; subjects: { id: string; label: string }[] }[] {
  return MAJORS.map((m) => ({
    id: m.id,
    label: m.label,
    subjects: m.subjects.map((s) => ({ id: s.id, label: s.label })),
  }));
}

// Khối text chèn vào prompt AI. Trả '' nếu không có context (giữ hành vi generic).
export function buildSubjectPromptBlock(context?: SubjectContext): string {
  if (!context) return '';
  return `\nSUBJECT SPECIALIZATION CONTEXT (tailor your output to this academic field):
- Examiner persona: ${context.examinerPersona}
- Focus topics to probe / weigh more heavily: ${context.focusKeywords.join(', ')}
- Rubric emphasis: ${context.rubricEmphasis}\n`;
}
```

- [ ] **Step 4: Add test script**

In `backend/package.json` `scripts`, add after `"test:feedback"`:

```json
    "test:subjects": "ts-node tests/subjects.config.test.ts",
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npm run test:subjects`
Expected: PASS — prints `subjects.config tests passed`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/config/subjects.config.ts backend/tests/subjects.config.test.ts backend/package.json
git commit -m "feat(subjects): add FPT major/subject taxonomy config + helpers"
```

---

## Task 2: GET /api/subjects endpoint

**Files:**
- Create: `backend/src/controllers/subjects.controller.ts`
- Create: `backend/src/routes/subjects.routes.ts`
- Modify: `backend/src/app.ts`

- [ ] **Step 1: Write the controller**

Create `backend/src/controllers/subjects.controller.ts`:

```ts
import { Request, Response } from 'express';
import { getTaxonomy } from '../config/subjects.config';
import { asyncHandler } from '../utils/asyncHandler';

export const listSubjects = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: getTaxonomy() });
});
```

- [ ] **Step 2: Write the route**

Create `backend/src/routes/subjects.routes.ts`:

```ts
import { Router } from 'express';
import * as subjectsController from '../controllers/subjects.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);
router.get('/', subjectsController.listSubjects);

export default router;
```

- [ ] **Step 3: Register route in app.ts**

In `backend/src/app.ts`, after the import line `import feedbackRoutes from './routes/feedback.routes';` add:

```ts
import subjectsRoutes from './routes/subjects.routes';
```

And after `app.use('/api/feedback', feedbackRoutes);` add:

```ts
app.use('/api/subjects', subjectsRoutes);
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS — no type errors.

- [ ] **Step 5: Commit**

```bash
git add backend/src/controllers/subjects.controller.ts backend/src/routes/subjects.routes.ts backend/src/app.ts
git commit -m "feat(subjects): expose GET /api/subjects taxonomy endpoint"
```

---

## Task 3: Extend Q&A validator

**Files:**
- Modify: `backend/src/validators/qa.validator.ts`
- Create: `backend/tests/qa.validator.test.ts`
- Modify: `backend/package.json` (scripts)

- [ ] **Step 1: Write the failing test**

Create `backend/tests/qa.validator.test.ts`:

```ts
import assert from 'assert';
import { generateQuestionsSchema } from '../src/validators/qa.validator';

// Thiếu majorId/subjectId vẫn hợp lệ (backward compatible).
const a = generateQuestionsSchema.safeParse({ count: 5, difficulty: 'mixed' });
assert.equal(a.success, true);
assert.equal(a.success && a.data.majorId, undefined);

// Có majorId/subjectId thì parse đúng.
const b = generateQuestionsSchema.safeParse({
  count: 3, difficulty: 'easy', documentId: 'abc', majorId: 'cntt', subjectId: 'ktpm',
});
assert.equal(b.success, true);
assert.equal(b.success && b.data.majorId, 'cntt');
assert.equal(b.success && b.data.subjectId, 'ktpm');

// majorId sai kiểu → fail.
assert.equal(generateQuestionsSchema.safeParse({ majorId: 123 }).success, false);

console.log('qa.validator tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/qa.validator.test.ts`
Expected: FAIL — last assert wrong because `majorId: 123` currently passes (unknown key stripped) OR property missing. Confirms test exercises new fields.

- [ ] **Step 3: Update the validator**

In `backend/src/validators/qa.validator.ts`, replace `generateQuestionsSchema` with:

```ts
export const generateQuestionsSchema = z.object({
  documentId: z.string().optional(),
  count: z.number().int().min(1).max(10).optional().default(5),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).optional().default('mixed'),
  majorId: z.string().optional(),
  subjectId: z.string().optional(),
});
```

- [ ] **Step 4: Add test script**

In `backend/package.json` `scripts`, add after `"test:subjects"`:

```json
    "test:qa-validator": "ts-node tests/qa.validator.test.ts",
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npm run test:qa-validator`
Expected: PASS — prints `qa.validator tests passed`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/validators/qa.validator.ts backend/tests/qa.validator.test.ts backend/package.json
git commit -m "feat(qa): accept majorId/subjectId in generate questions validator"
```

---

## Task 4: Inject subject context into generateQuestions

**Files:**
- Modify: `backend/src/services/ai.service.ts`

- [ ] **Step 1: GitNexus impact (BẮT BUỘC)**

Run: `gitnexus_impact({target: "generateQuestions", direction: "upstream"})`
Báo blast radius cho user. Nếu HIGH/CRITICAL → cảnh báo trước khi tiếp.

- [ ] **Step 2: Import the helper**

In `backend/src/services/ai.service.ts`, add to the existing imports block:

```ts
import { SubjectContext, buildSubjectPromptBlock } from '../config/subjects.config';
```

- [ ] **Step 3: Add param to generateQuestions signature**

Change the signature (around line 323-329) from:

```ts
  static async generateQuestions(
    document: any,
    count: number,
    difficulty: string,
    presentationMode: PresentationMode = 'thesis_defense',
    latestAnalysis?: any,
  ) {
```

to:

```ts
  static async generateQuestions(
    document: any,
    count: number,
    difficulty: string,
    presentationMode: PresentationMode = 'thesis_defense',
    latestAnalysis?: any,
    subjectContext?: SubjectContext,
  ) {
```

- [ ] **Step 4: Inject the block into the prompt**

In `generateQuestions`, locate `const buildPrompt = (avoid: string[] = []) => ...`. Just above it add:

```ts
    const subjectBlock = buildSubjectPromptBlock(subjectContext);
```

Then in the returned template of `buildPrompt`, insert `${subjectBlock}` right after the `${weakAreasBlock}` line so the prompt becomes:

```ts
    const buildPrompt = (avoid: string[] = []) => `SYSTEM: ${rolePrompt[presentationMode] || rolePrompt.thesis_defense}
${difficultyInstruction}
${weakAreasBlock}${subjectBlock}
RULES:
```

(Rest of the template unchanged.)

- [ ] **Step 5: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Re-run config tests (regression)**

Run: `cd backend && npm run test:subjects`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(qa): inject subject specialization context into question prompt"
```

---

## Task 5: Inject subject context into generateAnalysis

**Files:**
- Modify: `backend/src/services/ai.service.ts`

- [ ] **Step 1: GitNexus impact (BẮT BUỘC)**

Run: `gitnexus_impact({target: "generateAnalysis", direction: "upstream"})`
Báo blast radius. Cảnh báo nếu HIGH/CRITICAL.

- [ ] **Step 2: Add param to generateAnalysis signature**

Change (around line 198) from:

```ts
  static async generateAnalysis(document: any, presentationMode: PresentationMode = 'thesis_defense') {
```

to:

```ts
  static async generateAnalysis(
    document: any,
    presentationMode: PresentationMode = 'thesis_defense',
    subjectContext?: SubjectContext,
  ) {
```

- [ ] **Step 3: Build the block and inject into the analysis prompt**

In `generateAnalysis`, after the line `const mediaEvidence = buildMediaEvidence(mediaAnalysis);` add:

```ts
    const subjectBlock = buildSubjectPromptBlock(subjectContext);
```

Then in the `const prompt = ...` template, insert the block right after the `MODE-SPECIFIC RUBRIC:\n${rubric}` section. Change:

```ts
MODE-SPECIFIC RUBRIC:
${rubric}

Document content:${truncationNote}
```

to:

```ts
MODE-SPECIFIC RUBRIC:
${rubric}
${subjectBlock}
Document content:${truncationNote}
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(analysis): inject subject specialization context into analysis prompt"
```

---

## Task 6: Persist subject fields on models

**Files:**
- Modify: `backend/src/models/QASession.ts`
- Modify: `backend/src/models/AnalysisResult.ts`

- [ ] **Step 1: Update QASession interface + schema**

In `backend/src/models/QASession.ts`, in `interface IQASession`, after `documentId?: mongoose.Types.ObjectId;` add:

```ts
  majorId?: string;
  subjectId?: string;
  subjectLabel?: string;
```

In `qaSessionSchema` definition, after the `documentId: { ... }` field add:

```ts
    majorId: { type: String },
    subjectId: { type: String },
    subjectLabel: { type: String },
```

- [ ] **Step 2: Update AnalysisResult interface + schema**

In `backend/src/models/AnalysisResult.ts`, in `interface IAnalysisResult`, after `presentationMode?: ...;` add:

```ts
  majorId?: string;
  subjectId?: string;
  subjectLabel?: string;
```

In `analysisResultSchema`, after the `presentationMode: { ... }` field add:

```ts
    majorId: { type: String },
    subjectId: { type: String },
    subjectLabel: { type: String },
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/src/models/QASession.ts backend/src/models/AnalysisResult.ts
git commit -m "feat(models): store majorId/subjectId/subjectLabel on QASession & AnalysisResult"
```

---

## Task 7: Wire subject context in Q&A controller

**Files:**
- Modify: `backend/src/controllers/qa.controller.ts`

- [ ] **Step 1: Import helpers**

In `backend/src/controllers/qa.controller.ts`, add after the existing imports:

```ts
import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';
```

- [ ] **Step 2: Read fields, resolve context, pass to service, persist**

Replace the body of `generateQuestions` (lines 22-51) with:

```ts
export const generateQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { count = 5, difficulty = 'mixed', documentId, majorId, subjectId } = req.body;

  const doc = await findUserDocument(req.user._id, documentId);
  if (!doc) throw ApiError.badRequest('Vui long tai len tai lieu truoc khi luyen Q&A');

  // Lấy AnalysisResult mới nhất của doc này (nếu có) để target các điểm yếu.
  const latestAnalysis = await AnalysisResult.findOne({ userId: req.user._id, documentId: doc._id })
    .sort({ createdAt: -1 })
    .lean();

  const subjectContext = getSubjectContext(majorId, subjectId);
  const subjectLabel = getSubjectLabel(majorId, subjectId);

  const questions = await AIService.generateQuestions(
    doc,
    count,
    difficulty,
    req.user.presentationMode || 'thesis_defense',
    latestAnalysis,
    subjectContext,
  );

  const session = await QASession.create({
    userId: req.user._id,
    documentId: doc._id,
    questions,
    totalQuestions: questions.length,
    averageScore: 0,
    excellentCount: 0,
    ...(subjectContext ? { majorId, subjectId, subjectLabel } : {}),
  });

  res.status(201).json({ success: true, data: session });
});
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/qa.controller.ts
git commit -m "feat(qa): resolve and persist subject context on question generation"
```

---

## Task 8: Wire subject context in Analysis controller

**Files:**
- Modify: `backend/src/controllers/analysis.controller.ts`

- [ ] **Step 1: Import helpers**

In `backend/src/controllers/analysis.controller.ts`, add after existing imports:

```ts
import { getSubjectContext, getSubjectLabel } from '../config/subjects.config';
```

- [ ] **Step 2: Thread subject fields through processAnalysisJob**

Replace `processAnalysisJob` (lines 14-45) with:

```ts
async function processAnalysisJob(
  docId: string,
  userId: string,
  presentationMode: string,
  subject?: { majorId?: string; subjectId?: string; subjectLabel?: string },
) {
  const doc = await DocumentModel.findById(docId);
  if (!doc) return;

  try {
    const lastAnalysis = await AnalysisResult.findOne({ userId }).sort({ createdAt: -1 });
    const subjectContext = getSubjectContext(subject?.majorId, subject?.subjectId);
    const aiData = await AIService.generateAnalysis(doc, presentationMode as any, subjectContext);

    const analysis = await AnalysisResult.create({
      documentId: doc._id,
      userId,
      ...aiData, // aiData đã chứa presentationMode
      ...(subjectContext
        ? { majorId: subject?.majorId, subjectId: subject?.subjectId, subjectLabel: subject?.subjectLabel }
        : {}),
      previousScore: lastAnalysis?.overallScore,
    });

    doc.status = 'done';
    doc.score = Math.round(aiData.overallScore * 10);
    doc.analysisResult = analysis._id as any;
    doc.analysisStartedAt = undefined;
    await doc.save();

    await Activity.create({
      userId,
      action: `Hoan thanh phan tich AI cho "${doc.name}"`,
      detail: `Diem tong: ${aiData.overallScore}/10`,
      type: 'analysis',
    });
  } catch (error) {
    console.error('[analyze] Job failed', { docId, error });
    await DocumentModel.findByIdAndUpdate(docId, { status: 'error', analysisStartedAt: undefined }).catch(() => {});
  }
}
```

- [ ] **Step 3: Read body + pass subject in analyzeDocument**

In `analyzeDocument`, replace:

```ts
  const presentationMode = req.user.presentationMode || 'thesis_defense';

  // Fire-and-forget. HTTP request trả về ngay; FE polling status qua GET /:id.
  // Chú ý: nếu server crash giữa chừng, doc có thể stuck ở 'analyzing'.
  // Khi scale lớn cần queue persistent (BullMQ + Redis).
  void processAnalysisJob(String(doc._id), String(req.user._id), presentationMode);
```

with:

```ts
  const presentationMode = req.user.presentationMode || 'thesis_defense';
  const { majorId, subjectId } = req.body || {};
  const subjectLabel = getSubjectLabel(majorId, subjectId);

  // Fire-and-forget. HTTP request trả về ngay; FE polling status qua GET /:id.
  // Chú ý: nếu server crash giữa chừng, doc có thể stuck ở 'analyzing'.
  // Khi scale lớn cần queue persistent (BullMQ + Redis).
  void processAnalysisJob(String(doc._id), String(req.user._id), presentationMode, {
    majorId,
    subjectId,
    subjectLabel,
  });
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/controllers/analysis.controller.ts
git commit -m "feat(analysis): resolve and persist subject context on document analysis"
```

---

## Task 9: Frontend API client

**Files:**
- Modify: `frontend/src/services/api.ts`

- [ ] **Step 1: Add subjectsAPI**

In `frontend/src/services/api.ts`, after the `feedbackAPI` block (around line 126) add:

```ts
// ── Subjects API ─────────────────────────────────────────────────────────────
export type SubjectOption = { id: string; label: string };
export type MajorOption = { id: string; label: string; subjects: SubjectOption[] };

export const subjectsAPI = {
  getAll: (): Promise<MajorOption[]> => fetchAPI('/subjects'),
};
```

- [ ] **Step 2: Update documentAPI.analyze**

Replace the `analyze` line in `documentAPI` (line 138) with:

```ts
  analyze: (id: string, subject?: { majorId?: string; subjectId?: string }) =>
    fetchAPI(`/documents/${id}/analyze`, { method: 'POST', body: JSON.stringify(subject || {}) }),
```

- [ ] **Step 3: Update qaAPI.generate**

Replace the `generate` lines in `qaAPI` (lines 150-151) with:

```ts
  generate: (count: number, difficulty: string, documentId?: string, subject?: { majorId?: string; subjectId?: string }) =>
    fetchAPI('/qa/generate', {
      method: 'POST',
      body: JSON.stringify({ count, difficulty, documentId, ...(subject || {}) }),
    }),
```

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS (note: callers not yet passing new arg — arg is optional, so no break).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/services/api.ts
git commit -m "feat(fe): add subjectsAPI and subject params to qa/analyze calls"
```

---

## Task 10: SubjectSelector component

**Files:**
- Create: `frontend/src/app/components/SubjectSelector.tsx`

- [ ] **Step 1: Inspect existing Select usage**

Run: `grep -rn "from \"./ui/select\"\|from '../ui/select'\|components/ui/select" frontend/src/app/components | head -5`
Goal: confirm the shadcn `Select` import path used elsewhere; reuse the exact path. (If the project uses native `<select>` in similar forms, mirror that instead.)

- [ ] **Step 2: Write the component**

Create `frontend/src/app/components/SubjectSelector.tsx`. Use the shadcn `Select` import path confirmed in Step 1 (the example below assumes `./ui/select`; adjust if different):

```tsx
import { useEffect, useState } from 'react';
import { subjectsAPI, MajorOption } from '../../services/api';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from './ui/select';

export type SubjectSelection = { majorId?: string; subjectId?: string };

type Props = {
  value: SubjectSelection;
  onChange: (value: SubjectSelection) => void;
  disabled?: boolean;
};

const NONE = '__none__';

export function SubjectSelector({ value, onChange, disabled }: Props) {
  const [majors, setMajors] = useState<MajorOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    subjectsAPI
      .getAll()
      .then((data) => { if (active) setMajors(data); })
      .catch(() => { if (active) setMajors([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedMajor = majors.find((m) => m.id === value.majorId);

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="flex-1">
        <label className="mb-1 block text-sm font-medium text-muted-foreground">Ngành</label>
        <Select
          disabled={disabled || loading}
          value={value.majorId ?? NONE}
          onValueChange={(v) =>
            onChange(v === NONE ? {} : { majorId: v, subjectId: undefined })
          }
        >
          <SelectTrigger><SelectValue placeholder="Chọn ngành (tùy chọn)" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Chung / Không xác định</SelectItem>
            {majors.map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex-1">
        <label className="mb-1 block text-sm font-medium text-muted-foreground">Môn học</label>
        <Select
          disabled={disabled || loading || !selectedMajor}
          value={value.subjectId ?? NONE}
          onValueChange={(v) =>
            onChange(v === NONE ? { majorId: value.majorId } : { majorId: value.majorId, subjectId: v })
          }
        >
          <SelectTrigger><SelectValue placeholder="Chọn môn (tùy chọn)" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Chung / Không xác định</SelectItem>
            {selectedMajor?.subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/components/SubjectSelector.tsx
git commit -m "feat(fe): add SubjectSelector dependent dropdown component"
```

---

## Task 11: Integrate selector into QASimulatorPage

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx`

- [ ] **Step 1: Locate the generate call**

Run: `grep -n "qaAPI.generate\|useState\|count\|difficulty" frontend/src/app/components/QASimulatorPage.tsx | head -20`
Goal: find where `qaAPI.generate(...)` is invoked and where component state is declared.

- [ ] **Step 2: Add import + state**

Add import near the top:

```tsx
import { SubjectSelector, SubjectSelection } from './SubjectSelector';
```

Add state alongside the existing `count`/`difficulty` state declarations:

```tsx
  const [subject, setSubject] = useState<SubjectSelection>({});
```

- [ ] **Step 3: Render the selector**

Place `<SubjectSelector value={subject} onChange={setSubject} />` in the generation controls area (near the count/difficulty inputs, before the "Tạo câu hỏi" button).

- [ ] **Step 4: Pass subject to the API call**

Update the `qaAPI.generate(...)` call to pass the subject as the 4th arg, e.g.:

```tsx
await qaAPI.generate(count, difficulty, documentId, subject);
```

(Match the exact variable names already used at the call site.)

- [ ] **Step 5: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(fe): subject selector in Q&A simulator generation flow"
```

---

## Task 12: Integrate selector into analysis trigger (UploadPage)

**Files:**
- Modify: `frontend/src/app/components/UploadPage.tsx` (or `AIAnalysisPage.tsx` if the analyze button lives there)

- [ ] **Step 1: Locate the analyze call**

Run: `grep -rn "documentAPI.analyze" frontend/src/app/components`
Goal: confirm which component triggers analysis and the call site variable names.

- [ ] **Step 2: Add import + state**

In the component found, add:

```tsx
import { SubjectSelector, SubjectSelection } from './SubjectSelector';
```

and state:

```tsx
  const [subject, setSubject] = useState<SubjectSelection>({});
```

- [ ] **Step 3: Render selector near the analyze action**

Place `<SubjectSelector value={subject} onChange={setSubject} />` next to the "Phân tích" button.

- [ ] **Step 4: Pass subject to analyze**

Update the call to:

```tsx
await documentAPI.analyze(docId, subject);
```

(Match the existing id variable name at the call site.)

- [ ] **Step 5: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/UploadPage.tsx
git commit -m "feat(fe): subject selector in document analysis trigger"
```

---

## Task 13: Show subject badge in history (optional polish)

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx` (session list) and/or `AIAnalysisPage.tsx`

- [ ] **Step 1: Locate where sessions / analysis results are rendered**

Run: `grep -n "getSessions\|subjectLabel\|averageScore" frontend/src/app/components/QASimulatorPage.tsx | head`
Goal: find the list item render for past sessions.

- [ ] **Step 2: Render the badge when present**

Where each session/result is rendered, add (only if `subjectLabel` exists):

```tsx
{item.subjectLabel && (
  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
    {item.subjectLabel}
  </span>
)}
```

(Use the actual loop variable name; ensure the session type/shape includes `subjectLabel?: string` — it comes through from the API as-is.)

- [ ] **Step 3: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(fe): show subject badge on Q&A/analysis history items"
```

---

## Task 14: Full verification & manual smoke

**Files:** none (verification only)

- [ ] **Step 1: Backend build + all unit tests**

Run:
```bash
cd backend && npx tsc --noEmit && npm run test:subjects && npm run test:qa-validator && npm run test:feedback && npm run test:media
```
Expected: all PASS.

- [ ] **Step 2: Frontend build**

Run: `cd frontend && npx tsc --noEmit && npm run build`
Expected: build succeeds.

- [ ] **Step 3: GitNexus scope check**

Run: `gitnexus_detect_changes({scope: "all"})`
Expected: only the files listed in this plan changed. Investigate any surprise.

- [ ] **Step 4: Manual smoke (requires running app + MongoDB)**

Per `MEMORY.md` running-app-locally notes, start backend + frontend.
1. Login, upload a software-engineering style doc.
2. Q&A Simulator → chọn Ngành "Công nghệ thông tin" → Môn "Kỹ thuật phần mềm" → Tạo câu hỏi. Confirm questions lean technical (kiến trúc/test/bảo mật).
3. Repeat with Ngành "Quản trị kinh doanh" → "Digital Marketing" on a business doc. Confirm questions lean market/ROI.
4. Run analysis with a subject selected; verify `subjectLabel` saved (check MongoDB `analysisresults` doc) and badge shows in history.
5. Run Q&A/analysis WITHOUT selecting subject → confirm still works (generic fallback).

- [ ] **Step 5: Re-index GitNexus (post-merge hook usually handles this)**

If not auto-handled: `npx gitnexus analyze --embeddings` (preserve embeddings if present — check `.gitnexus/meta.json` `stats.embeddings`).

---

## Self-Review Notes (đã kiểm)

- **Spec coverage:** §2 kiến trúc → Task 1; §3 context pack → Task 1; §4.1 endpoint → Task 2; §4.2 Q&A → Task 3,4,7,9,11; §4.3 Analysis → Task 5,8,9,12; §4.4 lưu lịch sử → Task 6,7,8,13; §5 FE/UX → Task 9-13; §6 test → Task 1,3,14; §7 đường nâng cấp B → đã giữ helper trừu tượng (Task 1) + endpoint che nguồn (Task 2). Tất cả requirement có task.
- **Placeholder scan:** không có TBD/“handle edge cases” chung chung; mọi step code có code thực.
- **Type consistency:** `SubjectContext`, `getSubjectContext`, `getSubjectLabel`, `getTaxonomy`, `buildSubjectPromptBlock`, `SubjectSelection`, `MajorOption/SubjectOption` dùng nhất quán giữa các task.
- **Lưu ý FE:** đường import `Select` cần xác nhận ở Task 10 Step 1 (project có thể dùng path khác); các bước FE có verify thủ công vì repo không có test runner cho FE.
```
