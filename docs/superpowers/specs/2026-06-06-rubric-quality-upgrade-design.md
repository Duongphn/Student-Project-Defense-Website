# Rubric Quality Upgrade — Design

**Date:** 2026-06-06
**Status:** Approved (pending spec review)
**Scope:** Backend AI evaluation layer (`generateAnalysis`, `gradeAnswer`, `generateQuestions`)

## Mục tiêu

Nâng chất lượng đánh giá & nhận xét của AI cho buổi thuyết trình/bảo vệ đồ án, theo 4 hướng người dùng yêu cầu:

1. **Rubric chi tiết/chuẩn hơn** — thay rubric dạng vài dòng text bằng rubric có descriptor neo theo mốc điểm.
2. **Nhận xét sâu & bám dẫn chứng** — ép mỗi đánh giá có evidence + reasoning, actionable.
3. **Điểm số tin cậy/ổn định hơn** — code tự tính mọi tổng hợp; AI chỉ chấm tiêu chí nguyên tử.
4. **Bám chuẩn ngành/môn** — subject context tác động vào đúng tiêu chí, dùng chung khung cho Q&A.

**Ràng buộc:** tự thiết kế rubric theo best practice (không có phiếu chấm chính thức); cho phép tăng chi phí/độ trễ **vừa phải** (giữ 1 lần gọi API/luồng, không multi-sample); áp dụng cho cả 3 luồng AI.

## Nguyên tắc kiến trúc

> **AI chỉ chấm từng tiêu chí nguyên tử (0–10) kèm dẫn chứng. Toàn bộ phép tính tổng hợp do code làm, theo trọng số trong rubric data.**

Mở rộng triết lý sẵn có ("AI không đoán thang điểm"): code sẽ tự tính **cả section score từ criteria** (hiện đang tin section score do AI trả). Đây là đòn bẩy độ tin cậy lớn nhất, gần như miễn phí — loại bỏ lỗi AI tính nhầm trung bình.

## Luồng dữ liệu (`generateAnalysis`)

```
rubrics.config.ts (nguồn sự thật)
        │
        ├──► renderRubricForPrompt(mode, subjectCtx) ──► chèn vào prompt
        │         (mỗi criterion + descriptor theo dải điểm + evidence hint)
        ▼
   Gemini trả: mỗi criterion { key, evidence, reasoning, score 0-10 }
        │       + strengths/improvements/suggestions dạng { point, evidence }
        │       + selfCheck (tự soát thang điểm — cùng 1 lần gọi)
        ▼
   aggregateScores(criteria, rubric, { noVideo })  ◄── code tính 100% xác định
        │   criteria(0-10) → section(0-100) → overall(0-10)
        │   tái phân bổ trọng số khi performance bị skip (giữ logic cũ)
        ▼
   AnalysisResult trả FE (giữ shape tương thích, chỉ THÊM field)
```

## Mô hình dữ liệu rubric — `backend/src/config/rubrics.config.ts` (mới)

```ts
export type BandAnchor = {
  score: 0 | 3 | 5 | 7 | 9;   // mốc đại diện
  descriptor: string;          // tiếng Việt: ở mức điểm này trông như thế nào
};

export type RubricCriterion = {
  key: string;          // id ổn định, vd 'methodology' (dùng cho weak-area mapping)
  name: string;         // hiển thị tiếng Việt
  weight: number;       // trọng số TRONG section (các criterion/section cộng = 100)
  anchors: BandAnchor[];// tối thiểu mốc 3/5/7/9
  evidenceHint: string; // AI nên tìm gì trong tài liệu để chấm tiêu chí này
};

export type RubricSection = {
  key: 'report' | 'content' | 'performance' | 'qa'
     | 'structure' | 'visual' | 'delivery'
     | 'idea' | 'persuasion' | 'slidedemo' | 'deliveryqa';
  name: string;
  weight: number;       // trọng số trong overall (các section cộng = 100)
  videoDependent?: boolean;   // true → skip khi không có video (performance/delivery)
  criteria: RubricCriterion[];
};

export type Rubric = { mode: PresentationMode; sections: RubricSection[] };
```

**Ví dụ một tiêu chí** (mode `thesis_defense`, section `report`):

```ts
{
  key: 'methodology',
  name: 'Phương pháp nghiên cứu',
  weight: 20,
  evidenceHint: 'Cách chọn phương pháp, mẫu/dữ liệu, công cụ, quy trình thực nghiệm, lý do chọn.',
  anchors: [
    { score: 3, descriptor: 'Nêu phương pháp mơ hồ, không giải thích vì sao chọn, thiếu chi tiết thực nghiệm.' },
    { score: 5, descriptor: 'Có mô tả phương pháp nhưng lý giải sơ sài, thiếu một số bước/tham số quan trọng.' },
    { score: 7, descriptor: 'Phương pháp rõ ràng, có lý giải lựa chọn, đủ chi tiết để tái lập phần lớn.' },
    { score: 9, descriptor: 'Phương pháp chặt chẽ, lý giải thuyết phục, đủ chi tiết tái lập, có cân nhắc phương án thay thế/giới hạn.' },
  ],
}
```

**Hàm trong cùng file:**
- `getRubric(mode)` → trả rubric đầy đủ.
- `renderRubricForPrompt(mode, subjectCtx?)` → sinh khối text liệt kê từng criterion + anchors + evidence hint; chèn subject emphasis vào đúng các criterion liên quan.
- `aggregateScores(criteriaScores, rubric, { noVideo })` → tính xác định criteria→section→overall, tái phân bổ trọng số khi skip section videoDependent. Tái dùng logic `computeOverallScore` hiện có.

**Cấu trúc section/trọng số theo mode** (mỗi section thiết kế đầy đủ descriptor cho 4–6 criteria):

| Mode | Sections (trọng số) |
|------|--------|
| `thesis_defense` | report 40 · content 25 · performance 20 · qa 15 |
| `class_presentation` | content 35 · structure 25 · visual 20 · delivery 20 |
| `competition` | idea 30 · persuasion 25 · slidedemo 20 · deliveryqa 25 |

> Trọng số section giữ khớp `SECTION_WEIGHTS` hiện có để không đổi hành vi tổng điểm ngoài ý muốn.

## Thay đổi schema — `backend/src/services/ai.schemas.ts`

**Criterion** (ép dẫn chứng trước khi cho điểm):

```ts
const criterionSchema = {
  type: Type.OBJECT,
  required: ['key', 'evidence', 'reasoning', 'score'],
  properties: {
    key:       { type: Type.STRING },   // PHẢI khớp key trong rubric data
    evidence:  { type: Type.STRING, description: 'Trích/diễn giải bằng chứng cụ thể từ tài liệu. Nếu thiếu → ghi "Tài liệu không đề cập".' },
    reasoning: { type: Type.STRING, description: 'Lý do cho điểm, đối chiếu descriptor của mốc gần nhất.' },
    score:     { type: Type.NUMBER, description: '0-10 integer' },
    // name/sublabel/level/note: code TỰ điền từ rubric data + suy ra level từ score
  },
};
```

**Bỏ `section.score` và `overallScore` khỏi schema AI** — code tự tính. Section chỉ còn `criteria[]` + `strengths/improvements/suggestions`.

**Nhận xét bám dẫn chứng** — strengths/improvements/suggestions đổi từ `string[]` sang:

```ts
{ point: string, evidence: string }   // mỗi nhận xét neo vào 1 chỗ trong tài liệu
```

**Self-check (trong cùng 1 lần gọi)** — thêm cuối schema:

```ts
selfCheck: { type: Type.STRING, description: 'Tự rà: mọi score 0-10? evidence có thật trong tài liệu? đã phạt phần thiếu chưa?' }
```

## Xử lý hậu kỳ — `backend/src/services/ai.service.ts`

- Thay `getRubricByMode` + `getAnalysisFocus` bằng `renderRubricForPrompt(mode, subjectCtx)`; giữ nguyên ràng buộc chống bịa, sanitize, xử lý no-video.
- Validate: mọi `key` AI trả phải nằm trong rubric; thiếu criterion → điền score 0 + note "AI không đánh giá tiêu chí này".
- `level` (Excellent/Good/Average/Weak) suy ra từ score bằng code.
- `name`/`sublabel` lấy từ rubric data, không tin AI.
- Gọi `aggregateScores` để tính section + overall.

## Q&A — chấm câu trả lời (`gradeAnswer`)

- 4 tiêu chí `relevance/depth/clarity/evidence` chuyển vào rubric data `QA_ANSWER_RUBRIC` (anchors + weight), bỏ `labelMap` hardcode.
- AI trả mỗi tiêu chí `{ key, evidence, reasoning, score 0-10 }`; **code tự tính `aiScore`** từ criteria theo trọng số (bỏ việc model tự trả `aiScore`).
- Giữ `aiFeedback` + `betterAnswer`; ép `aiFeedback` tham chiếu tiêu chí yếu nhất.

## Q&A — sinh câu hỏi (`generateQuestions`)

Giữ nguyên cơ chế mạnh sẵn có (quote-verify, target weak-area, dedup, mixed difficulty), tinh chỉnh:

- `extractWeakAreas` đổi từ map theo **tên** criterion sang **`key`** ổn định từ rubric data → nhắm điểm yếu chính xác hơn.
- Thêm trường tùy chọn `probesCriterion: key` cho mỗi câu hỏi (thống kê/đối chiếu; không phá luồng cũ).

### Nhãn người hỏi — chỉ mode `class_presentation`

- **Giữ nguyên số câu hỏi** (`count` không đổi).
- Thêm trường **`asker`**: `'Giảng viên'` hoặc `'Bạn cùng lớp'`.
- **Tỉ lệ cân bằng** ~50/50; code tự cân lại nếu AI trả lệch (logic kiểu `rebalanceDifficulty` áp cho `asker`).
- Khác biệt giọng/loại câu hỏi theo vai:
  - *Bạn cùng lớp*: ví dụ thực tế, chỗ khó hiểu, ứng dụng, "vì sao chọn cách này", liên hệ bài học.
  - *Giảng viên*: giả định, giới hạn, độ chặt lập luận, nguồn dữ liệu.
- Mode `thesis_defense` (hội đồng) và `competition` (giám khảo) **không** có `asker`.
- Schema `buildQuestionListSchema` thêm `asker: { enum: ['Giảng viên', 'Bạn cùng lớp'] }` chỉ cho class_presentation.
- Output thêm `asker` → `QASimulatorPage` hiển thị nhãn.

## Subject context — `backend/src/config/subjects.config.ts`

- Giữ taxonomy & context pack hiện có.
- `renderRubricForPrompt` nhận `subjectCtx` và chèn `rubricEmphasis` + `focusKeywords` vào đúng các criterion liên quan (thay vì chỉ append một khối text rời).
- Dùng chung cho cả analysis và question generation → câu hỏi và tiêu chí chấm cùng khung tham chiếu.

## Kiểm thử — `backend/tests/`

- `rubrics.config.test.ts`: section weights cộng = 100; criteria weights/section cộng = 100; mọi criterion có anchors mốc 3/5/7/9; `key` không trùng.
- `aggregateScores.test.ts`: tính xác định criteria→section→overall; ca skip performance (no video) tái phân bổ đúng; ca thiếu criterion → score 0.
- Bổ sung ca cho test schema hiện có (parse output dạng mới).

## Tương thích Frontend (cập nhật: FE đi theo cấu trúc mới)

- **Quyết định:** thay vì ép backend giả lập shape cũ, **cập nhật FE theo cấu trúc mới**. Backend phát thẳng: feedback dạng `{point, evidence}[]`, criteria có `evidence`/`reasoning`.
- **Giữ section key `report`/`content`/`performance`/`qa` cho MỌI mode** → 3 card FE + `analysisModeCopy.tabs/weights` vẫn khớp; chỉ đổi tên hiển thị + criteria bên trong theo mode.
- `AIAnalysisPage`: thêm normalizer `fbText`/`fbEvidence` (nhận cả `string` lẫn `{point,evidence}`) để analysis CŨ trong DB vẫn render an toàn; `PointItem` hiển thị thêm dòng "Dẫn chứng"; `ScoreBar` hiển thị `reasoning` của criterion.
- `QASimulatorPage`: hiển thị nhãn `asker` per-question.
- Trước khi sửa từng symbol backend: chạy `gitnexus_impact` trên `generateAnalysis`/`gradeAnswer`/`generateQuestions`.

## Tóm tắt ánh xạ mục tiêu → giải pháp

| Mục tiêu | Giải pháp |
|----------|-----------|
| Rubric chi tiết/chuẩn | `rubrics.config.ts` với descriptor neo theo mốc điểm |
| Nhận xét sâu, bám dẫn chứng | criterion bắt buộc `evidence`+`reasoning`; strengths/improvements `{point, evidence}` |
| Điểm tin cậy/ổn định | code tự tính section+overall; reason-before-score; self-check trong 1 lần gọi |
| Bám ngành/môn | subject emphasis render vào đúng criteria; dùng chung khung cho Q&A |
| Câu hỏi present từ sinh viên | `asker` (Giảng viên/Bạn cùng lớp) mix ~50/50, có nhãn — chỉ class_presentation |

## Ngoài phạm vi (YAGNI)

- Không multi-sample self-consistency (đã chọn mức chi phí "vừa phải").
- Không đưa rubric vào DB/admin UI (giữ dạng typed config; có thể nâng cấp sau như subjects.config).
- Không đổi trọng số section tổng thể so với `SECTION_WEIGHTS` hiện có.
