# Mock Defense (Phòng bảo vệ thử bằng giọng nói) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chế độ mô phỏng buổi bảo vệ: hội đồng ảo đọc 3 câu hỏi bằng TTS, sinh viên trả lời bằng giọng nói trong thời gian giới hạn, Gemini nghe audio chấm nội dung + cách trình bày, cuối buổi có báo cáo tổng kết.

**Architecture:** Tái dùng pipeline sinh câu hỏi Q&A hiện có; mở rộng model `QASession` với `sessionKind: 'mock_defense'` + trường delivery. Audio thu bằng `MediaRecorder` ở FE, upload multipart (multer memory) lên endpoint mới, gửi inline base64 cho Gemini 2.5 Flash chấm trong 1 lần gọi. FE là page mới `/defense` với 3 component: Setup → Room → Report.

**Tech Stack:** Express 5 + Mongoose 9 + `@google/genai` (backend); React + Vite + motion/react + lucide-react (frontend); MediaRecorder API + speechSynthesis (browser).

**Spec:** `docs/superpowers/specs/2026-06-10-mock-defense-voice-design.md` (số câu hỏi cố định = 3).

---

## Quy tắc bắt buộc khi thực thi (CLAUDE.md của repo)

1. **Trước khi sửa symbol nào** (function/class/method có sẵn), chạy `gitnexus_impact({target: "<symbol>", direction: "upstream"})` và báo blast radius. Các symbol bị sửa trong plan này: `QASession` (model), `gradeAnswer`, `generateQuestions` (ai.service), `qaAPI`/`fetchAPI` không sửa — chỉ thêm mới.
2. **Trước mỗi commit**, chạy `gitnexus_detect_changes({scope: "staged"})` và xác nhận chỉ các symbol mong đợi bị ảnh hưởng.
3. **KHÔNG stage** các file đang sửa dở ngoài plan: `AGENTS.md`, `CLAUDE.md`, `EXE201_Group 3.docx`, `id.docx`. Luôn `git add` đích danh từng file.
4. Backend test = script ts-node thuần trong `backend/tests/` chạy qua npm script (không có jest). Typecheck backend: `npx tsc --noEmit` trong `backend/`. Frontend không có test runner: verify bằng `npm run build` trong `frontend/`.
5. ⚠️ Mongoose âm thầm bỏ field không khai báo trong subschema — mọi field mới PHẢI khai báo tường minh (đã từng dính bug này, xem memory `mongoose-strips-unknown-fields`).

## File Structure

**Backend — tạo mới:**
| File | Trách nhiệm |
|---|---|
| `backend/src/validators/defense.validator.ts` | Zod schema cho start/answer |
| `backend/src/middleware/audioUpload.middleware.ts` | Multer memory storage cho audio, 10MB, lọc mimetype |
| `backend/src/utils/qaGrading.ts` | Hàm thuần `buildQaCriteriaScore` — map criteria AI → criteria FE + weighted score (tách từ `gradeAnswer` để tái dùng) |
| `backend/src/controllers/defense.controller.ts` | startDefense / submitDefenseAnswer / getDefenseReport |
| `backend/tests/defense.validator.test.ts` | Test validator |
| `backend/tests/spokenAnswer.schema.test.ts` | Test zod schema spoken answer |
| `backend/tests/qaGrading.test.ts` | Test hàm tính điểm |

**Backend — sửa:**
| File | Thay đổi |
|---|---|
| `backend/src/models/QASession.ts` | + `sessionKind`, `language`, `timePerQuestion`; question subschema + `transcript`, `gradingStatus`, `deliveryFeedback` |
| `backend/src/services/ai.schemas.ts` | + `spokenAnswerResponseSchema`, `zSpokenAnswer` |
| `backend/src/services/ai.service.ts` | + `evaluateSpokenAnswer()`; `generateQuestions` thêm param `forcedLanguage`; `gradeAnswer` refactor dùng `buildQaCriteriaScore` |
| `backend/src/routes/qa.routes.ts` | + 3 route `/defense/*` |
| `backend/package.json` | + 3 npm test scripts |

**Frontend — tạo mới (thư mục `frontend/src/app/components/defense/`):**
| File | Trách nhiệm |
|---|---|
| `MockDefensePage.tsx` | Orchestrator 3 phase: setup → room → report |
| `DefenseSetup.tsx` | Chọn tài liệu/ngôn ngữ/thời gian, kiểm tra mic + MediaRecorder |
| `DefenseRoom.tsx` | Vòng lặp: TTS đọc câu hỏi → đếm ngược → thu âm → upload nền |
| `DefenseReport.tsx` | Báo cáo tổng kết cuối buổi |
| `useAudioRecorder.ts` | Hook bọc MediaRecorder (start/stop → Blob) |
| `tts.ts` | `speakQuestion()` bọc speechSynthesis |

**Frontend — sửa:**
| File | Thay đổi |
|---|---|
| `frontend/src/services/api.ts` | + `defenseAPI` |
| `frontend/src/app/App.tsx` | + PageType `'defense'`, path `/defense`, protected |
| `frontend/src/app/pages/ManualPageRenderer.tsx` | + lazy import + case `'defense'` |
| `frontend/src/app/components/Header.tsx` | + nav item "Bảo vệ thử" |

---

### Task 1: Mở rộng model QASession

**Files:**
- Modify: `backend/src/models/QASession.ts`

- [ ] **Step 1: Impact analysis**

Chạy `gitnexus_impact({target: "QASession", direction: "upstream"})`. Báo blast radius. Các thay đổi dưới đây chỉ THÊM field optional/có default — không phá callers hiện có (qa.controller, dashboard, admin, qaFilters).

- [ ] **Step 2: Thêm interface + subschema mới**

Trong `backend/src/models/QASession.ts`, thêm sau `IQACriterion` (dòng 10):

```ts
interface IDeliveryFeedback {
  fillerWords: string;
  pace: string;
  lengthAssessment: string;
  confidence: string;
}
```

Sửa `IQuestion` — thêm 3 field cuối:

```ts
interface IQuestion {
  quote?: string;
  quoteVerified?: boolean;
  question: string;
  difficulty: 'easy' | 'medium' | 'hard';
  category: string;
  asker?: string;
  userAnswer: string;
  aiScore: number;
  criteria: IQACriterion[];
  aiFeedback: string;
  betterAnswer: string;
  transcript?: string;
  gradingStatus?: 'pending' | 'done' | 'failed';
  deliveryFeedback?: IDeliveryFeedback;
}
```

Sửa `IQASession` — thêm 3 field sau `subjectLabel?`:

```ts
  sessionKind: 'typed' | 'mock_defense';
  language?: 'vi' | 'en';
  timePerQuestion?: number;
```

Thêm subschema TRƯỚC `questionSchema`:

```ts
const deliveryFeedbackSchema = new Schema<IDeliveryFeedback>(
  {
    fillerWords: { type: String, default: '' },
    pace: { type: String, default: '' },
    lengthAssessment: { type: String, default: '' },
    confidence: { type: String, default: '' },
  },
  { _id: false }
);
```

Trong `questionSchema`, thêm sau `betterAnswer`:

```ts
    transcript: { type: String, default: '' },
    gradingStatus: { type: String, enum: ['pending', 'done', 'failed'], required: false },
    deliveryFeedback: { type: deliveryFeedbackSchema, required: false },
```

Trong `qaSessionSchema`, thêm sau `subjectLabel`:

```ts
    sessionKind: { type: String, enum: ['typed', 'mock_defense'], default: 'typed', index: true },
    language: { type: String, enum: ['vi', 'en'] },
    timePerQuestion: { type: Number },
```

- [ ] **Step 3: Typecheck**

Run: `cd backend; npx tsc --noEmit`
Expected: exit 0, không lỗi.

- [ ] **Step 4: Commit**

```bash
git add backend/src/models/QASession.ts
# gitnexus_detect_changes({scope: "staged"}) — chỉ QASession đổi
git commit -m "feat(defense): extend QASession with mock_defense kind and delivery fields"
```

---

### Task 2: Defense validator (TDD)

**Files:**
- Create: `backend/src/validators/defense.validator.ts`
- Test: `backend/tests/defense.validator.test.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: Viết test (fail trước)**

Tạo `backend/tests/defense.validator.test.ts`:

```ts
import assert from 'assert';
import { startDefenseSchema, defenseAnswerSchema } from '../src/validators/defense.validator';

// start: hợp lệ đầy đủ.
const a = startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 90 });
assert.equal(a.success, true);

// start: sessionId optional.
const b = startDefenseSchema.safeParse({ documentId: 'doc1', sessionId: 's1', language: 'en', timePerQuestion: 60 });
assert.equal(b.success, true);

// start: thiếu documentId → fail.
assert.equal(startDefenseSchema.safeParse({ language: 'vi', timePerQuestion: 90 }).success, false);

// start: language lạ → fail.
assert.equal(startDefenseSchema.safeParse({ documentId: 'doc1', language: 'fr', timePerQuestion: 90 }).success, false);

// start: timePerQuestion ngoài bộ 60/90/120 → fail.
assert.equal(startDefenseSchema.safeParse({ documentId: 'doc1', language: 'vi', timePerQuestion: 45 }).success, false);

// answer: questionIndex từ multipart là string → coerce về number.
const c = defenseAnswerSchema.safeParse({ questionIndex: '2' });
assert.equal(c.success, true);
assert.equal(c.success && c.data.questionIndex, 2);

// answer: âm → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '-1' }).success, false);

// answer: không phải số → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: 'abc' }).success, false);

console.log('defense.validator tests passed');
```

Thêm vào `scripts` trong `backend/package.json` (sau `"test:qa-validator"`):

```json
    "test:defense-validator": "ts-node tests/defense.validator.test.ts",
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `cd backend; npm run test:defense-validator`
Expected: FAIL — `Cannot find module '../src/validators/defense.validator'`.

- [ ] **Step 3: Viết validator**

Tạo `backend/src/validators/defense.validator.ts`:

```ts
import { z } from 'zod';

export const startDefenseSchema = z.object({
  documentId: z.string().min(1, 'Thiếu documentId'),
  sessionId: z.string().optional(),
  language: z.enum(['vi', 'en']),
  timePerQuestion: z.union([z.literal(60), z.literal(90), z.literal(120)]),
});

// Route answer là multipart (multer) nên mọi field body là string → coerce.
export const defenseAnswerSchema = z.object({
  questionIndex: z.coerce.number().int().min(0),
});
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `cd backend; npm run test:defense-validator`
Expected: `defense.validator tests passed`

- [ ] **Step 5: Commit**

```bash
git add backend/src/validators/defense.validator.ts backend/tests/defense.validator.test.ts backend/package.json
git commit -m "feat(defense): add start/answer validators"
```

---

### Task 3: Spoken-answer schemas trong ai.schemas (TDD)

**Files:**
- Modify: `backend/src/services/ai.schemas.ts`
- Test: `backend/tests/spokenAnswer.schema.test.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: Viết test (fail trước)**

Tạo `backend/tests/spokenAnswer.schema.test.ts`:

```ts
import assert from 'assert';
import { zSpokenAnswer } from '../src/services/ai.schemas';

// Parse output đầy đủ.
const full = zSpokenAnswer.safeParse({
  transcript: 'ơ thì nhóm em dùng MongoDB vì ờ nó linh hoạt',
  criteria: [{ key: 'relevance', evidence: 'e', reasoning: 'r', score: 7 }],
  aiFeedback: 'Khá ổn',
  betterAnswer: 'Nhóm em chọn MongoDB vì...',
  delivery: { fillerWords: '2 lần (ơ, ờ)', pace: 'Hơi nhanh', lengthAssessment: 'Hơi ngắn', confidence: 'Khá tự tin' },
});
assert.equal(full.success, true);
assert.equal(full.success && full.data.delivery.fillerWords, '2 lần (ơ, ờ)');

// Thiếu delivery → default object rỗng, không crash.
const noDelivery = zSpokenAnswer.safeParse({
  transcript: 't',
  criteria: [],
  aiFeedback: '',
  betterAnswer: '',
});
assert.equal(noDelivery.success, true);
assert.equal(noDelivery.success && noDelivery.data.delivery.pace, '');

// Thiếu transcript → default ''.
const noTranscript = zSpokenAnswer.safeParse({ criteria: [], aiFeedback: '', betterAnswer: '' });
assert.equal(noTranscript.success, true);
assert.equal(noTranscript.success && noTranscript.data.transcript, '');

// score dạng string → coerce (kế thừa zGradeAnswer).
const coerce = zSpokenAnswer.safeParse({
  transcript: 't', criteria: [{ key: 'depth', score: '8' }], aiFeedback: '', betterAnswer: '',
});
assert.equal(coerce.success, true);
assert.equal(coerce.success && coerce.data.criteria[0].score, 8);

console.log('spokenAnswer schema tests passed');
```

Thêm npm script:

```json
    "test:spoken-schema": "ts-node tests/spokenAnswer.schema.test.ts",
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `cd backend; npm run test:spoken-schema`
Expected: FAIL — `zSpokenAnswer` không tồn tại.

- [ ] **Step 3: Thêm schemas**

Trong `backend/src/services/ai.schemas.ts`, thêm sau `gradeAnswerResponseSchema` (sau dòng 122):

```ts
// ── Spoken answer (Mock Defense) responseSchema ───────────────────────────────

export const spokenAnswerResponseSchema = {
  type: Type.OBJECT,
  required: ['transcript', 'criteria', 'aiFeedback', 'betterAnswer', 'delivery'],
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'Verbatim transcript of the student audio. KEEP filler words and hesitations (ơ, à, ừm, uh, um...).',
    },
    criteria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['key', 'score'],
        properties: {
          key: { type: Type.STRING, enum: ['relevance', 'depth', 'clarity', 'evidence'] },
          evidence: { type: Type.STRING },
          reasoning: { type: Type.STRING },
          score: { type: Type.NUMBER, description: '0-10' },
        },
      },
    },
    aiFeedback: { type: Type.STRING },
    betterAnswer: { type: Type.STRING },
    delivery: {
      type: Type.OBJECT,
      required: ['fillerWords', 'pace', 'lengthAssessment', 'confidence'],
      properties: {
        fillerWords: { type: Type.STRING, description: 'Số lần + ví dụ từ đệm, vd "5 lần (ơ, à, ừm)". Nếu không có: "Không đáng kể".' },
        pace: { type: Type.STRING, description: 'Nhận xét tốc độ nói (quá nhanh/chậm/vừa, ước lượng WPM).' },
        lengthAssessment: { type: Type.STRING, description: 'Quá ngắn / vừa đủ / dài dòng — kèm lý do.' },
        confidence: { type: Type.STRING, description: 'Mức độ tự tin cảm nhận từ giọng nói (ngập ngừng, dứt khoát...).' },
      },
    },
  },
};
```

Và sau `zGradeAnswer` (sau dòng 209):

```ts
export const zSpokenAnswer = zGradeAnswer.extend({
  transcript: z.string().default(''),
  delivery: z
    .object({
      fillerWords: z.string().default(''),
      pace: z.string().default(''),
      lengthAssessment: z.string().default(''),
      confidence: z.string().default(''),
    })
    .default({ fillerWords: '', pace: '', lengthAssessment: '', confidence: '' }),
});
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `cd backend; npm run test:spoken-schema`
Expected: `spokenAnswer schema tests passed`

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/ai.schemas.ts backend/tests/spokenAnswer.schema.test.ts backend/package.json
git commit -m "feat(defense): add spoken-answer Gemini + zod schemas"
```

---

### Task 4: Tách hàm tính điểm `buildQaCriteriaScore` (TDD + refactor `gradeAnswer`)

**Files:**
- Create: `backend/src/utils/qaGrading.ts`
- Test: `backend/tests/qaGrading.test.ts`
- Modify: `backend/src/services/ai.service.ts:458-479` (thân `gradeAnswer`)
- Modify: `backend/package.json`

- [ ] **Step 1: Impact analysis trên gradeAnswer**

Chạy `gitnexus_impact({target: "gradeAnswer", direction: "upstream"})`. Caller duy nhất dự kiến: `submitAnswer` (qa.controller). Refactor giữ nguyên return shape `{ aiScore, criteria, aiFeedback, betterAnswer }` → an toàn.

- [ ] **Step 2: Viết test (fail trước)**

Tạo `backend/tests/qaGrading.test.ts`:

```ts
import assert from 'assert';
import { buildQaCriteriaScore } from '../src/utils/qaGrading';
import { QA_ANSWER_RUBRIC } from '../src/config/rubrics.config';

// Điểm 10 tất cả criteria → aiScore 10, score hiển thị 100.
const perfect = buildQaCriteriaScore(QA_ANSWER_RUBRIC.map((c) => ({ key: c.key, score: 10 })));
assert.equal(perfect.aiScore, 10);
assert.equal(perfect.criteria.length, QA_ANSWER_RUBRIC.length);
assert.ok(perfect.criteria.every((c) => c.score === 100));

// Thiếu criterion → criterion đó 0 điểm nhưng vẫn xuất hiện đủ hàng.
const partial = buildQaCriteriaScore([{ key: QA_ANSWER_RUBRIC[0].key, score: 10 }]);
assert.equal(partial.criteria.length, QA_ANSWER_RUBRIC.length);
assert.equal(partial.criteria[0].score, 100);
assert.equal(partial.criteria[1].score, 0);
assert.ok(partial.aiScore < 10 && partial.aiScore > 0);

// Score ngoài khoảng → clamp 0-10.
const clamped = buildQaCriteriaScore(QA_ANSWER_RUBRIC.map((c) => ({ key: c.key, score: 99 })));
assert.equal(clamped.aiScore, 10);

// Key lạ bị bỏ qua, không crash.
const junk = buildQaCriteriaScore([{ key: 'nonsense', score: 10 }]);
assert.equal(junk.aiScore, 0);

// evidence/reasoning được giữ lại.
const withMeta = buildQaCriteriaScore([{ key: QA_ANSWER_RUBRIC[0].key, score: 5, evidence: 'E', reasoning: 'R' }]);
assert.equal(withMeta.criteria[0].evidence, 'E');
assert.equal(withMeta.criteria[0].reasoning, 'R');

console.log('qaGrading tests passed');
```

Thêm npm script:

```json
    "test:qa-grading": "ts-node tests/qaGrading.test.ts",
```

- [ ] **Step 3: Chạy test, xác nhận FAIL**

Run: `cd backend; npm run test:qa-grading`
Expected: FAIL — module không tồn tại.

- [ ] **Step 4: Viết `backend/src/utils/qaGrading.ts`**

Logic copy đúng từ `gradeAnswer` hiện tại (ai.service.ts:460-479):

```ts
import { QA_ANSWER_RUBRIC } from '../config/rubrics.config';

export interface ParsedCriterion {
  key: string;
  evidence?: string;
  reasoning?: string;
  score: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Map criteria AI trả về (key/score 0-10) sang criteria FE đọc được
 * (label/sublabel/score 0-100) và tính aiScore 0-10 theo trọng số QA_ANSWER_RUBRIC.
 * Dùng chung cho gradeAnswer (gõ tay) và evaluateSpokenAnswer (giọng nói).
 */
export function buildQaCriteriaScore(parsed: ParsedCriterion[]) {
  const byKey = new Map(parsed.map((c) => [c.key, c]));
  const weightTotal = QA_ANSWER_RUBRIC.reduce((s, c) => s + c.weight, 0) || 1;

  const criteria = QA_ANSWER_RUBRIC.map((rc) => {
    const ai = byKey.get(rc.key);
    const score10 = ai ? clamp(toNumber(ai.score), 0, 10) : 0;
    return {
      key: rc.key,
      label: rc.label,
      sublabel: rc.sublabel,
      score: Math.round(score10 * 10), // 0-100 cho FE (CriterionBar dùng /100)
      evidence: ai?.evidence || '',
      reasoning: ai?.reasoning || '',
    };
  });

  // aiScore 0-10 = weighted average của criteria (0-10) theo trọng số rubric.
  const aiScore = Math.round(
    clamp(criteria.reduce((s, c, i) => s + (c.score / 10) * QA_ANSWER_RUBRIC[i].weight, 0) / weightTotal, 0, 10) * 10,
  ) / 10;

  return { aiScore, criteria };
}
```

- [ ] **Step 5: Chạy test, xác nhận PASS**

Run: `cd backend; npm run test:qa-grading`
Expected: `qaGrading tests passed`

- [ ] **Step 6: Refactor `gradeAnswer` dùng helper**

Trong `backend/src/services/ai.service.ts`, thêm import:

```ts
import { buildQaCriteriaScore } from '../utils/qaGrading';
```

Thay block trong `try` của `gradeAnswer` (từ `const parsed = zGradeAnswer.parse(...)` đến `return { aiScore, criteria, ... }`, dòng 459-481) bằng:

```ts
      const parsed = zGradeAnswer.parse(safeJsonParse(response.text || '{}'));
      const { aiScore, criteria } = buildQaCriteriaScore(parsed.criteria);
      return { aiScore, criteria, aiFeedback: parsed.aiFeedback, betterAnswer: parsed.betterAnswer };
```

(Xóa các biến `byKey`, `weightTotal` cục bộ không còn dùng trong hàm này.)

- [ ] **Step 7: Typecheck + chạy lại toàn bộ test liên quan**

Run: `cd backend; npx tsc --noEmit; npm run test:qa-grading; npm run test:rubrics; npm run test:aggregate`
Expected: tất cả pass.

- [ ] **Step 8: Commit**

```bash
git add backend/src/utils/qaGrading.ts backend/tests/qaGrading.test.ts backend/src/services/ai.service.ts backend/package.json
git commit -m "refactor(qa): extract buildQaCriteriaScore for reuse by spoken grading"
```

---

### Task 5: `evaluateSpokenAnswer` + `forcedLanguage` trong ai.service

**Files:**
- Modify: `backend/src/services/ai.service.ts`

- [ ] **Step 1: Impact analysis trên generateQuestions**

Chạy `gitnexus_impact({target: "generateQuestions", direction: "upstream"})`. Caller dự kiến: `qa.controller.generateQuestions`. Thay đổi chỉ THÊM param optional cuối → backward compatible.

- [ ] **Step 2: Thêm param `forcedLanguage` vào `generateQuestions`**

Sửa signature (ai.service.ts:302-309):

```ts
  static async generateQuestions(
    document: any,
    count: number,
    difficulty: string,
    presentationMode: PresentationMode = 'thesis_defense',
    latestAnalysis?: any,
    subjectContext?: SubjectContext,
    forcedLanguage?: 'vi' | 'en',
  ) {
```

Trong `buildPrompt`, thay dòng rule 4 cố định:

```
4. Each question must be in Vietnamese if the document is Vietnamese, English if English. Match document language.
```

bằng template `${languageRule}`, với khai báo đặt TRƯỚC `const buildPrompt`:

```ts
    const languageRule = forcedLanguage
      ? `4. Write EVERY question in ${forcedLanguage === 'vi' ? 'Vietnamese' : 'English'}, regardless of the document language.`
      : '4. Each question must be in Vietnamese if the document is Vietnamese, English if English. Match document language.';
```

- [ ] **Step 3: Thêm `evaluateSpokenAnswer`**

Thêm import `spokenAnswerResponseSchema`, `zSpokenAnswer` vào block import từ `./ai.schemas`. Thêm method mới vào class `AIService`, đặt ngay SAU `gradeAnswer`:

```ts
  // ── C2. Spoken answer grading (Mock Defense): audio → transcript + content + delivery ──

  static async evaluateSpokenAnswer(
    audio: Buffer,
    mimeType: string,
    questionObj: any,
    document: any | null,
    language: 'vi' | 'en',
  ) {
    const fullText = document ? await this.extractTextFromFile(document.fileUrl, document.type) : '';
    const textContent = fullText.substring(0, MAX_GRADE_DOC_CHARS);

    const safeQuestion = sanitizeForPrompt(questionObj?.question || '', 500);
    const answerLanguage = language === 'vi' ? 'Vietnamese' : 'English';

    const qaRubricBlock = QA_ANSWER_RUBRIC.map((c) =>
      `- key="${c.key}" — ${c.label} (${c.sublabel}, weight ${c.weight}%). Anchors: ${c.anchors.map((a) => `${a.score}=${a.descriptor}`).join('  ')}`
    ).join('\n');

    const prompt = `You are a thesis defense committee member grading a student's SPOKEN answer (audio attached).

Student document (context):
"""
${textContent}
"""

Question asked: "${safeQuestion}"
The student was asked to answer in ${answerLanguage}.

TASKS:
1. "transcript": transcribe the audio VERBATIM. KEEP filler words and hesitations (ơ, à, ừm, uh, um...) — do NOT clean them up.
2. Score EACH criterion 0-10 on the CONTENT of the answer against the closest anchor, return {key, evidence, reasoning, score}:
${qaRubricBlock}
3. "delivery": judge HOW the student spoke based on the audio itself:
   - fillerWords: how many filler words/hesitations, with examples.
   - pace: too fast / too slow / good, estimate words-per-minute.
   - lengthAssessment: too short / adequate / rambling.
   - confidence: hesitant or assured, based on voice.
4. "aiFeedback": overall feedback on the answer. "betterAnswer": a model answer in ${answerLanguage}.

If the audio is silent or inaudible, return transcript="" and score all criteria 0.
Write aiFeedback and all delivery comments in Vietnamese. Do NOT return an overall score — the system computes it.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL,
        contents: [
          { inlineData: { mimeType, data: audio.toString('base64') } },
          { text: prompt },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: spokenAnswerResponseSchema as any,
        },
      }),
    );

    try {
      const parsed = zSpokenAnswer.parse(safeJsonParse(response.text || '{}'));
      const { aiScore, criteria } = buildQaCriteriaScore(parsed.criteria);
      return {
        transcript: parsed.transcript,
        aiScore,
        criteria,
        aiFeedback: parsed.aiFeedback,
        betterAnswer: parsed.betterAnswer,
        delivery: parsed.delivery,
      };
    } catch (e) {
      console.error('[ai.evaluateSpokenAnswer] schema validation failed', e, response.text?.slice(0, 500));
      throw new Error('AI spoken grading failed to produce valid JSON');
    }
  }
```

- [ ] **Step 4: Typecheck**

Run: `cd backend; npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(defense): add evaluateSpokenAnswer and forced question language"
```

---

### Task 6: Audio upload middleware

**Files:**
- Create: `backend/src/middleware/audioUpload.middleware.ts`

- [ ] **Step 1: Viết middleware**

Tạo `backend/src/middleware/audioUpload.middleware.ts`:

```ts
import multer from 'multer';

// Thu âm Mock Defense: file nhỏ (≤ ~2 phút opus ≈ 1-2MB) → giữ trong memory,
// gửi thẳng cho Gemini dạng base64, KHÔNG ghi xuống đĩa (spec: không lưu audio).
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10MB

// MediaRecorder: Chrome/Edge/Firefox → audio/webm; Safari → audio/mp4.
const ALLOWED_AUDIO_MIMETYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

export const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
  fileFilter: (_req, file, cb) => {
    // mimetype có thể kèm codec: "audio/webm;codecs=opus" → so phần gốc.
    const base = file.mimetype.split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIMETYPES.includes(base)) {
      cb(null, true);
    } else {
      cb(new Error(`Không hỗ trợ định dạng âm thanh ${file.mimetype}`));
    }
  },
});
```

- [ ] **Step 2: Typecheck**

Run: `cd backend; npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 3: Commit**

```bash
git add backend/src/middleware/audioUpload.middleware.ts
git commit -m "feat(defense): add in-memory audio upload middleware"
```

---

### Task 7: Defense controller + routes

**Files:**
- Create: `backend/src/controllers/defense.controller.ts`
- Modify: `backend/src/routes/qa.routes.ts`

- [ ] **Step 1: Viết controller**

Tạo `backend/src/controllers/defense.controller.ts`:

```ts
import { Response } from 'express';
import { QASession } from '../models/QASession';
import { Activity } from '../models/Activity';
import { AnalysisResult } from '../models/AnalysisResult';
import { AIService } from '../services/ai.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { AuthRequest } from '../middleware/auth.middleware';
import { DocumentModel } from '../models/Document';
import { defenseAnswerSchema } from '../validators/defense.validator';

// Spec chốt: buổi bảo vệ thử luôn có đúng 3 câu hỏi.
const DEFENSE_QUESTION_COUNT = 3;

export const startDefense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { documentId, sessionId, language, timePerQuestion } = req.body;

  const doc = await DocumentModel.findOne({ _id: documentId, userId: req.user._id });
  if (!doc) throw ApiError.notFound('Tai lieu khong ton tai');
  if (sessionId && String(doc.sessionId || '') !== String(sessionId)) {
    throw ApiError.badRequest('Tai lieu khong thuoc buoi luyen tap nay');
  }

  const latestAnalysis = await AnalysisResult.findOne({ userId: req.user._id, documentId: doc._id })
    .sort({ createdAt: -1 })
    .lean();

  const questions = await AIService.generateQuestions(
    doc,
    DEFENSE_QUESTION_COUNT,
    'mixed',
    req.user.presentationMode || 'thesis_defense',
    latestAnalysis,
    undefined,
    language,
  );
  if (questions.length === 0) throw ApiError.internal('Khong sinh duoc cau hoi cho buoi bao ve thu');

  const session = await QASession.create({
    userId: req.user._id,
    documentId: doc._id,
    ...(doc.sessionId ? { sessionId: doc.sessionId } : {}),
    sessionKind: 'mock_defense',
    language,
    timePerQuestion,
    questions: questions.map((q) => ({ ...q, gradingStatus: 'pending' })),
    totalQuestions: questions.length,
    averageScore: 0,
    excellentCount: 0,
  });

  res.status(201).json({ success: true, data: session });
});

export const submitDefenseAnswer = asyncHandler(async (req: AuthRequest, res: Response) => {
  // Multipart body → field là string; validate middleware không chạy được sau multer
  // nên parse tại đây.
  const bodyCheck = defenseAnswerSchema.safeParse(req.body);
  if (!bodyCheck.success) throw ApiError.badRequest('questionIndex khong hop le');
  const { questionIndex } = bodyCheck.data;

  const file = req.file;
  if (!file) throw ApiError.badRequest('Thieu file am thanh');

  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user._id,
    sessionKind: 'mock_defense',
  });
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');
  if (questionIndex >= session.questions.length) throw ApiError.badRequest('Cau hoi khong hop le');

  const question = session.questions[questionIndex];
  // One-shot: đã chấm xong thì không nhận lại; 'failed' được phép gửi lại (retry phía FE).
  if (question.gradingStatus === 'done') throw ApiError.badRequest('Cau nay da duoc cham');

  const doc = session.documentId
    ? await DocumentModel.findOne({ _id: session.documentId, userId: req.user._id })
    : null;

  let grading;
  try {
    grading = await AIService.evaluateSpokenAnswer(
      file.buffer,
      file.mimetype.split(';')[0].trim().toLowerCase(),
      question,
      doc,
      session.language || 'vi',
    );
  } catch (err) {
    session.questions[questionIndex].gradingStatus = 'failed';
    await session.save();
    console.error('[defense.submitAnswer] grading failed', err);
    throw ApiError.internal('Khong cham duoc cau tra loi. Vui long thu lai.');
  }

  const q = session.questions[questionIndex];
  q.transcript = grading.transcript;
  // userAnswer = transcript để các filter "đã trả lời" hiện có (qaFilters, dashboard)
  // hoạt động thống nhất với phiên gõ tay.
  q.userAnswer = grading.transcript;
  q.aiScore = grading.aiScore;
  q.criteria = grading.criteria;
  q.aiFeedback = grading.aiFeedback;
  q.betterAnswer = grading.betterAnswer;
  q.deliveryFeedback = grading.delivery;
  q.gradingStatus = 'done';

  const graded = session.questions.filter((qq) => qq.gradingStatus === 'done');
  session.averageScore = parseFloat(
    (graded.reduce((s, qq) => s + qq.aiScore, 0) / graded.length).toFixed(1)
  );
  session.answeredCount = graded.length;
  session.excellentCount = graded.filter((qq) => qq.aiScore >= 8).length;

  await session.save();

  if (graded.length === session.totalQuestions) {
    await Activity.create({
      userId: req.user._id,
      action: 'Hoan thanh buoi bao ve thu',
      detail: `Diem: ${session.averageScore}/10 - ${session.excellentCount}/${session.totalQuestions} cau xuat sac`,
      type: 'qa',
    });
  }

  res.json({ success: true, data: { questionIndex, grading } });
});

export const getDefenseReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user._id,
    sessionKind: 'mock_defense',
  })
    .populate('documentId', 'name type')
    .lean();
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  res.json({ success: true, data: session });
});
```

- [ ] **Step 2: Nối routes**

Trong `backend/src/routes/qa.routes.ts`, thêm imports:

```ts
import * as defenseController from '../controllers/defense.controller';
import { startDefenseSchema } from '../validators/defense.validator';
import { audioUpload } from '../middleware/audioUpload.middleware';
```

Thêm sau các route hiện có (trước `export default router;`):

```ts
// ── Mock Defense (bảo vệ thử bằng giọng nói) ─────────────────────────────────
router.post('/defense/start', aiLimiter, validate(startDefenseSchema), defenseController.startDefense);
router.post('/defense/:id/answer', aiLimiter, audioUpload.single('audio'), defenseController.submitDefenseAnswer);
router.get('/defense/:id/report', defenseController.getDefenseReport);
```

- [ ] **Step 3: Typecheck + smoke test bằng server thật**

Run: `cd backend; npx tsc --noEmit`
Expected: exit 0.

Khởi động dev server (`npm run dev` — cần MongoDB local chạy ở 27017, xem memory `running-app-locally`), rồi smoke test bằng PowerShell (cần token đăng nhập từ tài khoản test, xem memory `test-accounts`):

```powershell
# Không token → 401
Invoke-WebRequest -Uri http://localhost:5000/api/qa/defense/start -Method POST -ContentType 'application/json' -Body '{}' -SkipHttpErrorCheck | Select-Object StatusCode
# Expected: 401
```

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/defense.controller.ts backend/src/routes/qa.routes.ts
# gitnexus_detect_changes({scope: "staged"})
git commit -m "feat(defense): start/answer/report endpoints for mock defense"
```

---

### Task 8: Frontend — defenseAPI + routing + nav

**Files:**
- Modify: `frontend/src/services/api.ts` (sau block `qaAPI`, dòng ~238)
- Modify: `frontend/src/app/App.tsx`
- Modify: `frontend/src/app/pages/ManualPageRenderer.tsx`
- Modify: `frontend/src/app/components/Header.tsx`

- [ ] **Step 1: Thêm `defenseAPI`**

Trong `frontend/src/services/api.ts`, sau block `qaAPI`:

```ts
// ── Mock Defense API ───────────────────────────────────────────────────────────
export const defenseAPI = {
  start: (body: { documentId: string; sessionId?: string; language: 'vi' | 'en'; timePerQuestion: 60 | 90 | 120 }) =>
    fetchAPI('/qa/defense/start', { method: 'POST', body: JSON.stringify(body) }),
  submitAudio: (id: string, questionIndex: number, audio: Blob) => {
    const form = new FormData();
    form.append('questionIndex', String(questionIndex));
    // fetchAPI tự bỏ Content-Type cho FormData để browser set boundary.
    form.append('audio', audio, 'answer.webm');
    return fetchAPI(`/qa/defense/${id}/answer`, { method: 'POST', body: form });
  },
  getReport: (id: string) => fetchAPI(`/qa/defense/${id}/report`),
};
```

- [ ] **Step 2: Đăng ký page `defense` trong App.tsx**

- Thêm `| 'defense'` vào `PageType` (sau `'qa'`).
- Thêm `'defense'` vào mảng `PROTECTED_PAGES`.
- Thêm `defense: '/defense',` vào `PAGE_PATHS` (sau `qa: '/qa',`).

- [ ] **Step 3: Render page trong ManualPageRenderer.tsx**

Thêm lazy import (cạnh `QASimulatorPage`):

```ts
const MockDefensePage = lazy(() => import('@/app/components/defense/MockDefensePage').then(m => ({ default: m.MockDefensePage })));
```

Thêm case (sau `case 'qa'`):

```tsx
      case 'defense':
        return <MockDefensePage onNavigate={onNavigate} />;
```

(Sẽ lỗi build cho đến khi Task 10 tạo file — Task 8/9/10 commit chung một lần ở Task 10, HOẶC tạm thời tạo stub. Làm theo cách stub để mỗi task tự build được:)

Tạo stub `frontend/src/app/components/defense/MockDefensePage.tsx`:

```tsx
import { PageType } from '@/app/App';

export function MockDefensePage(_props: { onNavigate: (page: PageType) => void }) {
  return <div className="max-w-3xl mx-auto px-4 py-16 text-center text-gray-500">Đang xây dựng...</div>;
}
```

- [ ] **Step 4: Nav item trong Header.tsx**

Thêm `Mic` vào import lucide-react (dòng 3-6), rồi thêm vào `appNavItems` (sau `Tạo buổi`):

```ts
  { label: 'Bảo vệ thử', page: 'defense' as PageType, icon: <Mic size={15} /> },
```

- [ ] **Step 5: Build**

Run: `cd frontend; npm run build`
Expected: build thành công.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/services/api.ts frontend/src/app/App.tsx frontend/src/app/pages/ManualPageRenderer.tsx frontend/src/app/components/Header.tsx frontend/src/app/components/defense/MockDefensePage.tsx
git commit -m "feat(defense): defenseAPI, /defense route, nav entry, page stub"
```

---

### Task 9: Frontend — hook thu âm + TTS helper

**Files:**
- Create: `frontend/src/app/components/defense/useAudioRecorder.ts`
- Create: `frontend/src/app/components/defense/tts.ts`

- [ ] **Step 1: Viết `useAudioRecorder.ts`**

```ts
import { useRef, useState, useCallback } from 'react';

/**
 * Bọc MediaRecorder: start() xin mic + bắt đầu thu, stop() trả về Blob audio.
 * Chrome/Edge/Firefox → audio/webm;codecs=opus, Safari → audio/mp4.
 */
export function useAudioRecorder() {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.start();
    mediaRecorderRef.current = rec;
    setIsRecording(true);
  }, []);

  const stop = useCallback((): Promise<Blob> => {
    return new Promise((resolve) => {
      const rec = mediaRecorderRef.current;
      const cleanup = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setIsRecording(false);
      };
      if (!rec || rec.state === 'inactive') {
        cleanup();
        resolve(new Blob(chunksRef.current, { type: 'audio/webm' }));
        return;
      }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        cleanup();
        resolve(blob);
      };
      rec.stop();
    });
  }, []);

  return { isRecording, start, stop };
}
```

- [ ] **Step 2: Viết `tts.ts`**

```ts
/**
 * Đọc câu hỏi bằng giọng trình duyệt. Resolve khi đọc xong;
 * nếu máy không có TTS/không có giọng phù hợp thì resolve ngay (spec: chỉ hiển thị chữ).
 */
export function speakQuestion(text: string, lang: 'vi' | 'en'): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    const prefix = lang === 'vi' ? 'vi' : 'en';
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (voice) utter.voice = voice;

    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
    // Safety net: TTS treo (voices chưa load, tab nền...) thì không chặn flow quá 30s.
    setTimeout(finish, 30_000);
  });
}

export function cancelSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
```

- [ ] **Step 3: Build**

Run: `cd frontend; npm run build`
Expected: build thành công (file chưa được import — vẫn compile).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/components/defense/useAudioRecorder.ts frontend/src/app/components/defense/tts.ts
git commit -m "feat(defense): audio recorder hook and TTS helper"
```

---

### Task 10: Frontend — DefenseSetup + MockDefensePage orchestrator

**Files:**
- Create: `frontend/src/app/components/defense/DefenseSetup.tsx`
- Modify: `frontend/src/app/components/defense/MockDefensePage.tsx` (thay stub)

- [ ] **Step 1: Viết `DefenseSetup.tsx`**

```tsx
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Mic, FileText, Clock, Globe, AlertTriangle } from 'lucide-react';
import { PageType } from '@/app/App';
import { defenseAPI, sessionAPI } from '@/services/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { EmptyState } from '@/app/components/EmptyState';
import { notify } from '@/app/lib/notify';

export interface DefenseConfig {
  language: 'vi' | 'en';
  timePerQuestion: 60 | 90 | 120;
}

interface SourceDocument {
  _id: string;
  name: string;
  type: string;
  status: string;
}

interface DefenseSetupProps {
  onNavigate: (page: PageType) => void;
  onStarted: (session: any, config: DefenseConfig) => void;
}

const TIME_OPTIONS: Array<60 | 90 | 120> = [60, 90, 120];

export function DefenseSetup({ onNavigate, onStarted }: DefenseSetupProps) {
  const currentSessionId = typeof localStorage !== 'undefined' ? localStorage.getItem('currentSessionId') : null;
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState('');
  const [language, setLanguage] = useState<'vi' | 'en'>('vi');
  const [timePerQuestion, setTimePerQuestion] = useState<60 | 90 | 120>(90);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  // Chỉ tài liệu đã phân tích xong (status 'done') mới luyện bảo vệ được.
  useEffect(() => {
    const load = async () => {
      if (!currentSessionId) {
        setLoading(false);
        return;
      }
      try {
        const detail = await sessionAPI.get(currentSessionId);
        const docs: SourceDocument[] = (detail.files || [])
          .map((f: { documentId: string; name: string; type: string; status: string }) => ({
            _id: f.documentId,
            name: f.name,
            type: f.type,
            status: f.status,
          }))
          .filter((d: SourceDocument) => d.status === 'done');
        setDocuments(docs);
        setSelectedDocumentId(docs[0]?._id || '');
      } catch {
        setError('Không tải được tài liệu của buổi.');
      }
      setLoading(false);
    };
    load();
    // currentSessionId đọc 1 lần lúc mount (trang remount mỗi lần điều hướng).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = async () => {
    setError('');
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không hỗ trợ thu âm. Vui lòng dùng Chrome, Edge hoặc Firefox bản mới.');
      return;
    }
    // Xin quyền mic TRƯỚC khi vào phòng — bị từ chối thì hướng dẫn, không cho vào.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setError(
        'Bạn cần cấp quyền micro để vào phòng bảo vệ. Bấm biểu tượng ổ khóa trên thanh địa chỉ → bật Microphone → thử lại.'
      );
      return;
    }

    setStarting(true);
    try {
      const session = await defenseAPI.start({
        documentId: selectedDocumentId,
        sessionId: currentSessionId || undefined,
        language,
        timePerQuestion,
      });
      onStarted(session, { language, timePerQuestion });
    } catch (e) {
      notify.error(e, 'Không tạo được buổi bảo vệ thử. Vui lòng thử lại.');
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-gray-400">Đang tải tài liệu...</div>
    );
  }

  if (!currentSessionId || documents.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <EmptyState
          icon={<FileText size={40} />}
          title="Chưa có tài liệu đã phân tích"
          description="Mock Defense cần một tài liệu đã được AI phân tích. Hãy mở một buổi luyện tập, upload tài liệu và chạy phân tích trước."
          action={<Button onClick={() => onNavigate('dashboard')}>Về Dashboard</Button>}
        />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white mb-4">
            <Mic size={26} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Phòng bảo vệ thử</h1>
          <p className="text-gray-500 mt-1">
            Hội đồng ảo hỏi 3 câu — bạn trả lời bằng giọng nói, mỗi câu chỉ nói một lần.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Thiết lập buổi bảo vệ</CardTitle>
            <CardDescription>Chọn tài liệu, ngôn ngữ và thời gian trả lời mỗi câu.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <FileText size={14} /> Tài liệu
              </label>
              <select
                value={selectedDocumentId}
                onChange={(e) => setSelectedDocumentId(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {documents.map((doc) => (
                  <option key={doc._id} value={doc._id}>{doc.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <Globe size={14} /> Ngôn ngữ trả lời
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([['vi', 'Tiếng Việt'], ['en', 'English']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setLanguage(value)}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors ${
                      language === value
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-blue-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-1.5">
                <Clock size={14} /> Thời gian mỗi câu
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TIME_OPTIONS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTimePerQuestion(t)}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors ${
                      timePerQuestion === t
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-blue-300'
                    }`}
                  >
                    {t} giây
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              onClick={handleStart}
              disabled={!selectedDocumentId || starting}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600"
            >
              {starting ? 'Đang chuẩn bị câu hỏi...' : 'Vào phòng bảo vệ'}
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
```

> Lưu ý: kiểm tra props thực tế của `EmptyState` (`frontend/src/app/components/EmptyState.tsx`) trước khi dùng — chỉnh tên props cho khớp nếu khác (`icon/title/description/action`).

- [ ] **Step 2: Thay stub `MockDefensePage.tsx` bằng orchestrator**

```tsx
import { useState } from 'react';
import { PageType } from '@/app/App';
import { DefenseSetup, DefenseConfig } from './DefenseSetup';
import { DefenseRoom } from './DefenseRoom';
import { DefenseReport } from './DefenseReport';

type Phase = 'setup' | 'room' | 'report';

export interface DefenseQuestion {
  question: string;
  difficulty: string;
  category: string;
}

export function MockDefensePage({ onNavigate }: { onNavigate: (page: PageType) => void }) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [defenseId, setDefenseId] = useState('');
  const [questions, setQuestions] = useState<DefenseQuestion[]>([]);
  const [config, setConfig] = useState<DefenseConfig>({ language: 'vi', timePerQuestion: 90 });

  const handleStarted = (session: any, cfg: DefenseConfig) => {
    setDefenseId(session._id);
    setQuestions(session.questions.map((q: any) => ({
      question: q.question,
      difficulty: q.difficulty,
      category: q.category,
    })));
    setConfig(cfg);
    setPhase('room');
  };

  const handleRestart = () => {
    setDefenseId('');
    setQuestions([]);
    setPhase('setup');
  };

  if (phase === 'room') {
    return (
      <DefenseRoom
        defenseId={defenseId}
        questions={questions}
        language={config.language}
        timePerQuestion={config.timePerQuestion}
        onFinished={() => setPhase('report')}
      />
    );
  }
  if (phase === 'report') {
    return <DefenseReport defenseId={defenseId} onNavigate={onNavigate} onRestart={handleRestart} />;
  }
  return <DefenseSetup onNavigate={onNavigate} onStarted={handleStarted} />;
}
```

(Build sẽ fail cho đến khi `DefenseRoom`/`DefenseReport` tồn tại — tạo 2 stub tối thiểu trong cùng step này, Task 11/12 thay thân:)

`DefenseRoom.tsx` stub:

```tsx
import { DefenseQuestion } from './MockDefensePage';

interface DefenseRoomProps {
  defenseId: string;
  questions: DefenseQuestion[];
  language: 'vi' | 'en';
  timePerQuestion: number;
  onFinished: () => void;
}

export function DefenseRoom(_props: DefenseRoomProps) {
  return <div className="py-16 text-center text-gray-500">Đang xây dựng phòng bảo vệ...</div>;
}
```

`DefenseReport.tsx` stub:

```tsx
import { PageType } from '@/app/App';

interface DefenseReportProps {
  defenseId: string;
  onNavigate: (page: PageType) => void;
  onRestart: () => void;
}

export function DefenseReport(_props: DefenseReportProps) {
  return <div className="py-16 text-center text-gray-500">Đang xây dựng báo cáo...</div>;
}
```

- [ ] **Step 3: Build**

Run: `cd frontend; npm run build`
Expected: build thành công.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/components/defense/
git commit -m "feat(defense): setup screen and page orchestrator"
```

---

### Task 11: Frontend — DefenseRoom (TTS → đếm ngược → thu âm → upload nền)

**Files:**
- Modify: `frontend/src/app/components/defense/DefenseRoom.tsx` (thay stub)

- [ ] **Step 1: Viết DefenseRoom**

```tsx
import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Volume2, Square } from 'lucide-react';
import { defenseAPI } from '@/services/api';
import { useAudioRecorder } from './useAudioRecorder';
import { speakQuestion, cancelSpeech } from './tts';
import type { DefenseQuestion } from './MockDefensePage';

// 3 giám khảo cố định — câu hỏi i thuộc giám khảo i % 3.
const JUDGES = [
  { name: 'Chủ tịch hội đồng', initials: 'CT', color: 'from-blue-500 to-blue-700' },
  { name: 'Ủy viên phản biện', initials: 'PB', color: 'from-purple-500 to-purple-700' },
  { name: 'Thư ký hội đồng', initials: 'TK', color: 'from-teal-500 to-teal-700' },
];

type Stage = 'asking' | 'answering' | 'finishing';

interface DefenseRoomProps {
  defenseId: string;
  questions: DefenseQuestion[];
  language: 'vi' | 'en';
  timePerQuestion: number;
  onFinished: () => void;
}

export function DefenseRoom({ defenseId, questions, language, timePerQuestion, onFinished }: DefenseRoomProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stage, setStage] = useState<Stage>('asking');
  const [secondsLeft, setSecondsLeft] = useState(timePerQuestion);
  const recorder = useAudioRecorder();
  const uploadsRef = useRef<Promise<unknown>[]>([]);
  const stoppingRef = useRef(false);

  const judge = JUDGES[currentIndex % JUDGES.length];
  const question = questions[currentIndex];

  // Giai đoạn hỏi: TTS đọc xong → tự bật thu âm + đồng hồ.
  useEffect(() => {
    if (stage !== 'asking') return;
    let cancelled = false;
    (async () => {
      await speakQuestion(question.question, language);
      if (cancelled) return;
      try {
        await recorder.start();
        setSecondsLeft(timePerQuestion);
        setStage('answering');
      } catch {
        // Mất quyền mic giữa buổi: bỏ qua câu này (báo cáo sẽ hiện "chưa chấm được").
        goNext(currentIndex);
      }
    })();
    return () => {
      cancelled = true;
      cancelSpeech();
    };
    // recorder.start/timePerQuestion ổn định; chỉ chạy lại khi đổi câu/stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, currentIndex]);

  // Đếm ngược khi đang trả lời.
  useEffect(() => {
    if (stage !== 'answering') return;
    const t = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [stage]);

  // Hết giờ → tự dừng và gửi phần đã thu.
  useEffect(() => {
    if (stage === 'answering' && secondsLeft <= 0) void finishAnswer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, stage]);

  const goNext = (idx: number) => {
    if (idx + 1 < questions.length) {
      setCurrentIndex(idx + 1);
      setStage('asking');
    } else {
      setStage('finishing');
      void Promise.allSettled(uploadsRef.current).then(onFinished);
    }
  };

  const finishAnswer = async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    const idx = currentIndex;
    const blob = await recorder.stop();

    // Upload + chấm chạy NỀN — buổi tiếp tục câu kế, không bắt người dùng chờ.
    // Retry 1 lần khi lỗi; vẫn lỗi thì để báo cáo hiện "chưa chấm được".
    const upload = (async () => {
      try {
        await defenseAPI.submitAudio(defenseId, idx, blob);
      } catch {
        try {
          await defenseAPI.submitAudio(defenseId, idx, blob);
        } catch {
          /* gradingStatus phía server còn 'pending'/'failed' → báo cáo ghi rõ */
        }
      }
    })();
    uploadsRef.current.push(upload);

    goNext(idx);
    stoppingRef.current = false;
  };

  const minutes = Math.floor(Math.max(secondsLeft, 0) / 60);
  const seconds = Math.max(secondsLeft, 0) % 60;

  if (stage === 'finishing') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 border-3 border-blue-100 rounded-full" />
          <div className="absolute inset-0 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
        </div>
        <p className="text-gray-500 font-medium">Hội đồng đang chấm các câu trả lời...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Hàng giám khảo */}
      <div className="flex justify-center gap-6 mb-8">
        {JUDGES.map((j, i) => {
          const active = i === currentIndex % JUDGES.length;
          return (
            <div key={j.name} className={`flex flex-col items-center gap-2 transition-opacity ${active ? '' : 'opacity-40'}`}>
              <div
                className={`w-14 h-14 rounded-full bg-gradient-to-br ${j.color} text-white flex items-center justify-center font-bold ${
                  active ? 'ring-4 ring-blue-200' : ''
                }`}
              >
                {j.initials}
              </div>
              <span className="text-xs text-gray-600 font-medium">{j.name}</span>
            </div>
          );
        })}
      </div>

      {/* Câu hỏi */}
      <motion.div
        key={currentIndex}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-blue-700">
            Câu {currentIndex + 1}/{questions.length} · {judge.name}
          </span>
          <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-600">{question.category}</span>
        </div>
        <p className="text-lg text-gray-900 leading-relaxed">{question.question}</p>
      </motion.div>

      {/* Trạng thái */}
      {stage === 'asking' && (
        <div className="flex items-center justify-center gap-2 text-blue-600 font-medium py-6">
          <Volume2 className="animate-pulse" size={20} />
          Hội đồng đang đặt câu hỏi...
        </div>
      )}

      {stage === 'answering' && (
        <div className="flex flex-col items-center gap-5 py-4">
          {/* Sóng âm: máy đang nghe */}
          <div className="flex items-end gap-1 h-10">
            {[0, 1, 2, 3, 4].map((i) => (
              <motion.span
                key={i}
                className="w-1.5 rounded-full bg-gradient-to-t from-blue-600 to-purple-500"
                animate={{ height: ['30%', '100%', '45%', '80%', '30%'] }}
                transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
              />
            ))}
          </div>

          <div className={`text-3xl font-bold tabular-nums ${secondsLeft <= 10 ? 'text-red-600' : 'text-gray-900'}`}>
            {minutes}:{String(seconds).padStart(2, '0')}
          </div>

          <button
            onClick={() => void finishAnswer()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold shadow hover:opacity-90 transition-opacity"
          >
            <Square size={16} /> Trả lời xong
          </button>
          <p className="text-xs text-gray-400">Mỗi câu chỉ trả lời một lần — không thu lại được.</p>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Build**

Run: `cd frontend; npm run build`
Expected: build thành công.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/defense/DefenseRoom.tsx
git commit -m "feat(defense): defense room with TTS, countdown, recording, background grading"
```

---

### Task 12: Frontend — DefenseReport

**Files:**
- Modify: `frontend/src/app/components/defense/DefenseReport.tsx` (thay stub)

- [ ] **Step 1: Viết DefenseReport**

```tsx
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Trophy, AlertTriangle, RotateCcw, LayoutDashboard, Mic2, Quote } from 'lucide-react';
import { PageType } from '@/app/App';
import { defenseAPI } from '@/services/api';
import { Button } from '@/app/components/ui/button';

interface DefenseReportProps {
  defenseId: string;
  onNavigate: (page: PageType) => void;
  onRestart: () => void;
}

const DELIVERY_LABELS: Array<[keyof DeliveryFeedback, string]> = [
  ['fillerWords', 'Từ đệm'],
  ['pace', 'Tốc độ nói'],
  ['lengthAssessment', 'Độ dài câu trả lời'],
  ['confidence', 'Mức độ tự tin'],
];

interface DeliveryFeedback {
  fillerWords: string;
  pace: string;
  lengthAssessment: string;
  confidence: string;
}

function scoreColor(score: number): string {
  if (score >= 8) return 'text-green-600';
  if (score >= 5) return 'text-yellow-600';
  return 'text-red-600';
}

export function DefenseReport({ defenseId, onNavigate, onRestart }: DefenseReportProps) {
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    defenseAPI
      .getReport(defenseId)
      .then(setReport)
      .catch(() => setError('Không tải được báo cáo. Vui lòng thử lại.'));
  }, [defenseId]);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-gray-500 mb-4">{error}</p>
        <Button onClick={() => onNavigate('dashboard')}>Về Dashboard</Button>
      </div>
    );
  }
  if (!report) {
    return <div className="min-h-[40vh] flex items-center justify-center text-gray-400">Đang tải báo cáo...</div>;
  }

  const graded = report.questions.filter((q: any) => q.gradingStatus === 'done');

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Tổng kết */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center mb-8"
      >
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white mb-4">
          <Trophy size={26} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Kết quả buổi bảo vệ thử</h1>
        <p className="text-gray-500 text-sm mb-5">{report.documentId?.name || ''}</p>
        <div className={`text-5xl font-bold ${scoreColor(report.averageScore)}`}>
          {report.averageScore}<span className="text-2xl text-gray-400">/10</span>
        </div>
        <p className="text-sm text-gray-500 mt-2">
          {graded.length}/{report.totalQuestions} câu được chấm · {report.excellentCount} câu xuất sắc
        </p>
      </motion.div>

      {/* Từng câu */}
      <div className="space-y-6">
        {report.questions.map((q: any, i: number) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6"
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3 className="font-semibold text-gray-900">Câu {i + 1}: {q.question}</h3>
              {q.gradingStatus === 'done' && (
                <span className={`text-xl font-bold shrink-0 ${scoreColor(q.aiScore)}`}>{q.aiScore}/10</span>
              )}
            </div>

            {q.gradingStatus !== 'done' ? (
              <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>Câu này chưa chấm được (lỗi gửi hoặc xử lý âm thanh).</span>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Transcript */}
                <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-700">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1">
                    <Quote size={12} /> Bạn đã nói
                  </div>
                  {q.transcript || '(Không nghe được nội dung)'}
                </div>

                {/* Criteria bars */}
                <div className="space-y-2">
                  {(q.criteria || []).map((c: any) => (
                    <div key={c.key}>
                      <div className="flex justify-between text-xs text-gray-600 mb-0.5">
                        <span>{c.label} <span className="text-gray-400">— {c.sublabel}</span></span>
                        <span className="font-semibold">{c.score}/100</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full"
                          style={{ width: `${c.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Delivery */}
                {q.deliveryFeedback && (
                  <div className="border border-purple-100 bg-purple-50/50 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 mb-2">
                      <Mic2 size={12} /> Cách trình bày
                    </div>
                    <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                      {DELIVERY_LABELS.map(([key, label]) => (
                        <div key={key}>
                          <dt className="text-xs text-gray-500">{label}</dt>
                          <dd className="text-gray-800">{q.deliveryFeedback[key] || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {/* Nhận xét + câu trả lời mẫu */}
                {q.aiFeedback && <p className="text-sm text-gray-700">{q.aiFeedback}</p>}
                {q.betterAnswer && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-blue-600 font-medium">Xem câu trả lời mẫu</summary>
                    <p className="mt-2 text-gray-700 bg-blue-50/50 border border-blue-100 rounded-lg p-3">{q.betterAnswer}</p>
                  </details>
                )}
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Hành động */}
      <div className="flex justify-center gap-3 mt-8">
        <Button variant="outline" onClick={onRestart} className="gap-1.5">
          <RotateCcw size={15} /> Luyện lại
        </Button>
        <Button onClick={() => onNavigate('dashboard')} className="gap-1.5 bg-gradient-to-r from-blue-600 to-purple-600">
          <LayoutDashboard size={15} /> Về Dashboard
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Build**

Run: `cd frontend; npm run build`
Expected: build thành công.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/components/defense/DefenseReport.tsx
git commit -m "feat(defense): final report with delivery feedback"
```

---

### Task 13: Verify end-to-end + chốt

- [ ] **Step 1: Chạy toàn bộ test backend**

Run (từ `backend/`):
```bash
npm run test:defense-validator; npm run test:spoken-schema; npm run test:qa-grading; npm run test:qa-validator; npm run test:rubrics; npm run test:aggregate
```
Expected: tất cả pass.

- [ ] **Step 2: Manual E2E trên Chrome (mic thật)**

Khởi động backend (`cd backend; npm run dev`) + frontend (`cd frontend; npm run dev`), MongoDB local chạy. Đăng nhập tài khoản test (memory `test-accounts`). Checklist:

1. Header hiện "Bảo vệ thử" → vào `/defense`.
2. Chưa mở buổi/chưa có tài liệu done → EmptyState đúng.
3. Mở buổi có tài liệu đã phân tích → setup hiện tài liệu, chọn ngôn ngữ + thời gian.
4. Chặn quyền mic → hiện hướng dẫn, không vào phòng.
5. Cấp quyền → vào phòng: TTS đọc câu hỏi (giọng Việt), sau đó sóng âm + đồng hồ chạy.
6. Bấm "Trả lời xong" → sang câu kế ngay (không chờ chấm).
7. Để hết giờ 1 câu → tự dừng và sang câu kế.
8. Hết 3 câu → "Hội đồng đang chấm..." → báo cáo hiện điểm, transcript (có giữ từ đệm), 4 mục delivery, criteria bars, câu trả lời mẫu.
9. Thử ngôn ngữ English → câu hỏi tiếng Anh, TTS giọng Anh.
10. DevTools Network: audio không bị gửi lại sau khi câu đã `done`; không có file audio lưu trong `backend/uploads/`.

- [ ] **Step 3: GitNexus chốt phiên**

```
gitnexus_detect_changes({scope: "compare", base_ref: "master"})
```
Xác nhận scope = các file trong plan. Sau commit cuối, hook tự chạy `npx gitnexus analyze` (kiểm tra `.gitnexus/meta.json` → `stats.embeddings`; nếu > 0 thì chạy lại với `--embeddings`).

- [ ] **Step 4: Cập nhật spec status**

Sửa dòng `**Trạng thái:**` trong `docs/superpowers/specs/2026-06-10-mock-defense-voice-design.md` thành `Đã triển khai (xem plan 2026-06-10-mock-defense-voice.md)`. Commit:

```bash
git add docs/superpowers/specs/2026-06-10-mock-defense-voice-design.md
git commit -m "docs: mark mock defense spec as implemented"
```

---

## Ghi chú thiết kế đã chốt (tránh tranh luận lại khi thực thi)

- **3 câu hỏi cố định** — không có lựa chọn số câu (user đã chốt trong spec).
- **Audio không lưu** — multer memoryStorage, buffer chỉ sống trong request.
- **`userAnswer` = transcript** — để `completedQAFilter`, dashboard, rebuttal score hoạt động thống nhất; phiên mock_defense hoàn thành cũng tính là một lần luyện phản biện. Đây là quyết định có chủ đích.
- **Giám khảo là persona FE thuần** (3 avatar, câu i → giám khảo i % 3) — backend không cần trường asker cho defense.
- **Chấm nền phía FE** bằng promise không await giữa các câu; server chấm đồng bộ trong request answer. Không cần job queue (YAGNI).
- **`validate` middleware không dùng được** cho route multipart (multer parse body sau) → zod safeParse trong controller.
- **Feedback luôn tiếng Việt**, `betterAnswer` theo ngôn ngữ buổi.
