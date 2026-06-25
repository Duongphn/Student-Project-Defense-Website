# Gemini-vision PDF Extraction Fallback — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a PDF's text-layer extraction returns empty/too-short text (scanned/image PDF), fall back to Gemini vision OCR → Markdown, and persist the result on the Document so vision runs only once per file.

**Architecture:** A new isolated `VisionExtractor` service does the Gemini Files-API OCR call. The three Files-API helpers (`sleep`, `withTimeout`, `waitForActiveFile`) are extracted into a shared `utils/genaiFiles.ts` and reused by both `VisionExtractor` and the existing `mediaAnalysis.service.ts` (DRY — no verbatim duplication). A pure `shouldUseVision` policy decides when to trigger. `AIService.extractDocumentContent` becomes document-aware: permanent-cache check → text-layer (`DocumentTextExtractor`, unchanged) → vision-if-pdf-too-short → persist vision result on `Document`. Five call sites switch from `(fileUrl, type)` to passing the `document` object.

**Tech Stack:** Node.js, TypeScript, Express, Mongoose, `@google/genai` (Files API + generateContent), Zod. Tests run via `ts-node` + Node `assert`, discovered by `backend/tests/run.ts`.

## Global Constraints

- **Scope: PDF only.** Vision fallback triggers only when `sourceType === 'pdf'`. PPTX/DOCX/TXT/video/image untouched.
- **`DocumentTextExtractor` (`documentTextExtractor.service.ts`) is NOT modified** — the text-layer parser stays exactly as is.
- **Shared Files-API helpers.** `sleep`, `withTimeout`, `waitForActiveFile` live in `backend/src/utils/genaiFiles.ts`; both `mediaAnalysis.service.ts` and `visionExtractor.service.ts` import them (no copy-pasted logic blocks). `waitForActiveFile(ai, fileName, timeoutMs)` takes the `GoogleGenAI` instance as its first argument.
- **Persist on `Document`, vision-only.** Only persist when the vision path produced text (`extractionMethod: 'vision'`). Meets the cost goal (vision once/doc) and keeps the permanent-cache fast-path unambiguous (a persisted `extractedText` ⟹ pdf). Born-digital PDFs keep using the existing in-memory cache. (The enum keeps `'text-layer'` for forward-compat but the code only sets `'vision'`.)
- **Only persist NON-EMPTY text** (per the past empty-extraction-cache bug).
- New Mongoose fields MUST be declared in BOTH the `IDocument` interface AND the schema (Mongoose silently strips undeclared fields).
- Vision model: `env.EXTRACTION_VISION_MODEL`, Zod default `'gemini-3.5-flash'`.
- Gemini input via **Files API** (`ai.files.upload` → poll `FileState` → `generateContent` with `fileData` mimeType `application/pdf` → `ai.files.delete` in `finally`).
- Vision failure/timeout/empty MUST be non-fatal: return the text-layer result unchanged (existing warning + 400 guard still apply). Never throw out of `extractPdfWithVision`.
- Tests are plain `assert` scripts ending `console.log('… tests passed')`; AI/DB-calling services are verified by `tsc --noEmit` (not unit-tested), matching the repo convention.

---

## File Structure

**New files:**
- `backend/src/utils/genaiFiles.ts` — shared `sleep`, `withTimeout`, `waitForActiveFile(ai, …)`.
- `backend/src/services/visionExtraction.policy.ts` — pure `shouldUseVision(sourceType, plainText)`.
- `backend/src/services/visionExtractor.service.ts` — `VisionExtractor.extractPdfWithVision(fileUrl)` (Gemini Files-API OCR).
- Tests: `backend/tests/genaiFiles.test.ts`, `backend/tests/visionExtraction.policy.test.ts`, `backend/tests/document.extractionFields.test.ts`.

**Modified files:**
- `backend/src/services/mediaAnalysis.service.ts` — use the shared `genaiFiles` helpers (remove local copies).
- `backend/src/config/env.ts` — add `EXTRACTION_VISION_MODEL`.
- `backend/src/models/Document.ts` — add `extractedText` / `extractionMethod` / `extractedPages`.
- `backend/src/services/ai.service.ts` — document-aware `extractDocumentContent` / `extractTextFromFile` + persist; update 4 internal call sites.
- `backend/src/controllers/english.controller.ts` — update the one `extractDocumentContent` call site.

---

## Task 1: Pure `shouldUseVision` policy

**Files:**
- Create: `backend/src/services/visionExtraction.policy.ts`
- Test: `backend/tests/visionExtraction.policy.test.ts`

**Interfaces:**
- Produces: `shouldUseVision(sourceType: string, plainText: string): boolean` — true iff `sourceType === 'pdf'` and trimmed `plainText` length < 80.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/visionExtraction.policy.test.ts`:

```typescript
import assert from 'assert';
import { shouldUseVision } from '../src/services/visionExtraction.policy';

// pdf + empty → true
assert.equal(shouldUseVision('pdf', ''), true);
// pdf + short (<80) → true
assert.equal(shouldUseVision('pdf', 'chỉ vài chữ trên trang scan'), true);
// pdf + exactly 80 chars → false (matches isTextTooShort: length < 80)
assert.equal(shouldUseVision('pdf', 'a'.repeat(80)), false);
// pdf + long → false
assert.equal(shouldUseVision('pdf', 'a'.repeat(200)), false);
// non-pdf short → false (v1 = pdf only)
assert.equal(shouldUseVision('pptx', ''), false);
assert.equal(shouldUseVision('txt', 'hi'), false);
assert.equal(shouldUseVision('docx', ''), false);

console.log('visionExtraction.policy tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/visionExtraction.policy.test.ts`
Expected: FAIL — cannot find module `../src/services/visionExtraction.policy`.

- [ ] **Step 3: Create the policy**

Create `backend/src/services/visionExtraction.policy.ts`:

```typescript
// Quyết định thuần: khi nào cần OCR bằng Gemini vision thay cho text-layer.
// Ngưỡng 80 mirror MIN_USEFUL_TEXT_LENGTH trong documentTextExtractor.service.ts.
// v1: chỉ áp dụng cho PDF (scan/ảnh). plainText truyền vào đã được normalize ở
// text-layer nên dùng trim().length là đủ.
const MIN_VISION_TRIGGER_LENGTH = 80;

export function shouldUseVision(sourceType: string, plainText: string): boolean {
  return sourceType === 'pdf' && (plainText || '').trim().length < MIN_VISION_TRIGGER_LENGTH;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/visionExtraction.policy.test.ts`
Expected: PASS — `visionExtraction.policy tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/visionExtraction.policy.ts backend/tests/visionExtraction.policy.test.ts
git commit -m "feat(extraction): add shouldUseVision policy for pdf vision fallback"
```

---

## Task 2: Document model extraction fields

**Files:**
- Modify: `backend/src/models/Document.ts`
- Test: `backend/tests/document.extractionFields.test.ts`

**Interfaces:**
- Produces (on `DocumentModel`): `extractedText?: string`, `extractionMethod?: 'text-layer' | 'vision'`, `extractedPages?: number`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/document.extractionFields.test.ts`:

```typescript
import assert from 'assert';
import { DocumentModel } from '../src/models/Document';

assert.ok(DocumentModel.schema.path('extractedText'), 'extractedText path missing');
assert.ok(DocumentModel.schema.path('extractionMethod'), 'extractionMethod path missing');
assert.ok(DocumentModel.schema.path('extractedPages'), 'extractedPages path missing');

const methodEnum = (DocumentModel.schema.path('extractionMethod') as any).enumValues as string[];
assert.ok(methodEnum.includes('vision'), 'extractionMethod must allow vision');
assert.ok(methodEnum.includes('text-layer'), 'extractionMethod must allow text-layer');

console.log('document.extractionFields tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/document.extractionFields.test.ts`
Expected: FAIL — `extractedText path missing`.

- [ ] **Step 3: Extend the interface**

In `backend/src/models/Document.ts`, add to the `IDocument` interface (after `score?: number;`):

```typescript
  extractedText?: string;
  extractionMethod?: 'text-layer' | 'vision';
  extractedPages?: number;
```

- [ ] **Step 4: Extend the schema**

In `backend/src/models/Document.ts`, add to the `documentSchema` definition (after `score: { type: Number, min: 0, max: 100 },`):

```typescript
    extractedText: { type: String },
    extractionMethod: { type: String, enum: ['text-layer', 'vision'] },
    extractedPages: { type: Number },
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/document.extractionFields.test.ts`
Expected: PASS — `document.extractionFields tests passed`.

- [ ] **Step 6: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add backend/src/models/Document.ts backend/tests/document.extractionFields.test.ts
git commit -m "feat(model): add persisted extraction fields to Document"
```

---

## Task 3: Shared genaiFiles util + rewire mediaAnalysis

**Files:**
- Create: `backend/src/utils/genaiFiles.ts`
- Modify: `backend/src/services/mediaAnalysis.service.ts`
- Test: `backend/tests/genaiFiles.test.ts`

**Interfaces:**
- Produces:
  - `sleep(ms: number): Promise<void>`.
  - `withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T>` — rejects with `Error("<label> timed out after <ms>ms")` if `promise` doesn't settle first.
  - `waitForActiveFile(ai: GoogleGenAI, fileName: string, timeoutMs: number)` — polls `ai.files.get` until the file leaves `FileState.PROCESSING`; throws on `FileState.FAILED` or timeout; returns the active file object.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/genaiFiles.test.ts`:

```typescript
import assert from 'assert';
import { withTimeout, sleep } from '../src/utils/genaiFiles';

(async () => {
  // resolves a fast promise unchanged
  const r = await withTimeout(Promise.resolve('ok'), 1000, 'fast');
  assert.equal(r, 'ok');

  // rejects when the inner promise is slower than the timeout
  let threw = false;
  try {
    await withTimeout(sleep(60).then(() => 'late'), 10, 'slow op');
  } catch (e: any) {
    threw = true;
    assert.ok(/timed out/.test(e.message), 'message should mention timeout');
  }
  assert.ok(threw, 'withTimeout must reject on timeout');

  console.log('genaiFiles tests passed');
})();
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/genaiFiles.test.ts`
Expected: FAIL — cannot find module `../src/utils/genaiFiles`.

- [ ] **Step 3: Create the shared util**

Create `backend/src/utils/genaiFiles.ts`:

```typescript
import { FileState, GoogleGenAI } from '@google/genai';

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Chặn một call AI treo vô hạn: thua promise gốc nếu nó settle trước, ngược lại reject.
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
    }),
  ]);
}

// Poll Files API tới khi file rời trạng thái PROCESSING (active hoặc FAILED).
export async function waitForActiveFile(ai: GoogleGenAI, fileName: string, timeoutMs: number) {
  const startedAt = Date.now();
  let current = await ai.files.get({ name: fileName });
  while (current.state === FileState.PROCESSING) {
    if (Date.now() - startedAt > timeoutMs) throw new Error('File processing timed out');
    await sleep(2000);
    current = await ai.files.get({ name: fileName });
  }
  if (current.state === FileState.FAILED) {
    throw new Error(current.error?.message || 'File processing failed');
  }
  return current;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/genaiFiles.test.ts`
Expected: PASS — `genaiFiles tests passed`.

- [ ] **Step 5: Rewire `mediaAnalysis.service.ts` to use the util**

In `backend/src/services/mediaAnalysis.service.ts`:

(a) The top imports currently include `import { FileState, GoogleGenAI } from '@google/genai';`. Change it to drop `FileState` (no longer used directly there) and add the util import below the existing imports:

```typescript
import { GoogleGenAI } from '@google/genai';
```
and add:
```typescript
import { withTimeout, waitForActiveFile } from '../utils/genaiFiles';
```

(b) DELETE the three local helper definitions from `mediaAnalysis.service.ts`: the `sleep` function, the `withTimeout` function, and the `waitForActiveFile` function (they now live in the util). Keep `parsePositiveInt`, `getMimeType`, the MP4-duration helpers, etc. — only those three move.

(c) Update the one `waitForActiveFile` call site to pass the `ai` instance first:
```typescript
        const activeFile = await waitForActiveFile(ai, uploadedFile.name, timeoutMs);
```

- [ ] **Step 6: Typecheck + run the broader unit suite**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors (this confirms `mediaAnalysis` still compiles against the shared helpers and that `FileState` isn't referenced elsewhere in that file).

Run: `cd backend && npx ts-node tests/run.ts --unit`
Expected: all PASS (no behavior change to mediaAnalysis; the normalizer/duration tests still pass).

- [ ] **Step 7: Commit**

```bash
git add backend/src/utils/genaiFiles.ts backend/tests/genaiFiles.test.ts backend/src/services/mediaAnalysis.service.ts
git commit -m "refactor(genai): extract shared Files-API helpers; rewire mediaAnalysis"
```

---

## Task 4: Env var + VisionExtractor service

**Files:**
- Modify: `backend/src/config/env.ts`
- Create: `backend/src/services/visionExtractor.service.ts`

**Interfaces:**
- Consumes: `env.EXTRACTION_VISION_MODEL`, `env.GEMINI_API_KEY`, `env.MEDIA_ANALYSIS_TIMEOUT_MS`; `resolveUploadedFilePath` (`../utils/uploadPaths`); `withTimeout`, `waitForActiveFile` (`../utils/genaiFiles`, Task 3); `GoogleGenAI` (`@google/genai`).
- Produces: `VisionExtractor.extractPdfWithVision(fileUrl: string): Promise<{ text: string; warnings: string[] }>` — never throws; returns `{ text: '', warnings: [...] }` on any failure.

> **Verification:** This service calls Gemini, which the repo does not unit-test. Verified by `tsc --noEmit`; behavior verified by the manual smoke in Task 6.

- [ ] **Step 1: Add the env var**

In `backend/src/config/env.ts`, add inside the `envSchema` object, right after the `MEDIA_ANALYSIS_MODEL` line (currently `MEDIA_ANALYSIS_MODEL: z.string().default('gemini-3.5-flash'),`):

```typescript
  // Model vision dùng để OCR PDF scan/ảnh khi text-layer rỗng (fallback trích xuất).
  EXTRACTION_VISION_MODEL: z.string().default('gemini-3.5-flash'),
```

- [ ] **Step 2: Create the vision service**

Create `backend/src/services/visionExtractor.service.ts`:

```typescript
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { withTimeout, waitForActiveFile } from '../utils/genaiFiles';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const EXTRACTION_PROMPT = `Trích xuất TOÀN BỘ nội dung text của tài liệu PDF này sang Markdown.
- Giữ đúng thứ tự đọc, heading, và danh sách.
- Chuyển bảng thành Markdown table.
- Giữ verbatim toàn bộ, đặc biệt tiếng Việt có dấu.
- KHÔNG bịa, KHÔNG tóm tắt, KHÔNG thêm lời mở đầu hay bình luận.
Chỉ trả về nội dung text đã trích, không kèm giải thích.`;

export class VisionExtractor {
  // OCR một PDF scan/ảnh bằng Gemini vision → Markdown. KHÔNG ném: lỗi → text rỗng + warning.
  static async extractPdfWithVision(fileUrl: string): Promise<{ text: string; warnings: string[] }> {
    let filePath: string;
    try {
      filePath = resolveUploadedFilePath(fileUrl);
    } catch (err: any) {
      logger.error({ err }, 'PDF vision OCR: invalid file path');
      return { text: '', warnings: ['Đường dẫn file PDF không hợp lệ để OCR.'] };
    }

    if (!fs.existsSync(filePath)) {
      return { text: '', warnings: ['Không tìm thấy file PDF để OCR bằng vision.'] };
    }

    const timeoutMs = Number.parseInt(env.MEDIA_ANALYSIS_TIMEOUT_MS, 10) || 180000;
    let uploadedName: string | undefined;

    try {
      const uploaded = await withTimeout(
        ai.files.upload({ file: filePath, config: { mimeType: 'application/pdf' } }),
        timeoutMs,
        'PDF upload for vision OCR',
      );
      uploadedName = uploaded.name;
      if (!uploadedName) throw new Error('AI provider did not return an uploaded file name');

      const active = await waitForActiveFile(ai, uploadedName, timeoutMs);
      if (!active.uri) throw new Error('AI provider did not return a usable file URI');

      const response = await withTimeout(
        ai.models.generateContent({
          model: env.EXTRACTION_VISION_MODEL,
          contents: [
            { fileData: { fileUri: active.uri, mimeType: active.mimeType || 'application/pdf' } },
            { text: EXTRACTION_PROMPT },
          ],
        }),
        timeoutMs,
        'PDF vision OCR',
      );

      return { text: (response.text || '').trim(), warnings: [] };
    } catch (err: any) {
      logger.error({ err }, 'PDF vision OCR failed');
      return { text: '', warnings: [`OCR vision thất bại: ${err?.message || 'Unknown error'}`] };
    } finally {
      if (uploadedName) {
        try {
          await ai.files.delete({ name: uploadedName });
        } catch (delErr) {
          logger.error({ err: delErr }, 'Failed to delete vision OCR file from AI provider');
        }
      }
    }
  }
}
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add backend/src/config/env.ts backend/src/services/visionExtractor.service.ts
git commit -m "feat(extraction): add VisionExtractor service (Gemini Files-API PDF OCR)"
```

---

## Task 5: Document-aware orchestrator + call sites

**Files:**
- Modify: `backend/src/services/ai.service.ts`
- Modify: `backend/src/controllers/english.controller.ts`

**Interfaces:**
- Consumes: `shouldUseVision` (Task 1); `VisionExtractor.extractPdfWithVision` (Task 4); `DocumentModel` (Task 2); `DocumentTextExtractor.extract`, `ExtractedDocumentContent` (existing).
- Produces: `AIService.extractDocumentContent(document): Promise<ExtractedDocumentContent>` and `AIService.extractTextFromFile(document): Promise<string>` — now take a Document object.

> **Verification:** `ai.service.ts` imports env + Gemini, so it is not unit-tested. `tsc --noEmit` is the correctness gate (it catches the changed signatures across all 5 call sites). The tested logic it relies on (`shouldUseVision`) is covered in Task 1.

- [ ] **Step 1: Add imports**

In `backend/src/services/ai.service.ts`, add these imports near the other service imports (after the `import { MediaAnalysisService } ...` line):

```typescript
import { VisionExtractor } from './visionExtractor.service';
import { shouldUseVision } from './visionExtraction.policy';
import { DocumentModel } from '../models/Document';
```

- [ ] **Step 2: Replace the two extraction methods**

In `backend/src/services/ai.service.ts`, replace the existing `extractTextFromFile` and `extractDocumentContent` methods (currently the first two methods in `class AIService`) with:

```typescript
  static async extractTextFromFile(document: any): Promise<string> {
    const extracted = await this.extractDocumentContent(document);
    return extracted.plainText || extracted.warnings.join('\n') || `No text content is available for ${document?.type}.`;
  }

  static async extractDocumentContent(document: any): Promise<ExtractedDocumentContent> {
    // Cache vĩnh viễn: vision OCR tốn phí — chỉ chạy một lần cho mỗi tài liệu (bất biến).
    // extractedText chỉ được persist khi đi qua đường vision (luôn là PDF) → sourceType 'pdf'.
    if (document?.extractedText) {
      return {
        plainText: document.extractedText,
        sourceType: 'pdf',
        pagesOrSlides: document.extractedPages ?? 0,
        warnings: [],
      };
    }

    const base = await DocumentTextExtractor.extract(document.fileUrl, document.type);

    // PDF scan/ảnh: text-layer rỗng/quá ngắn → OCR bằng Gemini vision.
    if (shouldUseVision(base.sourceType, base.plainText)) {
      const vision = await VisionExtractor.extractPdfWithVision(document.fileUrl);
      if (vision.text) {
        const result: ExtractedDocumentContent = {
          plainText: vision.text,
          sourceType: base.sourceType,
          pagesOrSlides: base.pagesOrSlides,
          warnings: [...base.warnings, 'Đã OCR nội dung bằng AI vision.'],
        };
        // Chỉ persist khi non-empty (bài học empty-extraction-cache). Lỗi persist không chặn.
        if (document._id) {
          await DocumentModel.updateOne(
            { _id: document._id },
            { $set: { extractedText: result.plainText, extractionMethod: 'vision', extractedPages: result.pagesOrSlides } },
          ).catch((err) => logger.error({ err, documentId: String(document._id) }, '[extract] persist vision text failed'));
        }
        return result;
      }
    }

    return base;
  }
```

- [ ] **Step 3: Update the 3 internal call sites in `ai.service.ts`**

In `backend/src/services/ai.service.ts`:

In `generateAnalysis`, change `const extracted = await this.extractDocumentContent(document.fileUrl, document.type);` to:
```typescript
    const extracted = await this.extractDocumentContent(document);
```

In `generateQuestions`, change `const extracted = await this.extractDocumentContent(document.fileUrl, document.type);` to:
```typescript
    const extracted = await this.extractDocumentContent(document);
```

In BOTH `gradeAnswer` and `evaluateSpokenAnswer`, change the line `const fullText = document ? await this.extractTextFromFile(document.fileUrl, document.type) : '';` to:
```typescript
    const fullText = document ? await this.extractTextFromFile(document) : '';
```

- [ ] **Step 4: Update the english.controller call site**

In `backend/src/controllers/english.controller.ts`, change `const extracted = await AIService.extractDocumentContent(document.fileUrl, document.type);` to:
```typescript
  const extracted = await AIService.extractDocumentContent(document);
```

- [ ] **Step 5: Typecheck (the correctness gate for this task)**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors. (A miss at any call site surfaces here as a type error.)

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/ai.service.ts backend/src/controllers/english.controller.ts
git commit -m "feat(extraction): document-aware extract with Gemini-vision fallback + persistence"
```

---

## Task 6: Full verification

**Files:** (no source changes — verification + optional manual smoke)

- [ ] **Step 1: Run the backend unit suite**

Run: `cd backend && npx ts-node tests/run.ts --unit`
Expected: all PASS, including the new `genaiFiles`, `visionExtraction.policy`, `document.extractionFields`, and the existing `pdfExtractor` / `extractionRobustness` / `mediaAnalysis.normalizer` / `duration` tests (all must still pass).

- [ ] **Step 2: Backend typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual vision smoke (DEFERRED — requires running env + a scanned PDF + valid GEMINI_API_KEY)**

This cannot run in CI. With a real scanned/image-only PDF uploaded as a `pdf` Document and a valid `GEMINI_API_KEY`:
1. Trigger any AI flow on it (e.g. analyze, or Q&A generate).
2. Confirm via logs that `shouldUseVision` fired and `VisionExtractor.extractPdfWithVision` ran (no longer empty + the "Đã OCR nội dung bằng AI vision." warning appears).
3. Confirm the `Document` now has `extractedText` + `extractionMethod: 'vision'` + `extractedPages` persisted.
4. Re-trigger a flow → confirm the permanent-cache fast-path returns persisted text (no second vision call in logs).
5. Confirm a born-digital PDF is unchanged (no vision call; text-layer path).

Record the results. Deferred to a live run, consistent with the repo's no-controller-test convention.

---

## Self-Review (completed during planning)

**Spec coverage:**
- §1 scope PDF-only → Global Constraints + Task 1 (`shouldUseVision` gates on `'pdf'`).
- §3 architecture (VisionExtractor + policy + document-aware orchestrator; DocumentTextExtractor unchanged) → Tasks 1, 4, 5. Shared Files-API helpers (DRY) → Task 3.
- §4 data flow (cache → text-layer → vision → persist) → Task 5 `extractDocumentContent`.
- §5 VisionExtractor (Files API, model, prompt, timeout) → Task 4.
- §6 persistence fields → Task 2 (model) + Task 5 (write). Deviation noted in Global Constraints: persist vision-only.
- §7 trigger threshold (80, pdf) → Task 1.
- §8 quote-verification → unaffected (extraction returns the text both generation and `verifyQuote` use).
- §9 cost/credit → no new charge; persistence → once.
- §10 error handling → Task 4 (never throws) + Task 5 (persist `.catch`, vision-empty keeps base).
- §11 testing → Tasks 1, 2, 3 unit tests + Task 6 suite/tsc/manual.
- §12 env → Task 4.

**Placeholder scan:** none — every code step contains complete code; the only prose step is the deferred manual smoke (Task 6 Step 3).

**Type consistency:** `shouldUseVision(sourceType, plainText)` (Task 1) used in Task 5. `VisionExtractor.extractPdfWithVision(fileUrl): Promise<{text, warnings}>` (Task 4) used in Task 5. Shared `withTimeout`/`waitForActiveFile(ai, …)` (Task 3) used in Task 4 and mediaAnalysis. New `Document` fields (Task 2) read/written in Task 5. All call sites pass `document`.
