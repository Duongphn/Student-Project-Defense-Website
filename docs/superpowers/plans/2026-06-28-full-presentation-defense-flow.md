# Full Presentation Defense Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert Mock Defense from 3 fixed questions to a multi-turn conversation that asks 3 grounded root questions and, after each weak answer, one deep-reasoning follow-up — capped at a configurable max turn count.

**Architecture:** Roots are still generated upfront by the existing `generateQuestions` (kept untouched — it is shared with typed-QA). Only **Root 1** is served immediately; the rest wait in a hidden `rootQueue`. After each answer is graded inline, a new `POST /qa/defense/:id/next` endpoint decides the next turn via a pure `decideNextTurn` helper: a follow-up (if the last root scored `< 7`), the next root, or `done`. `questions[]` becomes an append-only chronological transcript so existing atomic grading-claim-by-index keeps working.

**Tech Stack:** Node/Express/TypeScript, Mongoose, Google GenAI (Gemini), React + Vite + TypeScript, Tailwind, `motion/react`. Backend tests: `node:assert` files under `backend/tests/*.test.ts` run by `ts-node tests/run.ts --unit`.

## Global Constraints

- **Do NOT modify `AIService.generateQuestions` signature** — shared with typed-QA (`qa.controller`).
- **Backward compatible:** existing 3-question sessions must load, grade, and render in the report unchanged. All new schema fields are optional.
- **Credit unchanged:** `CREDIT_COSTS.START_DEFENSE` stays `5`; `/next` never charges. Reserve/refund pattern unchanged.
- **Deterministic grading & vi/en logic preserved:** `evaluateSpokenAnswer` untouched; follow-up trigger is score-based (`aiScore < 7`).
- **Grounded-in-document + rubric** enforced in follow-ups: verbatim `quote` run through `verifyQuote`, category from `QA_CATEGORIES.class_presentation`, same language rule as `generateQuestions`.
- **`maxTurns`** stored on session, default `6`. **Follow-up persona** inherits the parent question's `asker`.
- **Never leak `rootQueue` to the client** (it contains upcoming questions) — strip it from the `start` response and the report query.
- Backend unit tests must be pure (no DB/network, no importing `env`/SDK at module load) — mirror `tests/tts.helpers.test.ts`.
- Commit messages end with: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- Per CLAUDE.md: run `gitnexus_impact` before editing a symbol; run `gitnexus_detect_changes()` before the final commit; re-run `npx gitnexus analyze` after code changes.

---

## File Structure

**Create:**
- `backend/src/services/defenseFlow.ts` — pure flow logic: `decideNextTurn`, `extractWeakCriteria`, `buildFollowUpPrompt`. No env/SDK imports (unit-testable).
- `backend/tests/defenseFlow.test.ts` — unit tests for the above.
- `backend/tests/followUp.schema.test.ts` — unit tests for `zFollowUpQuestion`.

**Modify:**
- `backend/src/models/QASession.ts` — add `isFollowUp`/`parentIndex` to question subschema; `rootQueue`/`maxTurns`/`conversationComplete` to session.
- `backend/src/services/ai.schemas.ts` — add `followUpQuestionSchema` (Gemini) + `zFollowUpQuestion` (zod).
- `backend/src/services/ai.service.ts` — add `generateFollowUpQuestion` (uses `defenseFlow` pure helpers).
- `backend/src/controllers/defense.controller.ts` — edit `startDefense`, edit `submitDefenseAnswer`, add `nextDefenseTurn`.
- `backend/src/routes/qa.routes.ts` — add `POST /defense/:id/next`.
- `backend/src/validators/defense.validator.ts` — relax `questionIndex.max(2)`.
- `backend/tests/defense.validator.test.ts` — extend for new cap.
- `frontend/src/services/api.ts` — add `defenseAPI.next`.
- `frontend/src/app/components/defense/MockDefensePage.tsx` — pass initial single root + `maxTurns`.
- `frontend/src/app/components/defense/DefenseRoom.tsx` — dynamic list + `evaluating` stage + sequential answer→next flow.
- `frontend/src/app/components/defense/DefenseReport.tsx` — follow-up badge.

---

## Task 1: QASession schema — multi-turn fields

**Files:**
- Modify: `backend/src/models/QASession.ts`
- Test: `backend/tests/qaSession.model.test.ts` (create)

**Interfaces:**
- Produces: `IQuestion` gains `isFollowUp?: boolean`, `parentIndex?: number`. `IQASession` gains `rootQueue: IQuestion[]`, `maxTurns?: number`, `conversationComplete?: boolean`.

- [ ] **Step 1: Run impact analysis on the symbol being changed**

Run: `gitnexus_impact({ target: "QASession", direction: "upstream", repo: "Student Project Defense Website" })`
Expected: review d=1 consumers (controllers/services that read `questions`). Confirm additions are optional (no consumer breaks). Note findings.

- [ ] **Step 2: Write the failing test**

Create `backend/tests/qaSession.model.test.ts`:

```ts
import assert from 'assert';
import { QASession } from '../src/models/QASession';

// New optional fields validate and round-trip (validateSync — no DB needed).
const doc = new QASession({
  userId: '507f1f77bcf86cd799439011',
  sessionKind: 'mock_defense',
  maxTurns: 6,
  conversationComplete: false,
  questions: [
    { question: 'Root?', difficulty: 'easy', category: 'Content', isFollowUp: false },
    { question: 'Probe?', difficulty: 'medium', category: 'Content', isFollowUp: true, parentIndex: 0 },
  ],
  rootQueue: [
    { question: 'Root 2?', difficulty: 'easy', category: 'Structure' },
  ],
});
const err = doc.validateSync();
assert.equal(err, undefined, 'new fields must validate');
assert.equal(doc.questions[1].isFollowUp, true);
assert.equal(doc.questions[1].parentIndex, 0);
assert.equal(doc.rootQueue.length, 1);
assert.equal(doc.maxTurns, 6);

// Backward compat: an old-style doc with no new fields still validates.
const legacy = new QASession({
  userId: '507f1f77bcf86cd799439011',
  sessionKind: 'mock_defense',
  questions: [{ question: 'Q', difficulty: 'easy', category: 'Content' }],
});
assert.equal(legacy.validateSync(), undefined, 'legacy doc must validate');
assert.equal(legacy.questions[0].isFollowUp, undefined);

console.log('qaSession.model tests passed');
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/qaSession.model.test.ts`
Expected: FAIL — `rootQueue` is stripped (unknown path) so `doc.rootQueue.length` throws, or `isFollowUp` is undefined (Mongoose strips unknown fields — see memory `mongoose-strips-unknown-fields`).

- [ ] **Step 4: Add the fields to the schema**

In `backend/src/models/QASession.ts`, extend the `IQuestion` interface:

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
  gradingStatus?: 'pending' | 'grading' | 'done' | 'failed';
  gradingClaimedAt?: Date;
  deliveryFeedback?: IDeliveryFeedback;
  isFollowUp?: boolean;
  parentIndex?: number;
}
```

Extend `IQASession`:

```ts
export interface IQASession extends MongoDocument {
  userId: mongoose.Types.ObjectId;
  documentId?: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  majorId?: string;
  subjectId?: string;
  subjectLabel?: string;
  sessionKind: 'typed' | 'mock_defense';
  language?: 'vi' | 'en';
  timePerQuestion?: number;
  questions: IQuestion[];
  rootQueue: IQuestion[];
  maxTurns?: number;
  conversationComplete?: boolean;
  averageScore: number;
  totalQuestions: number;
  answeredCount: number;
  excellentCount: number;
  createdAt: Date;
}
```

In `questionSchema` add (after `deliveryFeedback`):

```ts
    isFollowUp: { type: Boolean, default: false },
    parentIndex: { type: Number, required: false },
```

In `qaSessionSchema` add (after `questions`):

```ts
    rootQueue: { type: [questionSchema], default: [] },
    maxTurns: { type: Number, default: 6 },
    conversationComplete: { type: Boolean, default: false },
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/qaSession.model.test.ts`
Expected: PASS — prints `qaSession.model tests passed`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/models/QASession.ts backend/tests/qaSession.model.test.ts
git commit -m "feat(defense): add multi-turn fields to QASession (rootQueue, isFollowUp, maxTurns)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 2: Pure flow logic — `decideNextTurn` + helpers

**Files:**
- Create: `backend/src/services/defenseFlow.ts`
- Test: `backend/tests/defenseFlow.test.ts` (create)

**Interfaces:**
- Produces:
  - `FOLLOWUP_SCORE_THRESHOLD = 7`
  - `type DefenseTurnDecision = { kind: 'await_existing'; index: number } | { kind: 'serve_followup'; parentIndex: number } | { kind: 'serve_root' } | { kind: 'done' }`
  - `decideNextTurn(state: { questions: { isFollowUp?: boolean; aiScore: number; gradingStatus?: string }[]; rootQueueLength: number; maxTurns: number }): DefenseTurnDecision`
  - `extractWeakCriteria(criteria: { label?: string; name?: string; score: number }[]): { name: string; score: number }[]`
  - `buildFollowUpPrompt(args: { history: { question: string; asker?: string; transcript?: string }[]; lastTranscript: string; weakCriteria: { name: string; score: number }[]; aiFeedback: string; documentText: string; subjectBlock: string; categories: readonly string[]; language: 'vi' | 'en' }): string`

- [ ] **Step 1: Write the failing test**

Create `backend/tests/defenseFlow.test.ts`:

```ts
import assert from 'assert';
import {
  decideNextTurn,
  extractWeakCriteria,
  buildFollowUpPrompt,
  FOLLOWUP_SCORE_THRESHOLD,
} from '../src/services/defenseFlow';

const root = (over: any = {}) => ({ isFollowUp: false, aiScore: 9, gradingStatus: 'done', ...over });
const followup = (over: any = {}) => ({ isFollowUp: true, aiScore: 9, gradingStatus: 'done', ...over });

// Weak root (score < 7) with turn budget + roots remaining → follow-up on it.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 4 })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'serve_followup', parentIndex: 0 },
);

// Strong root (score >= 7) → skip to next root.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 8 })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Last turn is a follow-up → never chain; serve next root.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 4 }), followup({ aiScore: 3 })], rootQueueLength: 1, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Weak root but max turns reached → no follow-up, fall to root/done.
assert.deepEqual(
  decideNextTurn({ questions: [root(), root(), root(), root({ aiScore: 2 }), root(), root()], rootQueueLength: 0, maxTurns: 6 }),
  { kind: 'done' },
);

// Weak root, max turns reached, but roots still queued → serve_root (cap blocks follow-up only).
assert.deepEqual(
  decideNextTurn({ questions: [root(), root(), root(), root(), root(), root({ aiScore: 2 })], rootQueueLength: 1, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Failed grading (no transcript) → no follow-up even if "score" low; go to next root.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 0, gradingStatus: 'failed' })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'serve_root' },
);

// Last turn not yet graded → await_existing.
assert.deepEqual(
  decideNextTurn({ questions: [root({ gradingStatus: 'pending' })], rootQueueLength: 2, maxTurns: 6 }),
  { kind: 'await_existing', index: 0 },
);

// No roots left, last strong → done.
assert.deepEqual(
  decideNextTurn({ questions: [root({ aiScore: 8 })], rootQueueLength: 0, maxTurns: 6 }),
  { kind: 'done' },
);

assert.equal(FOLLOWUP_SCORE_THRESHOLD, 7);

// extractWeakCriteria: keep score < 7, sort ascending, prefer label then name.
const weak = extractWeakCriteria([
  { label: 'Chiều sâu', score: 30 } as any,
  { label: 'Liên quan', score: 80 } as any,
  { name: 'Bằng chứng', score: 50 } as any,
]);
assert.deepEqual(weak.map((w) => w.name), ['Chiều sâu', 'Bằng chứng']);
assert.ok(weak[0].score <= weak[1].score, 'sorted ascending');

// buildFollowUpPrompt: contains the document, last transcript, weakness, language rule, categories.
const prompt = buildFollowUpPrompt({
  history: [{ question: 'Mục tiêu?', asker: 'Giảng viên', transcript: 'Ơ, em làm web ạ.' }],
  lastTranscript: 'Ơ, em làm web ạ.',
  weakCriteria: [{ name: 'Chiều sâu', score: 30 }],
  aiFeedback: 'Câu trả lời còn chung chung.',
  documentText: 'Hệ thống quản lý bảo vệ đồ án sinh viên.',
  subjectBlock: '',
  categories: ['Content', 'Structure', 'Evidence', 'Visual', 'Delivery'],
  language: 'vi',
});
assert.ok(prompt.includes('Ơ, em làm web ạ.'), 'prompt includes last transcript');
assert.ok(prompt.includes('Chiều sâu'), 'prompt includes weak criterion');
assert.ok(prompt.toLowerCase().includes('vietnamese'), 'prompt states language rule');
assert.ok(prompt.includes('Content'), 'prompt lists allowed categories');
assert.ok(/quote/i.test(prompt), 'prompt demands a verbatim quote');

const promptEn = buildFollowUpPrompt({
  history: [], lastTranscript: 'I built a web app.', weakCriteria: [], aiFeedback: '',
  documentText: 'doc', subjectBlock: '', categories: ['Content'], language: 'en',
});
assert.ok(promptEn.toLowerCase().includes('english'), 'en prompt states English rule');

console.log('defenseFlow tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/defenseFlow.test.ts`
Expected: FAIL — `Cannot find module '../src/services/defenseFlow'`.

- [ ] **Step 3: Write the implementation**

Create `backend/src/services/defenseFlow.ts`:

```ts
// Pure flow logic for Mock Defense multi-turn conversation.
// NO env/SDK imports — must stay unit-testable (see tests/tts.helpers.test.ts).

export const FOLLOWUP_SCORE_THRESHOLD = 7;

export type DefenseTurnDecision =
  | { kind: 'await_existing'; index: number }
  | { kind: 'serve_followup'; parentIndex: number }
  | { kind: 'serve_root' }
  | { kind: 'done' };

interface FlowQuestion {
  isFollowUp?: boolean;
  aiScore: number;
  gradingStatus?: string;
}

// Decide the next turn from session state. Pure — the controller maps the
// decision onto DB reads/writes.
export function decideNextTurn(state: {
  questions: FlowQuestion[];
  rootQueueLength: number;
  maxTurns: number;
}): DefenseTurnDecision {
  const { questions, rootQueueLength, maxTurns } = state;
  const turns = questions.length;
  const last = turns > 0 ? questions[turns - 1] : undefined;

  // Last served question hasn't been answered/graded yet → re-serve it.
  if (last && (last.gradingStatus === 'pending' || last.gradingStatus === 'grading')) {
    return { kind: 'await_existing', index: turns - 1 };
  }

  // Follow-up only on a graded ROOT that scored below threshold, within the turn cap.
  // We only ever consider the LAST turn, so "root has no follow-up yet" is implied
  // (a follow-up, once appended, becomes the new last turn and fails !isFollowUp).
  const canFollowUp =
    !!last &&
    last.isFollowUp === false &&
    last.gradingStatus === 'done' &&
    last.aiScore < FOLLOWUP_SCORE_THRESHOLD &&
    turns < maxTurns;
  if (canFollowUp) return { kind: 'serve_followup', parentIndex: turns - 1 };

  if (rootQueueLength > 0) return { kind: 'serve_root' };
  return { kind: 'done' };
}

// Pull the criteria the student did worst on (stored 0-100), ascending, for the prompt.
export function extractWeakCriteria(
  criteria: { label?: string; name?: string; score: number }[] = [],
): { name: string; score: number }[] {
  return criteria
    .filter((c) => typeof c.score === 'number' && c.score < 70)
    .map((c) => ({ name: c.label || c.name || 'Tiêu chí', score: c.score }))
    .sort((a, b) => a.score - b.score);
}

// Build the grounded follow-up prompt. Mirrors generateQuestions' constraints
// (verbatim quote, category enum, language rule) but targets the weak answer.
export function buildFollowUpPrompt(args: {
  history: { question: string; asker?: string; transcript?: string }[];
  lastTranscript: string;
  weakCriteria: { name: string; score: number }[];
  aiFeedback: string;
  documentText: string;
  subjectBlock: string;
  categories: readonly string[];
  language: 'vi' | 'en';
}): string {
  const { history, lastTranscript, weakCriteria, aiFeedback, documentText, subjectBlock, categories, language } = args;

  const historyBlock = history.length
    ? history
        .map((h, i) => `${i + 1}. [${h.asker || 'Giảng viên'}] Hỏi: ${h.question}\n   Trả lời: ${h.transcript || '(không có)'}`)
        .join('\n')
    : '(Chưa có lượt nào trước đó.)';

  const weakBlock = weakCriteria.length
    ? weakCriteria.map((w) => `- ${w.name} (${w.score}/100)`).join('\n')
    : '- (Không có tiêu chí yếu rõ rệt — đào sâu điểm mơ hồ nhất trong câu trả lời.)';

  const languageRule =
    language === 'vi'
      ? 'Write the follow-up question in Vietnamese.'
      : 'Write the follow-up question in English.';

  return `SYSTEM: You are a lecturer in a class presentation. The student just gave a SPOKEN answer that was weak or unclear. Ask ONE deeper follow-up question that probes the specific weakness, staying grounded in the document.

CONVERSATION SO FAR:
${historyBlock}

THE ANSWER YOU ARE PROBING (verbatim transcript):
"""
${lastTranscript || '(empty)'}
"""

WEAK POINTS DETECTED BY GRADING:
${weakBlock}
Grader note: ${aiFeedback || '(none)'}
${subjectBlock}
RULES:
1. Output a SINGLE follow-up question that drills into the weakest/unclear point above.
2. Include a "quote" field with EXACT VERBATIM text from the document (≥ 8 words), copied character-for-character. Do NOT paraphrase.
3. Do not repeat an earlier question. Do not ask generic theory — tie it to a specific claim, limit, assumption, or data point.
4. ${languageRule}
5. category MUST be one of: ${categories.join(', ')}.

Document:
"""
${documentText}
"""`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/defenseFlow.test.ts`
Expected: PASS — prints `defenseFlow tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/defenseFlow.ts backend/tests/defenseFlow.test.ts
git commit -m "feat(defense): pure flow logic decideNextTurn + follow-up prompt builder

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 3: Follow-up response schemas

**Files:**
- Modify: `backend/src/services/ai.schemas.ts`
- Test: `backend/tests/followUp.schema.test.ts` (create)

**Interfaces:**
- Produces: `followUpQuestionSchema` (Gemini `Type.OBJECT`), `zFollowUpQuestion` (zod) parsing `{ quote?: string; question: string; difficulty: 'easy'|'medium'|'hard'; category: string }`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/followUp.schema.test.ts`:

```ts
import assert from 'assert';
import { zFollowUpQuestion } from '../src/services/ai.schemas';

// Valid object parses.
const ok = zFollowUpQuestion.parse({
  quote: 'hệ thống quản lý bảo vệ đồ án sinh viên trực tuyến',
  question: 'Bạn xử lý xung đột lịch bảo vệ thế nào?',
  difficulty: 'medium',
  category: 'Content',
});
assert.equal(ok.question, 'Bạn xử lý xung đột lịch bảo vệ thế nào?');
assert.equal(ok.difficulty, 'medium');

// quote optional → defaults to ''.
const noQuote = zFollowUpQuestion.parse({ question: 'Vì sao?', difficulty: 'easy', category: 'Evidence' });
assert.equal(noQuote.quote, '');

// Missing question → throws.
assert.throws(() => zFollowUpQuestion.parse({ difficulty: 'easy', category: 'Content' }));

// Bad difficulty → throws.
assert.throws(() => zFollowUpQuestion.parse({ question: 'Q', difficulty: 'trivial', category: 'Content' }));

console.log('followUp.schema tests passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/followUp.schema.test.ts`
Expected: FAIL — `zFollowUpQuestion` is not exported.

- [ ] **Step 3: Add the schemas**

In `backend/src/services/ai.schemas.ts`, after `buildQuestionListSchema` (around line 100), add the Gemini schema:

```ts
// Single follow-up question (Mock Defense multi-turn). class_presentation categories.
export const followUpQuestionSchema = {
  type: Type.OBJECT,
  required: ['question', 'difficulty', 'category'],
  properties: {
    quote: { type: Type.STRING, description: 'Exact verbatim quote from the document (>= 8 words)' },
    question: { type: Type.STRING },
    difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
    category: { type: Type.STRING, enum: [...QA_CATEGORIES.class_presentation] },
  },
};
```

After `zQuestionList` (around line 234) add the zod validator:

```ts
export const zFollowUpQuestion = z.object({
  quote: z.string().optional().default(''),
  question: z.string(),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  category: z.string(),
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/followUp.schema.test.ts`
Expected: PASS — prints `followUp.schema tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/ai.schemas.ts backend/tests/followUp.schema.test.ts
git commit -m "feat(defense): follow-up question response schemas (Gemini + zod)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 4: `AIService.generateFollowUpQuestion`

**Files:**
- Modify: `backend/src/services/ai.service.ts`

**Interfaces:**
- Consumes: `buildFollowUpPrompt`, `extractWeakCriteria` (Task 2); `followUpQuestionSchema`, `zFollowUpQuestion` (Task 3); existing `verifyQuote`, `buildSubjectPromptBlock`, `genContent`, `withRetry`, `GEN_TUNING`, `QUESTION_MODEL`, `QA_CATEGORIES`, `MAX_DOC_CHARS`.
- Produces: `AIService.generateFollowUpQuestion(history, lastAnswerTranscript, gradingSignals, document, subjectContext, language): Promise<{ quote: string; quoteVerified: boolean; question: string; difficulty: 'easy'|'medium'|'hard'; category: string }>`.

- [ ] **Step 1: Run impact analysis**

Run: `gitnexus_impact({ target: "generateQuestions", direction: "upstream", repo: "Student Project Defense Website" })`
Expected: confirms `generateQuestions` is shared (qa.controller + defense.controller). We are ADDING a sibling method, not editing it. Note this in the task log.

- [ ] **Step 2: Add imports**

In `backend/src/services/ai.service.ts`, extend the `ai.schemas` import to include `followUpQuestionSchema` and `zFollowUpQuestion`:

```ts
import {
  analysisResponseSchema,
  buildQuestionListSchema,
  englishSetResponseSchema,
  followUpQuestionSchema,
  gradeAnswerResponseSchema,
  spokenAnswerResponseSchema,
  QA_CATEGORIES,
  PresentationMode,
  zAnalysis,
  zEnglishSet,
  zFollowUpQuestion,
  zGradeAnswer,
  zQuestionList,
  zSpokenAnswer,
} from './ai.schemas';
```

Add a new import for the pure helpers (near the other service imports):

```ts
import { buildFollowUpPrompt, extractWeakCriteria } from './defenseFlow';
```

- [ ] **Step 3: Add the method**

In `backend/src/services/ai.service.ts`, inside `class AIService`, after `evaluateSpokenAnswer` (around line 662), add:

```ts
  // ── C3. Follow-up question (Mock Defense multi-turn) ─────────────────────────
  // Sinh MỘT câu đào sâu dựa trên lịch sử hội thoại + điểm yếu của câu trả lời vừa
  // rồi. Giữ ràng buộc grounded-in-document (quote verbatim) + rubric như
  // generateQuestions, nhưng KHÔNG đổi chữ ký generateQuestions (đang dùng chung).
  static async generateFollowUpQuestion(
    history: { question: string; asker?: string; transcript?: string }[],
    lastAnswerTranscript: string,
    gradingSignals: { criteria?: { label?: string; name?: string; score: number }[]; aiFeedback?: string },
    document: any | null,
    subjectContext?: SubjectContext,
    language: 'vi' | 'en' = 'vi',
  ): Promise<{ quote: string; quoteVerified: boolean; question: string; difficulty: 'easy' | 'medium' | 'hard'; category: string }> {
    const extracted = document ? await this.extractDocumentContent(document) : { plainText: '', warnings: [], sourceType: 'text', pagesOrSlides: 0 } as any;
    const fullText = extracted.plainText || '';
    const textForVerify = fullText;
    const textForPrompt = fullText.substring(0, MAX_DOC_CHARS);

    const categories = QA_CATEGORIES.class_presentation;
    const prompt = buildFollowUpPrompt({
      history,
      lastTranscript: lastAnswerTranscript,
      weakCriteria: extractWeakCriteria(gradingSignals.criteria || []),
      aiFeedback: gradingSignals.aiFeedback || '',
      documentText: textForPrompt,
      subjectBlock: buildSubjectPromptBlock(subjectContext),
      categories,
      language,
    });

    const resp = await withRetry(() =>
      genContent({
        model: QUESTION_MODEL,
        contents: prompt,
        config: { responseMimeType: 'application/json', responseSchema: followUpQuestionSchema as any, ...GEN_TUNING.questions },
      }),
    );

    const parsed = zFollowUpQuestion.parse(safeJsonParse(resp.text || '{}'));
    const category = categories.includes(parsed.category as any) ? parsed.category : categories[0];
    return {
      quote: parsed.quote || '',
      quoteVerified: verifyQuote(textForVerify, parsed.quote),
      question: stripSpeakerPrefix(parsed.question),
      difficulty: parsed.difficulty,
      category,
    };
  }
```

- [ ] **Step 4: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors. (`buildSubjectPromptBlock`, `verifyQuote`, `stripSpeakerPrefix`, `safeJsonParse`, `MAX_DOC_CHARS` are all already in scope in this file.)

- [ ] **Step 5: Run the full unit suite (no regressions)**

Run: `cd backend && npm run test:unit`
Expected: all PASS, including the new `defenseFlow`, `followUp.schema`, `qaSession.model` files (auto-discovered by `run.ts`).

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(defense): AIService.generateFollowUpQuestion (grounded, rubric-bound)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 5: Relax the answer validator cap

**Files:**
- Modify: `backend/src/validators/defense.validator.ts`
- Test: `backend/tests/defense.validator.test.ts`

**Interfaces:**
- Produces: `defenseAnswerSchema` accepts `questionIndex` 0..19 (was 0..2).

- [ ] **Step 1: Extend the test (write the new expectation first)**

In `backend/tests/defense.validator.test.ts`, replace the answer section (lines 30-39) with:

```ts
// answer: questionIndex từ multipart là string → coerce về number.
const c = defenseAnswerSchema.safeParse({ questionIndex: '2' });
assert.equal(c.success, true);
assert.equal(c.success && c.data.questionIndex, 2);

// answer: index của lượt sau lượt thứ 3 (multi-turn) vẫn hợp lệ.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '5' }).success, true);

// answer: vượt trần an toàn (>=20) → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '20' }).success, false);

// answer: âm → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: '-1' }).success, false);

// answer: không phải số → fail.
assert.equal(defenseAnswerSchema.safeParse({ questionIndex: 'abc' }).success, false);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx ts-node tests/defense.validator.test.ts`
Expected: FAIL — `questionIndex: '5'` currently fails the `.max(2)` cap (`assert.equal(..., true)` throws).

- [ ] **Step 3: Relax the cap**

In `backend/src/validators/defense.validator.ts`, change:

```ts
// Route answer là multipart (multer) nên mọi field body là string → coerce.
// Trần 19: multi-turn tối đa maxTurns lượt; 19 là trần an toàn rộng rãi.
export const defenseAnswerSchema = z.object({
  questionIndex: z.coerce.number().int().min(0).max(19),
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx ts-node tests/defense.validator.test.ts`
Expected: PASS — prints `defense.validator tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/validators/defense.validator.ts backend/tests/defense.validator.test.ts
git commit -m "feat(defense): relax answer questionIndex cap for multi-turn

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 6: `startDefense` — serve Root 1, buffer the rest

**Files:**
- Modify: `backend/src/controllers/defense.controller.ts:24-87`

**Interfaces:**
- Consumes: existing `AIService.generateQuestions`, `creditService`, `QASession`.
- Produces: created session has `questions = [Root1]` (status `pending`), `rootQueue = [Root2, Root3]`, `maxTurns = 6`, `totalQuestions = 1`, `conversationComplete = false`. Response object **excludes** `rootQueue`.

- [ ] **Step 1: Run impact analysis**

Run: `gitnexus_impact({ target: "startDefense", direction: "upstream", repo: "Student Project Defense Website" })`
Expected: may report "not found" (stale index) — confirm by reading: `startDefense` is reached only via `POST /qa/defense/start` (qa.routes.ts) → `defenseAPI.start` → `DefenseSetup`. Isolated to the defense flow. Record this.

- [ ] **Step 2: Edit the session creation block**

In `backend/src/controllers/defense.controller.ts`, replace the `session = await QASession.create({...})` block (lines 67-79) and the response (line 86) with:

```ts
    const prepared = questions.map((q) => ({ ...q, gradingStatus: 'pending' as const, isFollowUp: false }));
    const [firstRoot, ...restRoots] = prepared;

    session = await QASession.create({
      userId: req.user!._id,
      documentId: doc._id,
      ...(doc.sessionId ? { sessionId: doc.sessionId } : {}),
      sessionKind: 'mock_defense',
      language,
      timePerQuestion,
      ...(subjectContext ? { majorId, subjectId, subjectLabel } : {}),
      questions: [firstRoot],
      rootQueue: restRoots,
      maxTurns: 6,
      conversationComplete: false,
      totalQuestions: 1,
      averageScore: 0,
      excellentCount: 0,
    });
  } catch (err) {
    // AI/lưu thất bại sau khi đã reserve → hoàn lại credit.
    await creditService.refund(req.user!._id, CREDIT_COSTS.START_DEFENSE, isAdmin);
    throw err;
  }

  // KHÔNG để lộ rootQueue cho client (chứa câu hỏi sắp tới sẽ làm lộ đề).
  const { rootQueue: _omit, ...safeSession } = session.toObject();
  res.status(201).json({ success: true, data: { ...safeSession, creditsRemaining: reservation.balance } });
});
```

(The `if (questions.length === 0)` guard on line 65 stays as-is above this block.)

- [ ] **Step 3: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Manual sanity (optional, requires running stack)**

Start backend + frontend (see memory `running-app-locally`), start a defense, and confirm via network panel that the `start` response `data.questions` has length **1** and there is **no** `rootQueue` field.

- [ ] **Step 5: Commit**

```bash
git add backend/src/controllers/defense.controller.ts
git commit -m "feat(defense): startDefense serves first root, buffers rest in rootQueue

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 7: `submitDefenseAnswer` — drop premature finalize

**Files:**
- Modify: `backend/src/controllers/defense.controller.ts:89-197`

**Interfaces:**
- Consumes: unchanged grading path.
- Produces: running stats still updated per answer; the `Activity.create` finalize block is REMOVED (finalization moves to `nextDefenseTurn`, Task 8).

- [ ] **Step 1: Run impact analysis**

Run: `gitnexus_impact({ target: "submitDefenseAnswer", direction: "upstream", repo: "Student Project Defense Website" })`
Expected: likely "not found" (stale) — confirm by reading: reached only via `POST /qa/defense/:id/answer` → `defenseAPI.submitAudio` → `DefenseRoom`. Record this.

- [ ] **Step 2: Remove the finalize block**

In `backend/src/controllers/defense.controller.ts`, in the `if (fresh) { ... }` block (lines 177-194), DELETE the `if (graded.length === fresh.totalQuestions) { await Activity.create({...}) }` sub-block so only the stat recomputation remains:

```ts
  // Tính lại thống kê từ bản mới nhất (tránh snapshot cũ ghi đè câu khác).
  const fresh = await QASession.findById(session._id);
  if (fresh) {
    const graded = fresh.questions.filter((qq) => qq.gradingStatus === 'done');
    fresh.averageScore = parseFloat(
      (graded.reduce((s, qq) => s + qq.aiScore, 0) / Math.max(graded.length, 1)).toFixed(1)
    );
    fresh.answeredCount = graded.length;
    fresh.excellentCount = graded.filter((qq) => qq.aiScore >= 8).length;
    await fresh.save();
  }

  res.json({ success: true, data: { questionIndex, grading } });
});
```

Note: `Activity` import stays (it is now used by `nextDefenseTurn` in the same file).

- [ ] **Step 3: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors (no unused-import error — `Activity` is still referenced after Task 8; if doing Task 7 alone, `tsc` does not error on unused imports by default).

- [ ] **Step 4: Commit**

```bash
git add backend/src/controllers/defense.controller.ts
git commit -m "refactor(defense): move session finalize out of submitDefenseAnswer

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 8: `nextDefenseTurn` endpoint + route

**Files:**
- Modify: `backend/src/controllers/defense.controller.ts` (add export), `backend/src/routes/qa.routes.ts`

**Interfaces:**
- Consumes: `decideNextTurn` (Task 2), `AIService.generateFollowUpQuestion` (Task 4), `getSubjectContext` (already imported), `QASession`, `Activity`, `DocumentModel`.
- Produces: `nextDefenseTurn` controller; route `POST /qa/defense/:id/next`. Response `{ success, data: { done, question?, questionIndex?, totalAsked } }` where `question = { question, difficulty, category, asker, isFollowUp, parentIndex }`.

- [ ] **Step 1: Add imports to the controller**

In `backend/src/controllers/defense.controller.ts`, after the existing imports add:

```ts
import { decideNextTurn } from '../services/defenseFlow';
```

- [ ] **Step 2: Implement the endpoint**

Add at the end of `backend/src/controllers/defense.controller.ts` (before nothing — append after `getDefenseQuestionTTS` is fine, but place it after `getDefenseReport` for cohesion):

```ts
// Quyết định + cấp lượt kế tiếp của hội thoại bảo vệ thử. Gọi SAU khi câu vừa rồi
// đã chấm xong (frontend await /answer trước). Idempotent: gọi lại khi câu cuối chưa
// trả lời sẽ trả lại chính câu đó thay vì sinh mới.
export const nextDefenseTurn = asyncHandler(async (req: AuthRequest, res: Response) => {
  const session = await QASession.findOne({
    _id: req.params.id,
    userId: req.user!._id,
    sessionKind: 'mock_defense',
  });
  if (!session) throw ApiError.notFound('Phien bao ve thu khong ton tai');

  const maxTurns = session.maxTurns ?? 6;
  const decision = decideNextTurn({
    questions: session.questions.map((q) => ({
      isFollowUp: !!q.isFollowUp,
      aiScore: q.aiScore,
      gradingStatus: q.gradingStatus,
    })),
    rootQueueLength: session.rootQueue.length,
    maxTurns,
  });

  // Trả lại câu cuối chưa trả lời (double-call/refresh).
  if (decision.kind === 'await_existing') {
    const q = session.questions[decision.index];
    res.json({
      success: true,
      data: {
        done: false,
        questionIndex: decision.index,
        totalAsked: session.questions.length,
        question: { question: q.question, difficulty: q.difficulty, category: q.category, asker: q.asker, isFollowUp: !!q.isFollowUp, parentIndex: q.parentIndex },
      },
    });
    return;
  }

  // Kết thúc hội thoại — finalize NGUYÊN TỬ (chỉ request đầu ghi Activity).
  if (decision.kind === 'done') {
    const finalized = await QASession.findOneAndUpdate(
      { _id: session._id, conversationComplete: { $ne: true } },
      { $set: { conversationComplete: true, totalQuestions: session.questions.length } },
      { new: true },
    );
    if (finalized) {
      const graded = finalized.questions.filter((q) => q.gradingStatus === 'done');
      await Activity.create({
        userId: req.user!._id,
        action: 'Hoan thanh buoi bao ve thu',
        detail: `Diem: ${finalized.averageScore}/10 - ${finalized.excellentCount}/${finalized.questions.length} cau xuat sac`,
        type: 'qa',
      });
    }
    res.json({ success: true, data: { done: true, totalAsked: session.questions.length } });
    return;
  }

  // Build the next turn object (follow-up or next root).
  const expectedLen = session.questions.length;
  let newTurn: any;

  if (decision.kind === 'serve_followup') {
    const parent = session.questions[decision.parentIndex];
    const doc = session.documentId
      ? await DocumentModel.findOne({ _id: session.documentId, userId: req.user!._id })
      : null;
    const subjectContext = getSubjectContext(session.majorId, session.subjectId);
    const history = session.questions.map((q) => ({ question: q.question, asker: q.asker, transcript: q.transcript }));

    try {
      const fu = await AIService.generateFollowUpQuestion(
        history,
        parent.transcript || '',
        { criteria: parent.criteria as any, aiFeedback: parent.aiFeedback },
        doc,
        subjectContext,
        (session.language as 'vi' | 'en') || 'vi',
      );
      newTurn = {
        quote: fu.quote,
        quoteVerified: fu.quoteVerified,
        question: fu.question,
        difficulty: fu.difficulty,
        category: fu.category,
        asker: parent.asker, // kế thừa persona câu cha
        isFollowUp: true,
        parentIndex: decision.parentIndex,
        userAnswer: '',
        aiScore: 0,
        criteria: [],
        aiFeedback: '',
        betterAnswer: '',
        gradingStatus: 'pending',
      };
    } catch (err) {
      // Engine follow-up lỗi → KHÔNG vỡ buổi: rơi xuống câu gốc kế nếu còn.
      console.error('[defense.next] follow-up generation failed', err);
      if (session.rootQueue.length === 0) {
        const finalized = await QASession.findOneAndUpdate(
          { _id: session._id, conversationComplete: { $ne: true } },
          { $set: { conversationComplete: true, totalQuestions: session.questions.length } },
          { new: true },
        );
        if (finalized) {
          await Activity.create({
            userId: req.user!._id,
            action: 'Hoan thanh buoi bao ve thu',
            detail: `Diem: ${finalized.averageScore}/10 - ${finalized.excellentCount}/${finalized.questions.length} cau xuat sac`,
            type: 'qa',
          });
        }
        res.json({ success: true, data: { done: true, totalAsked: session.questions.length } });
        return;
      }
      newTurn = { ...session.rootQueue[0] && (session.rootQueue[0] as any).toObject ? (session.rootQueue[0] as any).toObject() : session.rootQueue[0], gradingStatus: 'pending', isFollowUp: false };
    }
  }

  if (decision.kind === 'serve_root' || (!newTurn && decision.kind === 'serve_followup')) {
    const next = session.rootQueue[0] as any;
    newTurn = newTurn || { ...(next.toObject ? next.toObject() : next), gradingStatus: 'pending', isFollowUp: false };
  }

  // Append NGUYÊN TỬ: chỉ push nếu chưa có ai append vào vị trí expectedLen.
  // Đồng thời pop rootQueue khi phục vụ câu gốc.
  const popRoot = decision.kind === 'serve_root' || (decision.kind === 'serve_followup' && newTurn.isFollowUp === false);
  const update: any = { $push: { questions: newTurn }, $set: { totalQuestions: expectedLen + 1 } };
  if (popRoot) update.$pop = { rootQueue: -1 };

  const appended = await QASession.findOneAndUpdate(
    { _id: session._id, [`questions.${expectedLen}`]: { $exists: false } },
    update,
    { new: true },
  );

  // Có request khác đã append trước → đọc lại câu tại expectedLen và trả về (idempotent).
  const finalSession = appended || (await QASession.findById(session._id));
  const served = finalSession!.questions[expectedLen];
  res.json({
    success: true,
    data: {
      done: false,
      questionIndex: expectedLen,
      totalAsked: finalSession!.questions.length,
      question: { question: served.question, difficulty: served.difficulty, category: served.category, asker: served.asker, isFollowUp: !!served.isFollowUp, parentIndex: served.parentIndex },
    },
  });
});
```

- [ ] **Step 3: Add the route**

In `backend/src/routes/qa.routes.ts`, after the `/defense/:id/answer` route (line 25) add:

```ts
router.post('/defense/:id/next', aiLimiter, defenseController.nextDefenseTurn);
```

- [ ] **Step 4: Verify it compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Run the full unit suite**

Run: `cd backend && npm run test:unit`
Expected: all PASS (no regressions; the new endpoint has no dedicated unit test — its logic lives in the already-tested `decideNextTurn`; the I/O wiring is verified by build + the manual smoke in Task 12).

- [ ] **Step 6: Commit**

```bash
git add backend/src/controllers/defense.controller.ts backend/src/routes/qa.routes.ts
git commit -m "feat(defense): POST /defense/:id/next — serve follow-up / next root / done

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 9: Frontend API — `defenseAPI.next`

**Files:**
- Modify: `frontend/src/services/api.ts:464-477`

**Interfaces:**
- Produces: `defenseAPI.next(id: string): Promise<{ done: boolean; question?: { question: string; difficulty: string; category: string; asker?: string; isFollowUp?: boolean; parentIndex?: number }; questionIndex?: number; totalAsked: number }>`.

- [ ] **Step 1: Add the method**

In `frontend/src/services/api.ts`, inside the `defenseAPI` object, after `getReport` add:

```ts
  next: (id: string): Promise<{ done: boolean; question?: { question: string; difficulty: string; category: string; asker?: string; isFollowUp?: boolean; parentIndex?: number }; questionIndex?: number; totalAsked: number }> =>
    fetchAPI(`/qa/defense/${id}/next`, { method: 'POST' }, { timeoutMs: AI_TIMEOUT_MS }),
```

- [ ] **Step 2: Verify it compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/services/api.ts
git commit -m "feat(defense): defenseAPI.next client method

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 10: DefenseRoom — dynamic multi-turn flow

**Files:**
- Modify: `frontend/src/app/components/defense/DefenseRoom.tsx`

**Interfaces:**
- Consumes: `defenseAPI.next` (Task 9); existing `defenseAPI.submitAudio`, `speakQuestion`, `useAudioRecorder`, `DefenseAvatar`.
- Produces: `DefenseRoom` accepts `maxTurns` prop; manages a dynamic `questions` list; drives the `asking → answering → evaluating → asking … → finishing` machine.

- [ ] **Step 1: Update props + state**

In `frontend/src/app/components/defense/DefenseRoom.tsx`, change the `Stage` type and props:

```ts
type Stage = 'asking' | 'answering' | 'evaluating' | 'finishing' | 'mic_error';

interface DefenseRoomProps {
  defenseId: string;
  questions: DefenseQuestion[]; // chỉ chứa câu gốc đầu tiên khi vào phòng
  language: 'vi' | 'en';
  timePerQuestion: number;
  maxTurns: number;
  onFinished: (recordings: Record<number, Blob>) => void;
}
```

Change the component signature and make `questions` stateful (seeded from props):

```ts
export function DefenseRoom({ defenseId, questions: initialQuestions, language, timePerQuestion, maxTurns, onFinished }: DefenseRoomProps) {
  const [questions, setQuestions] = useState<DefenseQuestion[]>(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stage, setStage] = useState<Stage>('asking');
  const [secondsLeft, setSecondsLeft] = useState(timePerQuestion);
  const [preparing, setPreparing] = useState(true);
  const recorder = useAudioRecorder();
  const uploadsRef = useRef<Promise<unknown>[]>([]);
  const stoppingRef = useRef(false);
  const recordingsRef = useRef<Record<number, Blob>>({});

  const question = questions[currentIndex];
  const judge = personaFor(question.asker);
```

- [ ] **Step 2: Remove the array-prefetch effect**

DELETE the effect that prefetches the next question (lines ~131-134, the `useEffect` calling `prefetchQuestionAudio`). Dynamic questions cannot be prefetched ahead of generation. Remove `prefetchQuestionAudio` from the import on line 6 (keep `speakQuestion, cancelSpeech, clearAudioCache`).

- [ ] **Step 3: Update the avatar expression/hint for the new stage**

Replace the `expression`/`avatarHint` derivation so `evaluating` shows "thinking":

```ts
  const expression: AvatarExpression = preparing
    ? 'thinking'
    : stage === 'asking'
      ? 'speaking'
      : stage === 'answering'
        ? 'listening'
        : stage === 'evaluating' || stage === 'finishing'
          ? 'thinking'
          : 'idle';
  const avatarHint = preparing
    ? 'đang chuẩn bị…'
    : stage === 'asking'
      ? 'đang đặt câu hỏi'
      : stage === 'answering'
        ? 'đang lắng nghe'
        : stage === 'evaluating'
          ? 'đang phân tích…'
          : stage === 'mic_error'
            ? 'đang chờ'
            : '';
```

- [ ] **Step 4: Rewrite `goNext` / `finishAnswer` to call `/next`**

Replace `goNext`, `skipQuestion`, and `finishAnswer` with the sequential flow:

```ts
  // Lấy lượt kế tiếp từ server (follow-up / câu gốc / kết thúc) rồi chuyển trạng thái.
  const advance = async () => {
    setStage('evaluating');
    try {
      const res = await defenseAPI.next(defenseId);
      if (res.done || !res.question || typeof res.questionIndex !== 'number') {
        setStage('finishing');
        void Promise.allSettled(uploadsRef.current).then(() => onFinished(recordingsRef.current));
        return;
      }
      const q = res.question;
      setQuestions((prev) => {
        const copy = prev.slice();
        copy[res.questionIndex!] = { question: q.question, difficulty: q.difficulty, category: q.category, asker: q.asker };
        return copy;
      });
      setCurrentIndex(res.questionIndex);
      setStage('asking');
    } catch {
      // /next lỗi mạng → kết thúc buổi an toàn (báo cáo hiện những câu đã chấm).
      setStage('finishing');
      void Promise.allSettled(uploadsRef.current).then(() => onFinished(recordingsRef.current));
    }
  };

  // Thử lại câu hiện tại sau khi lỗi mic (đọc lại câu hỏi + xin mic lại).
  const retryQuestion = () => setStage('asking');
  // Chủ động bỏ qua câu này → vẫn xin lượt kế từ server.
  const skipQuestion = () => { void advance(); };

  const finishAnswer = async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    const idx = currentIndex;
    const blob = await recorder.stop();
    if (blob.size > 0) recordingsRef.current[idx] = blob;

    // Chấm INLINE: phải chờ chấm xong (để server có transcript) trước khi xin câu kế.
    // Retry 1 lần; vẫn lỗi thì để báo cáo hiện "chưa chấm được" cho câu này.
    setStage('evaluating');
    const upload = (async () => {
      try {
        await defenseAPI.submitAudio(defenseId, idx, blob);
      } catch {
        try { await defenseAPI.submitAudio(defenseId, idx, blob); } catch { /* server giữ pending/failed → báo cáo ghi rõ */ }
      }
    })();
    uploadsRef.current.push(upload);
    await upload;          // đợi chấm xong
    await advance();       // rồi mới xin lượt kế
  };
```

- [ ] **Step 5: Update the asking/answering effects (guard `evaluating`)**

The "asking" effect already keys on `[stage, currentIndex]` and only runs when `stage === 'asking'`. No change needed there. The countdown effect already returns early unless `stage === 'answering'`. Confirm both still early-return for `evaluating` (they do, via their `if (stage !== ...) return;` guards). No edit required in this step beyond verification.

- [ ] **Step 6: Update the progress dots + counter for dynamic length**

Replace the progress-dots block (the `{questions.map(...)}` dots, lines ~259-273) with a dynamic version bounded by `maxTurns`:

```ts
        {/* Dải tiến độ: 1 chấm / lượt đã hỏi, màu theo persona; tối đa maxTurns lượt */}
        <div className="flex items-center gap-2" aria-hidden="true">
          {Array.from({ length: maxTurns }).map((_, i) => {
            const asked = questions[i];
            const p = personaFor(asked?.asker);
            const active = i === currentIndex;
            const exists = i < questions.length;
            return (
              <span
                key={i}
                title={exists ? p.name : 'chưa hỏi'}
                className={`rounded-full transition-all ${exists ? `bg-gradient-to-br ${p.color}` : 'bg-gray-200'} ${
                  active ? 'w-3 h-3 ring-2 ring-offset-1 ring-blue-200' : exists ? 'w-2 h-2 opacity-60' : 'w-2 h-2 opacity-30'
                }`}
              />
            );
          })}
        </div>
```

And update the per-question header counter (line ~285) to not promise a fixed total:

```ts
          <span className="text-sm font-semibold text-blue-700">
            Câu {currentIndex + 1}{question.asker ? ` · ${judge.name}` : ''}
          </span>
```

- [ ] **Step 7: Add the `evaluating` UI state**

After the `stage === 'asking'` status block, add an `evaluating` block (before `stage === 'answering'`):

```tsx
      {stage === 'evaluating' && (
        <div className="flex items-center justify-center gap-2 text-purple-600 font-medium py-6" role="status" aria-live="polite">
          <Loader2 className="animate-spin" size={20} aria-hidden="true" />
          Đang phân tích câu trả lời...
        </div>
      )}
```

- [ ] **Step 8: Verify it compiles + builds**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors.
Run: `cd frontend && npx vite build`
Expected: build succeeds.

- [ ] **Step 9: Commit**

```bash
git add frontend/src/app/components/defense/DefenseRoom.tsx
git commit -m "feat(defense): DefenseRoom dynamic multi-turn flow (answer -> evaluate -> next)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 11: MockDefensePage + DefenseReport wiring

**Files:**
- Modify: `frontend/src/app/components/defense/MockDefensePage.tsx`
- Modify: `frontend/src/app/components/defense/DefenseReport.tsx`

**Interfaces:**
- Consumes: `DefenseRoom` now needs a `maxTurns` prop (Task 10); `start` response now returns only the first root + `maxTurns`.
- Produces: report renders follow-up turns with a "↳ Câu hỏi đào sâu" badge.

- [ ] **Step 1: Pass initial root + maxTurns from MockDefensePage**

In `frontend/src/app/components/defense/MockDefensePage.tsx`, add a `maxTurns` state and thread it through. Update `handleStarted`:

```tsx
  const [maxTurns, setMaxTurns] = useState(6);

  const handleStarted = (session: any, cfg: DefenseConfig) => {
    setDefenseId(session._id);
    setQuestions(session.questions.map((q: any) => ({
      question: q.question,
      difficulty: q.difficulty,
      category: q.category,
      asker: q.asker,
    })));
    setMaxTurns(session.maxTurns ?? 6);
    setConfig(cfg);
    setPhase('room');
  };
```

And pass it to `DefenseRoom`:

```tsx
      <DefenseRoom
        defenseId={defenseId}
        questions={questions}
        language={config.language}
        timePerQuestion={config.timePerQuestion}
        maxTurns={maxTurns}
        onFinished={(recs) => { setRecordings(recs); setPhase('report'); }}
      />
```

- [ ] **Step 2: Verify MockDefensePage compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Add the follow-up badge in DefenseReport**

In `frontend/src/app/components/defense/DefenseReport.tsx`, replace the per-question title block (lines ~110-114) with one that distinguishes follow-ups:

```tsx
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="min-w-0">
                {q.isFollowUp && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-100 rounded-full px-2 py-0.5 mb-1">
                    ↳ Câu hỏi đào sâu{typeof q.parentIndex === 'number' ? ` (từ câu ${q.parentIndex + 1})` : ''}
                  </span>
                )}
                <h3 className="font-semibold text-gray-900">Câu {i + 1}: {q.question}</h3>
              </div>
              {q.gradingStatus === 'done' && (
                <span className={`text-xl font-bold shrink-0 ${scoreColor(q.aiScore)}`}>{q.aiScore}/10</span>
              )}
            </div>
```

Optionally indent follow-up cards: change the card `className` (line ~108) to add a conditional left margin/border:

```tsx
            className={`bg-white rounded-2xl border shadow-sm p-6 ${q.isFollowUp ? 'border-purple-100 sm:ml-6 border-l-4 border-l-purple-300' : 'border-gray-100'}`}
```

- [ ] **Step 4: Verify it compiles + builds**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors.
Run: `cd frontend && npx vite build`
Expected: build succeeds.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/defense/MockDefensePage.tsx frontend/src/app/components/defense/DefenseReport.tsx
git commit -m "feat(defense): wire maxTurns + render follow-up turns in report

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 12: Full verification + index refresh

**Files:** none (verification only)

- [ ] **Step 1: Backend build + unit tests**

Run: `cd backend && npx tsc --noEmit && npm run test:unit`
Expected: tsc clean; all unit tests PASS (including `qaSession.model`, `defenseFlow`, `followUp.schema`, `defense.validator`).

- [ ] **Step 2: Frontend typecheck + build**

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: both succeed.

- [ ] **Step 3: Manual end-to-end smoke (requires running stack)**

Follow memory `running-app-locally`. Use test accounts (memory `test-accounts`). Then:
1. Start a mock defense on a text-bearing document. Confirm only **one** question appears first.
2. Give a deliberately weak/short answer to a root → expect an `evaluating` spinner, then a **follow-up** (purple persona continuity, probes the weak point).
3. Give a strong, on-point answer to the next root → expect **no** follow-up, advance to the next root.
4. Continue to the end → confirm the session stops at ≤ 6 turns and the report shows the full chain with "↳ Câu hỏi đào sâu" badges and per-turn scores.
5. Open an **existing pre-change** 3-question session's report (if available) → confirm it still renders flat and correctly (backward compat).

- [ ] **Step 4: Detect changes (CLAUDE.md gate)**

Run: `gitnexus_detect_changes({ scope: "all", repo: "Student Project Defense Website" })`
Expected: changed symbols limited to the defense flow (QASession, defense.controller, defenseFlow, ai.service additions, ai.schemas additions, defense.validator, qa.routes) + the 4 frontend files. No unexpected scope. Report the summary.

- [ ] **Step 5: Refresh the GitNexus index**

Check `.gitnexus/meta.json` `stats.embeddings`. If `> 0`: run `npx gitnexus analyze --embeddings`. Else: run `npx gitnexus analyze`.
Expected: index reports fresh; `startDefense`/`submitDefenseAnswer`/`nextDefenseTurn` now resolve.

- [ ] **Step 6: Finalize the branch**

Use the `superpowers:finishing-a-development-branch` skill to choose merge / PR / cleanup for `feat/full-presentation-defense-flow`.

---

## Self-Review (spec coverage)

- Multi-turn Q&A (sustains conversation from state) → Tasks 2, 8 (`decideNextTurn` + `/next`). ✓
- Follow-up engine (probes weakness) → Tasks 2, 3, 4 (`buildFollowUpPrompt`, schemas, `generateFollowUpQuestion`). ✓
- Deep reasoning (analyze answer → weakness → ask; configurable max) → `extractWeakCriteria` + `aiScore<7` gate + `maxTurns` (Tasks 1, 2, 8). ✓
- `generateFollowUpQuestion` grounded + rubric → Task 4 (`verifyQuote`, category enum, language rule). ✓
- `/next` endpoint, stops at max/flow end → Task 8. ✓
- QASession multi-turn storage, backward compatible → Task 1 (optional fields, `rootQueue`). ✓
- Credit reserve/refund, no double-spend, `/next` free → Tasks 6, 8 (no credit calls in `/next`). ✓
- Deterministic grading + vi/en preserved → `evaluateSpokenAnswer` untouched; score-gate + language rule. ✓
- Frontend: ask→listen→next loop, no full prefetch → Task 10. ✓
- Report renders full multi-turn chain → Task 11. ✓
- Backward compat (old 3-question sessions) → Tasks 1, 11 + Task 12 Step 3.5. ✓
- Verify: backend build/typecheck; FE `tsc --noEmit` + `vite build`; `gitnexus_detect_changes` → Task 12. ✓
