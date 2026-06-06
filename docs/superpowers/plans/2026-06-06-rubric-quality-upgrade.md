# Rubric Quality Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the AI evaluation's terse string rubrics with a typed "rubric-as-data" layer that anchors scores to descriptors, forces evidence-cited reasoning, computes all aggregation deterministically in code, and adds classmate/lecturer asker labels to class-presentation Q&A.

**Architecture:** A new `rubrics.config.ts` is the single source of truth: typed rubrics (sections → criteria → band anchors) per presentation mode plus a Q&A-answer rubric. Pure functions render the rubric into prompts and aggregate per-criterion AI scores into section/overall scores. `ai.service.ts` and `ai.schemas.ts` are rewired so the model only returns atomic per-criterion scores + evidence; code does all arithmetic and back-fills display fields. Frontend stays backward-compatible (added fields only).

**Tech Stack:** TypeScript, `@google/genai` (Gemini 2.5 Flash), `zod` for output validation, plain `ts-node` + `assert` test scripts (no test runner), React frontend.

---

## File Structure

- **Create** `backend/src/config/rubrics.config.ts` — rubric types, rubric data for 3 modes, Q&A-answer rubric, `getRubric`, `renderRubricForPrompt`, `aggregateScores`, `scoreToLevel`.
- **Create** `backend/tests/rubrics.config.test.ts` — integrity tests for rubric data + renderer.
- **Create** `backend/tests/aggregateScores.test.ts` — deterministic aggregation tests.
- **Modify** `backend/src/services/ai.schemas.ts` — criterion schema (key/evidence/reasoning/score), structured strengths, `selfCheck`, `asker`, zod schemas.
- **Modify** `backend/src/services/ai.service.ts` — use renderer + aggregator + deterministic post-processing for analysis, grading, question generation.
- **Modify** `backend/src/config/subjects.config.ts` — no structural change; renderer consumes existing `SubjectContext`.
- **Modify** `backend/package.json` — add test scripts.
- **Modify** `frontend/src/app/components/QASimulatorPage.tsx` — thread per-question `asker` through `Question` + `mapQuestions` + render.
- **Modify** `frontend/src/app/components/AIAnalysisPage.tsx` — consume the new structured output: feedback items as `{point, evidence}`, surface criterion `reasoning`.

**Structure contract (UPDATED — frontend follows new structure):** The backend emits the new shape directly. Sections keep keys `report`/`content`/`performance` (+ `qa` for `qaScore`) so the three FE cards and per-mode `analysisModeCopy.tabs/weights` still line up; only the criteria + section display names vary per mode. Feedback lists (`strengths`/`improvements`/`suggestions`) become `Array<{ point: string; evidence?: string }>`, and `criteria[]` gains `evidence`/`reasoning`. The FE is updated to read these; a small normalizer keeps OLD saved analyses (where these were `string[]`) rendering safely.

---

## Task 1: Rubric types + thesis_defense rubric data + integrity test

**Files:**
- Create: `backend/src/config/rubrics.config.ts`
- Create: `backend/tests/rubrics.config.test.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: Create `rubrics.config.ts` with types and the thesis_defense rubric**

```ts
// backend/src/config/rubrics.config.ts
// NGUỒN SỰ THẬT cho rubric chấm điểm. AI chỉ chấm criterion 0-10 + dẫn chứng;
// code tự tính section/overall qua aggregateScores().
import { PresentationMode } from './../services/ai.schemas';

export type BandAnchor = { score: 0 | 3 | 5 | 7 | 9; descriptor: string };

export type RubricCriterion = {
  key: string;          // id ổn định, dùng cho weak-area mapping + validate output
  name: string;         // hiển thị tiếng Việt
  weight: number;       // trọng số TRONG section (các criterion/section cộng = 100)
  anchors: BandAnchor[];
  evidenceHint: string; // AI nên tìm gì trong tài liệu để chấm tiêu chí này
};

// Mọi mode dùng đúng 4 key này để FE (report/content/performance cards) + qaScore
// giữ tương thích. Tên hiển thị (name) và criteria thay đổi theo mode, key thì KHÔNG.
export type SectionKey = 'report' | 'content' | 'performance' | 'qa';

export type RubricSection = {
  key: SectionKey;
  name: string;
  weight: number;          // trọng số trong overall (các section cộng = 100)
  videoDependent?: boolean;// true → skip khi không có video
  criteria: RubricCriterion[];
};

export type Rubric = { mode: PresentationMode; sections: RubricSection[] };

const A = (
  d3: string, d5: string, d7: string, d9: string,
): BandAnchor[] => [
  { score: 3, descriptor: d3 },
  { score: 5, descriptor: d5 },
  { score: 7, descriptor: d7 },
  { score: 9, descriptor: d9 },
];

const thesisDefense: Rubric = {
  mode: 'thesis_defense',
  sections: [
    {
      key: 'report', name: 'Chất lượng báo cáo', weight: 40,
      criteria: [
        {
          key: 'problem', name: 'Vấn đề nghiên cứu', weight: 18,
          evidenceHint: 'Bối cảnh, khoảng trống nghiên cứu, mục tiêu, câu hỏi nghiên cứu.',
          anchors: A(
            'Vấn đề mơ hồ, không nêu rõ mục tiêu hay lý do nghiên cứu.',
            'Có nêu vấn đề nhưng thiếu bối cảnh hoặc khoảng trống nghiên cứu chưa rõ.',
            'Vấn đề rõ ràng, có bối cảnh và mục tiêu cụ thể.',
            'Vấn đề sắc nét, gắn khoảng trống nghiên cứu thuyết phục, mục tiêu đo lường được.'),
        },
        {
          key: 'literature', name: 'Cơ sở lý thuyết', weight: 16,
          evidenceHint: 'Tổng quan tài liệu, trích dẫn, nền tảng lý thuyết liên quan.',
          anchors: A(
            'Hầu như không có cơ sở lý thuyết hoặc trích dẫn.',
            'Có vài tham chiếu nhưng rời rạc, chưa liên hệ với bài toán.',
            'Tổng quan đủ, có liên hệ lý thuyết với vấn đề nghiên cứu.',
            'Tổng quan sâu, phê phán, định vị rõ đóng góp so với công trình trước.'),
        },
        {
          key: 'methodology', name: 'Phương pháp nghiên cứu', weight: 22,
          evidenceHint: 'Cách chọn phương pháp, mẫu/dữ liệu, công cụ, quy trình, lý do chọn.',
          anchors: A(
            'Nêu phương pháp mơ hồ, không giải thích vì sao chọn, thiếu chi tiết thực nghiệm.',
            'Có mô tả phương pháp nhưng lý giải sơ sài, thiếu một số bước/tham số quan trọng.',
            'Phương pháp rõ ràng, có lý giải lựa chọn, đủ chi tiết để tái lập phần lớn.',
            'Phương pháp chặt chẽ, lý giải thuyết phục, đủ chi tiết tái lập, có cân nhắc phương án thay thế/giới hạn.'),
        },
        {
          key: 'results', name: 'Kết quả & phân tích', weight: 24,
          evidenceHint: 'Dữ liệu kết quả, bảng/biểu, phân tích, diễn giải, so sánh.',
          anchors: A(
            'Kết quả thiếu hoặc không phân tích, chỉ liệt kê.',
            'Có kết quả nhưng phân tích nông, thiếu diễn giải ý nghĩa.',
            'Kết quả đầy đủ, phân tích hợp lý, có diễn giải ý nghĩa.',
            'Kết quả phong phú, phân tích sâu, đối chiếu kỳ vọng/baseline, bàn luận giới hạn.'),
        },
        {
          key: 'writing', name: 'Cấu trúc & văn phong học thuật', weight: 20,
          evidenceHint: 'Bố cục, mạch lập luận, trích dẫn đúng chuẩn, ngôn ngữ học thuật.',
          anchors: A(
            'Bố cục lộn xộn, văn phong thiếu học thuật, trích dẫn cẩu thả.',
            'Bố cục cơ bản ổn nhưng vài chỗ thiếu mạch lạc hoặc trích dẫn chưa chuẩn.',
            'Bố cục rõ, lập luận mạch lạc, trích dẫn đúng chuẩn.',
            'Bố cục chặt, lập luận trôi chảy, văn phong học thuật chuẩn mực, trích dẫn nhất quán.'),
        },
      ],
    },
    {
      key: 'content', name: 'Nội dung trình bày', weight: 25,
      criteria: [
        {
          key: 'clarity', name: 'Độ rõ ràng', weight: 30,
          evidenceHint: 'Cách giải thích khái niệm, mức dễ hiểu của nội dung slide/script.',
          anchors: A(
            'Giải thích rối, người nghe khó nắm ý chính.',
            'Giải thích được phần chính nhưng vài chỗ còn mơ hồ.',
            'Giải thích rõ ràng, dễ theo dõi.',
            'Giải thích mạch lạc, dùng ví dụ/so sánh giúp hiểu nhanh.'),
        },
        {
          key: 'logic', name: 'Tính logic & lập luận', weight: 35,
          evidenceHint: 'Mạch lập luận, liên kết giữa các phần, sức mạnh dẫn chứng.',
          anchors: A(
            'Lập luận thiếu liên kết, kết luận không có cơ sở.',
            'Lập luận cơ bản nhưng vài bước nhảy thiếu dẫn chứng.',
            'Lập luận chặt, có dẫn chứng cho các khẳng định chính.',
            'Lập luận sắc bén, dẫn chứng mạnh, phản biện được điểm yếu của chính mình.'),
        },
        {
          key: 'depth', name: 'Chiều sâu chuyên môn', weight: 35,
          evidenceHint: 'Mức độ am hiểu, tư duy phản biện, xử lý đánh đổi.',
          anchors: A(
            'Hời hợt, chỉ nhắc khái niệm bề mặt.',
            'Có chiều sâu nhất định nhưng chưa chạm các đánh đổi quan trọng.',
            'Hiểu sâu, phân tích được đánh đổi và lựa chọn.',
            'Rất sâu, tư duy phản biện rõ, đặt vấn đề ở tầm rộng hơn.'),
        },
      ],
    },
    {
      key: 'performance', name: 'Phong cách trình bày', weight: 20, videoDependent: true,
      criteria: [
        {
          key: 'speech', name: 'Giọng nói & tốc độ', weight: 40,
          evidenceHint: 'Tốc độ nói (WPM), ngắt nghỉ, từ đệm, phát âm, biến đổi giọng (từ media evidence).',
          anchors: A(
            'Nói quá nhanh/chậm, nhiều từ đệm, khó nghe.',
            'Tốc độ tạm ổn nhưng còn từ đệm hoặc thiếu biến đổi giọng.',
            'Tốc độ hợp lý, phát âm rõ, ít từ đệm.',
            'Giọng truyền cảm, nhịp tốt, gần như không từ đệm, nhấn nhá hiệu quả.'),
        },
        {
          key: 'bodylanguage', name: 'Ngôn ngữ cơ thể & ánh mắt', weight: 35,
          evidenceHint: 'Giao tiếp mắt, cử chỉ, tư thế, sự hiện diện khuôn mặt (từ media evidence).',
          anchors: A(
            'Né tránh ánh mắt, tư thế cứng/khép, hầu như không cử chỉ.',
            'Có giao tiếp mắt và cử chỉ nhưng chưa ổn định.',
            'Giao tiếp mắt tốt, cử chỉ tự nhiên, tư thế vững.',
            'Hiện diện cuốn hút, ánh mắt bao quát, cử chỉ hỗ trợ thông điệp.'),
        },
        {
          key: 'confidence', name: 'Sự tự tin & tương tác', weight: 25,
          evidenceHint: 'Mức tự tin, năng lượng, khả năng giữ tương tác (từ media evidence).',
          anchors: A(
            'Lúng túng, thiếu năng lượng, mất tương tác.',
            'Tự tin vừa phải, năng lượng chưa đều.',
            'Tự tin, năng lượng ổn định, giữ được sự chú ý.',
            'Rất tự tin, năng lượng cao, tương tác chủ động với người nghe.'),
        },
      ],
    },
    {
      key: 'qa', name: 'Sẵn sàng phản biện', weight: 15,
      criteria: [
        {
          key: 'defensibility', name: 'Khả năng bảo vệ', weight: 60,
          evidenceHint: 'Tài liệu có đủ chiều sâu để trả lời câu hỏi phản biện về giả định, giới hạn, lựa chọn.',
          anchors: A(
            'Tài liệu nông, dễ bị bắt bí ở mọi hướng.',
            'Bảo vệ được nội dung cơ bản nhưng yếu ở giả định/giới hạn.',
            'Đủ chiều sâu để bảo vệ phần lớn câu hỏi phản biện.',
            'Lường trước phản biện, có sẵn lập luận cho giả định, giới hạn và lựa chọn.'),
        },
        {
          key: 'limitations', name: 'Nhận thức giới hạn', weight: 40,
          evidenceHint: 'Tài liệu có nêu giới hạn, rủi ro, hướng phát triển không.',
          anchors: A(
            'Không nêu giới hạn nào.',
            'Nhắc giới hạn chung chung.',
            'Nêu giới hạn cụ thể và hợp lý.',
            'Phân tích giới hạn sâu, gắn với hướng phát triển khả thi.'),
        },
      ],
    },
  ],
};

export const RUBRICS: Partial<Record<PresentationMode, Rubric>> = {
  thesis_defense: thesisDefense,
};

export function getRubric(mode: PresentationMode): Rubric {
  return RUBRICS[mode] || thesisDefense;
}

export function scoreToLevel(score0to10: number): 'Excellent' | 'Good' | 'Average' | 'Weak' {
  if (score0to10 >= 8.5) return 'Excellent';
  if (score0to10 >= 7) return 'Good';
  if (score0to10 >= 5) return 'Average';
  return 'Weak';
}
```

- [ ] **Step 2: Write the failing integrity test**

```ts
// backend/tests/rubrics.config.test.ts
import assert from 'assert';
import { getRubric, scoreToLevel, RUBRICS } from '../src/config/rubrics.config';

const modes = ['thesis_defense'] as const;

for (const mode of modes) {
  const rubric = getRubric(mode);

  // Section weights cộng = 100.
  const sectionTotal = rubric.sections.reduce((s, sec) => s + sec.weight, 0);
  assert.equal(sectionTotal, 100, `${mode}: section weights must sum to 100 (got ${sectionTotal})`);

  const seenSectionKeys = new Set<string>();
  for (const sec of rubric.sections) {
    assert.ok(!seenSectionKeys.has(sec.key), `${mode}: duplicate section key ${sec.key}`);
    seenSectionKeys.add(sec.key);

    // Criteria weights/section cộng = 100.
    const critTotal = sec.criteria.reduce((s, c) => s + c.weight, 0);
    assert.equal(critTotal, 100, `${mode}/${sec.key}: criteria weights must sum to 100 (got ${critTotal})`);

    const seenCritKeys = new Set<string>();
    for (const c of sec.criteria) {
      assert.ok(!seenCritKeys.has(c.key), `${mode}/${sec.key}: duplicate criterion key ${c.key}`);
      seenCritKeys.add(c.key);

      // Mọi criterion có anchors mốc 3/5/7/9.
      const scores = c.anchors.map((a) => a.score).sort((x, y) => x - y);
      assert.deepEqual(scores, [3, 5, 7, 9], `${mode}/${sec.key}/${c.key}: anchors must be 3,5,7,9`);
      assert.ok(c.anchors.every((a) => a.descriptor.trim().length > 0), `${mode}/${sec.key}/${c.key}: empty descriptor`);
      assert.ok(c.name.trim().length > 0 && c.evidenceHint.trim().length > 0);
    }
  }
}

// scoreToLevel ranh giới.
assert.equal(scoreToLevel(9), 'Excellent');
assert.equal(scoreToLevel(8.5), 'Excellent');
assert.equal(scoreToLevel(7), 'Good');
assert.equal(scoreToLevel(5), 'Average');
assert.equal(scoreToLevel(4.9), 'Weak');
assert.equal(scoreToLevel(0), 'Weak');

assert.ok(RUBRICS.thesis_defense, 'thesis_defense rubric must exist');

console.log('rubrics.config tests passed');
```

- [ ] **Step 3: Add the test script to package.json**

In `backend/package.json` `scripts`, add after `test:duration` line:

```json
    "test:rubrics": "ts-node tests/rubrics.config.test.ts",
```

- [ ] **Step 4: Run the test, verify it passes**

Run: `cd backend && npx ts-node tests/rubrics.config.test.ts`
Expected: prints `rubrics.config tests passed` (fix any weight-sum mismatch until green).

- [ ] **Step 5: Commit**

```bash
git add backend/src/config/rubrics.config.ts backend/tests/rubrics.config.test.ts backend/package.json
git commit -m "feat(rubric): add typed rubric data model + thesis_defense rubric"
```

---

## Task 2: class_presentation + competition rubrics + Q&A-answer rubric

**Files:**
- Modify: `backend/src/config/rubrics.config.ts`
- Modify: `backend/tests/rubrics.config.test.ts`

- [ ] **Step 1: Add the two remaining mode rubrics and the Q&A-answer rubric**

In `rubrics.config.ts`, before `export const RUBRICS`, add:

```ts
// LƯU Ý: mọi mode dùng đúng 4 section key report/content/performance/qa (FE-compatible).
// Tên hiển thị (name) đổi theo mode; weights khớp SECTION_WEIGHTS gốc.
const classPresentation: Rubric = {
  mode: 'class_presentation',
  sections: [
    {
      key: 'report', name: 'Nội dung', weight: 35,
      criteria: [
        { key: 'cp_accuracy', name: 'Độ chính xác', weight: 40,
          evidenceHint: 'Tính đúng đắn của thông tin, khái niệm, số liệu trong tài liệu.',
          anchors: A('Nhiều chỗ sai hoặc thiếu căn cứ.', 'Cơ bản đúng nhưng vài điểm chưa chắc chắn.',
            'Chính xác, có căn cứ rõ.', 'Chính xác cao, dẫn nguồn/ví dụ thuyết phục.') },
        { key: 'cp_depth', name: 'Chiều sâu & dẫn chứng', weight: 35,
          evidenceHint: 'Mức đào sâu chủ đề, ví dụ, bằng chứng minh hoạ.',
          anchors: A('Chỉ bề mặt, không ví dụ.', 'Có ví dụ nhưng chưa đủ sâu.',
            'Đào sâu hợp lý, ví dụ rõ.', 'Rất sâu, ví dụ phong phú và sát chủ đề.') },
        { key: 'cp_relevance', name: 'Bám yêu cầu đề bài', weight: 25,
          evidenceHint: 'Mức độ đáp ứng yêu cầu bài tập/chủ đề được giao.',
          anchors: A('Lệch yêu cầu đề bài.', 'Đáp ứng một phần yêu cầu.',
            'Bám sát yêu cầu.', 'Đáp ứng đầy đủ và vượt yêu cầu cơ bản.') },
      ],
    },
    {
      key: 'content', name: 'Cấu trúc & Slide', weight: 25,
      criteria: [
        { key: 'cp_flow', name: 'Mạch & bố cục', weight: 50,
          evidenceHint: 'Mở-thân-kết, chuyển ý, trình tự logic.',
          anchors: A('Bố cục lộn xộn, thiếu mở/kết.', 'Có bố cục nhưng chuyển ý vụng.',
            'Mở-thân-kết rõ, chuyển ý mượt.', 'Bố cục chặt, dẫn dắt cuốn hút.') },
        { key: 'cp_design', name: 'Thiết kế slide & trực quan', weight: 50,
          evidenceHint: 'Bố cục, lượng chữ, biểu đồ/minh hoạ (suy từ cấu trúc slide).',
          anchors: A('Slide dày chữ, rối, không minh hoạ.', 'Tạm ổn nhưng nhiều chữ/ít minh hoạ.',
            'Sạch, dễ đọc, có minh hoạ hỗ trợ.', 'Trực quan ấn tượng, minh hoạ đắt giá.') },
      ],
    },
    {
      key: 'performance', name: 'Phong cách trình bày', weight: 20, videoDependent: true,
      criteria: [
        { key: 'cp_clarity', name: 'Rõ ràng & tự tin', weight: 60,
          evidenceHint: 'Độ rõ giọng nói, tự tin, ít từ đệm (từ media evidence).',
          anchors: A('Khó nghe, thiếu tự tin.', 'Tạm rõ nhưng chưa tự tin.',
            'Rõ ràng, tự tin.', 'Rõ, cuốn hút, làm chủ sân khấu.') },
        { key: 'cp_interaction', name: 'Tương tác', weight: 40,
          evidenceHint: 'Giao tiếp mắt, tương tác với lớp (từ media evidence).',
          anchors: A('Không tương tác.', 'Tương tác hạn chế.',
            'Tương tác tốt với người nghe.', 'Tương tác chủ động, lôi cuốn lớp.') },
      ],
    },
    {
      key: 'qa', name: 'Hỏi đáp & phản biện', weight: 20,
      criteria: [
        { key: 'cp_defensibility', name: 'Khả năng bảo vệ', weight: 60,
          evidenceHint: 'Tài liệu đủ sâu để trả lời câu hỏi của giảng viên/lớp về lựa chọn, ví dụ, nguồn dữ liệu.',
          anchors: A('Nông, dễ bị hỏi khó.', 'Bảo vệ được phần cơ bản.',
            'Đủ sâu để bảo vệ phần lớn câu hỏi.', 'Lường trước câu hỏi, lập luận sẵn sàng.') },
        { key: 'cp_examples', name: 'Liên hệ & ví dụ thực tế', weight: 40,
          evidenceHint: 'Có ví dụ/liên hệ thực tế để minh hoạ khi bị hỏi không.',
          anchors: A('Không có liên hệ thực tế.', 'Liên hệ mờ nhạt.',
            'Có liên hệ thực tế rõ.', 'Liên hệ phong phú, thuyết phục.') },
      ],
    },
  ],
};

const competition: Rubric = {
  mode: 'competition',
  sections: [
    {
      key: 'report', name: 'Ý tưởng & giải pháp', weight: 30,
      criteria: [
        { key: 'co_creativity', name: 'Sáng tạo', weight: 35,
          evidenceHint: 'Tính mới, khác biệt của ý tưởng.',
          anchors: A('Ý tưởng cũ, không khác biệt.', 'Có điểm mới nhỏ.',
            'Sáng tạo rõ rệt.', 'Đột phá, khác biệt mạnh so với hiện có.') },
        { key: 'co_feasibility', name: 'Khả thi', weight: 35,
          evidenceHint: 'Tính khả thi kỹ thuật/nguồn lực để triển khai.',
          anchors: A('Phi thực tế.', 'Khả thi nhưng nhiều rủi ro chưa xử lý.',
            'Khả thi, có kế hoạch hợp lý.', 'Rất khả thi, đã chứng minh bằng demo/dữ liệu.') },
        { key: 'co_impact', name: 'Tác động', weight: 30,
          evidenceHint: 'Quy mô vấn đề giải quyết, giá trị mang lại.',
          anchors: A('Tác động không rõ.', 'Tác động nhỏ/cục bộ.',
            'Tác động rõ và đo được.', 'Tác động lớn, có tiềm năng mở rộng.') },
      ],
    },
    {
      key: 'content', name: 'Thuyết phục & Demo', weight: 25,
      criteria: [
        { key: 'co_storytelling', name: 'Kể chuyện & hook', weight: 35,
          evidenceHint: 'Mở đầu cuốn hút, mạch kể, điểm nhấn.',
          anchors: A('Nhạt, không hook.', 'Có mạch nhưng thiếu điểm nhấn.',
            'Kể cuốn, hook rõ.', 'Rất cuốn, hook mạnh, để lại ấn tượng.') },
        { key: 'co_differentiation', name: 'Khác biệt & CTA', weight: 30,
          evidenceHint: 'Định vị khác đối thủ, lời kêu gọi hành động.',
          anchors: A('Không nêu khác biệt/CTA.', 'Có nhưng mờ nhạt.',
            'Khác biệt rõ, CTA cụ thể.', 'Khác biệt sắc, CTA thuyết phục.') },
        { key: 'co_demo', name: 'Bằng chứng demo/prototype', weight: 35,
          evidenceHint: 'Có demo/prototype/số liệu chứng minh không.',
          anchors: A('Không có bằng chứng.', 'Nhắc tới nhưng không cụ thể.',
            'Có demo/số liệu cụ thể.', 'Demo mạnh, số liệu thuyết phục.') },
      ],
    },
    {
      key: 'performance', name: 'Trình bày & năng lượng', weight: 20, videoDependent: true,
      criteria: [
        { key: 'co_energy', name: 'Năng lượng & tự tin', weight: 60,
          evidenceHint: 'Năng lượng, tự tin khi pitch (từ media evidence).',
          anchors: A('Thiếu năng lượng.', 'Năng lượng chưa đều.',
            'Tự tin, năng lượng tốt.', 'Bùng nổ, cuốn hút ban giám khảo.') },
        { key: 'co_visualimpact', name: 'Ấn tượng thị giác', weight: 40,
          evidenceHint: 'Sức hút thị giác của slide/pitch.',
          anchors: A('Rối, kém ấn tượng.', 'Tạm ổn.',
            'Ấn tượng, chuyên nghiệp.', 'Rất ấn tượng, đẳng cấp.') },
      ],
    },
    {
      key: 'qa', name: 'Phản biện', weight: 25,
      criteria: [
        { key: 'co_objection', name: 'Xử lý phản biện', weight: 60,
          evidenceHint: 'Khả năng trả lời câu hỏi về khả thi, đối thủ, rủi ro (suy từ chiều sâu tài liệu).',
          anchors: A('Dễ bị bắt bí.', 'Trả lời được phần cơ bản.',
            'Xử lý tốt phần lớn phản biện.', 'Lường trước và phản biện sắc bén.') },
        { key: 'co_risk', name: 'Nhận thức rủi ro & đối thủ', weight: 40,
          evidenceHint: 'Tài liệu có phân tích rủi ro, đối thủ, hướng phát triển không.',
          anchors: A('Không nhắc rủi ro/đối thủ.', 'Nhắc chung chung.',
            'Phân tích rủi ro/đối thủ cụ thể.', 'Phân tích sâu, có phương án ứng phó.') },
      ],
    },
  ],
};

// Q&A-answer rubric: chấm câu trả lời của sinh viên (4 tiêu chí, thang 0-10).
export type QaAnswerCriterion = { key: string; label: string; sublabel: string; weight: number; anchors: BandAnchor[] };

export const QA_ANSWER_RUBRIC: QaAnswerCriterion[] = [
  { key: 'relevance', label: 'Độ liên quan', sublabel: 'Đúng trọng tâm câu hỏi', weight: 25,
    anchors: A('Lạc đề.', 'Liên quan một phần.', 'Đúng trọng tâm.', 'Trúng đích, không thừa.') },
  { key: 'depth', label: 'Chiều sâu', sublabel: 'Phân tích chi tiết, có dẫn chứng', weight: 30,
    anchors: A('Trả lời hời hợt.', 'Có phân tích nhưng nông.', 'Phân tích sâu, có dẫn chứng.', 'Rất sâu, lập luận chặt.') },
  { key: 'clarity', label: 'Rõ ràng', sublabel: 'Trình bày mạch lạc, dễ hiểu', weight: 20,
    anchors: A('Khó hiểu, lộn xộn.', 'Tạm rõ.', 'Mạch lạc, dễ theo.', 'Rất rõ, súc tích.') },
  { key: 'evidence', label: 'Dẫn chứng', sublabel: 'Bám tài liệu và ví dụ cụ thể', weight: 25,
    anchors: A('Không dẫn chứng.', 'Dẫn chứng yếu.', 'Bám tài liệu, có ví dụ.', 'Dẫn chứng mạnh, sát tài liệu.') },
];
```

Then update `RUBRICS`:

```ts
export const RUBRICS: Partial<Record<PresentationMode, Rubric>> = {
  thesis_defense: thesisDefense,
  class_presentation: classPresentation,
  competition,
};
```

- [ ] **Step 2: Extend the integrity test to all 3 modes + the Q&A rubric**

In `rubrics.config.test.ts`, change the modes line and add Q&A checks:

```ts
const modes = ['thesis_defense', 'class_presentation', 'competition'] as const;
```

Add the import and a block at the end (before the final `console.log`):

```ts
import { QA_ANSWER_RUBRIC } from '../src/config/rubrics.config';

const qaTotal = QA_ANSWER_RUBRIC.reduce((s, c) => s + c.weight, 0);
assert.equal(qaTotal, 100, `QA_ANSWER_RUBRIC weights must sum to 100 (got ${qaTotal})`);
assert.deepEqual(QA_ANSWER_RUBRIC.map((c) => c.key), ['relevance', 'depth', 'clarity', 'evidence']);
for (const c of QA_ANSWER_RUBRIC) {
  assert.deepEqual(c.anchors.map((a) => a.score).sort((x, y) => x - y), [3, 5, 7, 9]);
}
```

> Merge the `QA_ANSWER_RUBRIC` import into the existing import line from `../src/config/rubrics.config` rather than adding a duplicate import statement.

- [ ] **Step 3: Run the test, verify it passes**

Run: `cd backend && npx ts-node tests/rubrics.config.test.ts`
Expected: `rubrics.config tests passed`. Fix any weight-sum ≠ 100 until green.

- [ ] **Step 4: Commit**

```bash
git add backend/src/config/rubrics.config.ts backend/tests/rubrics.config.test.ts
git commit -m "feat(rubric): add class_presentation, competition + Q&A-answer rubrics"
```

---

## Task 3: Deterministic aggregation (`aggregateScores`)

**Files:**
- Modify: `backend/src/config/rubrics.config.ts`
- Create: `backend/tests/aggregateScores.test.ts`
- Modify: `backend/package.json`

- [ ] **Step 1: Add `aggregateScores` + helpers to `rubrics.config.ts`**

Append to `rubrics.config.ts`:

```ts
function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export type CriterionScoreInput = { key: string; score: number }; // score 0-10

export type AggregatedSection = {
  key: SectionKey;
  name: string;
  score: number | null;  // 0-100, null nếu skipped
  skipped: boolean;
  weight: number;
};

export type AggregateResult = {
  overallScore: number;            // 0-10, 1 decimal
  sections: AggregatedSection[];
  qaScore: number;                 // 0-100, từ section 'qa' nếu có, else 0
};

/**
 * Tính xác định: per-criterion 0-10 → section 0-100 → overall 0-10.
 * - scoresByKey: map criterion.key → score 0-10 (thiếu key nào coi như 0).
 * - noVideo: skip mọi section videoDependent, tái phân bổ trọng số cho phần còn lại.
 */
export function aggregateScores(
  rubric: Rubric,
  scoresByKey: Record<string, number>,
  opts: { noVideo: boolean },
): AggregateResult {
  const sections: AggregatedSection[] = rubric.sections.map((sec) => {
    const skipped = !!sec.videoDependent && opts.noVideo;
    if (skipped) {
      return { key: sec.key, name: sec.name, score: null, skipped: true, weight: sec.weight };
    }
    const critWeightTotal = sec.criteria.reduce((s, c) => s + c.weight, 0) || 1;
    // criterion 0-10 → *10 thành 0-100, weighted theo criterion.weight.
    const weighted = sec.criteria.reduce((sum, c) => {
      const raw = clamp(Number(scoresByKey[c.key]) || 0, 0, 10);
      return sum + raw * 10 * c.weight;
    }, 0);
    const sectionScore = Math.round(clamp(weighted / critWeightTotal, 0, 100));
    return { key: sec.key, name: sec.name, score: sectionScore, skipped: false, weight: sec.weight };
  });

  const usable = sections.filter((s) => !s.skipped && s.score !== null);
  const totalWeight = usable.reduce((s, x) => s + x.weight, 0);
  const overallScore = totalWeight === 0
    ? 0
    : Math.round(
        clamp(usable.reduce((s, x) => s + ((x.score as number) / 10) * x.weight, 0) / totalWeight, 0, 10) * 10,
      ) / 10;

  const qaSection = sections.find((s) => s.key === 'qa');
  const qaScore = qaSection && qaSection.score !== null ? qaSection.score : 0;

  return { overallScore, sections, qaScore };
}
```

- [ ] **Step 2: Write the failing aggregation test**

```ts
// backend/tests/aggregateScores.test.ts
import assert from 'assert';
import { getRubric, aggregateScores } from '../src/config/rubrics.config';

const rubric = getRubric('thesis_defense');

// Tất cả criterion = 7/10 → mọi section = 70/100 → overall = 7.0.
const allSeven: Record<string, number> = {};
for (const sec of rubric.sections) for (const c of sec.criteria) allSeven[c.key] = 7;

const full = aggregateScores(rubric, allSeven, { noVideo: false });
assert.equal(full.sections.find((s) => s.key === 'report')!.score, 70);
assert.equal(full.overallScore, 7.0);
assert.equal(full.sections.find((s) => s.key === 'performance')!.skipped, false);
assert.equal(full.qaScore, 70);

// noVideo → performance skipped, score null, trọng số tái phân bổ; overall vẫn 7.0 (đồng đều).
const noVid = aggregateScores(rubric, allSeven, { noVideo: true });
const perf = noVid.sections.find((s) => s.key === 'performance')!;
assert.equal(perf.skipped, true);
assert.equal(perf.score, null);
assert.equal(noVid.overallScore, 7.0);

// Thiếu key → coi như 0. Bỏ hết điểm report → report = 0.
const dropReport: Record<string, number> = { ...allSeven };
for (const c of rubric.sections.find((s) => s.key === 'report')!.criteria) delete dropReport[c.key];
const dropped = aggregateScores(rubric, dropReport, { noVideo: false });
assert.equal(dropped.sections.find((s) => s.key === 'report')!.score, 0);

// Clamp: điểm vượt 10 vẫn quy về 100.
const over: Record<string, number> = {};
for (const sec of rubric.sections) for (const c of sec.criteria) over[c.key] = 99;
const clamped = aggregateScores(rubric, over, { noVideo: false });
assert.equal(clamped.sections.find((s) => s.key === 'content')!.score, 100);
assert.equal(clamped.overallScore, 10);

console.log('aggregateScores tests passed');
```

- [ ] **Step 3: Add the test script to package.json**

In `backend/package.json` `scripts`, add:

```json
    "test:aggregate": "ts-node tests/aggregateScores.test.ts",
```

- [ ] **Step 4: Run the test, verify it passes**

Run: `cd backend && npx ts-node tests/aggregateScores.test.ts`
Expected: `aggregateScores tests passed`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/config/rubrics.config.ts backend/tests/aggregateScores.test.ts backend/package.json
git commit -m "feat(rubric): deterministic criteria→section→overall aggregation"
```

---

## Task 4: `renderRubricForPrompt` (with subject emphasis)

**Files:**
- Modify: `backend/src/config/rubrics.config.ts`
- Modify: `backend/tests/rubrics.config.test.ts`

- [ ] **Step 1: Add the renderer to `rubrics.config.ts`**

Add import at top of file:

```ts
import { SubjectContext } from './subjects.config';
```

Append:

```ts
/**
 * Sinh khối text rubric để chèn vào prompt: mỗi criterion + anchors + evidence hint.
 * Nếu có subjectCtx, chèn emphasis + focus keywords vào đầu khối.
 */
export function renderRubricForPrompt(mode: PresentationMode, subjectCtx?: SubjectContext): string {
  const rubric = getRubric(mode);
  const lines: string[] = [];

  lines.push('SCORING RUBRIC (score EACH criterion 0-10 against the closest descriptor):');
  for (const sec of rubric.sections) {
    const skipNote = sec.videoDependent
      ? ' [video-dependent: if no video evidence, still provide criteria notes but the section will be skipped by the system]'
      : '';
    lines.push(`\n## Section "${sec.key}" — ${sec.name} (overall weight ${sec.weight}%)${skipNote}`);
    for (const c of sec.criteria) {
      lines.push(`- key="${c.key}" — ${c.name} (intra-section weight ${c.weight}%)`);
      lines.push(`  Look for: ${c.evidenceHint}`);
      const anchorText = c.anchors.map((a) => `${a.score}=${a.descriptor}`).join('  ');
      lines.push(`  Anchors: ${anchorText}`);
    }
  }

  if (subjectCtx) {
    lines.unshift(
      `SUBJECT SPECIALIZATION (weigh these more heavily):\n` +
      `- Examiner persona: ${subjectCtx.examinerPersona}\n` +
      `- Focus topics: ${subjectCtx.focusKeywords.join(', ')}\n` +
      `- Rubric emphasis: ${subjectCtx.rubricEmphasis}\n`,
    );
  }

  return lines.join('\n');
}
```

- [ ] **Step 2: Add renderer assertions to the integrity test**

In `rubrics.config.test.ts`, merge `renderRubricForPrompt` into the existing rubrics.config import, then add before the final `console.log`:

```ts
import { getSubjectContext } from '../src/config/subjects.config';

const rendered = renderRubricForPrompt('thesis_defense');
assert.ok(rendered.includes('key="methodology"'), 'rendered rubric must list criterion keys');
assert.ok(rendered.includes('Phương pháp nghiên cứu'));
assert.ok(rendered.includes('9='), 'rendered rubric must include band anchors');

const withSubject = renderRubricForPrompt('thesis_defense', getSubjectContext('cntt', 'attt'));
assert.ok(withSubject.includes('SUBJECT SPECIALIZATION'));
assert.ok(withSubject.includes('mô hình đe dọa'), 'subject focus keywords must appear');
```

- [ ] **Step 3: Run the test, verify it passes**

Run: `cd backend && npx ts-node tests/rubrics.config.test.ts`
Expected: `rubrics.config tests passed`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/config/rubrics.config.ts backend/tests/rubrics.config.test.ts
git commit -m "feat(rubric): prompt renderer with subject emphasis"
```

---

## Task 5: Update `ai.schemas.ts` (evidence-cited criteria, structured feedback, asker, selfCheck)

**Files:**
- Modify: `backend/src/services/ai.schemas.ts`

- [ ] **Step 1: Replace `criterionSchema` and the analysis response schema sections**

In `ai.schemas.ts`, replace the existing `criterionSchema` (lines ~15-25) with:

```ts
const criterionSchema = {
  type: Type.OBJECT,
  required: ['key', 'evidence', 'reasoning', 'score'],
  properties: {
    key: { type: Type.STRING, description: 'Must match a rubric criterion key' },
    evidence: { type: Type.STRING, description: 'Concrete evidence from the document; if missing write "Tài liệu không đề cập".' },
    reasoning: { type: Type.STRING, description: 'Why this score, referencing the closest anchor descriptor.' },
    score: { type: Type.NUMBER, description: '0-10 integer' },
  },
};

const feedbackPointSchema = {
  type: Type.OBJECT,
  required: ['point'],
  properties: {
    point: { type: Type.STRING },
    evidence: { type: Type.STRING, description: 'Evidence/anchor in the document for this point' },
  },
};
```

In `analysisResponseSchema`, change `required` to drop `overallScore` and remove score fields from sections. Replace its `properties` so each section uses `criteria` + structured feedback, and drop top-level `overallScore`/section `score`:

```ts
export const analysisResponseSchema = {
  type: Type.OBJECT,
  required: ['report', 'content', 'performance'],
  properties: {
    report: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
        strengths: { type: Type.ARRAY, items: feedbackPointSchema },
        improvements: { type: Type.ARRAY, items: feedbackPointSchema },
        suggestions: { type: Type.ARRAY, items: feedbackPointSchema },
      },
    },
    content: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
        strengths: { type: Type.ARRAY, items: feedbackPointSchema },
        suggestions: { type: Type.ARRAY, items: feedbackPointSchema },
      },
    },
    performance: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
        metrics: {
          type: Type.OBJECT,
          properties: {
            speakingSpeed: { type: Type.STRING }, pauseRate: { type: Type.STRING },
            fillerWords: { type: Type.STRING }, pronunciation: { type: Type.STRING },
            bodyLanguage: { type: Type.STRING }, voiceVariation: { type: Type.STRING },
            eyeContact: { type: Type.STRING }, facePresence: { type: Type.STRING },
            lightingQuality: { type: Type.STRING }, gestureLevel: { type: Type.STRING },
            attentionConsistency: { type: Type.STRING },
          },
        },
        strengths: { type: Type.ARRAY, items: feedbackPointSchema },
        suggestions: { type: Type.ARRAY, items: feedbackPointSchema },
        overallComment: { type: Type.STRING },
      },
    },
    qa: {
      type: Type.OBJECT,
      properties: {
        criteria: { type: Type.ARRAY, items: criterionSchema },
      },
    },
    selfCheck: { type: Type.STRING, description: 'Self-audit: are all scores 0-10? is evidence real? were missing parts penalised?' },
  },
};
```

- [ ] **Step 2: Add `asker` to the question list schema (class_presentation only)**

Replace `buildQuestionListSchema` with:

```ts
export function buildQuestionListSchema(mode: PresentationMode) {
  const properties: any = {
    quote: { type: Type.STRING, description: 'Exact verbatim quote from the document' },
    question: { type: Type.STRING },
    difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'hard'] },
    category: { type: Type.STRING, enum: [...QA_CATEGORIES[mode]] },
  };
  if (mode === 'class_presentation') {
    properties.asker = { type: Type.STRING, enum: ['Giảng viên', 'Bạn cùng lớp'] };
  }
  return {
    type: Type.ARRAY,
    items: { type: Type.OBJECT, required: ['question', 'difficulty', 'category'], properties },
  };
}
```

- [ ] **Step 3: Update grade-answer schema (criterion uses 0-10 + evidence/reasoning)**

Replace `gradeAnswerResponseSchema` with:

```ts
export const gradeAnswerResponseSchema = {
  type: Type.OBJECT,
  required: ['criteria', 'aiFeedback', 'betterAnswer'],
  properties: {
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
  },
};
```

- [ ] **Step 4: Update the zod safety-net schemas**

Replace `zCriterion`, `zAnalysis`, `zQuestionList`, `zGradeAnswer` with:

```ts
const zFeedbackPoint = z.object({ point: z.string(), evidence: z.string().optional().default('') });

const zCriterion = z.object({
  key: z.string(),
  evidence: z.string().optional().default(''),
  reasoning: z.string().optional().default(''),
  score: z.coerce.number(),
});

const zSection = z.object({
  criteria: z.array(zCriterion).default([]),
  strengths: z.array(zFeedbackPoint).default([]),
  improvements: z.array(zFeedbackPoint).default([]),
  suggestions: z.array(zFeedbackPoint).default([]),
});

export const zAnalysis = z.object({
  report: zSection,
  content: zSection,
  performance: zSection.extend({
    metrics: z.record(z.string(), z.string()).default({}),
    overallComment: z.string().default(''),
  }),
  qa: z.object({ criteria: z.array(zCriterion).default([]) }).optional().default({ criteria: [] }),
  selfCheck: z.string().optional().default(''),
});

export const zQuestionList = z.array(
  z.object({
    quote: z.string().optional().default(''),
    question: z.string(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    category: z.string(),
    asker: z.enum(['Giảng viên', 'Bạn cùng lớp']).optional(),
  })
);

export const zGradeAnswer = z.object({
  criteria: z
    .array(z.object({
      key: z.string(),
      evidence: z.string().optional().default(''),
      reasoning: z.string().optional().default(''),
      score: z.coerce.number(),
    }))
    .default([]),
  aiFeedback: z.string().default(''),
  betterAnswer: z.string().default(''),
});
```

> Leave `englishSetResponseSchema`, `zEnglishSet`, and `QA_CATEGORIES` unchanged.

- [ ] **Step 5: Type-check the backend compiles**

Run: `cd backend && npx tsc --noEmit`
Expected: errors ONLY in `ai.service.ts` (it still references the old shape — fixed in Task 6). No errors inside `ai.schemas.ts` itself.

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/ai.schemas.ts
git commit -m "feat(ai): evidence-cited criterion schema, structured feedback, asker, selfCheck"
```

---

## Task 6: Rewire `generateAnalysis` to rubric data + deterministic aggregation

**Files:**
- Modify: `backend/src/services/ai.service.ts`

- [ ] **Step 1: Update imports and remove obsolete scoring helpers**

At the top of `ai.service.ts`, add:

```ts
import { getRubric, renderRubricForPrompt, aggregateScores, scoreToLevel, RubricSection } from '../config/rubrics.config';
```

Delete these now-unused helpers: `SECTION_WEIGHTS`, `criterionTo100`, `sectionTo100`, `normalizeCriteria`, `computeOverallScore`, `getRubricByMode`, `getAnalysisFocus`, and the `SCORING_SCALE_INSTRUCTION` constant. Keep `clamp`, `toNumber`, `percentMetric`, `buildMediaMetricFallbacks`, `normalizeMetrics`, `buildMediaEvidence`, `safeJsonParse`.

- [ ] **Step 2: Add a post-processing helper that maps AI criteria → FE-compatible criteria**

Add near the other helpers in `ai.service.ts`:

```ts
// AI trả criteria theo key (0-10) + evidence/reasoning. Map về criteria FE đọc được
// (name/sublabel/score 0-100/level/note) và GIỮ thêm evidence/reasoning.
function buildSectionCriteria(section: RubricSection, aiCriteria: any[] = []) {
  const byKey = new Map<string, any>();
  for (const c of aiCriteria) if (c?.key) byKey.set(c.key, c);
  return section.criteria.map((rc) => {
    const ai = byKey.get(rc.key);
    const score10 = ai ? clamp(toNumber(ai.score), 0, 10) : 0;
    return {
      key: rc.key,
      name: rc.name,
      sublabel: rc.evidenceHint,
      score: Math.round(score10 * 10),       // 0-100 cho FE
      level: scoreToLevel(score10),
      note: ai?.reasoning || (ai ? '' : 'AI không đánh giá tiêu chí này.'),
      evidence: ai?.evidence || '',
      reasoning: ai?.reasoning || '',
    };
  });
}

// strengths/improvements/suggestions: AI trả {point, evidence}. FE đọc trực tiếp →
// chỉ cần lọc item rỗng, giữ nguyên cấu trúc object.
function cleanFeedback(points: any[] = []): { point: string; evidence: string }[] {
  return points
    .filter((p) => p && typeof p.point === 'string' && p.point.trim())
    .map((p) => ({ point: p.point.trim(), evidence: (p.evidence || '').trim() }));
}

// Mọi mode đều dùng 4 section key report/content/performance/qa nên field name
// trong parsed JSON trùng key — đọc thẳng parsed[sec.key].
function collectScoresByKey(rubric: ReturnType<typeof getRubric>, parsed: any): Record<string, number> {
  const map: Record<string, number> = {};
  for (const sec of rubric.sections) {
    const aiSec = parsed[sec.key];
    for (const c of (aiSec?.criteria || [])) if (c?.key) map[c.key] = clamp(toNumber(c.score), 0, 10);
  }
  return map;
}
```

> Note: every mode emits `report`/`content`/`performance`/`qa`. The `qa` section's criteria are scored by the AI (schema + zod include `qa.criteria` from Task 5), so `aggregateScores` produces a real `qaScore` from them.

- [ ] **Step 3: Replace the prompt construction in `generateAnalysis`**

In `generateAnalysis`, replace the block that builds `analysisFocus`, `rubric`, and the big `prompt` template. Remove the `getAnalysisFocus`/`getRubricByMode` calls and the `SCORING_SCALE_INSTRUCTION` interpolation. New prompt:

```ts
    const noVideo = !mediaAnalysis;
    const rubricBlock = renderRubricForPrompt(presentationMode, subjectContext);
    const mediaEvidence = buildMediaEvidence(mediaAnalysis);

    const safeName = sanitizeForPrompt(document.name, 200);
    const safeExtractionWarnings = sanitizeListForPrompt(extracted.warnings, 200).join(' | ') || 'None';
    const safeMediaWarnings = sanitizeListForPrompt(mediaAnalysis?.warnings || [], 200).join(' | ') || 'None';

    const prompt = `CRITICAL SYSTEM INSTRUCTION:
1. Use only information present in the attached document text and uploaded video media evidence.
2. Do not invent external facts, data, terms, or theory not in the document.
3. If information is missing, explicitly say "Tài liệu không đề cập" and score that criterion low.
4. If extraction or media warnings exist, reflect those limits.
5. Gaze/eye-contact fields are estimates only.
6. ${noVideo ? 'NO VIDEO uploaded — still fill the performance criteria with notes about "no video evidence" but the system will skip the performance section automatically. Do NOT invent performance scores.' : 'Video evidence is provided — score performance from media metrics.'}
7. For EVERY criterion return {key, evidence, reasoning, score 0-10}. The "key" MUST match a rubric key. Do NOT return section totals or an overall score — the system computes those.
8. strengths/improvements/suggestions: each item is {point, evidence} grounded in the document.

FILE CONTEXT:
- File name: ${safeName}
- Upload type: ${sanitizeForPrompt(document.type, 50)}
- Extracted content type: ${extracted.sourceType}
- Extracted pages/slides: ${extracted.pagesOrSlides}
- Extraction warnings: ${safeExtractionWarnings}
- Media analysis warnings: ${safeMediaWarnings}
- Presentation mode: ${presentationMode}

${rubricBlock}

Document content:${truncationNote}
"""
${textContent}
"""

Uploaded video media evidence:
"""
${mediaEvidence}
"""

Return JSON matching the provided schema exactly. All criterion scores are integers 0-10.`;
```

- [ ] **Step 4: Replace the parse + scoring block with deterministic aggregation**

Replace everything from `let parsed: any;` through the final `return { ... }` of `generateAnalysis` with:

```ts
    let parsed: any;
    try {
      parsed = zAnalysis.parse(safeJsonParse(response.text || ''));
    } catch (e) {
      console.error('[ai.generateAnalysis] schema validation failed', e, response.text?.slice(0, 500));
      throw new Error('AI analysis failed to produce valid JSON');
    }

    const rubric = getRubric(presentationMode);
    const scoresByKey = collectScoresByKey(rubric, parsed);
    const agg = aggregateScores(rubric, scoresByKey, { noVideo });

    const sectionByKey = (k: string) => agg.sections.find((s) => s.key === k);
    const reportSec = rubric.sections.find((s) => s.key === 'report')!;
    const contentSec = rubric.sections.find((s) => s.key === 'content')!;
    const perfSec = rubric.sections.find((s) => s.key === 'performance')!;

    const performanceAgg = sectionByKey('performance');
    const performanceSkipped = performanceAgg?.skipped ?? noVideo;

    // qaScore (0-100) đến từ section 'qa' do AI chấm theo criteria.
    const qaScore = agg.qaScore;

    return {
      presentationMode,
      overallScore: agg.overallScore,
      report: {
        score: sectionByKey('report')?.score ?? 0,
        criteria: buildSectionCriteria(reportSec, parsed.report?.criteria),
        strengths: cleanFeedback(parsed.report?.strengths),
        improvements: cleanFeedback(parsed.report?.improvements),
        suggestions: cleanFeedback(parsed.report?.suggestions),
      },
      content: {
        score: sectionByKey('content')?.score ?? 0,
        criteria: buildSectionCriteria(contentSec, parsed.content?.criteria),
        strengths: cleanFeedback(parsed.content?.strengths),
        suggestions: cleanFeedback(parsed.content?.suggestions),
      },
      performance: {
        score: performanceSkipped ? null : (performanceAgg?.score ?? null),
        skipped: performanceSkipped,
        criteria: buildSectionCriteria(perfSec, parsed.performance?.criteria),
        metrics: normalizeMetrics(parsed.performance?.metrics, mediaAnalysis),
        strengths: cleanFeedback(parsed.performance?.strengths),
        suggestions: cleanFeedback(parsed.performance?.suggestions),
        overallComment: parsed.performance?.overallComment || '',
        ...(mediaAnalysis ? { mediaAnalysis } : {}),
      },
      qaScore,
      selfCheck: parsed.selfCheck || '',
      extraction: {
        sourceType: extracted.sourceType,
        pagesOrSlides: extracted.pagesOrSlides,
        warnings: extracted.warnings,
        truncated,
        totalChars,
      },
    };
```

- [ ] **Step 5: Type-check the backend**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `ai.service.ts` for `generateAnalysis`. Remaining errors only in `gradeAnswer`/`generateQuestions` (fixed in Tasks 7-8).

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(ai): rubric-driven analysis with deterministic aggregation"
```

---

## Task 7: Rewire `gradeAnswer` to Q&A rubric + deterministic score

**Files:**
- Modify: `backend/src/services/ai.service.ts`

- [ ] **Step 1: Import the Q&A rubric**

Extend the rubrics import at the top of `ai.service.ts`:

```ts
import { getRubric, renderRubricForPrompt, aggregateScores, scoreToLevel, RubricSection, QA_ANSWER_RUBRIC } from '../config/rubrics.config';
```

- [ ] **Step 2: Replace the `gradeAnswer` prompt + result mapping**

In `gradeAnswer`, replace the criteria description list in the prompt with a rubric-anchored block, and compute `aiScore` in code. Replace the prompt's `Evaluate the answer based on:` list with:

```ts
    const qaRubricBlock = QA_ANSWER_RUBRIC.map((c) =>
      `- key="${c.key}" — ${c.label} (${c.sublabel}, weight ${c.weight}%). Anchors: ${c.anchors.map((a) => `${a.score}=${a.descriptor}`).join('  ')}`
    ).join('\n');
```

And change the prompt body so the "Evaluate" section reads:

```ts
Score EACH criterion 0-10 against the closest anchor and return {key, evidence, reasoning, score}:
${qaRubricBlock}

Return JSON matching the provided schema. Feedback in Vietnamese. Do NOT return an overall score — the system computes it.
```

Replace the `try { ... }` result block with:

```ts
    try {
      const parsed = zGradeAnswer.parse(safeJsonParse(response.text || '{}'));
      const byKey = new Map(parsed.criteria.map((c) => [c.key, c]));
      const weightTotal = QA_ANSWER_RUBRIC.reduce((s, c) => s + c.weight, 0) || 1;

      const criteria = QA_ANSWER_RUBRIC.map((rc) => {
        const ai = byKey.get(rc.key);
        const score10 = ai ? clamp(toNumber(ai.score), 0, 10) : 0;
        return {
          key: rc.key,
          label: rc.label,
          sublabel: rc.sublabel,
          score: Math.round(score10 * 10),  // 0-100 cho FE (CriterionBar dùng /100)
          evidence: ai?.evidence || '',
          reasoning: ai?.reasoning || '',
        };
      });

      // aiScore 0-10 = weighted average của criteria (0-10) theo trọng số rubric.
      const aiScore = Math.round(
        clamp(criteria.reduce((s, c, i) => s + (c.score / 10) * QA_ANSWER_RUBRIC[i].weight, 0) / weightTotal, 0, 10) * 10,
      ) / 10;

      return { aiScore, criteria, aiFeedback: parsed.aiFeedback, betterAnswer: parsed.betterAnswer };
    } catch (e) {
      console.error('[ai.gradeAnswer] schema validation failed', e, response.text?.slice(0, 500));
      throw new Error('AI grading failed to produce valid JSON');
    }
```

> Remove the old `labelMap` constant inside `gradeAnswer` — it is replaced by `QA_ANSWER_RUBRIC` labels.

- [ ] **Step 3: Type-check the backend**

Run: `cd backend && npx tsc --noEmit`
Expected: no errors in `gradeAnswer`. Remaining errors only in `generateQuestions` (Task 8).

- [ ] **Step 4: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(ai): rubric-anchored answer grading with deterministic score"
```

---

## Task 8: Question generation — weak-area by key + asker for class_presentation

**Files:**
- Modify: `backend/src/services/ai.service.ts`

- [ ] **Step 1: Make `extractWeakAreas` key-aware**

In `ai.service.ts`, the criteria objects now carry `key`. Update `extractWeakAreas` so each weak entry includes the key:

```ts
function extractWeakAreas(analysis: any): { key: string; name: string; score: number; note: string }[] {
  if (!analysis) return [];
  const sections = ['report', 'content', 'performance'];
  const weak: { key: string; name: string; score: number; note: string }[] = [];
  for (const sec of sections) {
    const criteria = analysis[sec]?.criteria || [];
    for (const c of criteria) {
      const score10 = Math.round(toNumber(c.score) / 10); // criteria stored 0-100
      if (score10 <= 5) {
        weak.push({ key: c.key || '', name: c.name || 'Unnamed criterion', score: score10, note: c.note || c.sublabel || '' });
      }
    }
  }
  return weak.sort((a, b) => a.score - b.score).slice(0, 6);
}
```

- [ ] **Step 2: Add asker instruction + rebalance for class_presentation**

In `generateQuestions`, after `const wantMixed = ...`, add:

```ts
    const wantAsker = presentationMode === 'class_presentation';
    const askerInstruction = wantAsker
      ? `\nEACH question must include "asker": either "Bạn cùng lớp" or "Giảng viên". Aim for a roughly even split. ` +
        `"Bạn cùng lớp" questions are curious/clarifying (examples, "vì sao chọn cách này", real-world links). ` +
        `"Giảng viên" questions are sharper (assumptions, limitations, rigor, data sources).`
      : '';
```

Append `${askerInstruction}` into the `buildPrompt` template string (e.g. right after the `RULES:` intro line, before `Document:`).

- [ ] **Step 3: Carry asker through processing and add a rebalancer**

Add a helper near `rebalanceDifficulty`:

```ts
type Asker = 'Giảng viên' | 'Bạn cùng lớp';
function normalizeAsker(value: unknown): Asker {
  return value === 'Giảng viên' ? 'Giảng viên' : 'Bạn cùng lớp';
}

// Cân bằng ~50/50 asker bằng cách lật nhãn các câu dư (không tái sinh).
function rebalanceAskers<T extends { asker?: Asker }>(questions: T[]): T[] {
  const target = Math.floor(questions.length / 2);
  let lecturers = questions.filter((q) => q.asker === 'Giảng viên').length;
  for (const q of questions) {
    if (lecturers > target && q.asker === 'Giảng viên') { q.asker = 'Bạn cùng lớp'; lecturers--; }
    else if (lecturers < target && q.asker === 'Bạn cùng lớp') { q.asker = 'Giảng viên'; lecturers++; }
  }
  return questions;
}
```

In `processQuestions`, thread `asker` through (only meaningful for class_presentation). Change the mapped return object to include:

```ts
      asker: q.asker ? normalizeAsker(q.asker) : undefined,
```

and add `asker?: Asker` to the `raw` parameter type of `processQuestions` and the `mergeUnique`/return generics as needed (TypeScript will guide). After the `processed = processed.slice(0, count);` line, add:

```ts
    if (wantAsker) processed = rebalanceAskers(processed);
```

Finally, include `asker` in the returned question objects (the final `.map`):

```ts
    return processed.map((q) => ({
      ...q,
      asker: q.asker,
      userAnswer: '',
      aiScore: 0,
      criteria: [],
      aiFeedback: '',
      betterAnswer: '',
    }));
```

- [ ] **Step 4: Type-check the whole backend**

Run: `cd backend && npx tsc --noEmit`
Expected: clean (no errors).

- [ ] **Step 5: Run all backend tests**

Run:
```bash
cd backend && npx ts-node tests/rubrics.config.test.ts && npx ts-node tests/aggregateScores.test.ts && npx ts-node tests/subjects.config.test.ts && npx ts-node tests/qa.validator.test.ts
```
Expected: each prints its `... tests passed` line.

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/ai.service.ts
git commit -m "feat(ai): key-aware weak areas + classmate/lecturer asker for present mode"
```

---

## Task 9: Frontend — consume new structured analysis output

**Files:**
- Modify: `frontend/src/app/components/AIAnalysisPage.tsx`

- [ ] **Step 1: Add a feedback normalizer + extend `ScoreBar`/`PointItem` for the new shape**

In `AIAnalysisPage.tsx`, add a helper above `ScoreBar` (after the `// ── Helper components ──` line, ~161):

```tsx
// Feedback item giờ là { point, evidence }. Vẫn chấp nhận string (analysis cũ trong DB).
type FeedbackItem = string | { point?: string; evidence?: string };
function fbText(item: FeedbackItem): string {
  return typeof item === 'string' ? item : (item?.point || '');
}
function fbEvidence(item: FeedbackItem): string {
  return typeof item === 'string' ? '' : (item?.evidence || '');
}
```

Replace `PointItem` (lines ~185-195) so it can show an evidence sub-line:

```tsx
function PointItem({ type, text, evidence }: { type: 'success' | 'warning'; text: string; evidence?: string }) {
  const Icon = type === 'success' ? CheckCircle2 : AlertCircle;
  const style = type === 'success' ? 'bg-green-50 border-green-100 text-green-700' : 'bg-orange-50 border-orange-100 text-orange-700';
  const iconStyle = type === 'success' ? 'text-green-500' : 'text-orange-500';
  return (
    <motion.li className={`flex items-start gap-3 p-3 rounded-xl border ${style}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
      <Icon className={`w-4 h-4 ${iconStyle} flex-shrink-0 mt-0.5`} />
      <span className="text-sm leading-relaxed">
        {text}
        {evidence ? <span className="block mt-1 text-xs italic text-gray-500">Dẫn chứng: {evidence}</span> : null}
      </span>
    </motion.li>
  );
}
```

Extend `ScoreBar` (lines ~162-183) with an optional `note` rendered under the bar. Change its signature and add the note line:

```tsx
function ScoreBar({ label, score, sublabel, note, delay = 0 }: { label: string; score: number; sublabel?: string; note?: string; delay?: number }) {
```

and immediately after the closing `</div>` of the bar track (the `<div className="h-2.5 ...">...</div>`), before the component's final `</div>`, add:

```tsx
      {note ? <p className="mt-1 text-xs text-gray-500 leading-snug">{note}</p> : null}
```

- [ ] **Step 2: Pass criterion `reasoning` into each `ScoreBar`**

For each criteria map (report ~582, content ~668, performance ~765), add `note={c.reasoning}`. Example for report:

```tsx
              {report?.criteria?.map((c: any, index: number) => (
                <ScoreBar key={index} label={c.name} sublabel={c.sublabel} score={c.score} note={c.reasoning} delay={index * 0.07} />
              ))}
```

Apply the same `note={c.reasoning}` addition to the content and performance criteria `ScoreBar` maps.

- [ ] **Step 3: Render feedback lists from `{point, evidence}`**

Each feedback `.map` currently assumes `str: string`. Update all six occurrences (report strengths ~596, report improvements ~612, report suggestions ~630, content strengths ~708, content suggestions ~724, performance strengths ~899, performance suggestions ~915). Pattern — replace:

```tsx
                    report.strengths.map((str: string, index: number) => (
                      <PointItem key={index} type="success" text={str} />
                    ))
```

with:

```tsx
                    report.strengths.map((item: FeedbackItem, index: number) => (
                      <PointItem key={index} type="success" text={fbText(item)} evidence={fbEvidence(item)} />
                    ))
```

For `improvements` use `type="warning"`. For `suggestions` blocks that use `SuggestionItem`, keep `SuggestionItem` but feed it `fbText(item)`:

```tsx
                  report.suggestions.map((item: FeedbackItem, index: number) => (
                    <SuggestionItem key={index} text={fbText(item)} index={index} />
                  ))
```

Match the existing component used at each site (`PointItem` vs `SuggestionItem`) — only change the element type to `FeedbackItem` and wrap with `fbText`/`fbEvidence`.

- [ ] **Step 4: Type-check the frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors from `AIAnalysisPage.tsx`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AIAnalysisPage.tsx
git commit -m "feat(analysis-ui): render structured feedback + criterion reasoning"
```

---

## Task 10: Frontend — render per-question asker

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx`

- [ ] **Step 1: Add `asker` to the `Question` interface**

In `QASimulatorPage.tsx`, change the `Question` interface (line ~40):

```ts
interface Question {
  id: string;
  question: string;
  difficulty: 'easy' | 'medium' | 'hard';
  category: string;
  quote?: string;
  quoteVerified?: boolean;
  asker?: string;
}
```

- [ ] **Step 2: Thread `asker` through both question mappers**

In `mapQuestions` (line ~273) add `asker: q.asker,`:

```ts
  const mapQuestions = (items: any[]) => items.map((q: any, i: number) => ({
    id: String(i),
    question: q.question,
    difficulty: q.difficulty || 'medium',
    category: q.category || 'General',
    asker: q.asker,
  }));
```

In the second mapper (line ~314, `const qs: Question[] = session.questions.map(...)`) add `asker: q.asker,` to the returned object as well.

- [ ] **Step 3: Show the asker on the panelist roster chip**

In the panelist roster (line ~922), append the asker label when present. Replace the category span:

```tsx
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--tc-text-2)' }}>
                {q.asker ? `${q.asker} · ` : ''}{q.category || `Câu ${i + 1}`}
              </span>
```

- [ ] **Step 4: Verify the frontend type-checks/builds**

Run: `cd frontend && npx tsc --noEmit`
Expected: no new errors from `QASimulatorPage.tsx`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(qa): show per-question asker label in present mode"
```

---

## Task 11: Full verification + reindex

**Files:** none (verification only)

- [ ] **Step 1: Backend type-check + all tests**

Run:
```bash
cd backend && npx tsc --noEmit && npx ts-node tests/rubrics.config.test.ts && npx ts-node tests/aggregateScores.test.ts && npx ts-node tests/subjects.config.test.ts && npx ts-node tests/qa.validator.test.ts && npx ts-node tests/feedback.validator.test.ts && npx ts-node tests/duration.test.ts
```
Expected: tsc clean; every test prints its pass line.

- [ ] **Step 2: Frontend type-check**

Run: `cd frontend && npx tsc --noEmit`
Expected: clean.

- [ ] **Step 3: GitNexus scope check**

Run: `gitnexus_detect_changes({scope: "compare", base_ref: "master"})`
Expected: changes limited to `rubrics.config.ts`, `ai.service.ts`, `ai.schemas.ts`, `AIAnalysisPage.tsx`, `QASimulatorPage.tsx`, the new tests, and package.json. Investigate any unexpected symbol/flow changes.

- [ ] **Step 4: Refresh the GitNexus index**

Run: `npx gitnexus analyze` (add `--embeddings` only if `.gitnexus/meta.json` shows `stats.embeddings > 0`).

- [ ] **Step 5: Final commit if anything was regenerated**

```bash
git add -A
git commit -m "chore: refresh gitnexus index after rubric upgrade" || echo "nothing to commit"
```

---

## Notes for the implementer

- **No test runner**: tests are standalone `ts-node` scripts that throw on failed `assert` and `console.log` a pass line. "Failing test" = it throws; "passing" = it prints the pass line.
- **AI-call functions aren't unit-tested**: `generateAnalysis`/`gradeAnswer`/`generateQuestions` call Gemini. Tests cover the pure logic they depend on (`aggregateScores`, rubric integrity, renderer). Manual smoke test via the running app is the final check (see CLAUDE.md run skill / local dev memory).
- **New structure end-to-end**: the backend emits feedback as `{point, evidence}[]` and criteria with `evidence`/`reasoning`; the FE (Task 9) consumes this directly. Section keys stay `report`/`content`/`performance`/`qa` so the three FE cards + `analysisModeCopy.tabs/weights` keep aligning. The FE `fbText`/`fbEvidence` normalizer also accepts plain `string` so OLD saved analyses in MongoDB still render.
- **Impact analysis**: per CLAUDE.md, before editing `generateAnalysis`/`gradeAnswer`/`generateQuestions` run `gitnexus_impact({target, direction: "upstream"})` and report the blast radius.
```
