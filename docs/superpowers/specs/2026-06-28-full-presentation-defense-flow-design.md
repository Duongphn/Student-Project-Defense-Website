# Full Presentation Defense Flow — Design Spec

**Date:** 2026-06-28
**Status:** Approved (brainstorming) → ready for implementation plan
**Scope:** Convert Mock Defense from 3 fixed questions to a multi-turn conversation with conditional, deep-reasoning follow-up questions. Backend + frontend. Core architectural change.

---

## 1. Goal

Today the mock defense generates exactly 3 questions upfront (`DEFENSE_QUESTION_COUNT = 3`) and the frontend iterates a fixed array. We replace this with a **multi-turn conversation**:

1. **Multi-turn Q&A** — the AI sustains a conversation, deciding the next turn from session state rather than pre-generating everything.
2. **Follow-up engine** — after each answer, if the answer is weak/unclear, the AI generates one deeper question probing that specific weakness.
3. **Deep reasoning flow** — grading produces weakness signals; the follow-up engine consumes them to probe; the session is capped at a configurable max number of turns.

Backward compatibility is a hard requirement: existing 3-question sessions must still load, grade, and render in the report unchanged.

---

## 2. Locked decisions

| Decision | Choice | Rationale |
|---|---|---|
| **Flow shape** | Root + conditional follow-up. 3 roots, ≤1 follow-up per root, **max 6 turns**. | Balances document coverage (roots) with depth (follow-ups). |
| **Root generation** | **Hybrid** — 3 roots generated upfront at `start` via existing `generateQuestions`; only follow-ups are dynamic. | Keeps quote-verify, dedup, asker-balance, weak-area coverage for roots. Lowest risk. |
| **Storage (A1)** | Reuse `questions[]` as an ordered, **append-only** transcript. Un-served roots buffer in `rootQueue`. | Index immutability preserves atomic grading-claim-by-index and client recording map. |
| **Follow-up trigger (B1)** | Deterministic gate: `aiScore < 7` → attempt follow-up. | Honors "deterministic grading"; no extra AI call to *decide*. |
| **Grading timing (C1)** | **Inline** — frontend awaits `/answer` (grading) before calling `/next`. | Follow-up reasoning needs the transcript + weakness; delay is unavoidable for follow-up turns. |
| **Credit** | Flat — `START_DEFENSE` stays **5**, covers the whole session. `/next` never charges. | Predictable UX, no mid-session "out of credit". |
| **`maxTurns`** | Stored on session (default **6**), not a hard constant. | Future setup-screen configurability without migration. |
| **Follow-up persona** | Inherits parent question's `asker`. | Voice/persona continuity; correct TTS role. |

---

## 3. Data model changes (`backend/src/models/QASession.ts`)

All additions are optional so existing documents remain valid.

### Question subschema — add fields
```ts
isFollowUp?: boolean;   // default false; true for generated follow-up turns
parentIndex?: number;   // index (in questions[]) of the root this follow-up probes
```

### Session schema — add fields
```ts
rootQueue: IQuestion[];        // roots generated upfront but NOT yet served (hidden from client)
maxTurns?: number;             // default 6
conversationComplete?: boolean; // true once /next finalizes the session
```

### Invariants
- `questions[]` is the **chronological conversation in flow order**; array index = presentation order.
- `start` appends **only Root 1** to `questions[]`; Roots 2–3 wait in `rootQueue`.
- New turns (next root or follow-up) are **always appended at the end** — never inserted mid-array. Indices are immutable once assigned.
- `totalQuestions` is updated to `questions.length` on every append (so an abandoned session still reports a sane "x / total").
- Old sessions: no `isFollowUp`/`parentIndex`/`rootQueue` → treated as a completed flat list. They never enter `/next`.

---

## 4. Backend AI service (`backend/src/services/ai.service.ts`)

### New method (do NOT modify `generateQuestions` — it is shared with typed-QA)
```ts
static async generateFollowUpQuestion(
  history: { question: string; asker?: string; transcript?: string }[],
  lastAnswerTranscript: string,
  gradingSignals: { weakCriteria: { name: string; score: number }[]; aiFeedback: string },
  document: any | null,
  subjectContext?: SubjectContext,
  language: 'vi' | 'en',
): Promise<{ quote: string; quoteVerified: boolean; question: string; difficulty: 'easy'|'medium'|'hard'; category: string }>
```

Behavior:
- Prompt built from: conversation history (Q + transcripts), the last transcript, and the weakness signals (lowest-scoring criteria + `aiFeedback`) → AI probes the specific weak/unclear point.
- **Keeps existing constraints:** verbatim `quote` (≥ 8 words) from the document, run through `verifyQuote`; rubric `category` from `QA_CATEGORIES.class_presentation`; vi/en language rule identical to `generateQuestions`.
- `asker` is **not** chosen here — the controller assigns the parent's `asker` for continuity.
- Uses `QUESTION_MODEL` + `GEN_TUNING.questions`, wrapped in `withRetry` / `genContent` like the rest of the service.

### New schemas (`backend/src/services/ai.schemas.ts`)
- `followUpQuestionSchema` (Gemini `Type.OBJECT`): `{ quote, question, difficulty, category }` (single object, not array).
- `zFollowUpQuestion` (zod) for post-parse validation.

---

## 5. Backend endpoints (`backend/src/controllers/defense.controller.ts`, `qa.routes.ts`)

### `startDefense` (edit)
- Generate 3 roots as today.
- Put **Root 1** in `questions[]` (status `pending`), Roots 2–3 in `rootQueue`.
- Set `maxTurns = 6`, `totalQuestions = 1`, `conversationComplete = false`.
- Response unchanged in shape (session object); client sees only Root 1 in `questions[]`.
- Credit reserve/refund pattern unchanged.

### `submitDefenseAnswer` (edit)
- Keep: atomic grading-claim by index, synchronous grading, running-stat updates (`averageScore`, `answeredCount`, `excellentCount`).
- **Remove** the Activity-finalize block (`graded.length === totalQuestions`) — it would misfire on a dynamic-length session. Finalization moves to `/next`.
- Response unchanged: `{ questionIndex, grading }`. Frontend now **awaits** it.

### `POST /qa/defense/:id/next` (new — `nextDefenseTurn`)
Server decides the next turn from session state:
1. **Idempotency guard:** if the last turn in `questions[]` is still ungraded (`pending`/`grading`), return that question instead of generating (handles double-calls / retries).
2. **Follow-up?** if the last turn satisfies ALL of: `isFollowUp === false`, no existing follow-up child, `gradingStatus === 'done'`, `aiScore < 7`, `questions.length < maxTurns`:
   - Call `generateFollowUpQuestion(...)`; on success append it (`isFollowUp: true`, `parentIndex`, `asker` = parent's, `gradingStatus: 'pending'`), bump `totalQuestions`, return it.
   - On engine error → log, **fall through** to next root (graceful; never breaks the session, no charge).
3. **Else** pop next root from `rootQueue` → append (`gradingStatus: 'pending'`), bump `totalQuestions`, return it.
4. **Else** (`rootQueue` empty, no follow-up): set `conversationComplete = true`, recompute final stats, write the `Activity` log (`totalQuestions = questions.length`), return `{ done: true }`.

Response: `{ success: true, data: { done: boolean, question?: {...}, questionIndex?: number, totalAsked: number } }`.

Atomicity: append guarded so two concurrent `/next` calls cannot append two turns (e.g. conditional `findOneAndUpdate` on expected `questions.length`, or a short-lived `nextClaimedAt` lease). Detail finalized in the plan.

### Routes & validator
- `qa.routes.ts`: add `router.post('/defense/:id/next', aiLimiter, defenseController.nextDefenseTurn)`.
- `defense.validator.ts`: `defenseAnswerSchema.questionIndex` change `.max(2)` → sane cap (e.g. `.max(19)` or `maxTurns-1`); currently hardcoded to 3 questions.

### TTS — unchanged
`resolveTtsRequest` already reads `session.questions[questionIndex]` from the live document, so any appended index resolves. Cache key `defenseId:questionIndex` still valid.

---

## 6. Frontend

### `services/api.ts`
- Add `defenseAPI.next(id: string)` → `POST /qa/defense/${id}/next`.

### `MockDefensePage.tsx`
- `handleStarted`: session now returns only Root 1 in `questions` — pass it as the initial single-element list.

### `DefenseRoom.tsx` (rewrite of the iteration logic)
- State `questions` is **dynamic**, seeded with the initial root(s) from `start`.
- New stage `'evaluating'` (between `answering` and the next `asking`) showing the thinking avatar + "Đang phân tích câu trả lời…".
- `finishAnswer` flow becomes sequential:
  1. Stop recorder, store blob.
  2. **await** `defenseAPI.submitAudio` (grading inline; retry once on failure).
  3. Set stage `'evaluating'`.
  4. **await** `defenseAPI.next(defenseId)`:
     - `done` → `setStage('finishing')` → `onFinished(recordings)`.
     - else → append `question` to `questions`, advance `currentIndex`, `setStage('asking')`.
- **TTS:** drop "prefetch next from a known array". Speak the current turn when it arrives (follow-ups can't be prefetched). `speakQuestion` already loads on demand.
- **Progress dots:** grow dynamically; show "tối đa {maxTurns}" as the soft upper bound (total unknown upfront). Follow-up dots styled distinctly.

### `DefenseReport.tsx`
- Renders `report.questions[]` in order as today.
- Follow-up turns (`isFollowUp`) get an indented "↳ Câu hỏi đào sâu" badge linking to the parent. Old sessions (no flag) render flat, unchanged.

---

## 7. Backward compatibility checklist

- Old session docs: `questions[]` = roots in order, no new fields → report renders flat, grading by index works, never enters `/next`. ✓
- New optional schema fields default `undefined` (Mongoose keeps doc valid). ✓
- `generateQuestions` signature untouched → typed-QA path unaffected. ✓
- Credit cost unchanged → `PricingPage` copy stays accurate. ✓

---

## 8. Constraints honored

- **Deterministic grading & vi/en logic** preserved (`evaluateSpokenAnswer` untouched; follow-up gate is score-based).
- **Grounded-in-document + rubric** enforced in `generateFollowUpQuestion` (verbatim quote + `verifyQuote` + category enum + language rule).
- **Credit reserve/refund** pattern unchanged; no double-spend (`/next` never charges).
- **No signature change** to the shared `generateQuestions`.

---

## 9. Verification plan

- Backend: `npm run build` / typecheck (tsc).
- Frontend: `tsc --noEmit` + `vite build`.
- `gitnexus_detect_changes()` before finishing to confirm only expected symbols/flows changed.
- Manual smoke: start a session, give a deliberately weak answer (expect a follow-up), give a strong answer (expect skip to next root), confirm the report shows the full multi-turn chain and an old 3-question session still renders.

---

## 10. Out of scope (YAGNI)

- User-configurable root count / follow-up depth at setup (model supports it via `maxTurns`, UI deferred).
- Multi-level follow-up chains (follow-up of a follow-up).
- Per-follow-up credit metering.
- Persisting answer audio server-side (still client-only per existing spec).
